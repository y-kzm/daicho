# 運用

[README に戻る](../README.md)

データの出し入れ、一括処理、旧版からの移行、制限事項をまとめます。

## エクスポート

サイドバーの「リンク」から、または次の URL で全データを取得できます (ログイン後のブラウザで開く)。

- `/api/export?format=csv`：旧版スプレッドシートと同じ 17 列
- `/api/export?format=json`：アプリが扱う JSON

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

## 制限事項

- Workers 無料プランは 1 リクエストあたり CPU 時間 10 ms です。CORE ポータルや論文ページの HTML 解析で `Error 1102` が出る場合は、Workers Paid (月 5 ドル、30 秒) に切り替えてください
- BibTeX 出力は 1 回 45 件までです (外部リクエスト上限のため)。絞り込んでから出力してください
- 文献の種類と状態は、JSON のエクスポートに含めます。CSV は従来の 17 列のままで、種類は含めません
- 一括操作は 1 回 200 件までです (タグ・プロジェクトへ追加・読了・優先度・★・削除)。それ以上は絞り込んで分けて実行してください
