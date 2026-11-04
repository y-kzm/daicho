import { daysUntil, editionTitle, monthsSinceLatest, STALLED_MONTHS, venueTitle, type UpcomingDeadline, type Venue } from '../../shared/venues';
import { issueName, issueYm } from './JournalIssues';
import { localWhen, remaining, urgency } from './format';

interface Props {
  venue: Venue;
  next: UpcomingDeadline | undefined;
  papers: number;
  now: Date;
  selected: boolean;
  onSelect: () => void;
}

/** 論文誌の一覧の 1 行。出版社と最新号、特集号の締切を並べる */
export function JournalRow({ venue: v, next, papers, now, selected, onSelect }: Props) {
  const days = next ? daysUntil(next.at, now) : 0;
  const latest = v.issues[0];
  const months = monthsSinceLatest(v.issues, now);
  const stalled = months !== null && months > STALLED_MONTHS;
  return (
    <button type="button" className={'vn-row' + (selected ? ' on' : '')} aria-pressed={selected} onClick={onSelect}>
      <span className="vn-row-top">
        <span className="vn-row-main">
          <span className="vn-acr" title={v.name}>{venueTitle(v)}</span>
          {v.acronym && v.name !== v.acronym && <span className="vn-name">{v.name}</span>}
        </span>
        {/* 値が無い行でも列の位置がずれないように、列は常に置く */}
        <span className="vn-row-meta vn-cols">
          <span className="vn-col org" title={v.org || undefined}><span className="vn-ellip">{v.org}</span></span>
          <span className="vn-col rank">{v.impactFactor && <span className="pill if">IF {v.impactFactor}</span>}</span>
          <span className="vn-col papers">
            {papers > 0 && <span className="vn-papers" title="台帳にある、この論文誌の論文">台帳 {papers}</span>}
          </span>
        </span>
      </span>
      <span className="vn-facts">
        <span className={'vn-fact' + (latest ? (stalled ? ' stalled' : '') : ' none')}>
          <span className="vn-fact-k">最新号</span>
          {latest ? (
            <>
              <span className="vn-fact-v">{issueYm(latest.date)}</span>
              <span className="vn-fact-place">{issueName(latest.volume, latest.issue)}</span>
              {stalled && <span className="vn-fact-left">止まっている</span>}
            </>
          ) : <span className="vn-fact-v">{v.issuesCheckedAt ? '号の情報なし' : '未確認'}</span>}
        </span>
        <span className={'vn-fact' + (next ? ' ' + urgency(days) : ' none')}>
          <span className="vn-fact-k">特集号</span>
          {next ? (
            <>
              <span className="vn-fact-v">{localWhen(next.at, next.at.getFullYear() !== now.getFullYear())}</span>
              <span className="vn-fact-left">{remaining(days)}</span>
              <span className="vn-fact-place">{next.edition.label || editionTitle(v, next.edition)}</span>
            </>
          ) : <span className="vn-fact-v">募集中のものは未登録</span>}
        </span>
      </span>
    </button>
  );
}
