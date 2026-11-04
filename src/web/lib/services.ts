/**
 * Daicho が使う外部のサービス。設定の画面で、何に使い、何を送るかを見せる。
 * from: 'worker' は Cloudflare のサーバーから、'browser' は開いているブラウザから問い合わせる
 */
export interface Service {
  name: string;
  url: string;
  use: string;
  /** 送る内容 */
  sends: string;
  from: 'worker' | 'browser' | 'link';
  /** API キーや接続が必要か */
  needs?: string;
}

export const SERVICES: Service[] = [
  { name: 'Crossref', url: 'https://www.crossref.org/', use: '論文の書誌情報、BibTeX の著者', sends: 'DOI', from: 'worker' },
  { name: 'Crossref (論文誌と論文集)', url: 'https://www.crossref.org/', use: '論文誌の検索、最近の号と論文、会議の論文集', sends: '論文誌の名前、ISSN、論文集の名前', from: 'browser' },
  { name: 'DataCite', url: 'https://datacite.org/', use: 'arXiv などのプレプリントの書誌情報', sends: 'DOI', from: 'worker' },
  { name: 'JaLC', url: 'https://japanlinkcenter.org/', use: '日本の学会誌の書誌情報', sends: 'DOI', from: 'worker' },
  { name: 'OpenAlex', url: 'https://openalex.org/', use: 'アブストラクト、出版国、Open Access の判定', sends: 'DOI、ISSN', from: 'worker' },
  { name: 'Semantic Scholar', url: 'https://www.semanticscholar.org/product/api', use: 'アブストラクト', sends: 'DOI', from: 'worker' },
  { name: 'CORE Portal', url: 'https://portal.core.edu.au/conf-ranks/', use: '会議のランク (CORE) の検索', sends: '会議の名前', from: 'worker' },
  { name: 'IETF Datatracker', url: 'https://datatracker.ietf.org/', use: 'RFC と Internet-Draft の情報と状態', sends: '文書の名前', from: 'worker' },
  { name: 'ccfddl/ccf-deadlines', url: 'https://github.com/ccfddl/ccf-deadlines', use: '国際会議の締切と開催日 (MIT License)', sends: 'なし (一覧のファイルを読むだけ)', from: 'browser' },
  { name: 'WikiCFP', url: 'http://www.wikicfp.com/', use: '公開データに無い国際会議の締切 (CC BY-SA 3.0)', sends: '検索した語', from: 'worker' },
  { name: '会議のサイト', url: '', use: '年ごとのサイトを探す、締切やプログラムの読み取り', sends: '会議のサイトの URL (そのサイトへ取りに行く)', from: 'worker' },
  { name: 'Google Gemini', url: 'https://aistudio.google.com/', use: '概要、タグの提案、締切やプログラムの読み取り', sends: '題名、アブストラクト、読み取るページの本文', from: 'worker', needs: 'API キー (GEMINI_API_KEY)' },
  { name: 'Anthropic Claude', url: 'https://platform.claude.com/', use: '同上 (Gemini と選べる)', sends: '同上', from: 'worker', needs: 'API キー (ANTHROPIC_API_KEY)' },
  { name: 'Google Drive', url: 'https://developers.google.com/drive', use: 'PDF の保存', sends: 'PDF のファイル (ブラウザから直接)', from: 'browser', needs: 'Google のアカウントで接続' },
  { name: 'Journal Citation Reports', url: 'https://jcr.clarivate.com/', use: 'Impact Factor を調べる (手で開くだけ)', sends: 'なし', from: 'link' },
  { name: 'RFC Translater', url: 'https://tex2e.github.io/rfc-translater/html/index.html', use: 'RFC の日本語訳へのリンク', sends: 'なし', from: 'link' },
];

export const FROM_LABELS: Record<Service['from'], string> = { worker: 'サーバーから', browser: 'ブラウザから', link: 'リンクのみ' };
