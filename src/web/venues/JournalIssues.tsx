import { useState } from 'react';
import { monthsSinceLatest, STALLED_MONTHS, type JournalIssue, type Venue } from '../../shared/venues';
import { IssueDialog } from './IssueDialog';
import { useIssueRefresh } from './useIssues';

const SHOWN = 6;

export const issueYm = (d: string): string => (d.length > 4 ? `${d.slice(0, 4)}/${Number(d.slice(5, 7))}` : d);
export const issueName = (v: string, n: string): string => `Vol. ${v}${n ? ` No. ${n}` : ''}`;

/** 論文誌の詳細パネルの「最近の号」 */
export function JournalIssues({ venue, now }: { venue: Venue; now: Date }) {
  const { refresh, busyId } = useIssueRefresh();
  const [open, setOpen] = useState<JournalIssue | null>(null);
  const months = monthsSinceLatest(venue.issues, now);
  const stalled = months !== null && months > STALLED_MONTHS;
  return (
    <section className="dp-sec">
      <h3>最近の号</h3>
      {!venue.issues.length ? (
        <div className="df-note">
          {venue.source === 'catalog' && !venue.issn
            ? 'この論文誌の号の情報は、公開データにありません。論文誌のサイトで確認してください。'
            : venue.issuesCheckedAt ? 'Crossref に号の情報がありませんでした。' : 'まだ確認していません。'}
        </div>
      ) : (
        <>
          {stalled && (
            <div className="df-note vn-stalled" role="note">
              {Math.floor(months / 12)} 年以上、新しい号が出ていません。改名か廃刊の可能性があります。
            </div>
          )}
          <table className="vn-issues">
            <thead><tr><th>号</th><th>出た月</th><th>論文</th></tr></thead>
            <tbody>
              {venue.issues.slice(0, SHOWN).map((i) => (
                <tr key={`${i.volume}-${i.issue}`}>
                  <td>
                    <button type="button" className="linkbtn" title="この号の論文を見る" onClick={() => setOpen(i)}>{issueName(i.volume, i.issue)}</button>
                  </td>
                  <td>{issueYm(i.date)}</td>
                  <td>{i.articles}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="vn-ed-actions">
        {venue.issn && (
          <button type="button" className="sbtn" disabled={busyId === venue.id} onClick={() => void refresh(venue)}>
            {busyId === venue.id ? '確認中…' : '最新の号を確認'}
          </button>
        )}
        {venue.issuesCheckedAt && <span className="vn-src-date">確認した日 {venue.issuesCheckedAt}</span>}
      </div>
      {venue.issues.length > 0 && <div className="vn-src-date">号を押すと、その号の論文の一覧が開きます。</div>}
      <IssueDialog venue={venue} issue={open} onClose={() => setOpen(null)} />
    </section>
  );
}
