import { useEffect, useState } from 'react';
import type { LlmProvider } from '../../shared/types';
import { editionTitle, PROGRAM_LABELS, PROGRAM_MAX, type EditionProgram, type Venue, type VenueEdition } from '../../shared/venues';
import { Modal } from '../components/Modal';
import { useToast } from '../state/useToast';
import { venuesApi } from './api';
import { decodeEntities, fetchProceedings, findProceedings } from './crossref';
import { PaperList } from './PaperList';
import { useVenues } from './VenuesContext';

export interface ProgramTarget { venue: Venue; edition: VenueEdition }
interface Props { target: ProgramTarget | null; onClose: () => void }

export function ProgramDialog({ target, onClose }: Props) {
  return (
    <Modal open={target !== null} onClose={onClose} id="programDialog">
      {target && <Body key={target.edition.id} target={target} onClose={onClose} />}
    </Modal>
  );
}

const isUsenix = (u: string): boolean => /^https?:\/\/(www\.)?usenix\.org\/conference\//i.test(u);

function Body({ target, onClose }: { target: ProgramTarget; onClose: () => void }) {
  const { venue, edition } = target;
  const { apply } = useVenues();
  const toast = useToast();
  const [program, setProgram] = useState<EditionProgram | null>(null);
  const [busy, setBusy] = useState<'' | 'load' | 'find' | 'crossref' | 'site'>('load');
  const [candidates, setCandidates] = useState<string[] | null>(null);
  const [picked, setPicked] = useState('');
  const [url, setUrl] = useState(edition.siteUrl);
  const [provider, setProvider] = useState<LlmProvider>('claude');
  const [redo, setRedo] = useState(false);
  const title = editionTitle(venue, edition);

  useEffect(() => {
    let alive = true;
    venuesApi.program(edition.id).then(
      (p) => { if (alive) { setProgram(p); setBusy(''); } },
      // 読み込めなかった場合も、取得の操作はできるようにする
      (err: Error) => { if (alive) { toast(err.message, true); setProgram({ source: '', fetchedAt: '', papers: [] }); setBusy(''); } },
    );
    return () => { alive = false; };
  }, [edition.id, toast]);

  const run = async (kind: typeof busy, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try { await fn(); } catch (err) { toast((err as Error).message, true); } finally { setBusy(''); }
  };
  const find = () => run('find', async () => {
    const list = await findProceedings(venue, edition.year);
    setCandidates(list);
    setPicked(list[0] ?? '');
    if (!list.length) toast('Crossref に、この開催の論文集が見つかりませんでした。下の「サイトから取得」を使ってください。', true);
  });
  const fromCrossref = () => run('crossref', async () => {
    const { papers, total } = await fetchProceedings(picked);
    if (!papers.length) throw new Error('この論文集には論文が見つかりませんでした。');
    const r = await venuesApi.saveProgram(edition.id, papers.slice(0, PROGRAM_MAX));
    apply(r);
    setProgram(r);
    setRedo(false);
    toast(total > r.papers.length ? `全 ${total} 本のうち、${r.papers.length} 本を取得しました` : `${r.papers.length} 本を取得しました`, total > r.papers.length);
  });
  const fromSite = () => run('site', async () => {
    const r = await venuesApi.fetchProgram(edition.id, url.trim(), provider);
    apply(r);
    setProgram(r);
    setRedo(false);
    // トップページから別のページをたどった場合は、どこから読んだかを伝える
    toast(r.pageUrl && r.pageUrl !== url.trim() ? `${r.papers.length} 本を取得しました (${r.pageUrl} から)` : `${r.papers.length} 本を取得しました`);
  });

  const empty = program !== null && !program.papers.length;
  const showFetch = empty || redo;

  return (
    <div className="inner">
      <h2>{title} のプログラム</h2>
      {busy === 'load' && <div className="df-note"><span className="spin" />読み込んでいます…</div>}

      {program && program.papers.length > 0 && !redo && (
        <>
          <p className="vn-dialog-note">
            {program.source && PROGRAM_LABELS[program.source]} から {program.fetchedAt} に取得しました。
            <button type="button" className="linkbtn" onClick={() => setRedo(true)}>取得し直す</button>
          </p>
          <PaperList papers={program.papers} venue={venue} year={edition.year} />
        </>
      )}

      {showFetch && (
        <div className="vn-pg-fetch">
          <p className="vn-dialog-note vn-pg-order">取得の方法は 2 つです。論文集が出ている会議は、まず「Crossref の論文集」を試し、見つからなければ「サイトから取得」を使ってください。どちらを使ったかは、取得後に表示します。</p>
          <section>
            <h3>Crossref の論文集から取得</h3>
            <p className="vn-dialog-note">ACM や IEEE のように、論文集に DOI がある会議に使えます。論文集が出る前の開催では見つかりません。</p>
            {candidates === null
              ? <button type="button" className="sbtn" disabled={busy !== ''} onClick={() => void find()}>{busy === 'find' ? '探しています…' : '論文集を探す'}</button>
              : candidates.length > 0 && (
                <div className="vn-pg-pick">
                  <select aria-label="論文集" value={picked} onChange={(ev) => setPicked(ev.target.value)}>
                    {candidates.map((c) => <option key={c} value={c}>{decodeEntities(c)}</option>)}
                  </select>
                  <button type="button" className="sbtn" disabled={busy !== '' || !picked} onClick={() => void fromCrossref()}>
                    {busy === 'crossref' ? '取得中…' : 'この論文集から取得'}
                  </button>
                </div>
              )}
          </section>
          <section>
            <h3>サイトから取得</h3>
            <p className="vn-dialog-note">
              {isUsenix(url)
                ? 'USENIX の会議は、サイトのプログラムのページから読み取ります。'
                : 'プログラムか採録論文 (Accepted Papers) のページを AI で読み取ります。トップページを入れた場合は、そのページにあるプログラムへのリンクをたどります。登録済みの LLM の API キーを使います。とても長いページは、前の部分 (最大 250 本) だけを読みます。'}
            </p>
            <div className="vn-pg-pick">
              <input type="url" aria-label="プログラムのページの URL" placeholder="https://" value={url} onChange={(ev) => setUrl(ev.target.value)} />
              {!isUsenix(url) && (
                <select aria-label="AI の種類" value={provider} onChange={(ev) => setProvider(ev.target.value as LlmProvider)}>
                  <option value="claude">Claude Haiku</option>
                  <option value="gemini">Gemini</option>
                </select>
              )}
              <button type="button" className="sbtn" disabled={busy !== '' || !/^https?:\/\//i.test(url.trim())} onClick={() => void fromSite()}>
                {busy === 'site' ? '取得中 (1 分ほど)…' : 'サイトから取得'}
              </button>
            </div>
          </section>
          {redo && <button type="button" className="linkbtn" onClick={() => setRedo(false)}>取得し直さずに戻る</button>}
        </div>
      )}

      <div className="dialog-actions">
        <button type="button" className="cancel" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}
