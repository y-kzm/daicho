-- プロジェクトごとの件数 (/api/data のたびに数える) と、プロジェクトでの絞り込みで、cites を全件走査しないようにする
CREATE INDEX IF NOT EXISTS idx_cites_project ON cites(project_id, state, position);
