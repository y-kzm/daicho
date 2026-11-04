import { useState } from 'react';
import { PROGRAM_LABELS, type Venue, type VenueEdition } from '../../shared/venues';
import { DeadlineTable } from './DeadlineTable';
import type { EditionTarget } from './EditionDialog';
import { editionDates } from './format';
import type { ProgramTarget } from './ProgramDialog';
import { SourceBadge } from './SourceBadge';
import { WORDS } from './words';

/** 最初に見せる開催の数。これより古いものは、求められたときだけ見せる */
export const SHOWN_EDITIONS = 3;

const isWeb = (u: string): boolean => /^https?:\/\//i.test(u);

interface Props {
  venue: Venue;
  now: Date;
  onEdition: (t: EditionTarget) => void;
  onRemove: (e: VenueEdition) => void;
}

/** 年ごとの開催 (論文誌では特集号) と、その締切。新しい順に並べ、古いものはたたむ */
export function EditionList({ venue, now, onEdition, onRemove }: Props) {
  const [all, setAll] = useState(false);
  const journal = venue.kind === 'journal';
  const w = WORDS[venue.kind];
  const shown = all ? venue.editions : venue.editions.slice(0, SHOWN_EDITIONS);
  const hidden = venue.editions.length - shown.length;
  return (
    <>
      {!venue.editions.length && (
        <div className="df-note">{journal ? '特集号は登録されていません。通常の投稿には締切がないので、空のままで構いません。' : 'まだ開催が登録されていません。'}</div>
      )}
      <ul className="vn-editions">
        {shown.map((e) => (
          <li key={e.id} className={e.estimated ? 'guess' : ''}>
            <div className="vn-ed-head">
              <span className="vn-ed-year">{e.year}{e.label ? ` ${e.label}` : ''}</span>
              <SourceBadge source={e.estimated && e.source !== 'estimate' ? 'estimate' : e.source} />
              <span className="spacer" />
              <button type="button" className="sbtn" onClick={() => onEdition({ venue, edition: e })}>編集</button>
              <button type="button" className="sbtn danger" aria-label={`${e.year} 年の${w.unit}を削除`} onClick={() => onRemove(e)}>削除</button>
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
            {e.note && <p className="vn-note">{e.note}</p>}
          </li>
        ))}
      </ul>
      {(hidden > 0 || all) && venue.editions.length > SHOWN_EDITIONS && (
        <button type="button" className="linkbtn vn-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? '古い' + w.unit + 'をたたむ' : `古い${w.unit}を表示 (${hidden})`}
        </button>
      )}
    </>
  );
}

/** プログラム (発表の一覧) を、開催ごとに開く。取得済みなら本数と取得元を出す */
export function ProgramList({ venue, onProgram }: { venue: Venue; onProgram: (t: ProgramTarget) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? venue.editions : venue.editions.slice(0, SHOWN_EDITIONS);
  if (!venue.editions.length) return <div className="df-note">まだ開催が登録されていません。「開催と締切」で開催を追加すると、そのプログラムを取得できます。</div>;
  return (
    <>
      <p className="vn-dialog-note">
        論文集が出ている会議は Crossref から、出ていない会議は会議のサイトから取得します。どちらで取得したかは、本数の横に示します。
      </p>
      <ul className="vn-pg-eds">
        {shown.map((e) => (
          <li key={e.id}>
            <span className="vn-pg-ed">
              <span className="vn-ed-year">{e.year}{e.label ? ` ${e.label}` : ''}</span>
              <span className="vn-pg-ed-when">{editionDates(e) || '日程は未定'}</span>
            </span>
            <span className="vn-pg-ed-state">
              {e.programCount > 0
                ? `${e.programCount} 本${e.programSource ? ` · ${PROGRAM_LABELS[e.programSource].replace(/ \(.*\)$/, '')}` : ''}`
                : '未取得'}
            </span>
            <button type="button" className="sbtn" onClick={() => onProgram({ venue, edition: e })}>
              {e.programCount > 0 ? '一覧を開く' : '取得する'}
            </button>
          </li>
        ))}
      </ul>
      {venue.editions.length > SHOWN_EDITIONS && (
        <button type="button" className="linkbtn vn-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? '古い開催をたたむ' : `古い開催を表示 (${venue.editions.length - SHOWN_EDITIONS})`}
        </button>
      )}
    </>
  );
}
