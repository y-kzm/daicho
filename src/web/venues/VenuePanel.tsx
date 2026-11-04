import { useMemo, useState } from 'react';
import { VENUE_KIND_LABELS, venueTitle, type Venue, type VenueEdition } from '../../shared/venues';
import { useAppData } from '../state/AppDataContext';
import { useDialogs } from '../state/DialogContext';
import { useToast } from '../state/useToast';
import { venuesApi } from './api';
import type { EditionTarget } from './EditionDialog';
import { EditionList, ProgramList } from './EditionList';
import { entriesOf } from './format';
import { JournalIssues } from './JournalIssues';
import type { ProgramTarget } from './ProgramDialog';
import { RecentPapers } from './RecentPapers';
import { SourceBadge } from './SourceBadge';
import { SOURCE_LABELS } from './sources';
import { VenueEntriesDialog } from './VenueEntriesDialog';
import { useVenues } from './VenuesContext';
import { WORDS } from './words';

interface Props {
  venue: Venue;
  now: Date;
  onClose: () => void;
  onEditVenue: () => void;
  onEdition: (t: EditionTarget) => void;
  onProgram: (t: ProgramTarget) => void;
}

type Tab = 'overview' | 'editions' | 'program' | 'recent' | 'issues';
const TABS: Record<Venue['kind'], { id: Tab; label: string }[]> = {
  conference: [{ id: 'overview', label: '概要' }, { id: 'editions', label: '開催と締切' }, { id: 'program', label: 'プログラム' }],
  journal: [{ id: 'overview', label: '概要' }, { id: 'recent', label: '最近の論文' }, { id: 'issues', label: '号と特集号' }],
};

const isWeb = (u: string): boolean => /^https?:\/\//i.test(u);

/** 選んだ会議・論文誌の詳細。情報が多いので、タブで分ける (選んだタブは、別の会議を選んでも保つ) */
export function VenuePanel({ venue, now, onClose, onEditVenue, onEdition, onProgram }: Props) {
  const { run, apply } = useVenues();
  const { data: library } = useAppData();
  const { open } = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [showEntries, setShowEntries] = useState(false);
  const papers = useMemo(() => entriesOf(venue, library.entries), [venue, library.entries]);
  const journal = venue.kind === 'journal';
  const w = WORDS[venue.kind];
  const tabs = TABS[venue.kind];
  const current = tabs.some((t) => t.id === tab) ? tab : 'overview';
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
  // 左右の矢印キーでタブを移る
  const onTabKey = (ev: React.KeyboardEvent) => {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const i = tabs.findIndex((t) => t.id === current);
    const to = tabs[(i + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!;
    setTab(to.id);
    document.getElementById(`vn-tab-${to.id}`)?.focus();
  };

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

      <div className="vn-tabs" role="tablist" aria-label="詳細の区分" onKeyDown={onTabKey}>
        {tabs.map((t) => (
          <button key={t.id} id={`vn-tab-${t.id}`} type="button" role="tab" aria-selected={current === t.id} aria-controls="vn-tabpanel"
            tabIndex={current === t.id ? 0 : -1} className={current === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div id="vn-tabpanel" role="tabpanel" aria-labelledby={`vn-tab-${current}`} className="vn-tabpanel">
        {current === 'overview' && (
          <>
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
            <div className="dp-actions">
              <button type="button" className="hbtn" onClick={onEditVenue}>編集</button>
              <button type="button" className="hbtn" onClick={() => void run(() => venuesApi.setArchived(venue.id, !venue.archived), venue.archived ? 'アーカイブを解除しました' : 'アーカイブしました')}>
                {venue.archived ? 'アーカイブ解除' : 'アーカイブ'}
              </button>
              <button type="button" className="hbtn danger" onClick={remove}>削除</button>
            </div>
            <div className="df-note vn-src">
              取得元: <SourceBadge source={venue.source} all /> {SOURCE_LABELS[venue.source].long}。
              {w.unit}ごとの取得元は、年の横の印で示しています。
            </div>
          </>
        )}

        {current === 'recent' && <RecentPapers venue={venue} />}
        {current === 'issues' && <JournalIssues venue={venue} now={now} />}
        {current === 'program' && <ProgramList venue={venue} onProgram={onProgram} />}

        {(current === 'editions' || current === 'issues') && (
          <section className={journal ? 'dp-sec' : 'vn-ed-sec'} aria-label={w.units}>
            {journal && <h3>{w.units}</h3>}
            <EditionList venue={venue} now={now} onEdition={onEdition} onRemove={removeEdition} />
            <div className="vn-ed-actions">
              <button type="button" className="sbtn" onClick={() => onEdition({ venue, edition: null })}>{w.unit}を追加</button>
              {latest && !journal && (
                <button type="button" className="sbtn" disabled={busy} title="前の年の日付を 1 年ずらし、その年のサイトを探します" onClick={() => void next()}>
                  {busy ? 'サイトを探しています…' : `${latest.year + 1} 年を予想で作る`}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      <VenueEntriesDialog venue={showEntries ? venue : null} onClose={() => setShowEntries(false)} />
    </aside>
  );
}
