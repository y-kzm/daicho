import { useEffect, useState } from 'react';
import type { JournalIssue, ProgramPaper, Venue } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { fetchIssuePapers } from './crossref';
import { issueName, issueYm } from './JournalIssues';
import { PaperList } from './PaperList';

interface Props { venue: Venue; issue: JournalIssue | null; onClose: () => void }

/** 論文誌の 1 号の目次。Crossref からその場で取得する (保存しない) */
export function IssueDialog({ venue, issue, onClose }: Props) {
  return (
    <Modal open={issue !== null} onClose={onClose} id="programDialog">
      {issue && <Body key={`${issue.volume}-${issue.issue}`} venue={venue} issue={issue} onClose={onClose} />}
    </Modal>
  );
}

function Body({ venue, issue, onClose }: { venue: Venue; issue: JournalIssue; onClose: () => void }) {
  const [papers, setPapers] = useState<ProgramPaper[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    fetchIssuePapers(venue.issn, issue).then(
      (p) => { if (alive) setPapers(p); },
      (err: Error) => { if (alive) setError(err.message); },
    );
    return () => { alive = false; };
  }, [venue.issn, issue]);
  return (
    <div className="inner">
      <h2>{venue.acronym || venue.name} {issueName(issue.volume, issue.issue)} ({issueYm(issue.date)})</h2>
      <p className="vn-dialog-note">Crossref から取得した、この号の論文です。</p>
      {error && <div className="df-note">{error}</div>}
      {!papers && !error && <div className="df-note"><span className="spin" />読み込んでいます…</div>}
      {papers && <PaperList papers={papers} venue={venue} year={Number(issue.date.slice(0, 4))} />}
      <div className="dialog-actions">
        <button type="button" className="cancel" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}
