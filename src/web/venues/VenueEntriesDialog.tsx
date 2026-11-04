import { useMemo, useState } from 'react';
import type { Entry } from '../../shared/types';
import { venueTitle, type Venue } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { navigate } from '../lib/router';
import { useAppData } from '../state/AppDataContext';
import { useLibrary } from '../state/LibraryContext';
import { venuesApi } from './api';
import { excludedEntries, explainEntries } from './format';
import { isVenueName, stem } from './match';
import { toVenueInput } from './venue-input';
import { useVenues } from './VenuesContext';

interface Props { venue: Venue | null; onClose: () => void }

/**
 * 「台帳 N」の中身。どの論文を、なぜこの会議・論文誌のものとして数えたかを見せ、手で直せるようにする
 * (違う論文を外す、論文に書かれた別の名前を別名として足す)
 */
export function VenueEntriesDialog({ venue, onClose }: Props) {
  return (
    <Modal open={venue !== null} onClose={onClose} id="programDialog">
      {venue && <Body venueId={venue.id} onClose={onClose} />}
    </Modal>
  );
}

const LIMIT = 15;

function Body({ venueId, onClose }: { venueId: number; onClose: () => void }) {
  const { data: library } = useAppData();
  const { data, run } = useVenues();
  const { selectSource, setQuery } = useLibrary();
  const [q, setQ] = useState('');
  // 保存のたびに最新の内容を使う (閉じずに続けて直せるように)
  const venue = data.venues.find((v) => v.id === venueId);
  const matches = useMemo(() => (venue ? explainEntries(venue, library.entries) : []), [venue, library.entries]);
  const excluded = useMemo(() => (venue ? excludedEntries(venue, library.entries) : []), [venue, library.entries]);
  // 台帳に書かれている会議名・誌名のうち、まだこの会議に数えていないもの (別名の候補)
  const names = useMemo(() => {
    const counted = new Set(matches.map((m) => m.entry.id));
    const by = new Map<string, Entry[]>();
    for (const e of library.entries) {
      if (e.kind !== 'paper' || counted.has(e.id)) continue;
      const raw = (e.journal || e.conference).trim();
      if (!raw || !isVenueName(raw)) continue;
      const k = stem(raw);
      if (k.length < 2) continue;
      by.set(k, [...(by.get(k) ?? []), e]);
    }
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return [...by.entries()].filter(([k]) => words.every((w) => k.toLowerCase().includes(w)))
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, LIMIT);
  }, [library.entries, matches, q]);
  if (!venue) return null;

  const link = (e: Entry, how: 'include' | 'exclude' | 'auto', done: string) => void run(() => venuesApi.setEntryLink(venue.id, e.id, how), done);
  const setAliases = (aliases: string[], done: string) => void run(() => venuesApi.update(venue.id, toVenueInput(venue, { aliases })), done);
  const openEntry = (e: Entry) => {
    selectSource({ kind: 'builtin', id: 'all' });
    setQuery((cur) => ({ ...cur, search: e.title }));
    navigate({ name: 'library' });
    onClose();
  };
  const what = venue.kind === 'journal' ? '論文誌' : '会議';

  return (
    <div className="inner">
      <h2>台帳にある {venueTitle(venue)} の論文 ({matches.length} 本)</h2>
      <p className="vn-dialog-note">
        {`文献の「会議名」と「誌名」を、この${what}の略称、正式名、別名に照らして数えています。違う論文は「外す」で除けます。数えられていない書き方があれば、下の「別名を足す」から足せます。`}
      </p>

      <ol className="vn-pl-list">
        {matches.map(({ entry, reason, text, manual }) => (
          <li key={entry.id}>
            <span className="vn-pl-main">
              <button type="button" className="linkbtn vn-pl-title" onClick={() => openEntry(entry)}>{entry.title}</button>
              <span className="vn-pl-authors">{[entry.year, text].filter(Boolean).join(' · ')}</span>
              <span className="vn-why">{reason}</span>
            </span>
            {manual
              ? <button type="button" className="sbtn" onClick={() => link(entry, 'auto', '手で足したのを取り消しました')}>取り消す</button>
              : <button type="button" className="sbtn" onClick={() => link(entry, 'exclude', 'この論文を外しました')}>外す</button>}
          </li>
        ))}
        {!matches.length && <li className="vn-none">一致する論文はありません。</li>}
      </ol>

      {excluded.length > 0 && (
        <details className="vn-ex">
          <summary>手で外した論文 ({excluded.length})</summary>
          <ul className="vn-pl-list">
            {excluded.map((e) => (
              <li key={e.id}>
                <span className="vn-pl-main"><span className="vn-pl-title">{e.title}</span><span className="vn-pl-authors">{[e.conference, e.journal].filter(Boolean).join(' / ')}</span></span>
                <button type="button" className="sbtn" onClick={() => link(e, 'auto', '元に戻しました')}>戻す</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="vn-al">
        <h3>別名</h3>
        {venue.aliases.length
          ? (
            <ul className="vn-al-list">
              {venue.aliases.map((a) => (
                <li key={a}>
                  <span>{a}</span>
                  <button type="button" className="linkbtn" aria-label={`別名「${a}」を消す`} onClick={() => setAliases(venue.aliases.filter((x) => x !== a), '別名を消しました')}>消す</button>
                </li>
              ))}
            </ul>
          )
          : <p className="vn-dialog-note">まだありません。</p>}
        <h3>別名を足す</h3>
        <p className="vn-dialog-note">台帳に書かれている会議名・誌名のうち、まだこの{what}に数えていないものです。同じ{what}のものを選ぶと、別名として登録し、その書き方の論文をすべて数えます。</p>
        <input className="aep-q" aria-label="会議名・誌名で絞り込む" placeholder="名前で絞り込む (例: Measurement)" value={q} onChange={(ev) => setQ(ev.target.value)} />
        <ul className="vn-pl-list">
          {names.map(([name, es]) => (
            <li key={name}>
              <span className="vn-pl-main"><span className="vn-pl-title">{name}</span><span className="vn-pl-authors">台帳 {es.length} 本</span></span>
              <button type="button" className="sbtn" disabled={venue.aliases.length >= 20}
                onClick={() => setAliases([...venue.aliases, name], `「${name}」を別名にしました`)}>別名にする</button>
            </li>
          ))}
          {!names.length && <li className="vn-none">候補はありません。</li>}
        </ul>
      </section>

      <div className="dialog-actions">
        <button type="button" className="cancel" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}
