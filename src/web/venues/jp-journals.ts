import type { JournalHit } from './crossref';

/**
 * 日本の和文誌。Crossref にも J-STAGE にも無いので、Daicho に一覧を持つ。
 * ISSN は確かめられたものだけを入れ、ほかは空にしている (追加したあとに入れられる)
 */
interface Builtin { slug: string; name: string; en: string; org: string; publisher: 'IPSJ' | 'IEICE' | null; issn: string; siteUrl: string }

const IPSJ = 'https://www.ipsj.or.jp/journal/';
const IEICE = 'https://search.ieice.org/';

const LIST: Builtin[] = [
  { slug: 'ipsj-journal', name: '情報処理学会論文誌', en: 'IPSJ Journal', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ipsj-tod', name: '情報処理学会論文誌 データベース', en: 'IPSJ Transactions on Databases (TOD)', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ipsj-pro', name: '情報処理学会論文誌 プログラミング', en: 'IPSJ Transactions on Programming (PRO)', org: '情報処理学会', publisher: 'IPSJ', issn: '1882-7802', siteUrl: IPSJ },
  { slug: 'ipsj-tom', name: '情報処理学会論文誌 数理モデル化と応用', en: 'IPSJ Transactions on Mathematical Modeling and its Applications (TOM)', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ipsj-tcs', name: '情報処理学会論文誌 コンシューマ・デバイス&システム', en: 'IPSJ Transactions on Consumer Devices & Systems (CDS)', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ipsj-dcon', name: '情報処理学会論文誌 デジタルコンテンツ', en: 'IPSJ Transactions on Digital Contents (DCON)', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ipsj-cle', name: '情報処理学会論文誌 教育とコンピュータ', en: 'IPSJ Transactions on Computers and Education (TCE)', org: '情報処理学会', publisher: 'IPSJ', issn: '', siteUrl: IPSJ },
  { slug: 'ieice-a', name: '電子情報通信学会論文誌 A (基礎・境界)', en: 'IEICE Transactions A (Japanese Edition)', org: '電子情報通信学会', publisher: 'IEICE', issn: '', siteUrl: IEICE },
  { slug: 'ieice-b', name: '電子情報通信学会論文誌 B (通信)', en: 'IEICE Transactions B (Japanese Edition)', org: '電子情報通信学会', publisher: 'IEICE', issn: '', siteUrl: IEICE },
  { slug: 'ieice-c', name: '電子情報通信学会論文誌 C (エレクトロニクス)', en: 'IEICE Transactions C (Japanese Edition)', org: '電子情報通信学会', publisher: 'IEICE', issn: '', siteUrl: IEICE },
  { slug: 'ieice-d', name: '電子情報通信学会論文誌 D (情報・システム)', en: 'IEICE Transactions D (Japanese Edition)', org: '電子情報通信学会', publisher: 'IEICE', issn: '', siteUrl: IEICE },
  { slug: 'jssst-cs', name: 'コンピュータ ソフトウェア', en: 'Computer Software (JSSST)', org: '日本ソフトウェア科学会', publisher: null, issn: '', siteUrl: 'https://www.jssst.or.jp/' },
];

const norm = (s: string): string => s.toLowerCase().replace(/[\s・()（）&]+/g, '');

export const JP_JOURNALS: JournalHit[] = LIST.map((b) => ({
  key: 'catalog:' + b.slug, name: b.name, publisher: b.org, group: b.publisher, issn: b.issn, dois: 0, siteUrl: b.siteUrl, builtin: true,
  data: {
    venue: {
      kind: 'journal', acronym: '', name: b.name, org: b.org, field: '', core: '', impactFactor: '', siteUrl: b.siteUrl,
      issn: b.issn, reviewTime: '', submitUrl: '', aliases: [], note: '', source: 'catalog', sourceKey: 'jp/' + b.slug,
    },
    editions: [],
  },
}));

/** 和文誌の一覧から探す。日本語の名前、英語の名前、学会名、略称のどれでも当たる */
export function searchJp(query: string): JournalHit[] {
  const q = norm(query);
  if (!q) return [];
  return JP_JOURNALS.filter((h, i) => {
    const b = LIST[i]!;
    return [b.name, b.en, b.org, b.publisher ?? ''].some((t) => norm(t).includes(q));
  });
}
