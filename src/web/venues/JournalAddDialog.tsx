import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { monthsSinceLatest, STALLED_MONTHS, type VenueInput } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { useAppData } from '../state/AppDataContext';
import { useToast } from '../state/useToast';
import { venuesApi } from './api';
import { CROSSREF_HOME, fetchIssues, latestMonth, PUBLISHERS, searchCrossref, type JournalHit, type Publisher } from './crossref';
import { searchJp } from './jp-journals';
import { unlistedVenues } from './suggest';
import { useVenues } from './VenuesContext';
import { ManualFoot } from './ManualFoot';

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: (venueId: number) => void;
  onManual: (initial: Partial<VenueInput>) => void;
}

export function JournalAddDialog(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} id="importVenueDialog">
      <Body {...props} />
    </Modal>
  );
}

/** 候補に最新号の月を出す件数 (Crossref への問い合わせを増やしすぎない) */
const LATEST_MAX = 12;

const ym = (d: string): string => (d.length > 4 ? `${d.slice(0, 4)}/${Number(d.slice(5, 7))}` : d);

function Body({ onClose, onImported, onManual }: Props) {
  const { data, apply } = useVenues();
  const { data: library } = useAppData();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<JournalHit[] | null>(null);
  const [group, setGroup] = useState<Publisher | ''>('');
  const [latest, setLatest] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const now = useMemo(() => new Date(), []);
  // 追加の処理が始まったら、候補の最新号を調べるのを止める (Crossref の同時接続の上限に当たらないように)
  const paused = useRef(false);
  // 取得元の識別子と ISSN の両方で照らす (以前に OpenAlex や手入力で登録したものも「追加済み」にする)
  const tracked = useMemo(() => new Set(data.venues.filter((v) => v.kind === 'journal').flatMap((v) => [v.sourceKey, v.issn].filter(Boolean))), [data.venues]);
  // 台帳の論文にある論文誌のうち、まだ追跡していないもの
  const inLibrary = useMemo(() => unlistedVenues(library.entries, data.venues, 8, 'journal'), [library.entries, data.venues]);
  const shown = (hits ?? []).filter((h) => !group || h.group === group);
  const groups = PUBLISHERS.filter((p) => (hits ?? []).some((h) => h.group === p));

  const autoLatest = library.automation.candidateLatest;
  // 見えている候補の最新号の月を、上から少しずつ調べる (設定の画面で止められる)
  useEffect(() => {
    if (!autoLatest) return;
    let alive = true;
    const todo = shown.filter((h) => h.issn && !h.builtin && latest[h.issn] === undefined).slice(0, LATEST_MAX);
    if (!todo.length) return;
    // 2 件ずつ同時に調べる
    const queue = [...todo];
    const worker = async () => {
      for (let h = queue.shift(); h; h = queue.shift()) {
        if (!alive || paused.current) return;
        let m = '';
        try { m = await latestMonth(h.issn); } catch { m = '?'; }
        if (!alive) return;
        const issn = h.issn;
        setLatest((cur) => ({ ...cur, [issn]: m }));
      }
    };
    void Promise.all([worker(), worker()]);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 候補か絞り込みが変わったときだけ調べ直す
  }, [hits, group, autoLatest]);

  const search = async (text: string) => {
    if (busy || text.trim().length < 2) return;
    setQ(text);
    setBusy('search');
    try {
      const jp = searchJp(text);
      let found: JournalHit[] = [];
      try {
        found = await searchCrossref(text);
      } catch (err) {
        if (!jp.length) throw err;
      }
      setHits([...jp, ...found]);
      setGroup('');
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy('');
    }
  };
  const add = async (it: JournalHit) => {
    if (busy) return;
    setBusy(it.key);
    paused.current = true;
    try {
      const r = await venuesApi.importVenue(it.data);
      apply(r);
      // 最近の号は、追加と続けて取得する。失敗したら 1 回だけやり直す (失敗しても追加は済んでいる)
      let issuesOk = it.builtin || !it.issn;
      for (let tryNo = 0; !issuesOk && tryNo < 2; tryNo++) {
        try {
          if (tryNo) await new Promise((res) => setTimeout(res, 1500));
          apply(await venuesApi.setIssues(r.summary.venueId, await fetchIssues(it.issn)));
          issuesOk = true;
        } catch { /* もう一度だけ試す */ }
      }
      onImported(r.summary.venueId);
      const done = r.summary.created ? `${it.name} を追加しました` : `${it.name} は追加済みです`;
      toast(issuesOk ? done : `${done}。最近の号は取得できなかったので、詳細の「最新の号を確認」で取得してください`, !issuesOk);
      onClose();
    } catch (err) {
      toast((err as Error).message, true);
      setBusy('');
      paused.current = false;
    }
  };
  const submit = (ev: FormEvent) => { ev.preventDefault(); void search(q); };

  const latestLabel = (h: JournalHit) => {
    if (h.builtin) return <span className="vn-jr-latest">号の情報なし</span>;
    if (!autoLatest) return null;
    const m = latest[h.issn];
    if (m === undefined) return <span className="vn-jr-latest">…</span>;
    if (!m || m === '?') return <span className="vn-jr-latest">号の情報なし</span>;
    const months = monthsSinceLatest([{ volume: '', issue: '', date: m, articles: 0 }], now) ?? 0;
    return (
      <span className={'vn-jr-latest' + (months > STALLED_MONTHS ? ' stalled' : '')}
        title={months > STALLED_MONTHS ? '1 年以上、新しい号が出ていません。改名や廃刊の可能性があります' : undefined}>
        最新号 {ym(m)}{months > STALLED_MONTHS ? ' (止まっている)' : ''}
      </span>
    );
  };

  return (
    <div className="inner">
      <h2>論文誌を追加</h2>
      <p className="vn-dialog-note">
        <a href={CROSSREF_HOME} target="_blank" rel="noopener">Crossref ↗</a> の論文誌の一覧から、名前、出版社、ISSN と最近の号を取り込みます。
        ISSN でも探せます。情報処理学会と電子情報通信学会の和文誌は、Daicho に内蔵した一覧から出します。
      </p>
      <form className="vn-cal-url" role="search" onSubmit={submit}>
        <input autoFocus aria-label="論文誌を検索" placeholder="名前か ISSN (例: Transactions on Networking、IEICE、1063-6692)" value={q} onChange={(ev) => setQ(ev.target.value)} />
        <button type="submit" className="sbtn" disabled={busy !== '' || q.trim().length < 2}>{busy === 'search' ? '検索中…' : '検索'}</button>
      </form>

      {hits && groups.length > 1 && (
        <div className="fp-chips vn-jr-groups" role="group" aria-label="出版社で絞り込む">
          <button type="button" className={'chip' + (group === '' ? ' on' : '')} aria-pressed={group === ''} onClick={() => setGroup('')}>すべて</button>
          {groups.map((p) => (
            <button key={p} type="button" className={'chip' + (group === p ? ' on' : '')} aria-pressed={group === p} onClick={() => setGroup(p)}>
              {p} {(hits ?? []).filter((h) => h.group === p).length}
            </button>
          ))}
        </div>
      )}

      {hits && (
        <div className="vn-catalog">
          <ul>
            {shown.map((it) => {
              const added = tracked.has(it.data.venue.sourceKey) || (!!it.issn && tracked.has(it.issn));
              return (
                <li key={it.key} className="vn-jr-item">
                  <span className="vn-jr-main">
                    <span className="vn-acr vn-wrap">{it.name}</span>
                    <span className="vn-jr-facts">
                      <span>{it.publisher}</span>
                      {it.issn && <span>ISSN {it.issn}</span>}
                      {it.dois > 0 && <span>論文 {it.dois.toLocaleString()} 件</span>}
                      {latestLabel(it)}
                      {it.builtin && <span className="vn-jr-jp">和文誌</span>}
                    </span>
                  </span>
                  <button type="button" className="sbtn" disabled={busy !== '' || added} aria-label={`${it.name} を追加`} onClick={() => void add(it)}>
                    {busy === it.key ? '追加中…' : added ? '追加済み' : '追加'}
                  </button>
                </li>
              );
            })}
          </ul>
          {!shown.length && <div className="vn-none">見つかりません。名前の一部や ISSN で探すか、手入力で追加できます。</div>}
        </div>
      )}

      {inLibrary.length > 0 && (
        <section className="vn-unlisted" aria-labelledby="vn-jl-h">
          <h3 id="vn-jl-h">台帳の論文にある論文誌</h3>
          <p className="vn-dialog-note">まだ追跡していないものです。論文の多い順に並べています。</p>
          <ul>
            {inLibrary.map((u) => (
              <li key={u.name}>
                <span className="vn-name">{u.name}</span>
                <span className="vn-papers">台帳 {u.papers}</span>
                <span className="vn-unlisted-actions">
                  <button type="button" className="sbtn" disabled={busy !== ''} onClick={() => void search(u.name)}>検索</button>
                  <button type="button" className="sbtn" onClick={() => onManual({ name: u.name })}>手入力で追加</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ManualFoot what="論文誌" query={q} onManual={onManual} />
      <div className="dialog-actions">
        <button type="button" className="cancel" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}
