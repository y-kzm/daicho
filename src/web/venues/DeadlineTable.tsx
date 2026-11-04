import { Fragment } from 'react';
import { daysUntil, DEADLINE_LABELS, type VenueDeadline } from '../../shared/venues';
import { deadlineTable, type Cell } from './deadline-cycles';
import { localWhen, originalWhen, remaining, urgency } from './format';

const SHORT: Record<string, string> = { abstract: 'アブスト', paper: '論文', notification: '採否通知', camera: 'カメラレディ' };

/** 月/日 (時刻があれば 時:分 も)。見ている人の地域の日時 */
function when(c: Cell, thisYear: number): string {
  if (!c.at) return c.deadline.dueLocal;
  const s = localWhen(c.at, c.at.getFullYear() !== thisYear);
  return s.replace(/ \(.\)/, '');
}

/** 締切を回ごとに 1 行の表で見せる。過ぎた回は薄く、次の回を強調する */
export function DeadlineTable({ deadlines, now, year }: { deadlines: readonly VenueDeadline[]; now: Date; year: number }) {
  const t = deadlineTable(deadlines, now);
  const thisYear = now.getFullYear();
  if (!t.rows.length && !t.others.length) return null;
  const cell = (c: Cell | undefined) => {
    if (!c) return <td className="vn-dt-empty">—</td>;
    const past = !c.at || c.at.getTime() < now.getTime();
    return (
      <td className={past ? 'past' : ''} title={`${localWhen(c.at ?? now, true)} まで (元の表記 ${originalWhen(c.deadline)})`}>
        {when(c, thisYear)}
        {c.deadline.estimated && <span className="vn-guess">予想</span>}
      </td>
    );
  };
  const left = (cells: Cell[]) => {
    const next = cells.filter((c) => c.at && c.at.getTime() >= now.getTime()).sort((a, b) => a.at!.getTime() - b.at!.getTime())[0];
    if (!next?.at) return <td className="vn-dt-left past">終了</td>;
    const days = daysUntil(next.at, now);
    return <td className={'vn-dt-left ' + urgency(days)}>{remaining(days)}</td>;
  };
  return (
    <div className="vn-dt-wrap">
      {t.rows.length > 0 && (
        <table className="vn-dt" aria-label={`${year} 年の締切`}>
          <thead>
            <tr>
              {t.showLabel && <th scope="col">回</th>}
              {t.kinds.map((k) => <th key={k} scope="col">{SHORT[k]}</th>)}
              <th scope="col" aria-label="残り" />
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} className={'vn-dt-' + r.state}>
                {t.showLabel && <th scope="row">{r.label || '—'}</th>}
                {t.kinds.map((k) => <Fragment key={k}>{cell(r.cells[k])}</Fragment>)}
                {left(Object.values(r.cells))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {t.others.length > 0 && (
        <ul className="vn-dt-others">
          {t.others.map((c) => (
            <li key={c.deadline.id} className={!c.at || c.at.getTime() < now.getTime() ? 'past' : ''}>
              <span>{c.deadline.kind === 'other' && c.deadline.label ? c.deadline.label : `${DEADLINE_LABELS[c.deadline.kind]}${c.deadline.label ? ` (${c.deadline.label})` : ''}`}</span>
              <span>{when(c, thisYear)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
