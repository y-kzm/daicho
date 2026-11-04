import { useEffect, useState } from 'react';
import type { ProgramPaper, Venue } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { fetchRecentPapers } from './crossref';
import { issueYm } from './JournalIssues';
import { PaperList } from './PaperList';

/** 詳細パネルにそのまま出す本数 */
const INLINE = 6;
const isWeb = (u: string): boolean => /^https?:\/\//i.test(u);

/** 論文誌の詳細パネルの「最近の論文」。開いたときに Crossref から取得する (保存しない) */
export function RecentPapers({ venue }: { venue: Venue }) {
  const [papers, setPapers] = useState<ProgramPaper[] | null>(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!venue.issn) return;
    let alive = true;
    setPapers(null);
    setError('');
    fetchRecentPapers(venue.issn).then(
      (p) => { if (alive) setPapers(p); },
      (err: Error) => { if (alive) setError(err.message); },
    );
    return () => { alive = false; };
  }, [venue.issn]);
  if (!venue.issn) return null;
  const year = Number(papers?.[0]?.date?.slice(0, 4)) || new Date().getFullYear();
  return (
    <section className="dp-sec">
      <h3>最近の論文</h3>
      {error && <div className="df-note">{error}</div>}
      {!papers && !error && <div className="df-note"><span className="spin" />Crossref から取得しています…</div>}
      {papers && !papers.length && <div className="df-note">Crossref に論文の情報がありませんでした。</div>}
      {papers && papers.length > 0 && (
        <>
          <ol className="vn-rp">
            {papers.slice(0, INLINE).map((p, i) => (
              <li key={i}>
                {isWeb(p.url) ? <a href={p.url} target="_blank" rel="noopener">{p.title}</a> : <span>{p.title}</span>}
                <span className="vn-rp-meta">{[p.date && issueYm(p.date), p.where || '早期公開'].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ol>
          <button type="button" className="sbtn" onClick={() => setAll(true)}>最近の {papers.length} 本を一覧で見る</button>
        </>
      )}
      <Modal open={all} onClose={() => setAll(false)} id="programDialog">
        {all && papers && (
          <div className="inner">
            <h2>{venue.acronym || venue.name} の最近の論文</h2>
            <p className="vn-dialog-note">Crossref から取得した、最近出た論文です (新しい順、早期公開を含む)。</p>
            <PaperList papers={papers} venue={venue} year={year} />
            <div className="dialog-actions">
              <button type="button" className="cancel" onClick={() => setAll(false)}>閉じる</button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
