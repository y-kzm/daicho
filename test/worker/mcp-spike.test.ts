import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/worker/index';
import { call } from './request';

interface Rpc { result?: Record<string, unknown>; error?: { code: number } }

describe('POST /mcp (spike)', () => {
  it('answers initialize, tools/list and tools/call', async () => {
    const init = await call<Rpc>('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    expect(init.status).toBe(200);
    expect(init.json.result?.protocolVersion).toBe('2025-06-18');
    const list = await call<Rpc>('POST', '/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect((list.json.result?.tools as { name: string }[]).map((t) => t.name)).toEqual(['daicho_list_tags']);
    await env.DB.prepare("INSERT INTO tags (name, sort_order) VALUES ('spike-tag', 1)").run();
    const out = await call<Rpc>('POST', '/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'daicho_list_tags', arguments: {} } });
    expect((out.json.result?.structuredContent as { tags: string[] }).tags).toContain('spike-tag');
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
  });
});
