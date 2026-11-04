-- 会議・論文誌の別名と、台帳の論文との対応を手で直した記録。
-- aliases: 論文に書かれる別の名前 (JSON の文字列の配列)。照合で、略称と正式名に加えて使う
-- include_entries / exclude_entries: 手で足した・外した文献の id (JSON の数の配列)

ALTER TABLE venues ADD COLUMN aliases         TEXT NOT NULL DEFAULT '[]';
ALTER TABLE venues ADD COLUMN include_entries TEXT NOT NULL DEFAULT '[]';
ALTER TABLE venues ADD COLUMN exclude_entries TEXT NOT NULL DEFAULT '[]';
