import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchIssuePapers, fetchProceedings, findProceedings, plainTitle, toPapers } from '../../src/web/venues/crossref';
import { entryFromPaper, libraryIndex } from '../../src/web/venues/library-link';
import { entry } from './helpers';

afterEach(() => vi.unstubAllGlobals());

const serve = (handler: (url: string) => unknown) => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(u); return new Response(JSON.stringify(handler(u)), { status: 200 }); }));
  return urls;
};

describe('Crossref papers', () => {
  it('cleans titles and joins authors', () => {
    expect(plainTitle('<i>PMap</i>\n  : Reinforcement Learning')).toBe('PMap : Reinforcement Learning');
    expect(plainTitle('Smart &amp;amp; Green, M&#252;ller &uuml; &bogus; &#xD800;')).toBe('Smart & Green, Müller ü &bogus; &#xD800;');
    expect(toPapers([{ title: ['T'], author: [{ given: 'Lars', family: 'W&uuml;strich' }] }])[0]!.authors).toBe('Lars Wüstrich');
    expect(toPapers([{ title: ['A <b>Study</b>'], DOI: '10.1/x', author: [{ given: 'Ann', family: 'Lee' }, { name: 'Team X' }] }, { title: [] }])).toEqual([
      { title: 'A Study', authors: 'Ann Lee, Team X', doi: '10.1/x', url: 'https://doi.org/10.1/x' },
    ]);
  });

  it('finds the proceedings of the year that belong to the venue', async () => {
    const urls = serve(() => ({ message: { items: [
      ...Array(5).fill({ 'container-title': ['Proceedings of the 2023 ACM on Internet Measurement Conference'] }),
      ...Array(9).fill({ 'container-title': ['Proceedings of the 2022 ACM on Internet Measurement Conference'] }),
      ...Array(3).fill({ 'container-title': ['2023 IEEE Some Other Conference'] }),
      ...Array(20).fill({ 'container-title': ['2023 IEEE International Multi-Conference on Smart Systems (IMC-SSGP)'] }),
    ] } }));
    expect(await findProceedings({ acronym: 'IMC', name: 'Internet Measurement Conference' }, 2023)).toEqual([
      'Proceedings of the 2023 ACM on Internet Measurement Conference', '2023 IEEE International Multi-Conference on Smart Systems (IMC-SSGP)',
    ]);
    expect(urls.some((u) => u.includes('filter=type:proceedings-article,from-pub-date:2022-01-01,until-pub-date:2024-12-31'))).toBe(true);
  });

  it('takes only the articles of the issue, with valid dates', async () => {
    const urls = serve(() => ({ message: { items: [
      { title: ['In issue'], volume: '32', issue: '6' }, { title: ['Other issue'], volume: '32', issue: '5' }, { title: ['Early access'] },
    ] } }));
    const r = await fetchIssuePapers('1063-6692', { volume: '32', issue: '6', date: '2024-02', articles: 2 });
    expect(r.map((p) => p.title)).toEqual(['In issue']);
    expect(urls[0]).toContain('from-pub-date:2023-08-01,until-pub-date:2024-02-29');
    await fetchIssuePapers('1063-6692', { volume: '32', issue: '6', date: '2024', articles: 2 });
    expect(urls[1]).toContain('from-pub-date:2023-07-01,until-pub-date:2024-12-31');
  });
});

describe('fetchProceedings', () => {
  it('follows the cursor for large proceedings', async () => {
    let n = 0;
    const urls = serve(() => {
      n++;
      return { message: { 'total-results': 1500, 'next-cursor': 'c' + n, items: Array.from({ length: n === 1 ? 1000 : 500 }, (_, i) => ({ title: [`P${n}-${i}`] })) } };
    });
    const r = await fetchProceedings('Proceedings of the Big Conference 2025');
    expect(r).toMatchObject({ total: 1500 });
    expect(r.papers).toHaveLength(1500);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain('filter=container-title:Proceedings%20of%20the%20Big%20Conference%202025,type:proceedings-article');
    expect(urls[1]).toContain('cursor=c1');
  });
  it('searches by name and keeps exact matches when the name has a comma', async () => {
    const ct = '2023 Design, Automation & Test in Europe Conference & Exhibition (DATE)';
    const urls = serve(() => ({ message: { 'total-results': 3, items: [
      { title: ['In'], 'container-title': [ct] }, { title: ['Out'], 'container-title': ['2022 Design, Automation & Test in Europe'] },
    ] } }));
    const r = await fetchProceedings(ct);
    expect(r.papers.map((p) => p.title)).toEqual(['In']);
    expect(urls[0]).toContain('query.container-title=');
    expect(urls[0]).not.toContain('filter=container-title:');
  });
});

describe('library link', () => {
  it('finds papers already in the library by DOI or title', () => {
    const find = libraryIndex([entry({ id: 1, doi: '10.1145/ABC', title: 'X' }), entry({ id: 2, title: 'Coarse-grained Inference of BGP Community Intent' })]);
    expect(find({ title: 'unrelated', authors: '', doi: '10.1145/abc', url: '' })?.id).toBe(1);
    expect(find({ title: 'Coarse-Grained Inference of BGP Community Intent.', authors: '', doi: '', url: '' })?.id).toBe(2);
    expect(find({ title: 'Short', authors: '', doi: '', url: '' })).toBeUndefined();
  });
  it('builds an entry for a conference paper and a journal article', () => {
    const conf = { kind: 'conference' as const, acronym: 'IMC', name: 'ACM Internet Measurement Conference', core: 'A', impactFactor: '', org: 'ACM' };
    expect(entryFromPaper({ title: 'T', authors: '', doi: '10.1/x', url: 'https://doi.org/10.1/x' }, conf, 2023)).toMatchObject({
      title: 'T', doi: '10.1/x', year: '2023', conference: 'IMC', core: 'A', journal: '', kind: 'paper', read: '未読', url: '',
    });
    const jr = { kind: 'journal' as const, acronym: 'ToN', name: 'IEEE/ACM Transactions on Networking', core: '', impactFactor: '3.7', org: 'IEEE' };
    expect(entryFromPaper({ title: 'T', authors: '', doi: '', url: 'https://x.example/p' }, jr, 2024, { title: 'T2', year: '2025' })).toMatchObject({
      title: 'T2', year: '2025', journal: 'IEEE/ACM Transactions on Networking', impactFactor: '3.7', conference: '', url: 'https://x.example/p',
    });
  });
});

describe('fetchRecentPapers', () => {
  it('lists recent articles newest first, with the month and the issue or early access', async () => {
    const { fetchRecentPapers } = await import('../../src/web/venues/crossref');
    const urls = serve(() => ({ message: { items: [
      { title: ['Early'], DOI: '10.1/a', published: { 'date-parts': [[2026, 11]] } },
      { title: ['In issue'], DOI: '10.1/b', volume: '34', issue: '5', published: { 'date-parts': [[2026, 10]] } },
      { title: ['Volume only'], volume: '44', published: { 'date-parts': [[2026]] } },
    ] } }));
    const r = await fetchRecentPapers('2998-4157');
    expect(r.map((p) => [p.title, p.date, p.where])).toEqual([['Early', '2026-11', ''], ['In issue', '2026-10', 'Vol. 34 No. 5'], ['Volume only', '2026', 'Vol. 44']]);
    expect(urls[0]).toContain('/journals/2998-4157/works?filter=type:journal-article&sort=published&order=desc&rows=100');
  });
});
