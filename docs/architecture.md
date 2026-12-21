# アーキテクチャと外部サービス

[README に戻る](../README.md)

## 構成

```mermaid
flowchart TD
    Browser["ブラウザ<br>(React SPA)"]
    Access["Cloudflare Access<br>(ログイン)"]
    Worker["Cloudflare Worker<br>(Hono, /api/*)"]
    D1["Cloudflare D1<br>(SQLite)"]
    Ext["外部 API<br>Crossref / DataCite / JaLC / IETF<br>OpenAlex / Semantic Scholar / CORE<br>ccfddl / WikiCFP<br>Gemini / Claude"]

    Browser --> Access --> Worker
    Worker -- "静的配信" --> Browser
    Worker -- "SQL" --> D1
    Worker -- "fetch" --> Ext
```

- 1 つの Worker が API (`/api/*`) と React の静的ファイルを配信します
- 認証は Cloudflare Access が Worker の手前で行うため、アプリ側に認証コードはありません
- LLM の API キーは Worker の Secret に保存します (リポジトリには含めません)

## 外部サービス

| サービス | 用途 |
|---|---|
| [Crossref API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | 学術論文の DOI メタデータの取得 (第1候補) |
| [Semantic Scholar API](https://www.semanticscholar.org/product/api) | 学術論文の DOI メタデータの取得  (第2候補) |
| [OpenAlex API](https://help.openalex.org/api/)| 学術論文の DOI メタデータの取得  (第3候補)、Open Access の判定 |
| [Crossref API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) (論文誌) | 論文誌の検索と最近の号。ブラウザから直接取得 |
| [DataCite API](https://support.datacite.org/docs/api) | arXiv 等のプレプリント論文の DOI メタデータの取得 |
| [JaLC API](https://api.japanlinkcenter.org/api-docs/index.html) | 日本の学会誌 (IEICE 和文誌など) の メタデータの取得 |
| [IETF Datatracker API](https://datatracker.ietf.org/api/) | Internet-Draft のメタデータの取得 |
| [Google Gemini API](https://ai.google.dev/gemini-api/docs?hl=ja) | 概要生成・タグ提案 |
| [Anthropic Claude API](https://platform.claude.com/docs/en/api/overview) | 概要生成・タグ提案 |
| [CORE Portal](https://portal.core.edu.au/conf-ranks/) | 会議ランクの自動検索 |
| [ccfddl/ccf-deadlines](https://github.com/ccfddl/ccf-deadlines) | 国際会議の締切と開催日 (MIT License) |
| [WikiCFP](http://www.wikicfp.com/) | 上の公開データに無い国際会議の締切と開催日 (CC BY-SA 3.0) |
| [Journal Citation Reports](https://clarivate.com/academia-government/scientific-and-academic-research/research-funding-analytics/journal-citation-reports/) | 論文 IF の検索 (手動検索のみ) |
