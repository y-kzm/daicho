import { CITE_STATES, type CiteState } from '../../shared/types';
import { loadEntries } from '../db/app-data';
import { listProjects } from '../db/projects';
import { listTags } from '../db/tags';
import { type Args, itemArray, optEnum, reqId, ToolInputError } from './args';
import type { ToolDef } from './types';

/**
 * 書き込みのツール。どちらも「足すだけ」で、外す・消す・状態を変えることはしない。
 * 人が整えた分類を AI が黙って崩さないようにするため。外すのは Daicho の画面で行う。
 * 読んでから書くまでの間に画面で同じ文献が変わっても崩さないよう、SQL の文そのものを
 * 「無ければ足す」形にしている (既存の行の削除・置き換え・更新をしない)。
 */

/** タグを 1 つ末尾に足す。付いている・タグが消えた・文献が消えた場合は 0 行 */
const ADD_TAG_SQL =
  'INSERT OR IGNORE INTO entry_tags (entry_id, tag_id, position) ' +
  'SELECT ?, t.id, (SELECT COALESCE(MAX(position), -1) + 1 FROM entry_tags WHERE entry_id = ?) ' +
  'FROM tags t WHERE t.name = ? AND EXISTS (SELECT 1 FROM entries WHERE id = ?)';

/** プロジェクトの列の末尾に入れる。入っている・アーカイブ済み・消えた場合は 0 行 */
const ADD_CITE_SQL =
  'INSERT INTO cites (entry_id, project_id, state, position) ' +
  'SELECT ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM cites WHERE project_id = ? AND state = ?) ' +
  'WHERE EXISTS (SELECT 1 FROM projects WHERE id = ? AND archived = 0) AND EXISTS (SELECT 1 FROM entries WHERE id = ?) ' +
  'ON CONFLICT(entry_id, project_id) DO NOTHING';

const RACED = '直前に変更されたため足せませんでした';

function changed(r: D1Result | undefined): boolean {
  return (r?.meta?.changes ?? 0) > 0;
}

export const WRITE_ITEMS_MAX = 50;
export const DEFAULT_AI_STATE: CiteState = '気になる';

const ADDITIVE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

interface Skip { entry_id: number; project_id?: number; reason: string }

function tagList(item: Args, where: string): string[] {
  const v = item.tags;
  if (!Array.isArray(v) || !v.length || v.some((t) => typeof t !== 'string')) {
    throw new ToolInputError(`${where}.tags は 1 つ以上のタグ名の配列で指定してください。`);
  }
  const tags = Array.from(new Set((v as string[]).map((t) => t.trim()).filter(Boolean)));
  if (!tags.length) throw new ToolInputError(`${where}.tags に空でないタグ名を入れてください。`);
  return tags;
}

const addTags: ToolDef = {
  name: 'daicho_add_tags',
  title: 'タグを付ける',
  description:
    `文献にタグを足します。すでに付いているタグはそのまま残し、外すことはしません。使えるのは登録済みのタグだけで、知らないタグは付けずに unknown_tags で返します (このツールはタグを作りません。作るには daicho_create_tags)。1 回に ${WRITE_ITEMS_MAX} 件まで。`,
  inputSchema: {
    type: 'object',
    properties: {
      items: {
        type: 'array', minItems: 1, maxItems: WRITE_ITEMS_MAX,
        items: {
          type: 'object',
          properties: { entry_id: { type: 'integer' }, tags: { type: 'array', items: { type: 'string' }, minItems: 1 } },
          required: ['entry_id', 'tags'], additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  },
  annotations: ADDITIVE,
  async run(db, args) {
    const raw = itemArray(args, 'items', WRITE_ITEMS_MAX);
    // 同じ文献が複数回あれば、タグをまとめる
    const wanted = new Map<number, string[]>();
    raw.forEach((item, i) => {
      const id = reqId(item, 'entry_id', `items[${i}]`);
      wanted.set(id, [...(wanted.get(id) ?? []), ...tagList(item, `items[${i}]`)]);
    });
    const [known, entries] = await Promise.all([listTags(db), loadEntries(db, [...wanted.keys()])]);
    const knownSet = new Set(known);
    const byId = new Map(entries.map((e) => [e.id, e]));
    const unknown = new Set<string>();
    const skipped: Skip[] = [];
    const planned: { id: number; title: string; current: string[]; added: string[] }[] = [];
    const stmts: D1PreparedStatement[] = [];
    for (const [id, tags] of wanted) {
      const e = byId.get(id);
      if (!e) { skipped.push({ entry_id: id, reason: '文献がありません' }); continue; }
      tags.filter((t) => !knownSet.has(t)).forEach((t) => unknown.add(t));
      const added = Array.from(new Set(tags.filter((t) => knownSet.has(t) && !e.tags.includes(t))));
      if (!added.length) { skipped.push({ entry_id: id, reason: '足すタグがありません (付いている、または未登録)' }); continue; }
      added.forEach((t) => stmts.push(db.prepare(ADD_TAG_SQL).bind(id, id, t, id)));
      planned.push({ id, title: e.title, current: e.tags, added });
    }
    const results = stmts.length ? await db.batch(stmts) : [];
    const applied: { entry_id: number; title: string; added: string[]; tags: string[] }[] = [];
    let i = 0;
    for (const p of planned) {
      const done = p.added.filter(() => changed(results[i++]));
      if (done.length) applied.push({ entry_id: p.id, title: p.title, added: done, tags: [...p.current, ...done] });
      else skipped.push({ entry_id: p.id, reason: RACED });
    }
    return { applied, skipped, unknown_tags: [...unknown] };
  },
};

const addToProject: ToolDef = {
  name: 'daicho_add_to_project',
  title: 'プロジェクトに入れる',
  description:
    `文献をプロジェクトに入れます。state を省くと「${DEFAULT_AI_STATE}」の列に入ります。すでにそのプロジェクトに入っている文献は、状態もメモも変えずに skipped で返します。アーカイブ済みのプロジェクトには入れません。1 回に ${WRITE_ITEMS_MAX} 件まで。`,
  inputSchema: {
    type: 'object',
    properties: {
      items: {
        type: 'array', minItems: 1, maxItems: WRITE_ITEMS_MAX,
        items: {
          type: 'object',
          properties: {
            entry_id: { type: 'integer' }, project_id: { type: 'integer' },
            state: { type: 'string', enum: [...CITE_STATES], default: DEFAULT_AI_STATE },
          },
          required: ['entry_id', 'project_id'], additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  },
  annotations: ADDITIVE,
  async run(db, args) {
    const raw = itemArray(args, 'items', WRITE_ITEMS_MAX);
    const items = raw.map((item, i) => ({
      entryId: reqId(item, 'entry_id', `items[${i}]`),
      projectId: reqId(item, 'project_id', `items[${i}]`),
      state: optEnum(item, 'state', CITE_STATES) ?? DEFAULT_AI_STATE,
    }));
    const [projects, entries] = await Promise.all([listProjects(db), loadEntries(db, [...new Set(items.map((x) => x.entryId))])]);
    const projectById = new Map(projects.map((p) => [p.id, p]));
    const entryById = new Map(entries.map((e) => [e.id, e]));
    const seen = new Set<string>();
    const planned: { entry_id: number; title: string; project_id: number; project: string; state: CiteState }[] = [];
    const skipped: Skip[] = [];
    const stmts: D1PreparedStatement[] = [];
    for (const { entryId, projectId, state } of items) {
      const key = `${entryId}:${projectId}`;
      const skip = (reason: string) => skipped.push({ entry_id: entryId, project_id: projectId, reason });
      if (seen.has(key)) { skip('同じ文献とプロジェクトの組み合わせが重複しています'); continue; }
      seen.add(key);
      const p = projectById.get(projectId);
      const e = entryById.get(entryId);
      if (!p) { skip('プロジェクトがありません'); continue; }
      if (p.archived) { skip('アーカイブ済みのプロジェクトです'); continue; }
      if (!e) { skip('文献がありません'); continue; }
      const current = e.cites[String(projectId)];
      if (current) { skip(`すでに入っています (状態: ${current.state})`); continue; }
      stmts.push(db.prepare(ADD_CITE_SQL).bind(entryId, projectId, state, projectId, state, projectId, entryId));
      planned.push({ entry_id: entryId, title: e.title, project_id: projectId, project: p.name, state });
    }
    // 列の末尾の位置は文ごとに数え直すので、同じ列に複数入れても順に並ぶ
    const results = stmts.length ? await db.batch(stmts) : [];
    const applied = planned.filter((x, i) => {
      if (changed(results[i])) return true;
      skipped.push({ entry_id: x.entry_id, project_id: x.project_id, reason: RACED });
      return false;
    });
    return { applied, skipped };
  },
};

export const WRITE_TOOLS: ToolDef[] = [addTags, addToProject];
