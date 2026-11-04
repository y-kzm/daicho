import { describe, expect, it } from 'vitest';
import type { VenueDeadline, VenueEdition } from '../../src/shared/venues';
import { deadlineTable, lastHeld } from '../../src/web/venues/deadline-cycles';

let id = 0;
const d = (kind: VenueDeadline['kind'], dueLocal: string, label = ''): VenueDeadline => ({
  id: ++id, kind, label, dueLocal, timezone: 'UTC', estimated: false, source: 'manual',
});
const now = new Date('2026-05-01T00:00:00Z');

describe('deadlineTable', () => {
  it('puts each cycle on one row and marks the next one', () => {
    const t = deadlineTable([
      d('abstract', '2025-11-13 23:59', 'Cycle 1 Deadline'), d('paper', '2025-11-20 23:59', 'Cycle 1 Deadline'),
      d('abstract', '2026-04-22 23:59', 'Cycle 2 Deadline'), d('paper', '2026-04-29 23:59', 'Cycle 2 Deadline'),
      d('notification', '2026-07-10', 'Cycle 2'), d('abstract', '2026-09-01', 'Cycle 3'), d('paper', '2026-09-08', 'Cycle 3'),
    ], now);
    expect(t.rows.map((r) => [r.label, r.state, Object.keys(r.cells).sort().join(',')])).toEqual([
      ['Cycle 1', 'past', 'abstract,paper'],
      ['Cycle 2', 'next', 'abstract,notification,paper'],
      ['Cycle 3', 'later', 'abstract,paper'],
    ]);
    expect(t.kinds).toEqual(['abstract', 'paper', 'notification']);
    expect(t.showLabel).toBe(true);
  });
  it('hides the cycle column when there is only one, and keeps other deadlines apart', () => {
    const t = deadlineTable([d('paper', '2026-06-01'), d('camera', '2026-09-01'), d('other', '2026-08-01', 'Artifact evaluation')], now);
    expect(t.rows).toHaveLength(1);
    expect(t.showLabel).toBe(false);
    expect(t.kinds).toEqual(['paper', 'camera']);
    expect(t.others.map((c) => c.deadline.label)).toEqual(['Artifact evaluation']);
    expect(deadlineTable([], now)).toEqual({ rows: [], kinds: [], others: [], showLabel: false });
  });
  it('keeps cycles without a readable date at the end and not past', () => {
    const t = deadlineTable([d('paper', 'soon', 'Fall'), d('paper', 'later', 'Winter'), d('paper', '2026-06-01', 'Summer')], now);
    expect(t.rows.map((r) => [r.label, r.state])).toEqual([['Summer', 'next'], ['Fall', 'later'], ['Winter', 'later']]);
  });
  it('moves a second deadline of the same kind in one cycle to the others', () => {
    const t = deadlineTable([d('paper', '2026-06-01', 'Summer'), d('paper', '2026-06-08', 'Summer')], now);
    expect(t.rows).toHaveLength(1);
    expect(t.others).toHaveLength(1);
  });
});

describe('lastHeld', () => {
  const e = (id: number, startDate: string, endDate: string): VenueEdition => ({
    id, year: Number(startDate.slice(0, 4)) || 2000, label: '', siteUrl: '', place: '', dateText: '', startDate, endDate, estimated: false, source: 'manual', note: '', deadlines: [], programCount: 0, programSource: '', programFetchedAt: '',
  });
  it('picks the most recent edition that has ended', () => {
    const v = { editions: [e(1, '2025-10-28', '2025-10-31'), e(2, '2026-10-12', '2026-10-16'), e(3, '2024-11-04', '2024-11-06'), e(4, '', '')] };
    expect(lastHeld(v, '2026-05-01')?.id).toBe(1);
    expect(lastHeld(v, '2026-10-14')?.id).toBe(1); // 開催中は「直近の開催」にしない
    expect(lastHeld(v, '2026-10-17')?.id).toBe(2);
    expect(lastHeld(v, '2024-01-01')).toBeNull();
  });
});
