import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/worker/index';
import { seedCite, seedEntry, seedProject } from './helpers';
import { call } from './request';

interface Rpc { result?: Record<string, unknown>; error?: { code: number } }
interface ToolResult { structuredContent?: Record<string, unknown>; content: { text: string }[]; isError?: boolean }

let rpcId = 0;
async function rpc(method: string, params?: Record<string, unknown>): Promise<Rpc> {
  return (await call<Rpc>('POST', '/mcp', { jsonrpc: '2.0', id: ++rpcId, method, params })).json;
}

async function tool<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = (await rpc('tools/call', { name, arguments: args })).result as unknown as ToolResult;
  if (r.isError) throw new Error(r.content[0]?.text ?? '');
  return r.structuredContent as T;
}

async function toolError(name: string, args: Record<string, unknown>): Promise<string> {
  const r = (await rpc('tools/call', { name, arguments: args })).result as unknown as ToolResult;
  expect(r.isError).toBe(true);
  return r.content[0]?.text ?? '';
}

async function seedTags(...names: string[]): Promise<void> {
  for (const [i, n] of names.entries()) await env.DB.prepare('INSERT INTO tags (name, sort_order) VALUES (?, ?)').bind(n, i + 1).run();
}

async function entryTags(id: number): Promise<string[]> {
  const r = await env.DB.prepare('SELECT t.name FROM entry_tags et JOIN tags t ON t.id = et.tag_id WHERE et.entry_id = ? ORDER BY et.position').bind(id).all<{ name: string }>();
  return r.results.map((x) => x.name);
}

describe('MCP protocol', () => {
  it('answers initialize with instructions and lists the tools', async () => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18' });
    expect(init.result?.protocolVersion).toBe('2025-06-18');
    expect(String(init.result?.instructions)).toContain('daicho_add_tags');
    const list = await rpc('tools/list');
    expect((list.result?.tools as { name: string }[]).map((t) => t.name)).toEqual([
      'daicho_list_tags', 'daicho_list_projects', 'daicho_search_entries', 'daicho_get_entries', 'daicho_add_tags', 'daicho_add_to_project', 'daicho_create_tags', 'daicho_update_project',
    ]);
  });

  it('rejects an unknown tool with a JSON-RPC error', async () => {
    expect((await rpc('tools/call', { name: 'nope', arguments: {} })).error?.code).toBe(-32602);
  });

  it('accepts a notification with 202 and rejects GET', async () => {
    const app = createApp();
    const note = await app.request('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }, env);
    expect(note.status).toBe(202);
    expect((await app.request('/mcp', {}, env)).status).toBe(405);
  });

  it('refuses requests when Access verification is not configured', async () => {
    const res = await createApp().request('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, { ...env, ACCESS_VERIFY: undefined });
    expect(res.status).toBe(503);
    const sub = await createApp().request('/mcp/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, { ...env, ACCESS_VERIFY: undefined });
    expect(sub.status).toBe(503);
  });
});

describe('read tools', () => {
  it('lists tags with counts and projects with notes', async () => {
    await seedTags('SRv6', 'IoT');
    const e = await seedEntry(env.DB, { title: 'A', tags: ['SRv6'] });
    const p = await seedProject(env.DB, 'P');
    await env.DB.prepare("UPDATE projects SET note = 'SRv6 の測定' WHERE id = ?").bind(p).run();
    await seedCite(env.DB, e, p, '引用候補');
    expect((await tool('daicho_list_tags')).tags).toEqual([{ name: 'SRv6', count: 1 }, { name: 'IoT', count: 0 }]);
    expect((await tool('daicho_list_projects')).projects).toEqual([{ id: p, name: 'P', note: 'SRv6 の測定', count: 1, archived: false }]);
  });

  it('searches by text, untagged, project membership and paging', async () => {
    await seedTags('SRv6');
    const tagged = await seedEntry(env.DB, { title: 'Segment Routing over IPv6', tags: ['SRv6'] }, '2026-01-01');
    const loose = await seedEntry(env.DB, { title: 'IoT routing', summary: 'low power' }, '2026-02-01');
    const third = await seedEntry(env.DB, { title: 'Other' }, '2026-03-01');
    const p = await seedProject(env.DB, 'P');
    await seedCite(env.DB, tagged, p, '引用する');
    type S = { total: number; items: { id: number; projects: { id: number; state: string }[] }[] };
    const ids = (s: S) => s.items.map((x) => x.id);
    expect(ids(await tool<S>('daicho_search_entries', { query: 'ROUTING' }))).toEqual([loose, tagged]);
    expect(ids(await tool<S>('daicho_search_entries', { query: 'routing power' }))).toEqual([loose]);
    expect(ids(await tool<S>('daicho_search_entries', { untagged: true }))).toEqual([third, loose]);
    expect(ids(await tool<S>('daicho_search_entries', { not_in_project_id: p }))).toEqual([third, loose]);
    expect(ids(await tool<S>('daicho_search_entries', { no_project: true }))).toEqual([third, loose]);
    expect(ids(await tool<S>('daicho_search_entries', { added_since: '2026-02-01' }))).toEqual([third, loose]);
    const inP = await tool<S>('daicho_search_entries', { project_id: p });
    expect(inP.items[0]?.projects).toEqual([{ id: p, name: 'P', state: '引用する' }]);
    const page = await tool<S>('daicho_search_entries', { limit: 1, offset: 1 });
    expect(page.total).toBe(3);
    expect(ids(page)).toEqual([loose]);
  });

  it('returns tool errors for bad arguments', async () => {
    expect(await toolError('daicho_search_entries', { limit: 0 })).toContain('limit');
    expect(await toolError('daicho_search_entries', { kind: 'book' })).toContain('kind');
    expect(await toolError('daicho_get_entries', { ids: [] })).toContain('ids');
  });

  it('gets full entries and reports missing ids', async () => {
    const e = await seedEntry(env.DB, { title: 'A', note: 'memo', doi: '10.1/x' });
    const out = await tool<{ entries: { id: number; note: string; doi: string }[]; not_found: number[] }>('daicho_get_entries', { ids: [e, 9999] });
    expect(out.entries).toMatchObject([{ id: e, note: 'memo', doi: '10.1/x' }]);
    expect(out.not_found).toEqual([9999]);
  });
});

describe('daicho_add_tags', () => {
  it('adds known tags after the existing ones and never removes or creates tags', async () => {
    await seedTags('SRv6', 'IoT', 'Security');
    const a = await seedEntry(env.DB, { title: 'A', tags: ['Security'] });
    const b = await seedEntry(env.DB, { title: 'B' });
    const out = await tool<{ applied: unknown[]; skipped: { entry_id: number }[]; unknown_tags: string[] }>('daicho_add_tags', {
      items: [{ entry_id: a, tags: ['SRv6', 'Security', 'Brand New'] }, { entry_id: b, tags: ['Security'] }, { entry_id: 9999, tags: ['IoT'] }],
    });
    expect(await entryTags(a)).toEqual(['Security', 'SRv6']);
    expect(await entryTags(b)).toEqual(['Security']);
    expect(out.applied).toHaveLength(2);
    expect(out.skipped.map((s) => s.entry_id)).toEqual([9999]);
    expect(out.unknown_tags).toEqual(['Brand New']);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM tags WHERE name = 'Brand New'").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('skips an entry when nothing new would be added', async () => {
    await seedTags('SRv6');
    const a = await seedEntry(env.DB, { title: 'A', tags: ['SRv6'] });
    const out = await tool<{ applied: unknown[]; skipped: unknown[] }>('daicho_add_tags', { items: [{ entry_id: a, tags: ['SRv6'] }] });
    expect(out.applied).toEqual([]);
    expect(out.skipped).toHaveLength(1);
  });
});

describe('daicho_add_to_project', () => {
  it('adds entries at the end of the default column and leaves existing membership alone', async () => {
    const p = await seedProject(env.DB, 'P');
    const old = await seedEntry(env.DB, { title: 'Old' });
    const a = await seedEntry(env.DB, { title: 'A' });
    const b = await seedEntry(env.DB, { title: 'B' });
    await seedCite(env.DB, old, p, '引用する', 0, 'keep me');
    const out = await tool<{ applied: { entry_id: number; state: string }[]; skipped: { entry_id: number; reason: string }[] }>('daicho_add_to_project', {
      items: [{ entry_id: a, project_id: p }, { entry_id: b, project_id: p }, { entry_id: old, project_id: p, state: '気になる' }],
    });
    expect(out.applied.map((x) => [x.entry_id, x.state])).toEqual([[a, '気になる'], [b, '気になる']]);
    expect(out.skipped[0]).toMatchObject({ entry_id: old });
    expect(out.skipped[0]?.reason).toContain('引用する');
    const rows = await env.DB.prepare('SELECT entry_id, state, position, memo FROM cites WHERE project_id = ? ORDER BY entry_id').bind(p).all();
    expect(rows.results).toEqual([
      { entry_id: old, state: '引用する', position: 0, memo: 'keep me' },
      { entry_id: a, state: '気になる', position: 0, memo: '' },
      { entry_id: b, state: '気になる', position: 1, memo: '' },
    ]);
  });

  it('skips archived and missing projects, and rejects bad states', async () => {
    const p = await seedProject(env.DB, 'Old project');
    await env.DB.prepare('UPDATE projects SET archived = 1 WHERE id = ?').bind(p).run();
    const a = await seedEntry(env.DB, { title: 'A' });
    const out = await tool<{ applied: unknown[]; skipped: { reason: string }[] }>('daicho_add_to_project', {
      items: [{ entry_id: a, project_id: p }, { entry_id: a, project_id: 9999 }],
    });
    expect(out.applied).toEqual([]);
    expect(out.skipped.map((s) => s.reason)).toEqual(['アーカイブ済みのプロジェクトです', 'プロジェクトがありません']);
    expect(await toolError('daicho_add_to_project', { items: [{ entry_id: a, project_id: p, state: 'done' }] })).toContain('state');
  });
});

describe('write tool inputs', () => {
  it('merges tags for a repeated entry and reports a repeated project pair', async () => {
    await seedTags('SRv6', 'IoT');
    const a = await seedEntry(env.DB, { title: 'A' });
    const p = await seedProject(env.DB, 'P');
    await tool('daicho_add_tags', { items: [{ entry_id: a, tags: ['SRv6'] }, { entry_id: a, tags: ['IoT', 'SRv6'] }] });
    expect(await entryTags(a)).toEqual(['SRv6', 'IoT']);
    const out = await tool<{ applied: unknown[]; skipped: { reason: string }[] }>('daicho_add_to_project', {
      items: [{ entry_id: a, project_id: p }, { entry_id: a, project_id: p, state: '引用する' }],
    });
    expect(out.applied).toHaveLength(1);
    expect(out.skipped[0]?.reason).toContain('重複');
  });

  it('returns tool errors for malformed items', async () => {
    expect(await toolError('daicho_add_tags', { items: [{ entry_id: 1, tags: ['  '] }] })).toContain('tags');
    expect(await toolError('daicho_add_tags', { items: [{ tags: ['x'] }] })).toContain('entry_id');
    expect(await toolError('daicho_add_to_project', { items: 'x' })).toContain('items');
  });
});

describe('daicho_update_project', () => {
  it('renames and rewrites the note, returning the previous values', async () => {
    const p = await seedProject(env.DB, 'Old');
    await env.DB.prepare("UPDATE projects SET note = 'old note' WHERE id = ?").bind(p).run();
    const e = await seedEntry(env.DB, { title: 'A' });
    await seedCite(env.DB, e, p, '引用する');
    const out = await tool<{ project: { name: string; note: string }; previous: { name: string; note: string }; changed: string[] }>(
      'daicho_update_project', { project_id: p, name: 'New', note: 'SRv6 の帯域推定' },
    );
    expect(out.project).toMatchObject({ name: 'New', note: 'SRv6 の帯域推定' });
    expect(out.previous).toEqual({ name: 'Old', note: 'old note' });
    expect(out.changed).toEqual(['name', 'note']);
    const cite = await env.DB.prepare('SELECT state FROM cites WHERE project_id = ? AND entry_id = ?').bind(p, e).first<{ state: string }>();
    expect(cite?.state).toBe('引用する');
  });

  it('changes only the given field and can clear the note', async () => {
    const p = await seedProject(env.DB, 'Keep');
    await env.DB.prepare("UPDATE projects SET note = 'x' WHERE id = ?").bind(p).run();
    const out = await tool<{ project: { name: string; note: string }; changed: string[] }>('daicho_update_project', { project_id: p, note: '' });
    expect(out.project).toMatchObject({ name: 'Keep', note: '' });
    expect(out.changed).toEqual(['note']);
  });

  it('returns tool errors for bad input, duplicates and missing projects', async () => {
    const p = await seedProject(env.DB, 'P');
    await seedProject(env.DB, 'Taken');
    expect(await toolError('daicho_update_project', { project_id: p })).toContain('name か note');
    expect(await toolError('daicho_update_project', { project_id: p, name: 'Taken' })).toContain('Taken');
    expect(await toolError('daicho_update_project', { project_id: p, name: 'a:b' })).toContain('コロン');
    expect(await toolError('daicho_update_project', { project_id: 9999, name: 'Z' })).toContain('ありません');
    expect(await toolError('daicho_update_project', { project_id: p, note: 'x'.repeat(4001) })).toContain('4000');
  });
});

describe('daicho_update_project safeguards', () => {
  it('refuses to overwrite a note that changed after it was read', async () => {
    const p = await seedProject(env.DB, 'P');
    await env.DB.prepare("UPDATE projects SET note = 'edited in the UI' WHERE id = ?").bind(p).run();
    expect(await toolError('daicho_update_project', { project_id: p, note: 'mine', expected_note: '' })).toContain('読み直して');
    const row = await env.DB.prepare('SELECT note FROM projects WHERE id = ?').bind(p).first<{ note: string }>();
    expect(row?.note).toBe('edited in the UI');
    const ok = await tool<{ project: { note: string } }>('daicho_update_project', { project_id: p, note: 'edited in the UI\nmore', expected_note: 'edited in the UI' });
    expect(ok.project.note).toBe('edited in the UI\nmore');
  });

  it('rejects an empty name and keeps the note text as given', async () => {
    const p = await seedProject(env.DB, 'P');
    expect(await toolError('daicho_update_project', { project_id: p, name: '  ', note: 'x' })).toContain('name は空');
    const out = await tool<{ project: { note: string } }>('daicho_update_project', { project_id: p, note: '  indented\n' });
    expect(out.project.note).toBe('  indented\n');
  });
});

describe('daicho_create_tags', () => {
  it('creates new tags at the end and reports existing ones untouched', async () => {
    await seedTags('A', 'B');
    const out = await tool<{ created: string[]; existing: string[]; tags: string[] }>('daicho_create_tags', { names: [' C ', 'A', 'C', 'D'] });
    expect(out.created).toEqual(['C', 'D']);
    expect(out.existing).toEqual(['A']);
    expect(out.tags).toEqual(['A', 'B', 'C', 'D']);
    const e = await seedEntry(env.DB, { title: 'X' });
    await tool('daicho_add_tags', { items: [{ entry_id: e, tags: ['D'] }] });
    expect(await entryTags(e)).toEqual(['D']);
  });

  it('rejects bad names without creating anything', async () => {
    await seedTags('A');
    expect(await toolError('daicho_create_tags', { names: ['ok', 'a,b'] })).toContain('カンマ');
    expect(await toolError('daicho_create_tags', { names: ['  '] })).toContain('タグ名');
    expect(await toolError('daicho_create_tags', { names: ['x'.repeat(51)] })).toContain('50');
    expect(await toolError('daicho_create_tags', { names: [] })).toContain('names');
    expect(await toolError('daicho_create_tags', { names: Array.from({ length: 11 }, (_, i) => `t${i}`) })).toContain('10');
    const r = await env.DB.prepare('SELECT name FROM tags').all<{ name: string }>();
    expect(r.results.map((x) => x.name)).toEqual(['A']);
  });
});
