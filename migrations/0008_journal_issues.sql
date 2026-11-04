-- 論文誌の最近の号 (いつ何号が出たか)。取得元は Crossref。
-- recent_issues: [{ "volume": "32", "issue": "6", "date": "2024-12", "articles": 25 }, ...] (新しい順)

ALTER TABLE venues ADD COLUMN recent_issues     TEXT NOT NULL DEFAULT '[]';
ALTER TABLE venues ADD COLUMN issues_checked_at TEXT NOT NULL DEFAULT '';   -- 確認した日 (YYYY-MM-DD)
