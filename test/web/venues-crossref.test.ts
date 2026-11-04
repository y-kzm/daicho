import { describe, expect, it } from 'vitest';
import { monthsSinceLatest } from '../../src/shared/venues';
import { fromCrossref, isIssn, publisherOf, toHits, toIssues } from '../../src/web/venues/crossref';
import { JP_JOURNALS, searchJp } from '../../src/web/venues/jp-journals';
import { unlistedVenues } from '../../src/web/venues/suggest';
import { entry } from './helpers';

const ton = { title: 'IEEE/ACM Transactions on Networking', publisher: 'Institute of Electrical and Electronics Engineers (IEEE)', ISSN: ['1063-6692', '1558-2566'], counts: { 'total-dois': 5143 } };

describe('Crossref journals', () => {
  it('turns a journal into a candidate to import', () => {
    const h = fromCrossref(ton)!;
    expect(h).toMatchObject({ name: 'IEEE/ACM Transactions on Networking', group: 'IEEE', issn: '1063-6692', dois: 5143, builtin: false });
    expect(h.data.venue).toMatchObject({ kind: 'journal', org: 'IEEE', issn: '1063-6692', source: 'crossref', sourceKey: '1063-6692' });
    expect(h.data.editions).toEqual([]);
  });
  it('skips journals without a name or a valid ISSN', () => {
    expect(fromCrossref({ ...ton, title: '' })).toBeNull();
    expect(fromCrossref({ ...ton, ISSN: ['n/a'] })).toBeNull();
    expect(fromCrossref({ ...ton, ISSN: '1063-6692' })).toBeNull();
  });
  it('reads a search result and a lookup by ISSN', () => {
    expect(toHits({ message: { items: [ton, ton, { title: 'X' }] } }).map((h) => h.issn)).toEqual(['1063-6692']);
    expect(toHits({ message: ton }).map((h) => h.issn)).toEqual(['1063-6692']);
    for (const bad of [null, {}, { message: null }, 'x']) expect(toHits(bad)).toEqual([]);
  });
  it('groups by publisher, looking at the name first', () => {
    expect(publisherOf('IEICE Transactions on Communications', 'Institute of Electrical and Electronics Engineers (IEEE)')).toBe('IEICE');
    expect(publisherOf('Journal of Information Processing', 'Information Processing Society of Japan')).toBe('IPSJ');
    expect(publisherOf('Computer Networks', 'Elsevier BV')).toBe('Elsevier');
    expect(publisherOf('ACM Computing Surveys', 'Association for Computing Machinery (ACM)')).toBe('ACM');
    expect(publisherOf('Sensors', 'MDPI AG')).toBe('MDPI');
    expect(publisherOf('Some Journal', 'Small Press')).toBeNull();
  });
  it('recognises an ISSN', () => {
    expect(['1063-6692', '2332-773x', ' 0916-8516 '].map(isIssn)).toEqual([true, true, true]);
    expect(['1063 6692', '10636692', 'IEEE'].map(isIssn)).toEqual([false, false, false]);
  });
});

describe('toIssues', () => {
  const w = (volume: string | undefined, issue: string | undefined, y: number, m?: number) => ({ volume, issue, published: { 'date-parts': [m ? [y, m] : [y]] } });
  it('groups articles by issue, newest first, and skips early access', () => {
    const issues = toIssues([
      w('32', '6', 2024, 12), w('32', '6', 2024, 12), w('32', '6', 2024, 11), w('32', '5', 2024, 10), w(undefined, undefined, 2025, 3),
      w('31', '10', 2023, 12), w('32', '10', 2024), w('', '1', 2024, 1),
    ]);
    expect(issues).toEqual([
      { volume: '32', issue: '6', date: '2024-12', articles: 3 },
      { volume: '32', issue: '5', date: '2024-10', articles: 1 },
      { volume: '32', issue: '10', date: '2024', articles: 1 },
      { volume: '31', issue: '10', date: '2023-12', articles: 1 },
    ]);
    expect(toIssues(Array.from({ length: 30 }, (_, i) => w(String(i), '1', 2000 + i, 1)), 12)).toHaveLength(12);
  });
  it('tells how long ago the latest issue came out', () => {
    const now = new Date(2026, 10, 4);
    expect(monthsSinceLatest([{ volume: '1', issue: '', date: '2024-12', articles: 1 }], now)).toBe(23);
    expect(monthsSinceLatest([{ volume: '1', issue: '', date: '2026-10', articles: 1 }], now)).toBe(1);
    expect(monthsSinceLatest([{ volume: '1', issue: '', date: '2025', articles: 1 }], now)).toBe(11);
    expect(monthsSinceLatest([], now)).toBeNull();
  });
});

describe('Japanese journals', () => {
  it('are found by Japanese name, English name or society', () => {
    expect(searchJp('情報処理学会論文誌').length).toBeGreaterThanOrEqual(5);
    expect(searchJp('電子情報通信学会').map((h) => h.name)).toHaveLength(4);
    expect(searchJp('IPSJ').length).toBeGreaterThanOrEqual(5);
    expect(searchJp('プログラミング')[0]).toMatchObject({ issn: '1882-7802', builtin: true });
    expect(searchJp('')).toEqual([]);
  });
  it('have unique keys and valid data to import', () => {
    expect(new Set(JP_JOURNALS.map((h) => h.data.venue.sourceKey)).size).toBe(JP_JOURNALS.length);
    for (const h of JP_JOURNALS) {
      expect(h.data.venue).toMatchObject({ kind: 'journal', source: 'catalog' });
      expect(h.data.venue.issn === '' || /^\d{4}-\d{3}[\dX]$/.test(h.data.venue.issn)).toBe(true);
      expect(h.siteUrl).toMatch(/^https:\/\//);
    }
  });
});

describe('unlistedVenues by kind', () => {
  const es = [
    entry({ id: 1, journal: 'Computer Networks' }), entry({ id: 2, journal: 'Computer Networks' }), entry({ id: 3, conference: 'PAM 2020' }),
    entry({ id: 4, journal: 'IEEE/ACM Transactions on Networking' }),
  ];
  it('separates journals from conferences', () => {
    expect(unlistedVenues(es, [], 8, 'journal').map((u) => u.name)).toEqual(['Computer Networks', 'IEEE/ACM Transactions on Networking']);
    expect(unlistedVenues(es, [], 8, 'conference').map((u) => u.name)).toEqual(['PAM']);
  });
});

describe('staleJournals', () => {
  it('picks journals with an ISSN that were not checked in the last week', async () => {
    const { staleJournals } = await import('../../src/web/venues/useAutoIssues');
    const v = (id: number, over: Record<string, unknown>) => ({
      id, kind: 'journal', acronym: '', name: 'J' + id, org: '', field: '', core: '', impactFactor: '', siteUrl: '', issn: '1234-5678',
      reviewTime: '', submitUrl: '', aliases: [], includeEntries: [], excludeEntries: [], issues: [], issuesCheckedAt: '', note: '', source: 'manual', sourceKey: '', archived: false, editions: [], ...over,
    }) as import('../../src/shared/venues').Venue;
    const now = new Date('2026-11-04T12:00:00Z');
    const list = [v(1, {}), v(2, { issuesCheckedAt: '2026-11-01' }), v(3, { issuesCheckedAt: '2026-10-20' }), v(4, { issn: '' }),
      v(5, { archived: true }), v(6, { kind: 'conference' })];
    expect(staleJournals(list, now).map((x) => x.id)).toEqual([1, 3]);
  });
});
