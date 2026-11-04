import type { UpcomingDeadline, Venue, VenueEdition } from '../../shared/venues';
import { cycleKey } from './deadline-cycles';

/** 同じ会議・同じ年・同じ回の締切 (アブストラクトと論文など) をまとめたもの */
export interface UpcomingGroup {
  key: string;
  venue: Venue;
  edition: VenueEdition;
  /** 回の名前 (例: Cycle 1)。回が 1 つなら空 */
  label: string;
  /** 近い順 */
  items: UpcomingDeadline[];
}

/**
 * これからの締切を、回ごとに 1 つにまとめる。並びは、それぞれの回の最も近い締切の順 (items はすでに近い順)。
 * 「その他」の締切は、名前が回の名前の代わりなので、まとめずに 1 つずつ置く
 */
export function groupUpcoming(items: readonly UpcomingDeadline[]): UpcomingGroup[] {
  const groups = new Map<string, UpcomingGroup>();
  for (const u of items) {
    const cycle = u.deadline.kind === 'other' ? `other:${u.deadline.id}` : cycleKey(u.deadline.label);
    const key = `${u.venue.id}:${u.edition.id}:${cycle}`;
    const g = groups.get(key);
    if (g) g.items.push(u);
    else groups.set(key, { key, venue: u.venue, edition: u.edition, label: u.deadline.kind === 'other' ? '' : cycleLabel(u.deadline.label), items: [u] });
  }
  return [...groups.values()];
}

const cycleLabel = (label: string): string => label.replace(/\s*deadline\s*$/i, '').trim();
