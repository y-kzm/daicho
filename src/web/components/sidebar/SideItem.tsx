import { useState, type DragEvent } from 'react';
import { Popover } from '../Popover';
import { InlineName } from './InlineName';

export interface MenuAction { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean }

/** ドラッグで並べ替えるときの受け渡し。dragging は何かをドラッグしている最中か */
export interface SideDrag {
  dragging: boolean;
  onStart: () => void;
  onEnd: () => void;
  /** この項目の前 (after なら後ろ) に落とした */
  onDrop: (after: boolean) => void;
}

interface Props {
  label: string;
  count?: number;
  on: boolean;
  dot?: string;
  onClick: () => void;
  menu?: MenuAction[];
  onRename?: (name: string) => void;
  drag?: SideDrag;
}

export function SideItem({ label, count, on, dot, onClick, menu = [], onRename, drag }: Props) {
  const [editing, setEditing] = useState(false);
  const [self, setSelf] = useState(false);
  const [side, setSide] = useState<'before' | 'after' | null>(null);
  if (editing && onRename) {
    return (
      <InlineName initial={label}
        onSubmit={(v) => { setEditing(false); if (v !== label) onRename(v); }}
        onCancel={() => setEditing(false)} />
    );
  }
  const actions: MenuAction[] = onRename ? [{ label: '名前を変更', onSelect: () => setEditing(true) }, ...menu] : menu;
  const isAfter = (ev: DragEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    return ev.clientY - r.top > r.height / 2;
  };
  const dragProps = drag && {
    draggable: true,
    onDragStart: (ev: DragEvent<HTMLDivElement>) => {
      ev.dataTransfer.effectAllowed = 'move';
      try { ev.dataTransfer.setData('text/plain', label); } catch { /* Safari などで失敗しても続行 */ }
      setSelf(true);
      drag.onStart();
    },
    onDragEnd: () => { setSelf(false); setSide(null); drag.onEnd(); },
    onDragOver: (ev: DragEvent<HTMLDivElement>) => {
      if (!drag.dragging || self) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      setSide(isAfter(ev) ? 'after' : 'before');
    },
    onDragLeave: (ev: DragEvent<HTMLDivElement>) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node)) setSide(null); },
    onDrop: (ev: DragEvent<HTMLDivElement>) => {
      if (!drag.dragging || self) return;
      ev.preventDefault();
      setSide(null);
      drag.onDrop(isAfter(ev));
    },
  };
  return (
    <div {...dragProps}
      className={'side-row' + (on ? ' on' : '') + (actions.length ? ' has-menu' : '') + (drag ? ' can-drag' : '')
        + (self ? ' dragging' : '') + (side ? ' drop-' + side : '')}>
      <button type="button" className={'side-item' + (on ? ' on' : '')} onClick={onClick}>
        <span className="lbl">
          {dot && <span className="dot" style={{ background: dot }} />}
          <span>{label}</span>
        </span>
        {count !== undefined && <span className="n">{count}</span>}
      </button>
      {actions.length > 0 && (
        <Popover label="…" className="side-more" title="メニュー" align="right">
          {(close) => (
            <div className="menu">
              {actions.map((a) => (
                <button key={a.label} type="button" className={'menu-item' + (a.danger ? ' danger' : '')} disabled={a.disabled}
                  onClick={() => { close(); a.onSelect(); }}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </Popover>
      )}
    </div>
  );
}
