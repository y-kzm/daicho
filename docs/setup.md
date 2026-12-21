# セットアップと開発

[README に戻る](../README.md)

ターミナル (Wrangler) で構築する手順と、ローカルでの開発方法をまとめます。

## Wrangler でデプロイする

> Web 操作を中心にした構築手順と、GitHub への push で自動デプロイする設定は [BUILD.md](../BUILD.md) にあります。以下はターミナル (Wrangler) で行う場合の手順です。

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

## 設定のカスタマイズ

`src/worker/config.ts` に、編集しそうな設定を集約しています:

| 定数 | 内容 |
|---|---|
| `GEMINI_MODEL` / `CLAUDE_MODEL` | 要約・タグ提案に使うモデル名 |
| `HYBRID_VENUES` | ジャーナル形式だが実体は会議のものの対応表 |
| `COUNTRY_OVERRIDES` | 出版国の自動判定を上書きするジャーナル |
| `COUNTRY_CODE_JA` / `COUNTRY_JA` | 国コード・国名の日本語変換テーブル |

読了状態・引用状態の区分は `src/shared/types.ts` の `READ_STATES` / `CITE_STATES` です。
