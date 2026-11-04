import { ISSUES_MAX, type JournalIssue, type VenueImport } from '../../shared/venues';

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
        issn, reviewTime: '', submitUrl: '', note: '', source: 'crossref', sourceKey: issn,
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
