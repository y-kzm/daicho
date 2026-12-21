<p align="center">
  <img src="src/web/public/favicon.svg" width="88" height="88" alt="Daicho のアイコン: 和綴じの帳面">
</p>

<h1 align="center">Daicho 台帳</h1>

<p align="center">
  自分専用の文献管理 Web アプリ。<br>
  Cloudflare の無料枠で動き、データはいつでも表として持ち出せます。
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1F2C46"></a>
  <img alt="Cloudflare Workers と D1" src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
</p>

<p align="center">
  <a href="#できること">できること</a> |
  <a href="#はじめる">はじめる</a> |
  <a href="#ドキュメント">ドキュメント</a>
</p>

<p align="center">
  <img src="assets/screenshot-library.png" width="860" alt="ライブラリ画面: テーブル表示、フィルタ、サイドバーのコレクションとプロジェクト">
</p>

<p align="center"><sub>画面は、公開されている論文と会議の情報を使ったデモデータです。</sub></p>

## できること

| | |
|---|---|
| **ライブラリ** | 論文、RFC、Internet-Draft、資料を 1 つの表で管理します。絞り込み、保存フィルタ、Cmd-K 検索、一括操作、重複のマージ、BibTeX 出力を備えます。 |
| **自動入力と AI** | DOI や URL を貼ると書誌情報が埋まります。日本語の要約と、既存タグからのタグ提案を Gemini か Claude が出します。 |
| **プロジェクト** | 同じ論文を複製せずに、プロジェクトごとの範囲で見られます。引用状態はカンバンで動かします。 |
| **国際会議と論文誌** | 締切と開催日を追跡し、カレンダーに出します。プログラムや最新号の論文は、そのまま台帳に追加できます。 |
| **PDF** | 自分の Google Drive に保存し、論文に紐づけます。 |
| **統計** | 読了状態、出版年、CORE ランク、タグごとの件数を一覧します。 |

各機能の詳しい説明は [docs/features.md](docs/features.md) にあります。

<p align="center">
  <img src="assets/screenshot-conferences.png" width="860" alt="国際会議の画面: サイドバーの近い締切と会議の一覧、これからの締切、年ごとの開催の詳細">
</p>

## 設計の方針

- **データは自分のもの**：保存先は自分の Cloudflare D1 (SQLite) です。CSV と JSON でいつでもエクスポートできます。
- **使えるのは自分だけ**：Cloudflare Access がログインを受け持ち、Worker も同じ認証を検証します。
- **無料で動く**：1 つの Worker が API と画面を配信します。サーバーの管理は要りません。

## はじめる

必要なものは、Node.js 22 以上と Cloudflare アカウント (無料プランで可) です。

```bash
npm install
npx wrangler login
npx wrangler d1 create daicho   # 出力された database_id を .env の D1_DATABASE_ID に書く
npm run db:migrate
npm run deploy
```

デプロイした直後の URL は、誰でも開けます。
続けて Cloudflare Access で自分のアカウントだけに制限してください。
手順は [docs/setup.md](docs/setup.md) にあります。

ローカルで動かす場合は、次のとおりです。

```bash
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev:web                 # http://localhost:5173
```

## ドキュメント

| 文書 | 内容 |
|---|---|
| [BUILD.md](BUILD.md) | Web 操作を中心にした構築手順。GitHub への push で自動デプロイする設定、Google Drive とカレンダーの連携、Claude からの MCP 接続 (タグ付けとプロジェクトへの振り分け) |
| [docs/setup.md](docs/setup.md) | Wrangler での構築、LLM の API キー、ローカル開発、設定のカスタマイズ |
| [docs/features.md](docs/features.md) | 画面ごとの機能の詳細 |
| [docs/operations.md](docs/operations.md) | エクスポート、メンテナンス API、旧版からの移行、制限事項 |
| [docs/architecture.md](docs/architecture.md) | 構成図と、利用している外部サービス |

## ライセンス

[MIT License](LICENSE)
