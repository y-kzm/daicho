import { useState } from 'react';
import { PROGRAM_LABELS, VENUE_KIND_LABELS, venueTitle, type Venue, type VenueEdition } from '../../shared/venues';
import { useAppData } from '../state/AppDataContext';
import { useDialogs } from '../state/DialogContext';
import { useToast } from '../state/useToast';
import { venuesApi } from './api';
import type { EditionTarget } from './EditionDialog';
import type { ProgramTarget } from './ProgramDialog';
import { editionDates, entriesOf } from './format';
import { useVenues } from './VenuesContext';
import { DeadlineTable } from './DeadlineTable';
import { JournalIssues } from './JournalIssues';
import { SourceBadge } from './SourceBadge';
import { SOURCE_LABELS } from './sources';
import { VenueEntriesDialog } from './VenueEntriesDialog';
import { RecentPapers } from './RecentPapers';
import { WORDS } from './words';

interface Props {
  venue: Venue;
  now: Date;
  onClose: () => void;
  onEditVenue: () => void;
  onEdition: (t: EditionTarget) => void;
  onProgram: (t: ProgramTarget) => void;
}

const isWeb = (u: string): boolean => /^https?:\/\//i.test(u);

/** 選んだ会議・論文誌の詳細。年ごとの開催を新しい順に並べる */
export function VenuePanel({ venue, now, onClose, onEditVenue, onEdition, onProgram }: Props) {
  const { run, apply } = useVenues();
  const { data: library } = useAppData();
  const { open } = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const papers = entriesOf(venue, library.entries);
  const journal = venue.kind === 'journal';
  const w = WORDS[venue.kind];
  const latest = venue.editions.filter((e) => !e.label).sort((a, b) => b.year - a.year)[0];

  const next = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await venuesApi.nextEdition(venue.id);
      apply(r);
      toast(r.site.siteUrl
        ? `${latest!.year + 1} 年の開催を予想で作りました。サイトが見つかりました。`
        : `${latest!.year + 1} 年の開催を予想で作りました。サイトはまだ見つかりません。`);
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const remove = () => open({
    kind: 'confirm', title: `${VENUE_KIND_LABELS[venue.kind]}を削除`,
    body: `「${venueTitle(venue)}」と、その${w.unit}・締切をすべて削除します。台帳の論文は削除されません。`, confirmLabel: '削除する',
    onConfirm: async () => { if (await run(() => venuesApi.remove(venue.id), '削除しました')) onClose(); },
  });
  const removeEdition = (e: VenueEdition) => open({
    kind: 'confirm', title: `${w.unit}を削除`, body: `${e.year} 年の${w.unit}${e.label ? `「${e.label}」` : ''}と、その締切を削除します。`, confirmLabel: '削除する',
    onConfirm: async () => { await run(() => venuesApi.removeEdition(e.id), '削除しました'); },
  });
  const [showEntries, setShowEntries] = useState(false);

  return (
    <aside className="detail-panel vn-panel" aria-label={`${VENUE_KIND_LABELS[venue.kind]}の詳細`}>
      <div className="dp-head">
        <h2 className="dp-title">{venueTitle(venue)}</h2>
        <button type="button" className="dp-close" aria-label="詳細を閉じる" onClick={onClose}>×</button>
      </div>
      {venue.acronym && venue.name !== venue.acronym && <div className="vn-fullname">{venue.name}</div>}
      <div className="dp-venue">
        <span className="pill">{VENUE_KIND_LABELS[venue.kind]}</span>
        {venue.org && <span>{venue.org}</span>}
        {venue.field && <span>{venue.field}</span>}
        {venue.core && <span className="pill rank-a">CORE {venue.core}</span>}
        {venue.impactFactor && <span className="pill if">IF {venue.impactFactor}</span>}
        {venue.archived && <span className="pill na">アーカイブ済み</span>}
      </div>
      {journal && (venue.issn || venue.reviewTime) && (
        <dl className="vn-ed-facts">
          {venue.issn && <><dt>ISSN</dt><dd>{venue.issn}</dd></>}
          {venue.reviewTime && <><dt>査読期間</dt><dd>{venue.reviewTime}</dd></>}
        </dl>
      )}
      <div className="vn-links">
        {isWeb(venue.siteUrl) && <a className="vn-link" href={venue.siteUrl} target="_blank" rel="noopener">{journal ? '論文誌のサイトを開く' : '入口のサイトを開く'} ↗</a>}
        {journal && isWeb(venue.submitUrl) && <a className="vn-link" href={venue.submitUrl} target="_blank" rel="noopener">投稿先を開く ↗</a>}
      </div>
      {venue.note && <p className="vn-note">{venue.note}</p>}
      {/* 0 本でも開けるようにする (別名を足して照合を直せるように) */}
      <button type="button" className="linkbtn" onClick={() => setShowEntries(true)}>
        {papers.length ? `台帳にある論文 ${papers.length} 本と、数えた理由` : '台帳の論文: 0 本 (別名を足す)'}
      </button>

      {journal && <RecentPapers venue={venue} />}
      {journal && <JournalIssues venue={venue} now={now} />}

      <section className="dp-sec">
        <h3>{w.units}</h3>
        {!venue.editions.length && <div className="df-note">{journal ? '特集号は登録されていません。通常の投稿には締切がないので、空のままで構いません。' : 'まだ開催が登録されていません。'}</div>}
        <ul className="vn-editions">
          {venue.editions.map((e) => (
            <li key={e.id} className={e.estimated ? 'guess' : ''}>
              <div className="vn-ed-head">
                <span className="vn-ed-year">{e.year}{e.label ? ` ${e.label}` : ''}</span>
                <SourceBadge source={e.estimated && e.source !== 'estimate' ? 'estimate' : e.source} />
                <span className="spacer" />
                <button type="button" className="sbtn" onClick={() => onEdition({ venue, edition: e })}>編集</button>
                <button type="button" className="sbtn danger" aria-label={`${e.year} 年の${w.unit}を削除`} onClick={() => removeEdition(e)}>削除</button>
              </div>
              {!journal && (
                <dl className="vn-ed-facts">
                  <dt>開催</dt>
                  <dd>{editionDates(e) || '未定'}</dd>
                  {e.place && <><dt>場所</dt><dd>{e.place}</dd></>}
                </dl>
              )}
              {isWeb(e.siteUrl)
                ? <a className="vn-link" href={e.siteUrl} target="_blank" rel="noopener">{journal ? '募集のページ' : `${e.year} 年のサイト`} ↗</a>
                : <span className="vn-ed-nosite">{journal ? '募集のページは未登録' : `${e.year} 年のサイトは未登録`}</span>}
              <DeadlineTable deadlines={e.deadlines} now={now} year={e.year} />
              {!journal && (
                <button type="button" className="sbtn vn-pg-btn" onClick={() => onProgram({ venue, edition: e })}>
                  {e.programCount > 0 ? `プログラム (${e.programCount} 本 · ${e.programSource ? PROGRAM_LABELS[e.programSource].replace(/ \(.*\)$/, '') : ''})` : 'プログラムを取得'}
                </button>
              )}
              {e.note && <p className="vn-note">{e.note}</p>}
            </li>
          ))}
        </ul>
        <div className="vn-ed-actions">
          <button type="button" className="sbtn" onClick={() => onEdition({ venue, edition: null })}>{w.unit}を追加</button>
          {latest && !journal && (
            <button type="button" className="sbtn" disabled={busy} title="前の年の日付を 1 年ずらし、その年のサイトを探します" onClick={() => void next()}>
              {busy ? 'サイトを探しています…' : `${latest.year + 1} 年を予想で作る`}
            </button>
          )}
        </div>
      </section>

      <div className="dp-actions">
        <button type="button" className="hbtn" onClick={onEditVenue}>編集</button>
        <button type="button" className="hbtn" onClick={() => void run(() => venuesApi.setArchived(venue.id, !venue.archived), venue.archived ? 'アーカイブを解除しました' : 'アーカイブしました')}>
          {venue.archived ? 'アーカイブ解除' : 'アーカイブ'}
        </button>
        <button type="button" className="hbtn danger" onClick={remove}>削除</button>
      </div>
      <div className="df-note vn-src">
        取得元: <SourceBadge source={venue.source} all /> {SOURCE_LABELS[venue.source].long}。
        開催ごとの取得元は、年の横の印で示しています。
      </div>
      <VenueEntriesDialog venue={showEntries ? venue : null} onClose={() => setShowEntries(false)} />
    </aside>
  );
}
