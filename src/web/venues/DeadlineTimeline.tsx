import { daysUntil, DEADLINE_LABELS, editionTitle, type UpcomingDeadline } from '../../shared/venues';
import { localWhen, originalWhen, remaining, urgency } from './format';
import { groupUpcoming } from './upcoming-groups';

interface Props { items: UpcomingDeadline[]; now: Date; onOpen: (venueId: number) => void }

const SHOWN = 12;

/** 一覧で使う短い名前 (アブストラクト締切 → アブスト) */
const SHORT: Record<string, string> = { abstract: 'アブスト', paper: '論文', notification: '採否通知', camera: 'カメラレディ' };
const nameOf = (u: UpcomingDeadline): string =>
  u.deadline.kind === 'other' ? u.deadline.label || DEADLINE_LABELS.other : SHORT[u.deadline.kind] ?? DEADLINE_LABELS[u.deadline.kind];

/**
 * これからの締切を、近い順に並べる。同じ回のアブストラクトと論文などは 1 行にまとめ、残り日数は最も近い締切で示す
 */
export function DeadlineTimeline({ items, now, onOpen }: Props) {
  if (!items.length) return <div className="vn-none">これから来る締切は、登録されていません。</div>;
  const thisYear = now.getFullYear();
  const groups = groupUpcoming(items);
  return (
    <ol className="vn-timeline">
      {groups.slice(0, SHOWN).map((g) => {
        const days = daysUntil(g.items[0]!.at, now);
        const zones = [...new Set(g.items.map((u) => u.deadline.timezone))];
        const single = g.items.length === 1 ? g.items[0]! : null;
        return (
          <li key={g.key}>
            <button type="button" className={'vn-due ' + urgency(days)} onClick={() => onOpen(g.venue.id)}>
              <span className="vn-due-left">{remaining(days)}</span>
              <span className="vn-due-body">
                <span className="vn-due-title">
                  {editionTitle(g.venue, g.edition)}{single ? ` ${single.deadline.kind === 'other' ? nameOf(single) : DEADLINE_LABELS[single.deadline.kind]}` : ''}
                  {g.label && <span className="vn-due-label" title={g.label}>{g.label}</span>}
                  {g.items.some((u) => u.deadline.estimated) && <span className="vn-guess" title="前の年から予想した日付です。サイトで確認してください">予想</span>}
                </span>
                <span className="vn-due-when">
                  {g.items.map((u, i) => (
                    <span key={u.deadline.id} className="vn-due-step" title={`元の表記: ${originalWhen(u.deadline)}`}>
                      {!single && <span className="vn-due-k">{nameOf(u)}</span>}
                      {localWhen(u.at, u.at.getFullYear() !== thisYear)}{single ? ' まで' : ''}
                      {i > 0 && <span className="vn-due-later">({remaining(daysUntil(u.at, now))})</span>}
                    </span>
                  ))}
                  <span className="vn-due-orig">{single ? originalWhen(single.deadline) : `元の表記は ${zones.join('・')}`}</span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
      {groups.length > SHOWN && <li className="vn-none">ほか {groups.length - SHOWN} 件。会議を選ぶと、すべての締切を確認できます。</li>}
    </ol>
  );
}
