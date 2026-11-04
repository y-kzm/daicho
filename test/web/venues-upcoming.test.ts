import { describe, expect, it } from 'vitest';
import type { UpcomingDeadline, Venue, VenueDeadline, VenueEdition } from '../../src/shared/venues';
import { groupUpcoming } from '../../src/web/venues/upcoming-groups';

const venue = (id: number): Venue => ({ id, acronym: `V${id}` } as Venue);
const edition = (id: number): VenueEdition => ({ id, year: 2027, label: '' } as VenueEdition);
let seq = 0;
const due = (v: number, e: number, kind: VenueDeadline['kind'], label: string, day: number): UpcomingDeadline => ({
  venue: venue(v), edition: edition(e), deadline: { id: ++seq, kind, label, timezone: 'AoE' } as VenueDeadline, at: new Date(2026, 10, day),
});

describe('groupUpcoming', () => {
  it('puts the deadlines of one cycle in one row, in the order of the nearest deadline', () => {
    const items = [
      due(1, 10, 'abstract', 'Cycle 1', 10), due(2, 20, 'paper', '', 11), due(1, 10, 'paper', 'Cycle 1 Deadline', 17),
      due(1, 10, 'abstract', 'Cycle 2', 30), due(2, 20, 'notification', '', 31),
    ];
    const groups = groupUpcoming(items);
    expect(groups.map((g) => [g.venue.id, g.label, g.items.map((u) => u.deadline.kind)])).toEqual([
      [1, 'Cycle 1', ['abstract', 'paper']], [2, '', ['paper', 'notification']], [1, 'Cycle 2', ['abstract']],
    ]);
  });
  it('keeps "other" deadlines apart and does not mix years of the same venue', () => {
    const items = [due(1, 10, 'other', 'Workshop proposals', 5), due(1, 10, 'other', 'Posters', 6), due(1, 11, 'paper', '', 7), due(1, 10, 'paper', '', 8)];
    expect(groupUpcoming(items).map((g) => g.items.length)).toEqual([1, 1, 1, 1]);
  });
});
