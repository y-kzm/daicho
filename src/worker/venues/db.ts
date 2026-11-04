import {
  sameSeries, VENUES_MAX, type DeadlineInput, type DeadlineKind, type EditionInput, type Venue, type VenueDeadline, type VenueEdition,
  type EditionProgram, type JournalIssue, type ProgramPaper, type ProgramSource, type VenueImport, type VenueInput, type VenueKind, type VenueSource,
} from '../../shared/venues';
import { AppError, notFound } from '../errors';

interface VenueRow {
  id: number; kind: string; acronym: string; name: string; org: string; field: string; core: string; impact_factor: string;
  site_url: string; issn: string; review_time: string; submit_url: string; recent_issues?: string; issues_checked_at?: string; aliases?: string; include_entries?: string; exclude_entries?: string; note: string; source: string; source_key: string; archived: number;
}
interface EditionRow {
  id: number; venue_id: number; year: number; label: string; site_url: string; place: string; date_text: string;
  start_date: string; end_date: string; estimated: number; source: string; note: string;
  program_count?: number; program_source?: string; program_fetched_at?: string;
}
interface DeadlineRow {
  id: number; edition_id: number; kind: string; label: string; due_local: string; timezone: string; estimated: number; source: string;
}

const toDeadline = (r: DeadlineRow): VenueDeadline => ({
  id: r.id, kind: r.kind as DeadlineKind, label: r.label, dueLocal: r.due_local, timezone: r.timezone,
  estimated: r.estimated === 1, source: r.source as VenueSource,
});

const toEdition = (r: EditionRow, deadlines: VenueDeadline[]): VenueEdition => ({
  id: r.id, year: r.year, label: r.label, siteUrl: r.site_url, place: r.place, dateText: r.date_text,
  startDate: r.start_date, endDate: r.end_date, estimated: r.estimated === 1, source: r.source as VenueSource, note: r.note, deadlines,
  programCount: r.program_count ?? 0, programSource: (r.program_source ?? '') as ProgramSource | '', programFetchedAt: r.program_fetched_at ?? '',
});

/** JSON の配列の列を読む。壊れた値と、形の合わない要素は除く */
function jsonList<T>(v: string | undefined, ok: (x: unknown) => x is T): T[] {
  try {
    const a: unknown = JSON.parse(v || '[]');
    return Array.isArray(a) ? a.filter(ok) : [];
  } catch {
    return [];
  }
}

/** 台帳の論文を、この会議・論文誌のものとして手で足す・外す。auto は自動の照合に戻す */
export async function setEntryLink(db: D1Database, venueId: number, entryId: number, link: 'include' | 'exclude' | 'auto'): Promise<void> {
  const r = await db.prepare('SELECT include_entries, exclude_entries FROM venues WHERE id = ?').bind(venueId)
    .first<{ include_entries: string; exclude_entries: string }>();
  if (!r) throw notFound('会議・論文誌');
  const isId = (x: unknown): x is number => Number.isSafeInteger(x);
  const inc = jsonList(r.include_entries, isId).filter((x) => x !== entryId);
  const exc = jsonList(r.exclude_entries, isId).filter((x) => x !== entryId);
  if (link === 'include') inc.push(entryId);
  if (link === 'exclude') exc.push(entryId);
  await db.prepare('UPDATE venues SET include_entries = ?, exclude_entries = ? WHERE id = ?')
    .bind(JSON.stringify(inc.slice(-500)), JSON.stringify(exc.slice(-500)), venueId).run();
}

/** 保存した号の一覧を読む。壊れた値は空として読む */
function parseIssues(v: string | undefined): JournalIssue[] {
  try {
    const a: unknown = JSON.parse(v || '[]');
    // 手で書き換えられた場合にも画面が壊れないように、形の合うものだけを読む
    return Array.isArray(a) ? (a as JournalIssue[]).filter((i) => i && typeof i === 'object' && typeof i.date === 'string') : [];
  } catch {
    return [];
  }
}

export async function getProgram(db: D1Database, editionId: number): Promise<EditionProgram> {
  const e = await db.prepare('SELECT program_source, program_fetched_at FROM venue_editions WHERE id = ?').bind(editionId)
    .first<{ program_source: string; program_fetched_at: string }>();
  if (!e) throw notFound('開催');
  const rows = (await db.prepare('SELECT title, authors, doi, url FROM edition_papers WHERE edition_id = ? ORDER BY position, id').bind(editionId)
    .all<ProgramPaper>()).results;
  return { source: e.program_source as ProgramSource | '', fetchedAt: e.program_fetched_at, papers: rows };
}

/** 1 つの INSERT 文で入れる本数 (束縛する値は JSON 1 個なので、本数は値の数の上限に関係しない) */
const PROGRAM_CHUNK = 300;

/**
 * プログラムを置き換える。前の一覧の削除と新しい一覧の追加を 1 つの batch (= 1 つのトランザクション) で行う
 * (途中で失敗した場合に、前の一覧が消えて一部だけ残る状態にしない)
 */
export async function setProgram(db: D1Database, editionId: number, source: ProgramSource, papers: ProgramPaper[], today: string): Promise<void> {
  const e = await db.prepare('SELECT id FROM venue_editions WHERE id = ?').bind(editionId).first();
  if (!e) throw notFound('開催');
  const inserts: D1PreparedStatement[] = [];
  for (let i = 0; i < papers.length; i += PROGRAM_CHUNK) {
    inserts.push(db.prepare(
      'INSERT INTO edition_papers (edition_id, position, title, authors, doi, url) ' +
        "SELECT ?, ? + key, json_extract(value, '$.title'), json_extract(value, '$.authors'), json_extract(value, '$.doi'), json_extract(value, '$.url') FROM json_each(?)",
    ).bind(editionId, i, JSON.stringify(papers.slice(i, i + PROGRAM_CHUNK))));
  }
  await db.batch([
    db.prepare('DELETE FROM edition_papers WHERE edition_id = ?').bind(editionId),
    db.prepare('UPDATE venue_editions SET program_source = ?, program_fetched_at = ? WHERE id = ?').bind(source, today, editionId),
    ...inserts,
  ]);
}

export async function setIssues(db: D1Database, id: number, issues: JournalIssue[], today: string): Promise<void> {
  const r = await db
    .prepare("UPDATE venues SET recent_issues = ?, issues_checked_at = ? WHERE id = ? AND kind = 'journal'")
    .bind(JSON.stringify(issues), today, id)
    .run();
  if (r.meta.changes === 0) throw notFound('論文誌');
}

const toVenue = (r: VenueRow, editions: VenueEdition[]): Venue => ({
  id: r.id, kind: r.kind as VenueKind, acronym: r.acronym, name: r.name, org: r.org, field: r.field, core: r.core,
  impactFactor: r.impact_factor, siteUrl: r.site_url, issn: r.issn, reviewTime: r.review_time, submitUrl: r.submit_url,
  aliases: jsonList(r.aliases, (x): x is string => typeof x === 'string'),
  includeEntries: jsonList(r.include_entries, (x): x is number => Number.isSafeInteger(x)),
  excludeEntries: jsonList(r.exclude_entries, (x): x is number => Number.isSafeInteger(x)),
  issues: parseIssues(r.recent_issues), issuesCheckedAt: r.issues_checked_at ?? '', note: r.note, source: r.source as VenueSource, sourceKey: r.source_key,
  archived: r.archived === 1, editions,
});

function group<T, K>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const list = m.get(key(r));
    if (list) list.push(r);
    else m.set(key(r), [r]);
  }
  return m;
}

/** 会議を略称順、開催を新しい年から、締切を登録順で返す */
export async function loadVenues(db: D1Database): Promise<Venue[]> {
  const [v, e, d] = await db.batch([
    db.prepare('SELECT * FROM venues ORDER BY lower(CASE WHEN acronym != \'\' THEN acronym ELSE name END), id'),
    db.prepare('SELECT e.*, (SELECT COUNT(*) FROM edition_papers p WHERE p.edition_id = e.id) AS program_count FROM venue_editions e ORDER BY venue_id, year DESC, label, id'),
    db.prepare('SELECT * FROM venue_deadlines ORDER BY edition_id, position, id'),
  ]);
  const deadlines = group(d!.results as unknown as DeadlineRow[], (r) => r.edition_id);
  const editions = group(e!.results as unknown as EditionRow[], (r) => r.venue_id);
  return (v!.results as unknown as VenueRow[]).map((row) =>
    toVenue(row, (editions.get(row.id) ?? []).map((er) => toEdition(er, (deadlines.get(er.id) ?? []).map(toDeadline)))));
}

export async function getVenue(db: D1Database, id: number): Promise<Venue> {
  const v = (await loadVenues(db)).find((x) => x.id === id);
  if (!v) throw notFound('会議・論文誌');
  return v;
}

/** 開催と、それを持つ会議を返す */
export async function getEdition(db: D1Database, id: number): Promise<{ venue: Venue; edition: VenueEdition }> {
  for (const venue of await loadVenues(db)) {
    const edition = venue.editions.find((e) => e.id === id);
    if (edition) return { venue, edition };
  }
  throw notFound('開催');
}

const VENUE_COLS = 'kind, acronym, name, org, field, core, impact_factor, site_url, issn, review_time, submit_url, aliases, note, source, source_key';
const venueValues = (v: VenueInput): (string | number)[] =>
  [v.kind, v.acronym, v.name, v.org, v.field, v.core, v.impactFactor, v.siteUrl, v.issn, v.reviewTime, v.submitUrl, JSON.stringify(v.aliases), v.note, v.source, v.sourceKey];

export async function insertVenue(db: D1Database, v: VenueInput, now: string): Promise<number> {
  const n = await db.prepare('SELECT COUNT(*) AS n FROM venues').first<{ n: number }>();
  if ((n?.n ?? 0) >= VENUES_MAX) throw new AppError(`登録できる会議・論文誌は ${VENUES_MAX} 件までです。`);
  const r = await db
    .prepare(`INSERT INTO venues (${VENUE_COLS}, created_at) VALUES (${VENUE_COLS.split(', ').map(() => '?').join(', ')}, ?) RETURNING id`)
    .bind(...venueValues(v), now)
    .first<{ id: number }>();
  if (!r) throw new AppError('登録できませんでした。', 500);
  return r.id;
}

/** 取得元と識別子は変えない (公開データとの対応が切れたり、別の会議と重なったりするのを防ぐ) */
export async function updateVenue(db: D1Database, id: number, v: VenueInput): Promise<void> {
  const cols = VENUE_COLS.split(', ').filter((c) => c !== 'source' && c !== 'source_key');
  const sets = cols.map((c) => `${c} = ?`).join(', ');
  const r = await db.prepare(`UPDATE venues SET ${sets} WHERE id = ?`).bind(...venueValues(v).slice(0, cols.length), id).run();
  if (r.meta.changes === 0) throw notFound('会議・論文誌');
}

export async function setArchived(db: D1Database, id: number, archived: boolean): Promise<void> {
  const r = await db.prepare('UPDATE venues SET archived = ? WHERE id = ?').bind(archived ? 1 : 0, id).run();
  if (r.meta.changes === 0) throw notFound('会議・論文誌');
}

export async function deleteVenue(db: D1Database, id: number): Promise<void> {
  const r = await db.prepare('DELETE FROM venues WHERE id = ?').bind(id).run();
  if (r.meta.changes === 0) throw notFound('会議・論文誌');
}

const EDITION_COLS = 'year, label, site_url, place, date_text, start_date, end_date, estimated, source, note';
const editionValues = (e: EditionInput): (string | number)[] =>
  [e.year, e.label, e.siteUrl, e.place, e.dateText, e.startDate, e.endDate, e.estimated ? 1 : 0, e.source, e.note];

function deadlineStatements(db: D1Database, editionId: number | { sql: string }, list: DeadlineInput[]): D1PreparedStatement[] {
  const idSql = typeof editionId === 'number' ? '?' : editionId.sql;
  return list.map((d, i) => {
    const stmt = db.prepare(
      `INSERT INTO venue_deadlines (edition_id, kind, label, due_local, timezone, estimated, source, position) VALUES (${idSql}, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const rest = [d.kind, d.label, d.dueLocal, d.timezone, d.estimated ? 1 : 0, d.source, i];
    return typeof editionId === 'number' ? stmt.bind(editionId, ...rest) : stmt.bind(...rest);
  });
}

async function assertNoTwin(db: D1Database, venueId: number, e: EditionInput, exceptId: number | null): Promise<void> {
  const twin = await db
    .prepare('SELECT id FROM venue_editions WHERE venue_id = ? AND year = ? AND label = ? AND id != ?')
    .bind(venueId, e.year, e.label, exceptId ?? -1)
    .first();
  if (twin) throw new AppError(`${e.year} 年の開催は、既に登録されています。`, 409);
}

const NEW_EDITION = { sql: "(SELECT seq FROM sqlite_sequence WHERE name = 'venue_editions')" };

export async function insertEdition(db: D1Database, venueId: number, e: EditionInput): Promise<number> {
  const exists = await db.prepare('SELECT id FROM venues WHERE id = ?').bind(venueId).first();
  if (!exists) throw notFound('会議・論文誌');
  await assertNoTwin(db, venueId, e, null);
  await db.batch([
    db.prepare(`INSERT INTO venue_editions (venue_id, ${EDITION_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(venueId, ...editionValues(e)),
    ...deadlineStatements(db, NEW_EDITION, e.deadlines),
  ]);
  const r = await db
    .prepare('SELECT id FROM venue_editions WHERE venue_id = ? AND year = ? AND label = ?')
    .bind(venueId, e.year, e.label)
    .first<{ id: number }>();
  return r?.id ?? 0;
}

/** 開催を保存する。締切は渡された一覧で置き換える */
export async function updateEdition(db: D1Database, id: number, e: EditionInput): Promise<void> {
  const row = await db.prepare('SELECT venue_id FROM venue_editions WHERE id = ?').bind(id).first<{ venue_id: number }>();
  if (!row) throw notFound('開催');
  await assertNoTwin(db, row.venue_id, e, id);
  const sets = EDITION_COLS.split(', ').map((c) => `${c} = ?`).join(', ');
  await db.batch([
    db.prepare(`UPDATE venue_editions SET ${sets} WHERE id = ?`).bind(...editionValues(e), id),
    db.prepare('DELETE FROM venue_deadlines WHERE edition_id = ?').bind(id),
    ...deadlineStatements(db, id, e.deadlines),
  ]);
}

export async function deleteEdition(db: D1Database, id: number): Promise<void> {
  const r = await db.prepare('DELETE FROM venue_editions WHERE id = ?').bind(id).run();
  if (r.meta.changes === 0) throw notFound('開催');
}

/**
 * 取り込み先の会議を探す。WikiCFP は略称が識別子なので、略称が同じ別の会議 (ICCS など) と混ざらないように、
 * 名前が大きく違うものは別の会議として登録する (識別子に連番を付ける)。
 */
async function findImported(db: D1Database, v: VenueInput, into?: number | 'new'): Promise<{ found: { id: number } | null; venue: VenueInput }> {
  // 取り込み先を利用者が選んだ場合は、それに従う
  if (typeof into === 'number') {
    const target = await db.prepare('SELECT id FROM venues WHERE id = ? AND kind = ?').bind(into, v.kind).first<{ id: number }>();
    if (!target) throw notFound('取り込み先の会議・論文誌');
    return { found: target, venue: v };
  }
  if (v.source !== 'wikicfp') {
    const found = await db.prepare('SELECT id FROM venues WHERE source = ? AND source_key = ?').bind(v.source, v.sourceKey).first<{ id: number }>();
    if (found || v.kind !== 'journal' || !v.issn) return { found, venue: v };
    // 論文誌は ISSN が同じものを同じとみなす (OpenAlex や手入力で登録したものを 2 重にしない)
    const same = await db.prepare("SELECT id FROM venues WHERE kind = 'journal' AND issn = ? ORDER BY id").bind(v.issn).first<{ id: number }>();
    return { found: same, venue: v };
  }
  const rows = (await db
    .prepare("SELECT id, name, source_key FROM venues WHERE source = ? AND (source_key = ? OR source_key LIKE ? ESCAPE '!') ORDER BY id")
    .bind(v.source, v.sourceKey, `${v.sourceKey.replace(/[!%_]/g, '!$&')}#%`)
    .all<{ id: number; name: string; source_key: string }>()).results;
  const same = into === 'new' ? undefined : rows.find((r) => sameSeries(r.name, v.name, v.acronym));
  if (same) return { found: { id: same.id }, venue: v };
  if (!rows.length) return { found: null, venue: v };
  const used = new Set(rows.map((r) => r.source_key));
  let n = 2;
  while (used.has(`${v.sourceKey}#${n}`)) n++;
  return { found: null, venue: { ...v, sourceKey: `${v.sourceKey}#${n}` } };
}

export interface ImportSummary { venueId: number; created: boolean; added: number; updated: number; kept: number }

/**
 * 公開データを取り込む。取得元と識別子が同じ会議があれば、それを更新する。
 * 開催は、取得元が公開データのまま、または予想で作ったままのものだけを置き換える。
 * 保存し直した開催 (手で直したもの、AI の候補を反映したもの) は source = manual になり、そのまま残す。
 */
export async function importVenue(db: D1Database, data: VenueImport, now: string): Promise<ImportSummary> {
  const { found, venue } = await findImported(db, data.venue, data.into);
  const venueId = found ? found.id : await insertVenue(db, venue, now);
  const summary: ImportSummary = { venueId, created: !found, added: 0, updated: 0, kept: 0 };
  // 別の取得元の会議に取り込む場合 (WikiCFP の開催を ccfddl の会議に足すなど) は、名前と略称を変えない
  // 利用者が取り込み先を選んだ場合も、名前は変えない (同じ WikiCFP でも別の系列の会議かもしれないため)
  const sameSource = found && typeof data.into !== 'number'
    ? (await db.prepare('SELECT source FROM venues WHERE id = ?').bind(venueId).first<{ source: string }>())?.source === data.venue.source
    : false;
  if (found && sameSource) {
    // 名前・略称・順位などは公開データに合わせる。メモと、利用者が入れた分野・IF は残す
    await db
      .prepare(`UPDATE venues SET acronym = ?, name = ?, core = CASE WHEN ? != '' THEN ? ELSE core END,
        issn = CASE WHEN ? != '' THEN ? ELSE issn END WHERE id = ?`)
      .bind(data.venue.acronym, data.venue.name, data.venue.core, data.venue.core, data.venue.issn, data.venue.issn, venueId)
      .run();
  }
  const current = (await db.prepare('SELECT id, year, label, source FROM venue_editions WHERE venue_id = ?').bind(venueId).all<{
    id: number; year: number; label: string; source: string;
  }>()).results;
  const stmts: D1PreparedStatement[] = [];
  for (const e of data.editions) {
    const old = current.find((c) => c.year === e.year && c.label === e.label);
    if (!old) {
      stmts.push(
        db.prepare(`INSERT INTO venue_editions (venue_id, ${EDITION_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(venueId, ...editionValues(e)),
        ...deadlineStatements(db, NEW_EDITION, e.deadlines),
      );
      summary.added++;
    } else if (old.source === data.venue.source || old.source === 'estimate') {
      // 公開データのままの開催と、予想で作ったままの開催は、公開データの内容で置き換える
      const sets = EDITION_COLS.split(', ').filter((c) => c !== 'note').map((c) => `${c} = ?`).join(', ');
      const values = editionValues(e).slice(0, -1);
      stmts.push(
        db.prepare(`UPDATE venue_editions SET ${sets} WHERE id = ?`).bind(...values, old.id),
        db.prepare('DELETE FROM venue_deadlines WHERE edition_id = ?').bind(old.id),
        ...deadlineStatements(db, old.id, e.deadlines),
      );
      summary.updated++;
    } else {
      summary.kept++;
    }
  }
  if (stmts.length) await db.batch(stmts);
  return summary;
}

/* ---------- カレンダーのトークン ---------- */

const TOKEN_KEY = 'venues.calendarToken';

export async function getCalendarToken(db: D1Database): Promise<string | null> {
  const r = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(TOKEN_KEY).first<{ value: string }>();
  return r?.value || null;
}

export async function setCalendarToken(db: D1Database, token: string | null): Promise<void> {
  if (token === null) {
    await db.prepare('DELETE FROM settings WHERE key = ?').bind(TOKEN_KEY).run();
    return;
  }
  await db
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(TOKEN_KEY, token)
    .run();
}
