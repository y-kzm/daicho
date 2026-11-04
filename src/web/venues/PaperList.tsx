import { useMemo, useState } from 'react';
import type { ProgramPaper, Venue } from '../../shared/venues';
import { api } from '../api';
import { useAppData } from '../state/AppDataContext';
import { useToast } from '../state/useToast';
import { entryFromPaper, libraryIndex } from './library-link';

interface Props {
  papers: readonly ProgramPaper[];
  venue: Pick<Venue, 'kind' | 'acronym' | 'name' | 'core' | 'impactFactor' | 'org'>;
  year: number;
}

const isWeb = (u: string): boolean => /^https?:\/\//i.test(u);
const SHOWN = 300;

/** 発表・論文の一覧。題名で絞り込み、台帳にあるものに印を付け、台帳に追加できる */
export function PaperList({ papers, venue, year }: Props) {
  const { data, reload } = useAppData();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(-1);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const inLibrary = useMemo(() => libraryIndex(data.entries), [data.entries]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = papers.map((p, i) => ({ p, i })).filter(({ p }) => words.every((w) => `${p.title} ${p.authors}`.toLowerCase().includes(w)));
  const have = papers.filter((p) => inLibrary(p)).length;

  const add = async (p: ProgramPaper, i: number) => {
    if (busy >= 0) return;
    setBusy(i);
    try {
      // DOI があれば、書誌情報を取得してから入れる (失敗しても、題名と会議名で入れる)
      const meta = p.doi ? await api.doi(p.doi).catch(() => undefined) : undefined;
      const { id } = await api.addEntry(entryFromPaper(p, venue, year, meta));
      if (p.doi) await api.checkOa(id).catch(() => undefined);
      await reload();
      setAdded((s) => new Set(s).add(p.title));
      toast('台帳に追加しました');
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy(-1);
    }
  };

  return (
    <div className="vn-pl">
      <div className="vn-pl-head">
        <input className="aep-q" aria-label="題名か著者で絞り込む" placeholder="題名か著者で絞り込む" value={q} onChange={(ev) => setQ(ev.target.value)} />
        <span className="vn-pl-count">{shown.length} / {papers.length} 本{have > 0 ? ` (台帳にある ${have} 本)` : ''}</span>
      </div>
      <ol className="vn-pl-list">
        {shown.slice(0, SHOWN).map(({ p, i }) => {
          const entry = inLibrary(p);
          const link = isWeb(p.url) ? p.url : p.doi ? `https://doi.org/${p.doi}` : '';
          return (
            <li key={i}>
              <span className="vn-pl-main">
                {link ? <a className="vn-pl-title" href={link} target="_blank" rel="noopener">{p.title}</a> : <span className="vn-pl-title">{p.title}</span>}
                {(p.authors || p.date || p.where !== undefined) && (
                  <span className="vn-pl-authors">
                    {[p.date && `${p.date.slice(0, 4)}/${Number(p.date.slice(5, 7)) || ''}`.replace(/\/$/, ''), p.where !== undefined && (p.where || '早期公開'), p.authors].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
              {entry || added.has(p.title)
                ? <span className="vn-pl-have" title={entry ? `台帳: ${entry.title}` : undefined}>台帳にある</span>
                : <button type="button" className="sbtn" disabled={busy >= 0} aria-label={`${p.title} を台帳に追加`} onClick={() => void add(p, i)}>
                  {busy === i ? '追加中…' : '台帳に追加'}
                </button>}
            </li>
          );
        })}
      </ol>
      {shown.length > SHOWN && <div className="vn-none">ほか {shown.length - SHOWN} 本。絞り込むと表示されます。</div>}
      {!shown.length && <div className="vn-none">{papers.length ? '一致する発表はありません。' : '一覧は空です。'}</div>}
    </div>
  );
}
