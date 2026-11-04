import type { Entry, EntryInput } from '../../shared/types';
import type { ProgramPaper, Venue } from '../../shared/venues';

const normTitle = (t: string): string => t.toLowerCase().replace(/[^a-z0-9぀-ヿ一-鿿]+/g, '');
const normDoi = (d: string): string => d.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');

/** 台帳にある論文を、DOI か題名で探す関数を作る */
export function libraryIndex(entries: readonly Entry[]): (p: ProgramPaper) => Entry | undefined {
  const byDoi = new Map<string, Entry>();
  const byTitle = new Map<string, Entry>();
  for (const e of entries) {
    if (e.doi) byDoi.set(normDoi(e.doi), e);
    const t = normTitle(e.title);
    if (t.length >= 10) byTitle.set(t, e);
  }
  return (p) => (p.doi ? byDoi.get(normDoi(p.doi)) : undefined) ?? byTitle.get(normTitle(p.title));
}

/** プログラムの 1 本から、台帳に入れる内容を作る (DOI の情報が取れた場合は、そちらを優先する) */
export function entryFromPaper(
  p: ProgramPaper, venue: Pick<Venue, 'kind' | 'acronym' | 'name' | 'core' | 'impactFactor' | 'org'>, year: number,
  meta?: { title?: string; year?: string; journal?: string; conference?: string; publisher?: string; country?: string; url?: string; bibkeySuggestion?: string },
): EntryInput {
  const journal = venue.kind === 'journal';
  return {
    tags: [], title: meta?.title || p.title, summary: '', url: meta?.url || (p.doi ? '' : p.url), doi: p.doi, year: meta?.year || String(year),
    country: meta?.country ?? '', publisher: meta?.publisher || venue.org,
    journal: journal ? (meta?.journal || venue.name) : (meta?.journal ?? ''),
    impactFactor: journal ? venue.impactFactor : '',
    conference: journal ? '' : (meta?.conference || venue.acronym || venue.name),
    core: journal ? '' : venue.core,
    bibkey: meta?.bibkeySuggestion ?? '', read: '未読', note: '', kind: 'paper', docStatus: '',
  };
}
