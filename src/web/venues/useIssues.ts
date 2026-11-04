import { useCallback, useState } from 'react';
import type { Venue } from '../../shared/venues';
import { useToast } from '../state/useToast';
import { venuesApi } from './api';
import { fetchIssues } from './crossref';
import { useVenues } from './VenuesContext';

/** 論文誌の最近の号を Crossref から取得して保存する */
export function useIssueRefresh() {
  const { apply } = useVenues();
  const toast = useToast();
  const [busyId, setBusyId] = useState<number | null>(null);
  const refresh = useCallback(async (v: Pick<Venue, 'id' | 'issn'>, quiet = false): Promise<boolean> => {
    if (!v.issn) {
      if (!quiet) toast('ISSN が無いので、号の情報を取得できません。編集で ISSN を入れてください。', true);
      return false;
    }
    setBusyId(v.id);
    try {
      const issues = await fetchIssues(v.issn);
      apply(await venuesApi.setIssues(v.id, issues));
      if (!quiet) toast(issues.length ? `最近の号を ${issues.length} 件取得しました` : 'Crossref に号の情報がありませんでした');
      return true;
    } catch (err) {
      if (!quiet) toast((err as Error).message, true);
      return false;
    } finally {
      setBusyId(null);
    }
  }, [apply, toast]);
  return { refresh, busyId };
}
