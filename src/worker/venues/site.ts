import { nextYearUrls, type SiteSearchResult, type Venue, type VenueEdition } from '../../shared/venues';
import { fetchPage } from './fetch-page';
import { isPublicUrl } from '../services/public-url';

export { isPublicUrl };

const CANDIDATES_MAX = 6;


/** その年のサイトの候補。近い年の開催のサイトから、年を置き換えて作る */
export function siteCandidates(venue: Venue, edition: VenueEdition): string[] {
  const others = venue.editions
    .filter((e) => e.id !== edition.id && e.siteUrl && e.year !== edition.year)
    .sort((a, b) => Math.abs(a.year - edition.year) - Math.abs(b.year - edition.year) || b.year - a.year);
  const out: string[] = [];
  for (const e of others) {
    for (const u of nextYearUrls(e.siteUrl, e.year, edition.year)) {
      if (!out.includes(u) && isPublicUrl(u)) out.push(u);
    }
    if (out.length >= CANDIDATES_MAX) break;
  }
  return out.slice(0, CANDIDATES_MAX);
}

/**
 * 候補を順に取得し、最初に見つかったサイトを返す。
 * 200 が返るだけでは足りない (無いページを入口へ転送するサイトがある) ので、本文にその年が出てくることも確かめる。
 */
export async function findSite(venue: Venue, edition: VenueEdition): Promise<SiteSearchResult> {
  const tried: string[] = [];
  for (const url of siteCandidates(venue, edition)) {
    tried.push(url);
    const res = await fetchPage(url);
    if (res.status === 200 && res.text.includes(String(edition.year))) return { siteUrl: url, tried };
  }
  return { siteUrl: '', tried };
}
