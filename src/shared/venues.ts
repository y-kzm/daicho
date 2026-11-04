/** 会議・論文誌の管理で、サーバーと画面が共有する型と計算 */

export const VENUE_KINDS = ['conference', 'journal'] as const;
export type VenueKind = (typeof VENUE_KINDS)[number];
export const VENUE_KIND_LABELS: Record<VenueKind, string> = { conference: '国際会議', journal: '論文誌' };

export const DEADLINE_KINDS = ['abstract', 'paper', 'notification', 'camera', 'other'] as const;
export type DeadlineKind = (typeof DEADLINE_KINDS)[number];
export const DEADLINE_LABELS: Record<DeadlineKind, string> = {
  abstract: 'アブストラクト締切', paper: '論文締切', notification: '採否通知', camera: 'カメラレディ', other: 'その他',
};

/**
 * 取得元。manual = 手で入力・修正した、ccfddl / wikicfp = 会議の公開データ、openalex = 論文誌の公開データ、
 * ai = AI の候補を反映した、estimate = 前の年から予想で作ったまま (公開データに実際の日付が出たら置き換える)
 */
export const VENUE_SOURCES = ['manual', 'ccfddl', 'wikicfp', 'openalex', 'crossref', 'catalog', 'ai', 'estimate'] as const;
/** 取り込みに使える取得元 */
export const IMPORT_SOURCES = ['ccfddl', 'wikicfp', 'openalex', 'crossref', 'catalog'] as const;
export type VenueSource = (typeof VENUE_SOURCES)[number];

export const VENUES_MAX = 200;
export const EDITIONS_MAX = 40;
export const DEADLINES_MAX = 20;

export interface VenueDeadline {
  id: number;
  kind: DeadlineKind;
  /** 複数回ある場合の名前 (例: Cycle 1) */
  label: string;
  /** `YYYY-MM-DD` または `YYYY-MM-DD HH:MM`。timezone での日時 */
  dueLocal: string;
  timezone: string;
  /** 前年からの予想 (未確認) */
  estimated: boolean;
  source: VenueSource;
}

export interface VenueEdition {
  id: number;
  year: number;
  label: string;
  siteUrl: string;
  place: string;
  dateText: string;
  startDate: string;
  endDate: string;
  estimated: boolean;
  source: VenueSource;
  note: string;
  deadlines: VenueDeadline[];
  /** 保存しているプログラムの本数 (本体は別に読む) */
  programCount: number;
  programSource: ProgramSource | '';
  programFetchedAt: string;
}

export interface Venue {
  id: number;
  kind: VenueKind;
  acronym: string;
  name: string;
  org: string;
  field: string;
  core: string;
  impactFactor: string;
  siteUrl: string;
  /** 以下の 3 つは論文誌で使う */
  issn: string;
  /** 査読期間の目安 (例: 3 か月) */
  reviewTime: string;
  /** 投稿先の URL */
  submitUrl: string;
  /** 論文に書かれる別の名前。照合で、略称と正式名に加えて使う */
  aliases: string[];
  /** 台帳の論文のうち、手で足した・外したものの id */
  includeEntries: number[];
  excludeEntries: number[];
  /** 論文誌の最近の号 (新しい順)。国際会議では空 */
  issues: JournalIssue[];
  /** 号を確認した日 (YYYY-MM-DD)。未確認は空 */
  issuesCheckedAt: string;
  note: string;
  source: VenueSource;
  sourceKey: string;
  archived: boolean;
  editions: VenueEdition[];
}

export interface VenueData {
  venues: Venue[];
  /** カレンダーの購読 URL に使うトークン。未発行なら null */
  calendarToken: string | null;
}

export type DeadlineInput = Omit<VenueDeadline, 'id'>;
export type EditionInput = Omit<VenueEdition, 'id' | 'deadlines' | 'programCount' | 'programSource' | 'programFetchedAt'> & { deadlines: DeadlineInput[] };
export type VenueInput = Omit<Venue, 'id' | 'editions' | 'archived' | 'issues' | 'issuesCheckedAt' | 'includeEntries' | 'excludeEntries'>;
export const ALIASES_MAX = 20;
/** 公開データからの取り込み (1 会議ぶん) */
/**
 * 公開データからの取り込み (1 会議ぶん)。
 * into: 取り込み先を利用者が選んだ場合だけ付く。会議の id ならその会議に、'new' なら別の会議として取り込む
 */
export interface VenueImport { venue: VenueInput; editions: EditionInput[]; into?: number | 'new' }

/** AI がページから読み取った候補。保存はせず、利用者が選んで反映する */
export interface ExtractedEdition {
  place: string;
  dateText: string;
  startDate: string;
  endDate: string;
  deadlines: DeadlineInput[];
  /** 候補の根拠になったページ */
  pageUrl: string;
  provider: string;
}

/** WikiCFP の検索結果の 1 件 */
export interface WikicfpHit {
  eventId: number;
  /** 例: IEEE CCNC 2026 */
  title: string;
  name: string;
  when: string;
  where: string;
  deadline: string;
}

export interface SiteSearchResult {
  /** 見つかったサイト。見つからなければ空 */
  siteUrl: string;
  tried: string[];
}

/** 会議の名前によく出る語。同じ会議かどうかの判断には使わない */
const GENERIC = new Set([
  'the', 'of', 'on', 'and', 'for', 'in', 'international', 'conference', 'symposium', 'workshop', 'annual', 'ieee', 'acm', 'ifip', 'usenix',
  'joint', 'proceedings', 'meeting', 'congress', 'th', 'st', 'nd', 'rd',
]);

const wordsOf = (s: string): string[] => s.toLowerCase().replace(/[^a-z]+/g, ' ').split(' ').filter((w) => w.length >= 2);

const keyWords = (name: string, skip: ReadonlySet<string>): Set<string> => new Set(wordsOf(name).filter((w) => !GENERIC.has(w) && !skip.has(w)));

/**
 * 2 つの名前が、同じ会議のものらしいか。略称が同じでも別の会議がある (ICCS など) ので、名前の語の重なりで確かめる。
 * どちらかに特徴のある語が無い場合 (名前が略称だけの「NDSS Symposium」など) は、判断できないので同じものとして扱う。
 */
export function sameSeries(a: string, b: string, acronym = ''): boolean {
  const skip = new Set(wordsOf(acronym));
  const [x, y] = [keyWords(a, skip), keyWords(b, skip)];
  if (!x.size || !y.size) return true;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size) >= 0.5;
}

/** プログラムの取得元 */
export const PROGRAM_SOURCES = ['crossref', 'usenix', 'ai'] as const;
export type ProgramSource = (typeof PROGRAM_SOURCES)[number];
export const PROGRAM_LABELS: Record<ProgramSource, string> = { crossref: 'Crossref の論文集', usenix: 'USENIX のサイト', ai: '会議のサイト (AI で読み取り)' };
export const PROGRAM_MAX = 1500;

/** プログラムの 1 本 (会議の発表、論文誌の号の論文) */
export interface ProgramPaper {
  title: string;
  /** 著者 (「, 」区切り) */
  authors: string;
  doi: string;
  url: string;
  /** 出た月 (YYYY-MM)。論文誌の論文に付く (会議のプログラムでは無い) */
  date?: string;
  /** 巻と号 (例: Vol. 34 No. 2)。早期公開の論文は空 */
  where?: string;
}

export interface EditionProgram {
  source: ProgramSource | '';
  fetchedAt: string;
  papers: ProgramPaper[];
}

/** 論文誌の 1 号 */
export interface JournalIssue {
  volume: string;
  issue: string;
  /** 出た月 (YYYY-MM)。月が無い場合は YYYY */
  date: string;
  /** その号の論文の数 (取得した範囲の中で) */
  articles: number;
}

export const ISSUES_MAX = 12;
/** 最新号からこの月数より空いていたら、出版が止まっているとみなす */
export const STALLED_MONTHS = 12;

/** 最新号が出てからの月数。号が無い場合は null */
export function monthsSinceLatest(issues: readonly JournalIssue[], now: Date): number | null {
  const d = issues[0]?.date;
  if (!d || !/^\d{4}(-\d{2})?$/.test(d)) return null;
  const [y, m] = [Number(d.slice(0, 4)), d.length > 4 ? Number(d.slice(5, 7)) : 12];
  return (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
}

/* ---------- 時刻 ---------- */

const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * timezone の UTC からのずれ (分)。AoE (Anywhere on Earth) は UTC-12。
 * 読めない表記は null (呼び出し側は AoE として扱い、画面で確認を促す)。
 */
export function tzOffsetMinutes(tz: string): number | null {
  const s = tz.trim().toUpperCase();
  if (s === 'AOE') return -720;
  if (s === 'UTC' || s === 'GMT' || s === 'Z') return 0;
  if (s === 'JST') return 540;
  const m = s.match(/^(?:UTC|GMT)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[2]);
  const min = Number(m[3] ?? 0);
  if (h > 14 || min > 59) return null;
  return (m[1] === '-' ? -1 : 1) * (h * 60 + min);
}

const DUE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

export function isDueLocal(s: string): boolean {
  const m = s.match(DUE);
  if (!m) return false;
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0'].map(Number) as [number, number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || se > 59) return false;
  // 2 月 30 日などを除く
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** 時刻が書かれていれば true (日付だけなら、その日の終わりを締切とみなす) */
export function hasTime(dueLocal: string): boolean {
  return /\d{2}:\d{2}/.test(dueLocal);
}

/** 締切の瞬間 (UTC)。日付だけの場合は、その timezone での 23:59:59 */
export function dueInstant(dueLocal: string, timezone: string): Date | null {
  const m = dueLocal.match(DUE);
  if (!m || !isDueLocal(dueLocal)) return null;
  const timed = m[4] !== undefined;
  const offset = tzOffsetMinutes(timezone) ?? -720;
  const utc = Date.UTC(
    Number(m[1]), Number(m[2]) - 1, Number(m[3]),
    timed ? Number(m[4]) : 23, timed ? Number(m[5]) : 59, timed ? Number(m[6] ?? 0) : 59,
  );
  return new Date(utc - offset * 60000);
}

/** `YYYY-MM-DD` として正しい日付か */
export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && isDueLocal(s);
}

/** 日付 (と時刻) を years 年ずらす。2 月 29 日は 2 月 28 日にする */
export function shiftYears(local: string, years: number): string {
  const m = local.match(DUE);
  if (!m) return local;
  const y = Number(m[1]) + years;
  let d = Number(m[3]);
  const mo = Number(m[2]);
  if (mo === 2 && d === 29 && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1) d = 28;
  const rest = local.slice(10);
  return `${y}-${pad(mo)}-${pad(d)}${rest}`;
}

/* ---------- 開催日の表記 ---------- */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const monthOf = (s: string): number | undefined => MONTHS[s.toLowerCase().replace(/\.$/, '').slice(0, s.toLowerCase().startsWith('sept') ? 4 : 3)];
const iso = (y: number, m: number, d: number): string => `${y}-${pad(m)}-${pad(d)}`;

/**
 * 「Oct 12-16, 2026」「November 2-4, 2021」「June 30 - July 2, 2025」「May 5, 2025」などを読む。
 * 読めない表記は null (表記そのものは dateText として残す)。
 */
export function parseDateRange(text: string, fallbackYear?: number): { start: string; end: string } | null {
  const s = text.replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const written = s.match(/\b(19|20)\d{2}\b/)?.[0];
  const year = Number(written ?? fallbackYear ?? NaN);
  if (!Number.isInteger(year)) return null;
  const body = s.replace(/,?\s*\b(19|20)\d{2}\b/, '').trim();
  // 月 日 - 月 日
  let m = body.match(/^([A-Za-z]+)\.? (\d{1,2})(?:st|nd|rd|th)? ?- ?([A-Za-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?$/);
  if (m) {
    const [m1, m2] = [monthOf(m[1]!), monthOf(m[3]!)];
    if (!m1 || !m2) return null;
    // 年をまたぐ開催 (12 月 - 1 月)。書かれている年は終わりの日のもの。年が書かれていない場合は、開催の年を始まりの年とする
    const crosses = m2 < m1;
    const start = iso(crosses && written ? year - 1 : year, m1, Number(m[2]));
    const end = iso(crosses && !written ? year + 1 : year, m2, Number(m[4]));
    return isIsoDate(start) && isIsoDate(end) ? { start, end } : null;
  }
  // 月 日 - 日
  m = body.match(/^([A-Za-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?: ?- ?(\d{1,2})(?:st|nd|rd|th)?)?$/);
  if (m) {
    const mo = monthOf(m[1]!);
    if (!mo) return null;
    const start = iso(year, mo, Number(m[2]));
    const end = iso(year, mo, Number(m[3] ?? m[2]));
    return isIsoDate(start) && isIsoDate(end) && end >= start ? { start, end } : null;
  }
  // 日 - 日 月
  m = body.match(/^(\d{1,2})(?: ?- ?(\d{1,2}))? ([A-Za-z]+)\.?$/);
  if (m) {
    const mo = monthOf(m[3]!);
    if (!mo) return null;
    const start = iso(year, mo, Number(m[1]));
    const end = iso(year, mo, Number(m[2] ?? m[1]));
    return isIsoDate(start) && isIsoDate(end) && end >= start ? { start, end } : null;
  }
  return null;
}

/* ---------- 年ごとのサイト ---------- */

/**
 * 前年のサイトの URL から、次の年のサイトの候補を作る。
 * 4 桁の年 (2026 → 2027) と、名前に続く 2 桁の年 (imc26 → imc27、sp-26 → sp-27) を置き換える。
 * 候補が実在するかは、呼び出し側が取得して確かめる。
 */
export function nextYearUrls(url: string, fromYear: number, toYear: number): string[] {
  if (!/^https?:\/\//i.test(url)) return [];
  const out = new Set<string>();
  const full = String(fromYear);
  const short = full.slice(2);
  const toFull = String(toYear);
  const toShort = toFull.slice(2);
  if (url.includes(full)) out.add(url.split(full).join(toFull));
  // 2 桁の年は、英字や区切りの直後にあり、直後に数字が続かないものだけ (ポート番号や別の数字を避ける)
  const two = new RegExp(`(?<=[A-Za-z/_\\-.])${short}(?![0-9])`, 'g');
  const origin = url.match(/^https?:\/\/[^/]+/i)?.[0] ?? '';
  const replaced = origin + url.slice(origin.length).replace(two, toShort);
  const host = origin.replace(two, toShort) + url.slice(origin.length);
  if (!url.includes(full)) {
    if (replaced !== url) out.add(replaced);
    if (host !== url) out.add(host);
    const both = origin.replace(two, toShort) + url.slice(origin.length).replace(two, toShort);
    if (both !== url) out.add(both);
  }
  out.delete(url);
  return [...out];
}

/** 前年の開催から、次の年の開催を「予想」として作る */
export function estimateNext(prev: VenueEdition, toYear: number): EditionInput {
  const by = toYear - prev.year;
  const shift = (s: string): string => (s ? shiftYears(s, by) : '');
  return {
    year: toYear, label: prev.label, siteUrl: '', place: '', dateText: '',
    startDate: shift(prev.startDate), endDate: shift(prev.endDate),
    estimated: true, source: 'estimate', note: '',
    deadlines: prev.deadlines.map((d) => ({
      kind: d.kind, label: d.label, dueLocal: shiftYears(d.dueLocal, by), timezone: d.timezone, estimated: true, source: 'estimate',
    })),
  };
}

/* ---------- 一覧用 ---------- */

export interface UpcomingDeadline {
  venue: Venue;
  edition: VenueEdition;
  deadline: VenueDeadline;
  at: Date;
}

/** これから来る締切を、近い順に並べる (アーカイブした会議は除く) */
export function upcomingDeadlines(venues: readonly Venue[], now: Date): UpcomingDeadline[] {
  const out: UpcomingDeadline[] = [];
  for (const venue of venues) {
    if (venue.archived) continue;
    for (const edition of venue.editions) {
      for (const deadline of edition.deadlines) {
        const at = dueInstant(deadline.dueLocal, deadline.timezone);
        if (at && at.getTime() >= now.getTime()) out.push({ venue, edition, deadline, at });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.venue.id - b.venue.id || a.deadline.id - b.deadline.id);
}

/**
 * 締切の日までの日数。見ている人の時刻での日付の差 (今日が締切なら 0、明日なら 1、過ぎた日は負の数)。
 * 時間を切り上げて数えると、11/4 の昼に 11/10 の夜の締切が「あと 7 日」になり、日付の差より 1 日多く見えるため
 */
export function daysUntil(at: Date, now: Date): number {
  const day = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  // 夏時間の切り替えで 1 日が 23 時間や 25 時間になっても、日数がずれないように丸める。`|| 0` は -0 を 0 にするため
  return Math.round((day(at) - day(now)) / 86400000) || 0;
}

/** 表示名。略称があれば略称、無ければ正式名 */
export function venueTitle(v: Pick<Venue, 'acronym' | 'name'>): string {
  return v.acronym.trim() || v.name.trim();
}

export function editionTitle(v: Pick<Venue, 'acronym' | 'name'>, e: Pick<VenueEdition, 'year' | 'label'>): string {
  return [venueTitle(v), String(e.year), e.label.trim()].filter(Boolean).join(' ');
}
