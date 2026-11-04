import {
  DEADLINE_KINDS, DEADLINES_MAX, EDITIONS_MAX, ALIASES_MAX, IMPORT_SOURCES, ISSUES_MAX, isDueLocal, PROGRAM_MAX, isIsoDate, tzOffsetMinutes, VENUE_KINDS, VENUE_SOURCES,
  type DeadlineInput, type JournalIssue, type ProgramPaper, type DeadlineKind, type EditionInput, type VenueImport, type VenueInput, type VenueKind, type VenueSource,
} from '../../shared/venues';
import { AppError } from '../errors';
import { str } from '../validate';

const TEXT_MAX = 300;
const NOTE_MAX = 4000;
const URL_MAX = 500;

const obj = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function text(v: unknown, max = TEXT_MAX): string {
  return str(v).slice(0, max);
}

/** 空か、http(s) の URL だけを受け付ける (画面でリンクにするため) */
export function webUrl(v: unknown, what: string): string {
  const s = str(v);
  if (!s) return '';
  if (s.length > URL_MAX || !/^https?:\/\/[^\s]+$/i.test(s)) throw new AppError(`${what}は http または https で始まる URL にしてください。`);
  return s;
}

function oneOf<T extends string>(list: readonly T[], v: unknown, fallback: T | null, what: string): T {
  const s = str(v);
  if (!s && fallback !== null) return fallback;
  if (!(list as readonly string[]).includes(s)) throw new AppError(`${what}が不正です。`);
  return s as T;
}

function optDate(v: unknown, what: string): string {
  const s = str(v);
  if (s && !isIsoDate(s)) throw new AppError(`${what}は YYYY-MM-DD の形で入力してください。`);
  return s;
}

function issn(v: unknown): string {
  const s = str(v).toUpperCase();
  if (s && !/^\d{4}-\d{3}[\dX]$/.test(s)) throw new AppError('ISSN は 1234-5678 の形で入力してください。');
  return s;
}

/** 別名の一覧。空と重複を除く (大文字と小文字は区別しない) */
function aliasList(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > ALIASES_MAX) throw new AppError(`別名は ${ALIASES_MAX} 個までです。`);
  const out: string[] = [];
  for (const x of v) {
    const s = text(x, 200).replace(/\s+/g, ' ');
    if (s.length >= 2 && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}

export function parseVenueInput(body: unknown): VenueInput {
  const b = obj(body);
  const name = text(b.name);
  const acronym = text(b.acronym, 60);
  if (!name && !acronym) throw new AppError('名前か略称を入力してください。');
  return {
    kind: oneOf<VenueKind>(VENUE_KINDS, b.kind, 'conference', '種類'),
    acronym,
    name: name || acronym,
    org: text(b.org, 60),
    field: text(b.field, 120),
    core: text(b.core, 20),
    impactFactor: text(b.impactFactor, 20),
    siteUrl: webUrl(b.siteUrl, 'サイトの URL'),
    issn: issn(b.issn),
    reviewTime: text(b.reviewTime, 60),
    submitUrl: webUrl(b.submitUrl, '投稿先の URL'),
    aliases: aliasList(b.aliases),
    note: text(b.note, NOTE_MAX),
    source: oneOf<VenueSource>(VENUE_SOURCES, b.source, 'manual', '取得元'),
    sourceKey: text(b.sourceKey, 120),
  };
}

export function parseDeadlineInput(v: unknown): DeadlineInput {
  const b = obj(v);
  const dueLocal = str(b.dueLocal).replace('T', ' ');
  if (!isDueLocal(dueLocal)) throw new AppError('締切は YYYY-MM-DD または YYYY-MM-DD HH:MM の形で入力してください。');
  const timezone = text(b.timezone, 12) || 'AoE';
  if (tzOffsetMinutes(timezone) === null) throw new AppError('タイムゾーンは AoE、UTC、UTC+9、JST のように入力してください。');
  return {
    kind: oneOf<DeadlineKind>(DEADLINE_KINDS, b.kind, null, '締切の種類'),
    label: text(b.label, 80),
    dueLocal,
    timezone,
    estimated: b.estimated === true,
    source: oneOf<VenueSource>(VENUE_SOURCES, b.source, 'manual', '取得元'),
  };
}

export function parseEditionInput(body: unknown): EditionInput {
  const b = obj(body);
  const year = typeof b.year === 'number' ? b.year : Number(str(b.year));
  if (!Number.isInteger(year) || year < 1950 || year > 2100) throw new AppError('年は 1950 から 2100 の間で入力してください。');
  const startDate = optDate(b.startDate, '開催日');
  const endDate = optDate(b.endDate, '終了日') || startDate;
  if (startDate && endDate < startDate) throw new AppError('終了日は開催日より後にしてください。');
  const list = b.deadlines === undefined || b.deadlines === null ? [] : b.deadlines;
  if (!Array.isArray(list)) throw new AppError('締切の指定が不正です。');
  if (list.length > DEADLINES_MAX) throw new AppError(`締切は 1 回の開催につき ${DEADLINES_MAX} 件までです。`);
  return {
    year,
    label: text(b.label, 120),
    siteUrl: webUrl(b.siteUrl, 'サイトの URL'),
    place: text(b.place, 120),
    dateText: text(b.dateText, 80),
    startDate,
    endDate,
    estimated: b.estimated === true,
    source: oneOf<VenueSource>(VENUE_SOURCES, b.source, 'manual', '取得元'),
    note: text(b.note, NOTE_MAX),
    deadlines: list.map(parseDeadlineInput),
  };
}

/** 画面が Crossref から取得した号の一覧を検証する */
export function parseIssues(body: unknown): JournalIssue[] {
  const list = obj(body).issues;
  if (!Array.isArray(list) || list.length > ISSUES_MAX) throw new AppError('号の一覧が不正です。');
  return list.map((v) => {
    const b = obj(v);
    const date = str(b.date);
    if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(date)) throw new AppError('号の日付が不正です。');
    const articles = typeof b.articles === 'number' ? b.articles : NaN;
    if (!Number.isInteger(articles) || articles < 0 || articles > 100000) throw new AppError('号の論文数が不正です。');
    return { volume: text(b.volume, 20), issue: text(b.issue, 20), date, articles };
  });
}

/** プログラムの一覧を検証する (画面が Crossref から取得したもの、Worker が読み取ったもの) */
export function parsePrograms(list: unknown): ProgramPaper[] {
  if (!Array.isArray(list) || list.length > PROGRAM_MAX) throw new AppError(`プログラムは ${PROGRAM_MAX} 本までです。`);
  const out: ProgramPaper[] = [];
  const seen = new Set<string>();
  for (const v of list) {
    const b = obj(v);
    const title = text(b.title, 500).replace(/\s+/g, ' ');
    if (!title) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const doi = text(b.doi, 200);
    out.push({
      title, authors: text(b.authors, 1000), doi: /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : '',
      url: (() => { try { return webUrl(b.url, 'URL'); } catch { return ''; } })(),
    });
  }
  return out;
}

export function parseVenueImport(body: unknown): VenueImport {
  const b = obj(body);
  const venue = parseVenueInput(b.venue);
  if (!(IMPORT_SOURCES as readonly string[]).includes(venue.source) || !venue.sourceKey) throw new AppError('取り込むデータの取得元が不正です。');
  // # から後ろは、略称が同じ別の会議を分けるために Daicho が付ける
  if (venue.sourceKey.includes('#')) throw new AppError('取り込むデータの識別子が不正です。');
  if (!Array.isArray(b.editions)) throw new AppError('取り込むデータが不正です。');
  if (b.editions.length > EDITIONS_MAX) throw new AppError(`一度に取り込める開催は ${EDITIONS_MAX} 件までです。`);
  // 取得元は、画面から送られた値を使わず、会議の取得元にそろえる (次の取り込みで更新できるように)
  const editions = b.editions.map(parseEditionInput).map((e) => ({
    ...e, source: venue.source, deadlines: e.deadlines.map((d) => ({ ...d, source: venue.source })),
  }));
  const seen = new Set<string>();
  for (const e of editions) {
    const key = `${e.year}\u0000${e.label}`;
    if (seen.has(key)) throw new AppError('取り込むデータに、同じ年の開催が重複しています。');
    seen.add(key);
  }
  const into = b.into === undefined || b.into === null ? undefined : b.into === 'new' ? 'new' as const
    : Number.isSafeInteger(b.into) && (b.into as number) > 0 ? (b.into as number) : null;
  if (into === null) throw new AppError('取り込み先が不正です。');
  return { venue, editions, ...(into !== undefined ? { into } : {}) };
}
