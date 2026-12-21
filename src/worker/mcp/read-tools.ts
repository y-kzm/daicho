import { ENTRY_KINDS, READ_STATES, type Entry, type Project } from '../../shared/types';
import { loadEntries } from '../db/app-data';
import { listProjects } from '../db/projects';
import { type Args, idArray, optBool, optEnum, optInt, optString, ToolInputError } from './args';
import type { ToolDef } from './types';

export const SEARCH_LIMIT_MAX = 100;
export const GET_ENTRIES_MAX = 20;
const SUMMARY_PREVIEW = 200;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function projectRefs(e: Entry, byId: Map<number, Project>) {
  return Object.entries(e.cites).map(([pid, c]) => ({ id: Number(pid), name: byId.get(Number(pid))?.name ?? '', state: c.state }));
}

function venueOf(e: Entry): string {
  return e.journal || e.conference;
}

/** 空白で区切った語がすべて、タイトル・要約・メモ・会議名・論文誌名・bibkey のどこかに含まれる */
function matchesText(e: Entry, query: string): boolean {
  const hay = [e.title, e.summary, e.note, e.journal, e.conference, e.bibkey].join('\n').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

const listTags: ToolDef = {
  name: 'daicho_list_tags',
  title: 'タグの一覧',
  description: 'Daicho に登録されているタグを表示順で返します。各タグが付いている文献の数も返します。タグを付ける前に、使えるタグをここで確かめてください。',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: READ_ONLY,
  async run(db) {
    const r = await db
      .prepare('SELECT t.name, COUNT(et.entry_id) AS count FROM tags t LEFT JOIN entry_tags et ON et.tag_id = t.id GROUP BY t.id ORDER BY t.sort_order, t.id')
      .all<{ name: string; count: number }>();
    return { tags: r.results.map((t) => ({ name: t.name, count: t.count })) };
  },
};

const listProjectsTool: ToolDef = {
  name: 'daicho_list_projects',
  title: 'プロジェクトの一覧',
  description: 'プロジェクトの id、名前、メモ (研究の内容や集めたい文献の説明)、文献の数、アーカイブ済みかどうかを返します。文献をプロジェクトに入れるかどうかは、メモを読んで判断してください。',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: READ_ONLY,
  async run(db) {
    const projects = await listProjects(db);
    return { projects: projects.map((p) => ({ id: p.id, name: p.name, note: p.note, count: p.count, archived: p.archived })) };
  },
};

const searchEntries: ToolDef = {
  name: 'daicho_search_entries',
  title: '文献の検索',
  description:
    '条件に合う文献を、追加の新しい順に短い形で返します (要約は先頭 200 字)。条件はすべて AND です。' +
    'untagged でタグの無い文献、not_in_project_id でそのプロジェクトに入っていない文献を探せます。全項目は daicho_get_entries で取ります。',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: '空白区切りの語。すべてがタイトル・要約・メモ・会議名・論文誌名・bibkey のどこかに含まれるもの' },
      tag: { type: 'string', description: 'このタグが付いている文献' },
      untagged: { type: 'boolean', description: 'true ならタグが 1 つも無い文献だけ' },
      project_id: { type: 'integer', description: 'このプロジェクトに入っている文献' },
      not_in_project_id: { type: 'integer', description: 'このプロジェクトに入っていない文献' },
      no_project: { type: 'boolean', description: 'true ならどのプロジェクトにも入っていない文献だけ' },
      kind: { type: 'string', enum: [...ENTRY_KINDS] },
      read: { type: 'string', enum: [...READ_STATES] },
      added_since: { type: 'string', description: 'この日付 (YYYY-MM-DD) 以降に追加した文献' },
      limit: { type: 'integer', minimum: 1, maximum: SEARCH_LIMIT_MAX, default: 50 },
      offset: { type: 'integer', minimum: 0, default: 0 },
    },
    additionalProperties: false,
  },
  annotations: READ_ONLY,
  async run(db, args: Args) {
    const query = optString(args, 'query');
    const tag = optString(args, 'tag');
    const untagged = optBool(args, 'untagged');
    const inProject = optInt(args, 'project_id', 1, Number.MAX_SAFE_INTEGER);
    const notInProject = optInt(args, 'not_in_project_id', 1, Number.MAX_SAFE_INTEGER);
    const noProject = optBool(args, 'no_project');
    const kind = optEnum(args, 'kind', ENTRY_KINDS);
    const read = optEnum(args, 'read', READ_STATES);
    const since = optString(args, 'added_since');
    if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new ToolInputError('added_since は YYYY-MM-DD で指定してください。');
    const limit = optInt(args, 'limit', 1, SEARCH_LIMIT_MAX) ?? 50;
    const offset = optInt(args, 'offset', 0, Number.MAX_SAFE_INTEGER) ?? 0;

    const [entries, projects] = await Promise.all([loadEntries(db), listProjects(db)]);
    const byId = new Map(projects.map((p) => [p.id, p]));
    const hits = entries
      .filter((e) => !query || matchesText(e, query))
      .filter((e) => !tag || e.tags.includes(tag))
      .filter((e) => !untagged || e.tags.length === 0)
      .filter((e) => inProject === undefined || String(inProject) in e.cites)
      .filter((e) => notInProject === undefined || !(String(notInProject) in e.cites))
      .filter((e) => !noProject || Object.keys(e.cites).length === 0)
      .filter((e) => !kind || e.kind === kind)
      .filter((e) => !read || e.read === read)
      .filter((e) => !since || e.added.slice(0, 10) >= since)
      .sort((a, b) => b.added.localeCompare(a.added) || b.id - a.id);
    const items = hits.slice(offset, offset + limit).map((e) => ({
      id: e.id, title: e.title, year: e.year, kind: e.kind, venue: venueOf(e), added: e.added, read: e.read,
      tags: e.tags, projects: projectRefs(e, byId),
      summary: e.summary.replace(/\s+/g, ' ').slice(0, SUMMARY_PREVIEW),
    }));
    return { total: hits.length, offset, count: items.length, items };
  },
};

const getEntries: ToolDef = {
  name: 'daicho_get_entries',
  title: '文献の詳細',
  description: `id を指定して文献の全項目 (要約、メモ、DOI、URL、bibkey、タグ、所属プロジェクトと状態・メモなど) を返します。1 回に ${GET_ENTRIES_MAX} 件まで。`,
  inputSchema: {
    type: 'object',
    properties: { ids: { type: 'array', items: { type: 'integer' }, minItems: 1, maxItems: GET_ENTRIES_MAX } },
    required: ['ids'],
    additionalProperties: false,
  },
  annotations: READ_ONLY,
  async run(db, args: Args) {
    const ids = idArray(args, 'ids', GET_ENTRIES_MAX);
    const [entries, projects] = await Promise.all([loadEntries(db, ids), listProjects(db)]);
    const byId = new Map(projects.map((p) => [p.id, p]));
    const found = new Set(entries.map((e) => e.id));
    return {
      entries: entries.map((e) => ({
        id: e.id, title: e.title, kind: e.kind, doc_status: e.docStatus, year: e.year, added: e.added,
        journal: e.journal, conference: e.conference, publisher: e.publisher, core: e.core, country: e.country,
        doi: e.doi, url: e.url, bibkey: e.bibkey, read: e.read, starred: e.starred, priority: e.priority,
        summary: e.summary, note: e.note, tags: e.tags,
        projects: Object.entries(e.cites).map(([pid, c]) => ({ id: Number(pid), name: byId.get(Number(pid))?.name ?? '', state: c.state, memo: c.memo })),
        open_access: e.oa.status ? { status: e.oa.status, url: e.oa.url } : null,
        attachments: e.attachments.map((a) => a.name),
      })),
      not_found: ids.filter((id) => !found.has(id)),
    };
  },
};

export const READ_TOOLS: ToolDef[] = [listTags, listProjectsTool, searchEntries, getEntries];
