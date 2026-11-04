<p align="center">
  <img src="src/web/public/favicon.svg" width="96" height="96" alt="Daicho のアイコン: 和綴じの帳面">
</p>

<h1 align="center">Daicho 台帳</h1>

<p align="center">
  Cloudflare Workers と D1 で動く、自分専用の文献管理 Web アプリ
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1F2C46"></a>
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white">
  <img alt="Cloudflare D1" src="https://img.shields.io/badge/database-D1-F38020?logo=cloudflare&logoColor=white">
  <img alt="Hono 4" src="https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-149ECA?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
</p>

<p align="center">
  <a href="BUILD.md">構築手順</a> |
  <a href="#特徴">特徴</a> |
  <a href="#セットアップ">セットアップ</a> |
  <a href="#制限事項">制限事項</a>
</p>

<p align="center">
  <img src="assets/screenshot-library.png" width="860" alt="ライブラリ画面: テーブル表示、フィルタ、サイドバーのコレクションとプロジェクト">
</p>

<p align="center">
  <img src="assets/screenshot-project.png" width="860" alt="プロジェクトを開いた一覧: サイドバー先頭の切り替え、プロジェクト内のタグ、引用状態の列">
</p>

<p align="center">
  <img src="assets/screenshot-board.png" width="860" alt="プロジェクトのカンバン: 引用状態ごとの 4 列とプロジェクトメモ">
</p>

<p align="center">
  <img src="assets/screenshot-conferences.png" width="860" alt="国際会議の画面: サイドバーの近い締切と会議の一覧、これからの締切、年ごとの開催の詳細">
</p>

<p align="center">
  <img src="assets/screenshot-journals.png" width="860" alt="論文誌の画面: 出版社、Impact Factor、査読期間、特集号の締切">
</p>

<p align="center"><sub>画面は、公開されている論文と会議の情報を使ったデモデータです。</sub></p>

研究論文のサーベイを、Cloudflare の無料枠だけで動く Web アプリとして管理します。データは Cloudflare D1 (SQLite) に保存され、いつでも CSV / JSON でエクスポートできるので、アプリを捨ててもデータは表として残ります。Cloudflare Access で自分のアカウントだけにアクセスを絞れます。


---

## 特徴

### 📚 ライブラリ

件数が増えても探しやすいテーブルと、右側の詳細パネルで全体を管理します。

- **テーブル表示** — ★ / タイトル / 年 / 会議・誌名 / CORE・IF / 読了 / 優先度 / タグ / プロジェクト数 / 追加日 / 最近開いた。列見出しでソート、「表示」で並び順・グループ・列を切り替え。カード表示にも切り替え可
- **絞り込み** — 検索欄と「絞り込み」の 2 つだけを常に表示。使用中の条件はチップで並び、× で 1 つずつ外せます
- **文献の種類** — 論文 / RFC / Internet-Draft / ホワイトペーパー / その他の資料。サイドバーの「種類」から、論文・標準文書・資料を別枠で開けます。標準文書と資料の一覧では、会議名と CORE の代わりに「状態」を表示します。検索・タグ・プロジェクト・PDF・BibTeX は種類をまたいで共通です
- **RFC・I-D の状態確認** — 詳細パネルの「状態を確認」で、IETF Datatracker に今の状態を問い合わせます (Internet Standard、有効、失効など)。I-D に新しい版がある場合や、RFC として発行済みの場合はその旨を表示します。RFC になっていれば、メモ・タグ・プロジェクト・PDF を残したまま、同じエントリを RFC に更新できます
- **グループ化** — 年 / 読了状態 / 優先度 / 先頭タグ / 会議名でまとめ、グループごとに折りたたみ
- **組み込みコレクション** — ★ スター / 最近追加 (30 日) / 最近開いた / 未分類 (タグもプロジェクトも無い論文)。サイドバーの全項目に件数バッジ
- **保存フィルタ** — 読了・タグ (any / all)・プロジェクト・引用状態・年範囲・★・優先度・検索語の組み合わせに名前を付けて保存し、サイドバーから呼び出し
- **Cmd-K 検索** — ⌘K / Ctrl-K でタイトル・BibTeX キー・タグ・プロジェクト名を横断検索して移動。追加・BibTeX 出力・重複チェック・AI タグ提案・統計もここから
- **一括操作** — 「選択」を押すと選択モードになり、チェックボックスが出ます。論文を選んでタグ付け・プロジェクトへ追加・読了・★・BibTeX をまとめて実行。AI タグ提案・優先度・削除は「その他」から。通常のクリックは詳細を開くだけで、選択はしません
- **重複マージ** — タイトル / DOI / BibTeX キーが重なるエントリを並べ、残す 1 件を選んでマージ (タグ・プロジェクト所属・メモは統合)
- **★ と優先度** — 詳細パネルやキーボード (`s` で ★、`1`〜`3` / `0` で優先度) からすぐに変更
- **BibTeX 出力** — 選択した論文や絞り込み結果を BibTeX にしてコピー / ダウンロード
- **PDF** — 詳細パネルから PDF を選ぶかドロップすると、`{BibTeX キー} - {タイトル}.pdf` の名前で自分の Google Drive に保存し、URL を論文に付けます。1 つの論文に本文・補足資料・スライドなど複数付けられます。共有設定は変えないので、開けるのは自分のアカウントだけです ([設定手順](BUILD.md#8-pdf-を-google-drive-に保存する-任意))

### ✨ 書誌情報の自動入力と AI 支援

DOI を貼り付けるだけで、書誌情報から日本語要約までが埋まります。


- **書誌情報の自動入力** — DOI / URL / RFC 番号 / Internet-Draft 名から取得。Crossref・DataCite (arXiv)・JaLC (日本の学会誌)・IETF Datatracker に対応し、DOI 登録の無い論文は論文ページの citation メタタグから取得
- **LLM による概要生成** — Gemini (無料枠) / Claude Haiku を選択可。Abstract を 5 つのソースから自動収集し、Q&A 形式 (提案手法は? / 先行研究比は?) の日本語要約を生成
- **AI タグ提案** — 既存タグの中から適切なものを AI が提案 (選ばせる設計で分類が崩れない)
- **論文評価の管理** — Impact Factor と CORE Ranking を記録 (CORE Ranking はカンファレンス名から自動検索)
- **出版国の自動判定** — OpenAlex のジャーナル国を一次ソースとして判定。上書きテーブルで例外にも対応

### 📊 統計ビュー

登録した文献全体の傾向をダッシュボードで俯瞰できます。


- **5 つの集計カード** — 読了状態 / 出版年の分布 / CORE ランク分布 / タグ別件数 / 出版元の上位
- **いつでも表示** — サイドバーの「統計」または Cmd-K の「統計を開く」から開けます (URL は `#/stats`)

### 🗓 国際会議と論文誌 (文献とは独立した区画)

追跡したい国際会議と論文誌を、それぞれ別の画面で管理します。サイドバーの上部で「文献 / 国際会議 / 論文誌」を切り替えます。

サイドバーには、近い締切と、追跡している会議・論文誌の一覧が出ます。一覧の右側には、次の締切までの残りを表示します。項目を押すと、その詳細が開きます。

<p align="center">
  <img src="assets/screenshot-calendar.png" width="860" alt="カレンダー表示: 締切はその日に、開催は期間の帯で表示。予想は破線の枠">
</p>

**国際会議**

- **年ごとの開催** — 会議そのものと、年ごとの開催を分けて管理します。開催ごとに、その年のサイト、開催日、開催地、締切を持ちます。締切は、回 (Cycle) ごとに 1 行の表で表示します
- **次の開催と直近の開催** — 一覧の各行に、次の締切、次の開催、最後に終わった開催を並べます
- **プログラム** — 開催ごとに、発表タイトルの一覧を取得します。ACM や IEEE の会議は Crossref の論文集から、USENIX の会議はサイトのプログラムのページから、それ以外は採録論文のページを AI で読み取ります。台帳にある論文には印が付き、ほかの論文は「台帳に追加」で文献として追加できます
- **これからの締切** — 残りの日数で強調が変わります。締切は会議のサイトの表記 (AoE など) のまま記録し、あなたの地域の日時に直して表示します
- **カレンダー表示** — 締切と開催を、月のカレンダーで確認できます。締切は白地に色の縁、開催は塗りの帯、予想は破線の枠で区別します
- **公開データから追加** — [ccfddl/ccf-deadlines](https://github.com/ccfddl/ccf-deadlines) (MIT License) から、年ごとのサイトと、複数回ある締切を取り込みます。台帳の論文にある会議を、候補の先頭に出します。追跡中の会議をまとめて最新にできます。手で直した開催は上書きしません
- **WikiCFP で探す** — 上の公開データに無い会議 (IEEE CCNC など) を、[WikiCFP](http://www.wikicfp.com/) (CC BY-SA 3.0) から取り込みます。取得するのは、検索したときだけです
- **次の年を予想で作る** — 前の年の日付を 1 年ずらして「予想」として作り、その年のサイトを、URL の年を置き換えた候補から探します
- **サイトから候補を読み取る** — 会議のサイトを読み、締切と開催日の候補を AI が出します。候補は確認してから反映します。自動では書き換えません
- **カレンダーに出力** — 購読用の URL を発行し、Google カレンダーに表示します ([設定手順](BUILD.md#9-会議の締切を-google-カレンダーに出す-任意))。ファイルでの取り込みもできます
- **台帳との連携** — 台帳にある、その会議の論文の件数を表示し、一覧へ移動できます

**論文誌**

- **投稿先の情報** — 出版社、ISSN、Impact Factor、査読期間の目安、投稿先の URL を持ちます
- **検索して追加** — [Crossref](https://www.crossref.org/) の論文誌の一覧から、名前か ISSN で探して取り込みます。候補には出版社、ISSN、論文の数、最新号が出て、出版社 (IEEE、ACM、Elsevier、IEICE など) で絞り込めます。情報処理学会と電子情報通信学会の和文誌は、Daicho に内蔵した一覧から出します。台帳の論文にある論文誌も候補に出します
- **最近の論文** — 詳細を開くと、最近出た論文のタイトルを新しい順に並べます。巻や号がまだ決まっていない早期公開の論文も含めます。一覧から「台帳に追加」できます
- **最近の号と目次** — いつ何号が出たかを、Crossref から取得して表示します。号を押すと、その号の論文の一覧が開き、「台帳に追加」で文献として追加できます。1 年以上新しい号が出ていない論文誌には「止まっている」と出るので、改名や廃刊に気づけます。論文誌の画面を開くと、1 週間以上確認していないものを自動で確認します
- **特集号** — 特集号ごとに、募集のページと締切を登録できます。締切は、カレンダーにも出ます

### 📁 プロジェクト (開くと画面全体がそのプロジェクトに絞られる)

論文の実体は全体で 1 つのままで、プロジェクトは「見る範囲」として働きます。同じ論文を複数のプロジェクトで使っても重複しません。

- **切り替え** — サイドバー先頭の切り替えでプロジェクトを選ぶと、一覧・タグ・件数・保存フィルタ・統計がそのプロジェクトの論文だけになります。「すべての文献」を選ぶと全体に戻ります
- **一覧** — 全体と同じ絞り込み・並べ替え・グループ化・一括操作が使えます。引用状態の列はその場で変更でき、引用状態ごとのグループ化も選べます
- **登録と同時に追加** — プロジェクトを開いて「+ このプロジェクトに追加」から登録すると、その論文は最初からプロジェクトに入ります。追加ダイアログでは、入れるプロジェクトと引用状態を複数選べます
- **ライブラリから追加** — 登録済みの論文は、Cmd-K と同じ検索で複数選んで追加 (最初は「気になる」)
- **プロジェクトから外す** — 一覧で選択して一括で外せます。論文そのものは残ります
- **カンバン** — 気になる / 引用候補 / 引用する / 引用しない の 4 列。カードを別の列へドラッグすると引用状態が変わり、列の中でドラッグすると並び順を保存
- **メモ** — プロジェクト全体のメモ (入力を止めると自動保存) と、論文ごとの「このプロジェクトでの使い方」メモ
- **検索** — Cmd-K は全体から探し、開いているプロジェクトの論文を先に並べます。それ以外の論文には「プロジェクト外」と表示します
- **BibTeX** — 「引用する」の論文だけ、またはプロジェクト内の全部をワンクリックで出力
- **改名・並べ替え・アーカイブ・削除** — 「すべての文献」ではサイドバーの各プロジェクトの `…` メニューから、プロジェクトを開いているときは「このプロジェクト」の `…` メニューから

| URL | 画面 |
|---|---|
| `#/library` `#/stats` | すべての文献 |
| `#/project/:id/library` | プロジェクトの一覧 |
| `#/project/:id` | プロジェクトのカンバン |
| `#/project/:id/stats` | プロジェクトの統計 |

## アーキテクチャ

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

## セットアップ

> Web 操作を中心にした構築手順と、GitHub への push で自動デプロイする設定は [BUILD.md](BUILD.md) にあります。以下はターミナル (Wrangler) で行う場合の手順です。

必要なもの: Node.js 22 以上、Cloudflare アカウント (無料プランで可)

1. **依存関係のインストールとログイン**
   ```bash
   npm install
   npx wrangler login
   ```
2. **D1 データベースの作成**
   ```bash
   npx wrangler d1 create daicho
   ```
   出力された `database_id` は `wrangler.toml` に書きません。`.env.example` を `.env` にコピーし、`D1_DATABASE_ID` に設定します。
   ```bash
   cp .env.example .env   # D1_DATABASE_ID=<出力された ID> を記入
   ```
   `wrangler.toml` の `database_id` はプレースホルダのままにします。デプロイ時に `.env` の値から `wrangler.deploy.toml` を生成します (どちらも gitignore 済み)。
3. **スキーマの適用**
   ```bash
   npm run db:migrate
   ```
4. **デプロイ**
   ```bash
   npm run deploy
   ```
   表示された `https://daicho.<your-subdomain>.workers.dev` がアプリの URL です。**この時点では誰でもアクセスできる**ので、続けて Access を設定します。
5. **Cloudflare Access で自分だけに制限する**
   1. Cloudflare Dashboard → Zero Trust を開き、未設定なら Free プランでチーム名を作成する
   2. Workers & Pages → `daicho` → **Access** タブ → **Protect this Worker behind Access** → **All traffic**
   3. ポリシーで許可するメールアドレスに自分のアドレスだけを入れる (ログインはメール OTP か Google)
   4. シークレットウィンドウでアプリ URL を開き、ログイン画面が出ることを確認する

## LLM 機能の設定

概要の自動生成と AI タグ提案を使う場合、API キーを Worker の Secret に登録します。

| Secret 名 | 取得先 | 費用 |
|---|---|---|
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/) | 無料枠あり |
| `ANTHROPIC_API_KEY` | [Claude Console](https://platform.claude.com/) | 従量課金 (Haiku で要約) |

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
```

Crossref / OpenAlex の polite pool を使うには、`wrangler.toml` の `CONTACT_MAILTO` にメールアドレスを設定して再デプロイします。

## ローカル開発

```bash
npm run db:migrate:local   # ローカル D1 にスキーマを適用
npm run build              # dist/ を生成 (clone 直後は空なので先に実行する)
npm run dev                # http://localhost:8787 (ビルド済み dist を配信)
npm run dev:web            # http://localhost:5173 (Vite HMR、/api は 8787 にプロキシ)
npm run check              # 型チェック + テスト
```

普段の開発は `npm run dev:web` を主に使ってください。`npm run dev` は `dist/` を配信するだけなので、ソースを変更するたびに `npm run build` が必要です。

ローカルで動かすには、`.dev.vars.example` を `.dev.vars` にコピーします (gitignore 済み)。`ACCESS_VERIFY=off` で、ローカルだけ Access の検証を外します。本番には設定しないでください。LLM を使う場合は、同じファイルに `GEMINI_API_KEY=...` を書きます。

## ライブラリ UX 版への更新

すでに動いている環境を更新する場合は、追加のスキーマ (`migrations/0002_library_ux.sql`) を適用してからデプロイします。適用済みの `0001` は自動でスキップされます。

```bash
npm run db:migrate         # 本番 D1 に 0002 を追加適用
npm run db:migrate:local   # ローカル D1 にも適用
npm run deploy
```

- 旧 UI のカード配置 (`settings.layout`、スプレッドシートの `_レイアウト` シート) は使われなくなりました。データは消さずに残りますが、画面には反映されません。並び順はプロジェクトのカンバンで付け直してください
- 既存のプロジェクト所属は、最初は各列の中で追加日の新しい順に並びます

## Google スプレッドシート版からの移行

旧版 (Google Apps Script) のスプレッドシートから移行する手順です。

1. スプレッドシートの 4 シート (メインシート, `_タグ一覧`, `_プロジェクト一覧`, `_レイアウト`) をそれぞれ「ファイル → ダウンロード → CSV」で保存する (`_レイアウト` は非表示シートなので、右クリック → 再表示してから)
2. SQL に変換する
   ```bash
   npm run import-sheet --silent -- --main main.csv --tags tags.csv --projects projects.csv --layout layout.csv > import.sql
   ```
3. まずローカル D1 でドライランする (本番 DB に触れずに PK/FK 違反を検出できる)
   ```bash
   npm run db:migrate:local && npx wrangler d1 execute daicho --local --file=import.sql
   ```
4. 問題なければ本番 D1 に投入する
   ```bash
   npm run config:render && npx wrangler d1 execute daicho --remote --config wrangler.deploy.toml --file=import.sql
   ```

**注意:** このスクリプトは冪等ではありません。空の DB に 1 回だけ実行してください。やり直す場合は次で全消去できます。

```bash
npx wrangler d1 execute daicho --remote --config wrangler.deploy.toml --command "DELETE FROM cites; DELETE FROM entry_tags; DELETE FROM entries; DELETE FROM tags; DELETE FROM projects; DELETE FROM settings;"
```

## エクスポート

サイドバーの「リンク」から、または次の URL で全データを取得できます (ログイン後のブラウザで開く)。

- `/api/export?format=csv` — 旧版スプレッドシートと同じ 17 列
- `/api/export?format=json` — アプリが扱う JSON

## メンテナンス API

UI にはない一括処理です。Access の背後にあるので、[`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/) を入れて `cloudflared access curl` で呼びます (初回にブラウザでログイン)。

```bash
APP=https://daicho.<your-subdomain>.workers.dev
# 重複 (タイトル / DOI / BibTeX キー) の一覧
cloudflared access curl $APP/api/maintenance/duplicates
# 同じ会場名の他エントリから IF / CORE の空欄を補完 (まずプレビュー)
cloudflared access curl -X POST -H 'content-type: application/json' -d '{"dryRun":true}'  $APP/api/maintenance/backfill-venue-ratings
cloudflared access curl -X POST -H 'content-type: application/json' -d '{"dryRun":false}' $APP/api/maintenance/backfill-venue-ratings
# 出版国を最新ロジックで再判定 (DOI ありのみ)。1 回 15 件まで処理し、応答の nextOffset が null になるまで offset を進めて繰り返す
cloudflared access curl -X POST -H 'content-type: application/json' -d '{"dryRun":false}' $APP/api/maintenance/backfill-countries
cloudflared access curl -X POST -H 'content-type: application/json' -d '{"dryRun":false,"offset":15}' $APP/api/maintenance/backfill-countries
```

## 設定のカスタマイズ

`src/worker/config.ts` に、編集しそうな設定を集約しています:

| 定数 | 内容 |
|---|---|
| `GEMINI_MODEL` / `CLAUDE_MODEL` | 要約・タグ提案に使うモデル名 |
| `HYBRID_VENUES` | ジャーナル形式だが実体は会議のものの対応表 |
| `COUNTRY_OVERRIDES` | 出版国の自動判定を上書きするジャーナル |
| `COUNTRY_CODE_JA` / `COUNTRY_JA` | 国コード・国名の日本語変換テーブル |

読了状態・引用状態の区分は `src/shared/types.ts` の `READ_STATES` / `CITE_STATES` です。

## 制限事項

- Workers 無料プランは 1 リクエストあたり CPU 時間 10 ms です。CORE ポータルや論文ページの HTML 解析で `Error 1102` が出る場合は、Workers Paid (月 5 ドル、30 秒) に切り替えてください
- BibTeX 出力は 1 回 45 件までです (外部リクエスト上限のため)。絞り込んでから出力してください
- 文献の種類と状態は、JSON のエクスポートに含めます。CSV は従来の 17 列のままで、種類は含めません
- 一括操作は 1 回 200 件までです (タグ・プロジェクトへ追加・読了・優先度・★・削除)。それ以上は絞り込んで分けて実行してください

## ライセンス

MIT License — 詳細は [LICENSE](LICENSE) を参照してください。
