import type { Venue, VenueInput } from '../../shared/venues';

/** 保存済みの会議・論文誌を、PUT /api/venues/:id に送る形にする */
export function toVenueInput(v: Venue, patch: Partial<VenueInput> = {}): VenueInput {
  return {
    kind: v.kind, acronym: v.acronym, name: v.name, org: v.org, field: v.field, core: v.core, impactFactor: v.impactFactor,
    siteUrl: v.siteUrl, issn: v.issn, reviewTime: v.reviewTime, submitUrl: v.submitUrl, aliases: [...v.aliases],
    note: v.note, source: v.source, sourceKey: v.sourceKey, ...patch,
  };
}
