-- 開催ごとのプログラム (発表タイトルの一覧)。取得元は Crossref の論文集、USENIX のサイト、AI による読み取り。

CREATE TABLE edition_papers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  edition_id INTEGER NOT NULL REFERENCES venue_editions(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  title      TEXT    NOT NULL,
  authors    TEXT    NOT NULL DEFAULT '',
  doi        TEXT    NOT NULL DEFAULT '',
  url        TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX idx_edition_papers_edition ON edition_papers(edition_id, position);

ALTER TABLE venue_editions ADD COLUMN program_source     TEXT NOT NULL DEFAULT '';   -- crossref / usenix / ai
ALTER TABLE venue_editions ADD COLUMN program_fetched_at TEXT NOT NULL DEFAULT '';   -- 取得した日 (YYYY-MM-DD)
