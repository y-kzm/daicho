import { ISSUES_MAX, type JournalIssue, type ProgramPaper, type VenueImport } from '../../shared/venues';

/**
 * 論文誌の公開データ Crossref。名前・出版社・ISSN と、号ごとの論文を得る。
 * ブラウザから直接取得する (Crossref はブラウザからの取得を許可している。Cloudflare の共有の IP から多く問い合わせないように)
 */
export const CROSSREF_HOME = 'https://www.crossref.org/';
const API = 'https://api.crossref.org';

export const PUBLISHERS = ['IEEE', 'ACM', 'Elsevier', 'Springer', 'Wiley', 'MDPI', 'IEICE', 'IPSJ'] as const;
export type Publisher = (typeof PUBLISHERS)[number];

const RULES: [RegExp, Publisher][] = [
  // IEICE の英文誌は、出版社が IEEE と登録されていることがあるので、名前を先に見る
  [/\bIEICE\b|Institute of Electronics, Information and Communication/i, 'IEICE'],
  [/\bIPSJ\b|Information Processing Society of Japan/i, 'IPSJ'],
  [/\bIEEE\b|Institute of Electrical and Electronics Engineers/i, 'IEEE'],
  [/\bACM\b|Association for Computing Machinery/i, 'ACM'],
  [/Elsevier/i, 'Elsevier'],
  [/Springer|BioMed Central|Nature/i, 'Springer'],
  [/Wiley/i, 'Wiley'],
  [/\bMDPI\b/i, 'MDPI'],
];

/** 名前と出版社の名前から、絞り込みに使う出版社を決める (どれにも当たらなければ null) */
export function publisherOf(title: string, publisher: string): Publisher | null {
  for (const [re, p] of RULES) if (re.test(title)) return p;
  for (const [re, p] of RULES) if (re.test(publisher)) return p;
  return null;
}

export interface JournalHit {
  key: string;
  name: string;
  publisher: string;
  /** 絞り込み用の短い名前 */
  group: Publisher | null;
  issn: string;
  /** Crossref にある論文の数 */
  dois: number;
  siteUrl: string;
  /** 日本の和文誌 (Daicho に内蔵した一覧) */
  builtin: boolean;
  data: VenueImport;
}

const s = (v: unknown, max = 300): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ISSN = /^\d{4}-\d{3}[\dX]$/;

export function isIssn(q: string): boolean {
  return ISSN.test(q.trim().toUpperCase());
}

interface CrossrefJournal { title?: unknown; publisher?: unknown; ISSN?: unknown; counts?: { 'total-dois'?: unknown } }

export function fromCrossref(j: CrossrefJournal): JournalHit | null {
  const name = s(j.title);
  const issns = Array.isArray(j.ISSN) ? j.ISSN.map((x) => s(x, 9).toUpperCase()).filter((x) => ISSN.test(x)) : [];
  if (!name || !issns.length) return null;
  const publisher = s(j.publisher, 120);
  const group = publisherOf(name, publisher);
  const issn = issns[0]!;
  return {
    key: 'crossref:' + issn, name, publisher, group, issn, dois: typeof j.counts?.['total-dois'] === 'number' ? j.counts['total-dois'] : 0,
    siteUrl: '', builtin: false,
    data: {
      venue: {
        kind: 'journal', acronym: '', name, org: group ?? publisher.slice(0, 60), field: '', core: '', impactFactor: '', siteUrl: '',
        issn, reviewTime: '', submitUrl: '', aliases: [], note: '', source: 'crossref', sourceKey: issn,
      },
      editions: [],
    },
  };
}

export function toHits(body: unknown): JournalHit[] {
  const m = body && typeof body === 'object' ? (body as { message?: { items?: unknown } & CrossrefJournal }).message : null;
  // ISSN で引いた場合は 1 件、名前で探した場合は items に並ぶ
  const items = Array.isArray(m?.items) ? m!.items : m && m.title ? [m] : [];
  const out: JournalHit[] = [];
  for (const it of items) {
    const h = it && typeof it === 'object' ? fromCrossref(it as CrossrefJournal) : null;
    if (h && !out.some((o) => o.issn === h.issn)) out.push(h);
  }
  return out;
}

async function get(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (res.status === 404) return null;
  if (res.status === 429) throw new Error('Crossref への問い合わせが多すぎます。少し待ってからやり直してください。');
  if (!res.ok) throw new Error(`Crossref から取得できませんでした (${res.status})。`);
  return res.json();
}

export async function searchCrossref(query: string): Promise<JournalHit[]> {
  const q = query.replace(/\s+/g, ' ').trim();
  if (q.length < 2) return [];
  if (isIssn(q)) return toHits(await get(`${API}/journals/${encodeURIComponent(q.toUpperCase())}`));
  return toHits(await get(`${API}/journals?query=${encodeURIComponent(q)}&rows=30`));
}

interface Work { volume?: unknown; issue?: unknown; published?: { 'date-parts'?: unknown } }

/** 論文の一覧から、号ごとにまとめる (新しい順、巻か号が無いもの (早期公開など) は除く) */
export function toIssues(works: readonly Work[], max = ISSUES_MAX): JournalIssue[] {
  const by = new Map<string, JournalIssue>();
  for (const w of works) {
    const volume = s(w.volume, 20);
    const issue = s(w.issue, 20);
    const parts = Array.isArray(w.published?.['date-parts']) ? (w.published!['date-parts'] as unknown[])[0] : null;
    const [y, m] = Array.isArray(parts) ? parts.map(Number) : [];
    if (!volume || !y || !Number.isInteger(y)) continue;
    const date = m && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}` : String(y);
    const key = `${volume}\u0000${issue}`;
    const cur = by.get(key);
    if (cur) {
      cur.articles++;
      if (date > cur.date) cur.date = date;
    } else {
      by.set(key, { volume, issue, date, articles: 1 });
    }
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date) || b.volume.localeCompare(a.volume, 'en', { numeric: true })
    || b.issue.localeCompare(a.issue, 'en', { numeric: true })).slice(0, max);
}

/** 論文誌の最近の号を取得する */
export async function fetchIssues(issn: string, rows = 200): Promise<JournalIssue[]> {
  const body = await get(`${API}/journals/${encodeURIComponent(issn)}/works?filter=type:journal-article&sort=published&order=desc&rows=${rows}&select=volume,issue,published`);
  const items = body && typeof body === 'object' ? (body as { message?: { items?: unknown } }).message?.items : null;
  return toIssues(Array.isArray(items) ? (items as Work[]) : []);
}

/** 最新号の月だけを調べる (検索の候補に出すため。軽い問い合わせ) */
export async function latestMonth(issn: string): Promise<string> {
  // 早期公開 (巻の無い論文) が多い論文誌でも号が見つかるように、少し多めに読む
  return (await fetchIssues(issn, 50))[0]?.date ?? '';
}

/* ---------- 論文集と号の論文 ---------- */

interface Paper {
  title?: unknown; DOI?: unknown; URL?: unknown; author?: unknown; volume?: unknown; issue?: unknown; 'container-title'?: unknown;
  published?: { 'date-parts'?: unknown };
}

const ENTITY: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', uuml: 'ü', ouml: 'ö', auml: 'ä', Uuml: 'Ü', Ouml: 'Ö', Auml: 'Ä', szlig: 'ß',
  eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', ccedil: 'ç', ndash: '–', mdash: '—',
};

/** 文字の参照 (&uuml; &#252; など) を文字に戻す。二重にかかったもの (&amp;uuml;) も戻す */
export function decodeEntities(t: string): string {
  let s = t;
  for (let i = 0; i < 2 && /&[#a-z0-9]{2,8};/i.test(s); i++) {
    s = s.replace(/&(#x?[0-9a-f]{1,6}|[a-z]{2,8});/gi, (all, k: string) => {
      if (k[0] !== '#') return ENTITY[k] ?? all;
      const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : all;
    });
  }
  return s;
}

/** 題名に混ざるタグ (<i> など)、文字の参照、余分な空白を除く */
export const plainTitle = (t: string): string => decodeEntities(t.replace(/<[^>]{0,100}>/g, '')).replace(/\s+/g, ' ').trim();

export function toPapers(items: readonly Paper[]): ProgramPaper[] {
  const out: ProgramPaper[] = [];
  for (const it of items) {
    const title = plainTitle(s(Array.isArray(it.title) ? it.title[0] : it.title, 600));
    if (!title) continue;
    const authors = (Array.isArray(it.author) ? it.author : [])
      .map((a) => { const o = (a ?? {}) as { given?: unknown; family?: unknown; name?: unknown }; return decodeEntities([s(o.given, 80), s(o.family, 80)].filter(Boolean).join(' ') || s(o.name, 120)); })
      .filter(Boolean).join(', ').slice(0, 1000);
    const doi = s(it.DOI, 200);
    const parts = Array.isArray(it.published?.['date-parts']) ? (it.published!['date-parts'] as unknown[])[0] : null;
    const [y, m] = Array.isArray(parts) ? parts.map(Number) : [];
    const date = y ? (m && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}` : String(y)) : '';
    const volume = s(it.volume, 20);
    const issue = s(it.issue, 20);
    out.push({
      title, authors, doi, url: doi ? `https://doi.org/${doi}` : '',
      ...(date ? { date } : {}), ...(it.volume !== undefined || it.issue !== undefined ? { where: volume ? `Vol. ${volume}${issue ? ` No. ${issue}` : ''}` : '' } : {}),
    });
  }
  return out;
}

const items = (body: unknown): Paper[] => {
  const m = body && typeof body === 'object' ? (body as { message?: { items?: unknown } }).message : null;
  return Array.isArray(m?.items) ? (m!.items as Paper[]) : [];
};

/**
 * その年の開催の論文集の名前の候補 (例: Proceedings of the 2023 ACM on Internet Measurement Conference)。
 * 名前の一部が一致する論文集の論文を集めて、論文集の名前ごとに数え、年を含むものを多い順に返す
 */
export async function findProceedings(venue: { acronym: string; name: string }, year: number): Promise<string[]> {
  const counts = new Map<string, number>();
  for (const q of [...new Set([`${venue.name} ${year}`, `${venue.acronym} ${year}`].filter((x) => x.trim().length > 5))]) {
    const url = `${API}/works?query.container-title=${encodeURIComponent(q)}&filter=type:proceedings-article,from-pub-date:${year - 1}-01-01,until-pub-date:${year + 1}-12-31&rows=100&select=container-title`;
    for (const it of items(await get(url))) {
      const ct = s(Array.isArray(it['container-title']) ? it['container-title'][0] : '', 400);
      if (ct) counts.set(ct, (counts.get(ct) ?? 0) + 1);
    }
  }
  const yy = String(year).slice(2);
  const acr = venue.acronym.toLowerCase().trim();
  const GENERIC = /^(the|and|for|international|conference|symposium|workshop|proceedings|annual|acm|ieee|usenix|ifip)$/;
  const nameWords = venue.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !GENERIC.test(w));
  // 正式名の特徴のある語が半分以上入っているものを先に、略称が語として入っているだけのものを後に並べる
  // (略称だけだと、IMC と IMC-SSGP のような別の会議が混ざる)
  const score = (ct: string): number => {
    const ws = new Set(ct.toLowerCase().split(/[^a-z0-9]+/));
    const ratio = nameWords.length ? nameWords.filter((w) => ws.has(w)).length / nameWords.length : 0;
    if (ratio >= 0.5) return 2 + ratio;
    return acr.length >= 2 && ws.has(acr) ? 1 : 0;
  };
  return [...counts.entries()]
    .filter(([ct]) => (ct.includes(String(year)) || new RegExp(`'${yy}\\b`).test(ct)) && score(ct) > 0)
    .sort((a, b) => score(b[0]) - score(a[0]) || b[1] - a[1]).slice(0, 5).map(([ct]) => ct);
}

/** 1 回で受け取る件数と、受け取る件数の上限 (大きな会議では 2000 本を超える) */
const PAGE_ROWS = 1000;
const PROCEEDINGS_MAX = 3000;

/**
 * 論文集の名前が完全に一致する論文の一覧。件数が多い場合は、続きを順に受け取る。
 * 名前に「,」を含む場合は絞り込みの書式が壊れるので、名前で探してから完全に一致するものだけを残す
 */
export async function fetchProceedings(containerTitle: string): Promise<{ papers: ProgramPaper[]; total: number }> {
  const comma = containerTitle.includes(',');
  const base = comma
    ? `${API}/works?query.container-title=${encodeURIComponent(containerTitle)}&filter=type:proceedings-article&select=title,DOI,author,container-title`
    : `${API}/works?filter=container-title:${encodeURIComponent(containerTitle)},type:proceedings-article&select=title,DOI,author`;
  const all: Paper[] = [];
  let cursor = '*';
  let total = 0;
  while (all.length < PROCEEDINGS_MAX) {
    const body = await get(`${base}&rows=${PAGE_ROWS}&cursor=${encodeURIComponent(cursor)}`);
    const m = body && typeof body === 'object' ? (body as { message?: { items?: unknown; 'total-results'?: unknown; 'next-cursor'?: unknown } }).message : null;
    const page = Array.isArray(m?.items) ? (m!.items as Paper[]) : [];
    total = typeof m?.['total-results'] === 'number' ? m['total-results'] : total;
    all.push(...(comma ? page.filter((w) => s(Array.isArray(w['container-title']) ? w['container-title'][0] : '', 400) === containerTitle) : page));
    const next = typeof m?.['next-cursor'] === 'string' ? m['next-cursor'] : '';
    // 名前で探す場合は、関係の薄い論文が延々と続くので、最初の 1 回だけにする
    if (comma || page.length < PAGE_ROWS || !next) break;
    cursor = next;
  }
  const papers = toPapers(all);
  return { papers, total: comma ? papers.length : Math.max(total, papers.length) };
}

/** 論文誌の 1 号の論文 */
export async function fetchIssuePapers(issn: string, issue: JournalIssue): Promise<ProgramPaper[]> {
  // 号に載る前に公開された論文も拾えるように、号の月の 6 か月前から探し、巻と号で絞る
  const y = Number(issue.date.slice(0, 4));
  const m = issue.date.length > 4 ? Number(issue.date.slice(5, 7)) : 12;
  const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const from = issue.date.length > 4 ? ymd(new Date(y, m - 7, 1)) : `${y - 1}-07-01`;
  // 月の末日 (2 月 31 日のような日付を送らないように)
  const until = ymd(new Date(y, m, 0));
  const url = `${API}/journals/${encodeURIComponent(issn)}/works?filter=type:journal-article,from-pub-date:${from},until-pub-date:${until}&rows=1000&select=title,DOI,author,volume,issue`;
  return toPapers(items(await get(url)).filter((w) => s(w.volume, 20) === issue.volume && s(w.issue, 20) === issue.issue));
}

/** 論文誌に最近出た論文 (新しい順)。巻や号がまだ決まっていない早期公開の論文も含める */
export async function fetchRecentPapers(issn: string, rows = 100): Promise<ProgramPaper[]> {
  const url = `${API}/journals/${encodeURIComponent(issn)}/works?filter=type:journal-article&sort=published&order=desc&rows=${rows}&select=title,DOI,author,volume,issue,published`;
  return toPapers(items(await get(url))).map((p) => (p.where === undefined ? { ...p, where: '' } : p));
}
