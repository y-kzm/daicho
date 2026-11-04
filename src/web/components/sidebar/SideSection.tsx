import { useEffect, useRef, useState, type ReactNode } from 'react';
import { browserStorage, readStored, writeStored } from '../../lib/storage';

interface Props {
  /** 開閉の状態を覚えておくための名前 */
  id: string;
  title: string;
  /** たたんでいるときに見出しの横に出す件数 */
  count?: number;
  defaultOpen: boolean;
  /** 選んでいる項目が中にある場合など、たたんでいても開いて見せる */
  forceOpen?: boolean;
  /** 見出しの右に置くボタン (タグの追加など) */
  action?: ReactNode;
  /** 値が変わるたびに開く (追加した項目を見せるため)。0 のあいだは何もしない */
  reveal?: number;
  children: ReactNode;
}

const keyOf = (id: string) => `daicho.side.${id}`;

/** たためるサイドバーの区分。開閉の状態はブラウザに覚えておく */
export function SideSection({ id, title, count, defaultOpen, forceOpen = false, action, reveal = 0, children }: Props) {
  const [stored, setStored] = useState<boolean>(() => readStored(browserStorage('local'), keyOf(id), defaultOpen));
  const open = stored || forceOpen;
  const save = (next: boolean) => {
    setStored(next);
    writeStored(browserStorage('local'), keyOf(id), next);
  };
  const seen = useRef(reveal);
  useEffect(() => {
    if (reveal === seen.current) return;
    seen.current = reveal;
    save(true);
    // save は毎回作り直すが、reveal が変わったときだけ動けばよい
  }, [reveal]);
  // 中の項目を選んでいる間は、たためない (押しても見た目が変わらず、あとで不意に閉じるのを防ぐ)
  const toggle = () => { if (!forceOpen) save(!stored); };
  return (
    <section className="side-sec">
      <h3 className="side-h">
        <button type="button" className="side-sec-toggle" aria-expanded={open} onClick={toggle} disabled={forceOpen}
          title={forceOpen ? '選んでいる項目があるので、開いたままにしています' : undefined}>
          <svg className={'side-sec-chev' + (open ? ' open' : '')} viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            <path d="M3.5 2 L7 5 L3.5 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {title}
          {!open && count !== undefined && <span className="side-sec-n">{count}</span>}
        </button>
        {action}
      </h3>
      {open && children}
    </section>
  );
}
