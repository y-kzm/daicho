import { useEffect, useRef } from 'react';
import type { Venue } from '../../shared/venues';
import { useAppData } from '../state/AppDataContext';
import { useIssueRefresh } from './useIssues';

/** この日数より前に確認した論文誌は、画面を開いたときに確認し直す */
export const ISSUES_STALE_DAYS = 7;

/** 確認し直す論文誌 (ISSN があり、未確認か、確認から日が経っているもの) */
export function staleJournals(venues: readonly Venue[], now: Date): Venue[] {
  const limit = new Date(now.getTime() - ISSUES_STALE_DAYS * 86400000).toISOString().slice(0, 10);
  return venues.filter((v) => v.kind === 'journal' && !v.archived && v.issn && (!v.issuesCheckedAt || v.issuesCheckedAt < limit));
}

/** 論文誌の画面を開いたときに、古くなった号の情報を 1 件ずつ裏で確認する (失敗は通知しない) */
export function useAutoIssues(venues: readonly Venue[], active: boolean): void {
  const { refresh } = useIssueRefresh();
  const { data } = useAppData();
  const enabled = data.automation.issuesOnOpen;
  const started = useRef(false);
  useEffect(() => {
    // 設定の画面で止めた場合は動かない
    if (!active || !enabled || started.current) return;
    started.current = true;
    const todo = staleJournals(venues, new Date());
    let alive = true;
    void (async () => {
      for (const v of todo) {
        if (!alive) return;
        await refresh(v, true);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 画面を開いたときに 1 回だけ
  }, [active, enabled]);
}
