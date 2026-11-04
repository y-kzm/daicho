import { useState } from 'react';
import { api } from '../../api';
import { useAppData } from '../../state/AppDataContext';
import { useToast } from '../../state/useToast';
import { useIssueRefresh } from '../../venues/useIssues';
import { useVenueStore, VenuesGate } from '../../venues/VenuesContext';

/** まとめての操作。進み具合を出し、途中で失敗しても、済んだ分は残る */
export function BatchSection() {
  return (
    <section className="st-sec" aria-labelledby="st-batch">
      <h2 id="st-batch">まとめての操作</h2>
      <ul className="st-list">
        <OaBatch />
        <VenuesGate><IssuesBatch /></VenuesGate>
      </ul>
    </section>
  );
}

function OaBatch() {
  const { data, reload } = useAppData();
  const toast = useToast();
  const [progress, setProgress] = useState('');
  const unchecked = data.entries.filter((e) => e.kind === 'paper' && e.doi && !e.oa.checkedAt).length;
  const run = async () => {
    if (progress) return;
    let done = 0;
    try {
      for (;;) {
        setProgress(`判定中… ${done} 件`);
        const r = await api.checkOaStep();
        done += r.checked;
        // 1 件も判定できなかった回が出たら止める (同じものを問い合わせ続けないように)
        if (r.remaining <= 0 || r.checked === 0) break;
      }
      toast(`Open Access を ${done} 件判定しました`);
    } catch (err) {
      toast(`${done} 件判定したところで止まりました: ${(err as Error).message}`, true);
    } finally {
      // 途中で止まっても、判定済みの分を画面に出す
      await reload().catch(() => undefined);
      setProgress('');
    }
  };
  return (
    <li className="st-item">
      <div className="st-item-main">
        <div className="st-item-title">Open Access をまとめて判定</div>
        <div className="st-item-note">DOI があって、まだ判定していない論文を、OpenAlex で 40 件ずつ調べます。未判定 {unchecked} 件。</div>
      </div>
      <button type="button" className="hbtn" disabled={progress !== '' || unchecked === 0} onClick={() => void run()}>
        {progress || (unchecked ? '判定する' : '未判定なし')}
      </button>
    </li>
  );
}

function IssuesBatch() {
  const { data } = useVenueStore();
  const { refresh } = useIssueRefresh();
  const toast = useToast();
  const [progress, setProgress] = useState('');
  const journals = (data?.venues ?? []).filter((v) => v.kind === 'journal' && !v.archived && v.issn);
  const run = async () => {
    if (progress) return;
    let ok = 0;
    for (const [i, v] of journals.entries()) {
      setProgress(`確認中… ${i + 1} / ${journals.length}`);
      if (await refresh(v, true)) ok++;
    }
    setProgress('');
    toast(ok === journals.length ? `${ok} 誌の号を確認しました` : `${journals.length} 誌のうち ${ok} 誌を確認しました。残りは取得できませんでした`, ok !== journals.length);
  };
  return (
    <li className="st-item">
      <div className="st-item-main">
        <div className="st-item-title">論文誌の号をまとめて確認</div>
        <div className="st-item-note">ISSN のある論文誌 {journals.length} 誌の最近の号を、Crossref から 1 誌ずつ取得します。</div>
      </div>
      <button type="button" className="hbtn" disabled={progress !== '' || !journals.length} onClick={() => void run()}>
        {progress || '確認する'}
      </button>
    </li>
  );
}
