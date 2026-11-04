import type { VenueSource } from '../../shared/venues';

/** 取得元の短い名前 (印に出す) と説明 (印の上に出す) */
export const SOURCE_LABELS: Record<VenueSource, { short: string; long: string }> = {
  manual: { short: '手入力', long: '手で入力したか、取り込んだあとに手で直したもの' },
  ccfddl: { short: 'ccfddl', long: '公開データ ccfddl/ccf-deadlines (MIT License) から取り込んだもの' },
  wikicfp: { short: 'WikiCFP', long: 'WikiCFP (CC BY-SA 3.0) から取り込んだもの。利用者の投稿なので、会議のサイトで確かめてください' },
  openalex: { short: 'OpenAlex', long: 'OpenAlex (CC0) から取り込んだもの' },
  crossref: { short: 'Crossref', long: 'Crossref から取り込んだもの' },
  catalog: { short: '内蔵の一覧', long: 'Daicho に内蔵した和文誌の一覧から追加したもの' },
  ai: { short: 'AI の候補', long: '会議のサイトを AI が読み取った候補を反映したもの。サイトで確かめてください' },
  estimate: { short: '予想', long: '前の年の日付を 1 年ずらして作ったもの。まだ確かめていません' },
};
