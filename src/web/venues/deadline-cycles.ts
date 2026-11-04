import { dueInstant, type DeadlineKind, type VenueDeadline, type VenueEdition, type Venue } from '../../shared/venues';
import { isIsoDate } from '../../shared/venues';

/** 表の列にする締切の種類 (その他は表の下に別に並べる) */
export const TABLE_KINDS = ['abstract', 'paper', 'notification', 'camera'] as const satisfies readonly DeadlineKind[];
export type TableKind = (typeof TABLE_KINDS)[number];

export interface Cell { deadline: VenueDeadline; at: Date | null }
export interface CycleRow {
  /** 回の名前 (例: Cycle 1)。回が 1 つなら空 */
  label: string;
  cells: Partial<Record<TableKind, Cell>>;
  /** past = すべて過ぎた、next = これから来る最初の回、later = その後の回 */
  state: 'past' | 'next' | 'later';
}
export interface DeadlineTable { rows: CycleRow[]; kinds: TableKind[]; others: Cell[]; showLabel: boolean }

/** 回を決める名前。表記のゆれ (Cycle 1 Deadline、cycle 1) をそろえる */
export const cycleKey = (label: string): string => label.toLowerCase().replace(/\b(deadline|submission|paper|abstract)s?\b/g, '').replace(/\s+/g, ' ').trim();

/**
 * 締切を、回 (ラベル) ごとに 1 行の表にする。
 * 回の並びは、その回の最も早い締切の順。回の状態は、その回の最も遅い締切で決める (採否通知の前は、まだ終わっていない)
 */
export function deadlineTable(deadlines: readonly VenueDeadline[], now: Date): DeadlineTable {
  const rows = new Map<string, { label: string; cells: CycleRow['cells']; first: number; last: number }>();
  const others: Cell[] = [];
  for (const d of deadlines) {
    const at = dueInstant(d.dueLocal, d.timezone);
    if (!(TABLE_KINDS as readonly string[]).includes(d.kind)) {
      others.push({ deadline: d, at });
      continue;
    }
    const key = cycleKey(d.label);
    const row = rows.get(key) ?? { label: d.label.replace(/\s*deadline\s*$/i, '').trim(), cells: {}, first: Infinity, last: -Infinity };
    const kind = d.kind as TableKind;
    // 同じ回に同じ種類が 2 つある場合は、早いものを表に出し、もう一つは「その他」に回す
    if (row.cells[kind]) others.push({ deadline: d, at });
    else row.cells[kind] = { deadline: d, at };
    const t = at?.getTime() ?? NaN;
    if (!Number.isNaN(t)) { row.first = Math.min(row.first, t); row.last = Math.max(row.last, t); }
    rows.set(key, row);
  }
  // 日時の読めない回は最後に並べる (Infinity どうしの引き算で NaN にならないように)
  const sorted = [...rows.values()].sort((a, b) => (a.first === b.first ? 0 : a.first === Infinity ? 1 : b.first === Infinity ? -1 : a.first - b.first));
  let nextSeen = false;
  const out: CycleRow[] = sorted.map((r) => {
    let state: CycleRow['state'] = 'later';
    if (r.last !== -Infinity && r.last < now.getTime()) state = 'past';
    else if (!nextSeen) { state = 'next'; nextSeen = true; }
    return { label: r.label, cells: r.cells, state };
  });
  const kinds = TABLE_KINDS.filter((k) => out.some((r) => r.cells[k]));
  return { rows: out, kinds, others, showLabel: out.length > 1 || out.some((r) => r.label !== '') };
}

/** 最後に終わった開催 (終了日が today より前で、最も新しいもの) */
export function lastHeld(venue: Pick<Venue, 'editions'>, today: string): VenueEdition | null {
  const end = (e: VenueEdition): string => (isIsoDate(e.endDate) && e.endDate >= e.startDate ? e.endDate : e.startDate);
  const done = venue.editions.filter((e) => isIsoDate(e.startDate) && end(e) < today);
  return done.sort((a, b) => end(b).localeCompare(end(a)))[0] ?? null;
}
