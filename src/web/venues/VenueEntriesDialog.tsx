import { useMemo } from 'react';
import { venueTitle, type Venue } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { navigate } from '../lib/router';
import { useAppData } from '../state/AppDataContext';
import { useLibrary } from '../state/LibraryContext';
import { explainEntries } from './format';

interface Props { venue: Venue | null; onClose: () => void }

/** 「台帳 N」の中身。どの論文を、なぜこの会議・論文誌のものとして数えたかを見せる */
export function VenueEntriesDialog({ venue, onClose }: Props) {
  return (
    <Modal open={venue !== null} onClose={onClose} id="programDialog">
      {venue && <Body venue={venue} onClose={onClose} />}
    </Modal>
  );
}

function Body({ venue, onClose }: { venue: Venue; onClose: () => void }) {
  const { data } = useAppData();
  const { selectSource, setQuery } = useLibrary();
  const matches = useMemo(() => explainEntries(venue, data.entries), [venue, data.entries]);
  const open = (id: number) => {
    selectSource({ kind: 'builtin', id: 'all' });
    setQuery((q) => ({ ...q, search: data.entries.find((e) => e.id === id)?.title ?? '' }));
    navigate({ name: 'library' });
    onClose();
  };
  return (
    <div className="inner">
      <h2>台帳にある {venueTitle(venue)} の論文</h2>
      <p className="vn-dialog-note">
        文献の「会議名」と「誌名」を、この{venue.kind === 'journal' ? '論文誌' : '会議'}の略称と正式名に照らして数えています。理由が合わないものがあれば、教えてください。
      </p>
      <ol className="vn-pl-list">
        {matches.map(({ entry, reason, text }) => (
          <li key={entry.id}>
            <span className="vn-pl-main">
              <button type="button" className="linkbtn vn-pl-title" onClick={() => open(entry.id)}>{entry.title}</button>
              <span className="vn-pl-authors">{[entry.year, text].filter(Boolean).join(' · ')}</span>
              <span className="vn-why">{reason}</span>
            </span>
          </li>
        ))}
      </ol>
      {!matches.length && <div className="vn-none">一致する論文はありません。</div>}
      <div className="dialog-actions">
        <button type="button" className="cancel" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}
