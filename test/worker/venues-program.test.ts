import { describe, expect, it } from 'vitest';
import type { EditionProgram, VenueData } from '../../src/shared/venues';
import { findProgramLink, parseAiProgram, parseTruncatedArray, parseUsenix, usenixProgramUrl } from '../../src/worker/venues/program';
import { mockFetch } from './fetch-mock';
import { call, type ErrorBody } from './request';

/** USENIX のプログラムのページと同じ形の HTML (内容は架空) */
const paper = (slug: string, title: string, people: string) => `<div class="field-item odd"><article id="node-1" class="node node-paper view-mode-schedule">
  <h2>
    <a href="/conference/foo25/presentation/${slug}">${title}</a>
  </h2>
  <div class="content"><div class="required-fields group-text-wrapper field-group-html-element"><div class="field field-name-field-paper-people-text field-type-text-long field-label-hidden"><div class="field-items field-items"><div class="field-item odd"><p>${people}</p></div></div></div></div></div>
</article></div>`;
const USENIX = `<html><body><article class="node node-session"><h2>Session 1</h2></article>
${paper('a', 'Fast &amp; Safe Packet Processing', 'Ann Lee, <em>MIT;</em> Bo Chen and Cy Park, <em>Tsinghua University</em>')}
${paper('b', 'Another Paper', 'Dee Kim, <em>KAIST</em>')}
<article class="node node-keynote"><h2><a href="/conference/foo25/presentation/keynote">Keynote</a></h2></article></body></html>`;

describe('USENIX program', () => {
  it('builds the program URL from the conference site', () => {
    expect(usenixProgramUrl('https://www.usenix.org/conference/nsdi25')).toBe('https://www.usenix.org/conference/nsdi25/technical-sessions');
    expect(usenixProgramUrl('https://usenix.org/conference/usenixsecurity25/call-for-papers')).toBe('https://www.usenix.org/conference/usenixsecurity25/technical-sessions');
    expect(usenixProgramUrl('https://www.usenix.org/')).toBeNull();
    expect(usenixProgramUrl('https://evil.example/conference/nsdi25')).toBeNull();
  });
  it('reads titles, authors without affiliations and links', () => {
    expect(parseUsenix(USENIX)).toEqual([
      { title: 'Fast & Safe Packet Processing', authors: 'Ann Lee, Bo Chen, Cy Park', doi: '', url: 'https://www.usenix.org/conference/foo25/presentation/a' },
      { title: 'Another Paper', authors: 'Dee Kim', doi: '', url: 'https://www.usenix.org/conference/foo25/presentation/b' },
    ]);
    expect(parseUsenix('')).toEqual([]);
  });
  it('reads a hostile page in a short time', () => {
    for (const html of ['<article'.repeat(200_000), '<article class="node-paper"><h2>'.repeat(40_000), `${'<article class="node node-paper">field-name-field-paper-people-text'.repeat(20_000)}`]) {
      const t0 = Date.now();
      parseUsenix(html);
      expect(Date.now() - t0).toBeLessThan(1500);
    }
  });
});

describe('findProgramLink', () => {
  const top = `<nav><a href="submit/papers.php">Call for Papers: MICRO 2026</a><a href="#">Program</a>
    <a href="program/">Main Program</a><a href="program/workshops-new.php">Workshops &amp; Tutorials</a>
    <a href="committees/pc.php">Program Committee</a><a href="submit/artifacts.php">Information on Artifact Evaluation for Accepted Papers</a><a href="https://other.example/program">Program</a></nav>`;
  it('follows the main program on the same site', () => {
    expect(findProgramLink(top, 'https://microarch.org/micro59/')).toBe('https://microarch.org/micro59/program/');
  });
  it('prefers the accepted papers list and ignores other sites', () => {
    const html = top + '<a href="/micro59/accepted.html">Accepted Papers</a>';
    expect(findProgramLink(html, 'https://microarch.org/micro59/')).toBe('https://microarch.org/micro59/accepted.html');
    expect(findProgramLink('<a href="https://evil.example/program">Program</a><a href="javascript:alert(1)">Program</a>', 'https://a.example/')).toBeNull();
    expect(findProgramLink('', 'https://a.example/')).toBeNull();
  });
});

describe('parseTruncatedArray', () => {
  it('reads an answer that was cut off at the length limit', () => {
    expect(parseTruncatedArray('[{"title":"A"},{"title":"B"},{"title":"C')).toEqual([{ title: 'A' }, { title: 'B' }]);
    expect(parseTruncatedArray('```json\n[{"title":"A"}]\n```')).toEqual([{ title: 'A' }]);
    expect(parseTruncatedArray('no list here')).toEqual([]);
  });
});

describe('parseAiProgram', () => {
  it('keeps only titles', () => {
    expect(parseAiProgram([{ title: ' A  Study ', authors: 'X, Y' }, { title: 'x' }, null, 'str', { authors: 'no title' }])).toEqual([
      { title: 'A Study', authors: 'X, Y', doi: '', url: '' },
    ]);
    expect(parseAiProgram({})).toEqual([]);
  });
});

describe('program routes', () => {
  type Data = VenueData & ErrorBody & { id?: number };
  const seed = async (siteUrl: string) => {
    const vid = (await call<Data>('POST', '/api/venues', { kind: 'conference', acronym: 'FOO', name: 'Foo Conference' })).json.id!;
    const eid = (await call<Data>('POST', `/api/venues/${vid}/editions`, { year: 2025, siteUrl, deadlines: [] })).json.id!;
    return { vid, eid };
  };

  it('stores a program from Crossref, counts it and replaces it', async () => {
    const { eid } = await seed('');
    expect((await call<EditionProgram>('GET', `/api/venues/editions/${eid}/program`)).json).toEqual({ source: '', fetchedAt: '', papers: [] });
    const papers = [
      { title: 'A', authors: 'X', doi: '10.1145/1.2', url: 'https://doi.org/10.1145/1.2' },
      { title: 'B', authors: '', doi: 'not-a-doi', url: 'javascript:alert(1)' }, { title: 'a', authors: '', doi: '', url: '' }, { title: '  ' },
    ];
    const r = await call<EditionProgram & Data>('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers });
    expect(r.status).toBe(200);
    expect(r.json.papers).toEqual([
      { title: 'A', authors: 'X', doi: '10.1145/1.2', url: 'https://doi.org/10.1145/1.2' }, { title: 'B', authors: '', doi: '', url: '' },
    ]);
    expect(r.json.source).toBe('crossref');
    expect(r.json.venues[0]!.editions[0]).toMatchObject({ programCount: 2, programSource: 'crossref' });
    const again = await call<EditionProgram>('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers: [{ title: 'C' }] });
    expect(again.json.papers.map((p) => p.title)).toEqual(['C']);
    expect((await call('PUT', `/api/venues/editions/${eid}/program`, { source: 'ai', papers: [] })).status).toBe(400);
    expect((await call('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers: Array(1501).fill({ title: 'x' }) })).status).toBe(400);
    expect((await call('GET', '/api/venues/editions/999/program')).status).toBe(404);
  });

  it('reads a USENIX program page and keeps the program when the edition is saved', async () => {
    const { eid } = await seed('https://www.usenix.org/conference/foo25');
    const calls = mockFetch([{ match: 'usenix.org/conference/foo25/technical-sessions', body: USENIX }]);
    const r = await call<EditionProgram & Data>('POST', `/api/venues/editions/${eid}/program/fetch`, {});
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ source: 'usenix' });
    expect(r.json.papers.map((p) => p.title)).toEqual(['Fast & Safe Packet Processing', 'Another Paper']);
    expect(calls).toEqual(['https://www.usenix.org/conference/foo25/technical-sessions']);
    await call('PUT', `/api/venues/editions/${eid}`, { year: 2025, siteUrl: 'https://www.usenix.org/conference/foo25', place: 'Somewhere', deadlines: [] });
    expect((await call<EditionProgram>('GET', `/api/venues/editions/${eid}/program`)).json.papers).toHaveLength(2);
  });

  it('asks the AI for other sites and reports pages without a program', async () => {
    const { eid } = await seed('https://foo.example/2025/');
    const page = '<html><body><h1>Accepted Papers</h1><ul><li>Paper One by A. Author</li><li>Paper Two by B. Author</li></ul></body></html>';
    mockFetch([
      { match: 'foo.example/accepted', body: page },
      { match: 'api.anthropic.com', body: { content: [{ type: 'text', text: '[{"title":"Paper One","authors":"A. Author"},{"title":"Paper Two","authors":"B. Author"}]' }] } },
    ]);
    const r = await call<EditionProgram>('POST', `/api/venues/editions/${eid}/program/fetch`, { url: 'https://foo.example/accepted', provider: 'claude' });
    expect(r.json).toMatchObject({ source: 'ai' });
    expect(r.json.papers.map((p) => p.title)).toEqual(['Paper One', 'Paper Two']);
    mockFetch([{ match: 'foo.example', body: page }, { match: 'api.anthropic.com', body: { content: [{ type: 'text', text: '[]' }] } }]);
    expect((await call<ErrorBody>('POST', `/api/venues/editions/${eid}/program/fetch`, { url: 'https://foo.example/x', provider: 'claude' })).status).toBe(422);
    expect((await call<ErrorBody>('POST', `/api/venues/editions/${eid}/program/fetch`, { url: 'http://127.0.0.1/' })).status).toBe(400);
    // 失敗しても、前のプログラムは残る
    expect((await call<EditionProgram>('GET', `/api/venues/editions/${eid}/program`)).json.papers).toHaveLength(2);
  });

  it('saves a long program in one go, in order', async () => {
    const { eid } = await seed('');
    const papers = Array.from({ length: 650 }, (_, i) => ({ title: `Paper ${i}`, authors: `A${i}`, doi: `10.1145/1.${i}`, url: '' }));
    const r = await call<EditionProgram & Data>('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers });
    expect(r.status).toBe(200);
    expect(r.json.papers).toHaveLength(650);
    expect(r.json.papers[0]).toEqual({ title: 'Paper 0', authors: 'A0', doi: '10.1145/1.0', url: '' });
    expect(r.json.papers[649]!.title).toBe('Paper 649');
    expect(r.json.venues[0]!.editions[0]!.programCount).toBe(650);
    const again = await call<EditionProgram>('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers: papers.slice(0, 3) });
    expect(again.json.papers.map((p) => p.title)).toEqual(['Paper 0', 'Paper 1', 'Paper 2']);
  });

  it('follows the program link from a top page', async () => {
    const { eid } = await seed('https://conf.example/2026/');
    const calls = mockFetch([
      { match: 'conf.example/2026/program/', body: '<h1>Main Program</h1><p>Session 1</p><p>Paper One</p><p>Paper Two</p>' },
      { match: 'conf.example/2026/', body: '<a href="program/">Main Program</a><a href="cfp.html">Call for Papers</a>' },
      { match: 'api.anthropic.com', body: { content: [{ type: 'text', text: '[{"title":"Paper One","authors":""},{"title":"Paper Two","authors":""}]' }] } },
    ]);
    const r = await call<EditionProgram & { pageUrl: string }>('POST', `/api/venues/editions/${eid}/program/fetch`, { provider: 'claude' });
    expect(r.status).toBe(200);
    expect(r.json.pageUrl).toBe('https://conf.example/2026/program/');
    expect(r.json.papers).toHaveLength(2);
    expect(calls.filter((u) => u.includes('conf.example'))).toEqual(['https://conf.example/2026/', 'https://conf.example/2026/program/']);
  });

  it('deletes the program with its edition', async () => {
    const { vid, eid } = await seed('');
    await call('PUT', `/api/venues/editions/${eid}/program`, { source: 'crossref', papers: [{ title: 'A' }] });
    await call('DELETE', `/api/venues/${vid}`);
    expect((await call('GET', `/api/venues/editions/${eid}/program`)).status).toBe(404);
  });
});
