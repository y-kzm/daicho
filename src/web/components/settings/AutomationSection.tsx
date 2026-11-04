import { useState } from 'react';
import type { Automation } from '../../../shared/types';
import { api } from '../../api';
import { useAppData } from '../../state/AppDataContext';
import { useToast } from '../../state/useToast';
import { useVenueStore } from '../../venues/VenuesContext';

interface Item {
  key: keyof Automation;
  title: string;
  when: string;
  sends: string;
}

const ITEMS: Item[] = [
  { key: 'oaOnSave', title: 'Open Access の判定', when: '論文を追加したとき、DOI を変えて保存したとき', sends: 'DOI を OpenAlex へ' },
  { key: 'issuesOnOpen', title: '論文誌の号の確認', when: '論文誌の画面を開いたとき。7 日以上確認していない論文誌だけ', sends: 'ISSN を Crossref へ (ブラウザから)' },
  { key: 'candidateLatest', title: '検索の候補の最新号', when: '論文誌を検索して、候補を出したとき', sends: 'ISSN を Crossref へ (ブラウザから)' },
];

const latest = (dates: string[]): string => dates.filter(Boolean).sort().pop() ?? '';

/** 裏で自動に動く処理。いつ動き、何を送るかを見せ、1 つずつ止められる */
export function AutomationSection() {
  const { data, applyData } = useAppData();
  const { data: venues } = useVenueStore();
  const toast = useToast();
  const [busy, setBusy] = useState<keyof Automation | null>(null);
  const papers = data.entries.filter((e) => e.kind === 'paper' && e.doi);
  const journals = (venues?.venues ?? []).filter((v) => v.kind === 'journal' && v.issn);
  const lastOa = latest(papers.map((e) => e.oa.checkedAt));
  const lastIssues = latest(journals.map((v) => v.issuesCheckedAt));

  const status: Record<keyof Automation, string> = {
    oaOnSave: `DOI のある論文 ${papers.length} 件のうち、判定済み ${papers.filter((e) => e.oa.checkedAt).length} 件${lastOa ? `。最後に判定した日 ${lastOa}` : ''}`,
    issuesOnOpen: venues
      ? `ISSN のある論文誌 ${journals.length} 誌のうち、確認済み ${journals.filter((v) => v.issuesCheckedAt).length} 誌${lastIssues ? `。最後に確認した日 ${lastIssues}` : ''}`
      : '',
    candidateLatest: '検索のたびに、候補の上から最大 12 誌を調べます。結果は保存しません。',
  };

  const toggle = async (key: keyof Automation, on: boolean) => {
    if (busy) return;
    setBusy(key);
    try {
      const automation = await api.setAutomation({ [key]: on });
      applyData({ ...data, automation });
      toast(on ? '自動の処理を有効にしました' : '自動の処理を止めました');
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="st-sec" aria-labelledby="st-auto">
      <h2 id="st-auto">自動の処理</h2>
      <p className="st-lead">操作をしなくても、裏で動く処理です。止めた処理は、それぞれの画面のボタンか、下の「まとめての操作」から手で動かせます。</p>
      <ul className="st-list">
        {ITEMS.map((it) => {
          const on = data.automation[it.key];
          return (
            <li key={it.key} className="st-item">
              <div className="st-item-main">
                <div className="st-item-title">{it.title}</div>
                <dl className="st-facts">
                  <dt>いつ</dt><dd>{it.when}</dd>
                  <dt>送るもの</dt><dd>{it.sends}</dd>
                  {status[it.key] && <><dt>状況</dt><dd>{status[it.key]}</dd></>}
                </dl>
              </div>
              <label className="st-switch">
                <input type="checkbox" role="switch" checked={on} disabled={busy !== null} aria-label={`${it.title}を自動で行う`}
                  onChange={(ev) => void toggle(it.key, ev.target.checked)} />
                <span>{on ? '動く' : '止めている'}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
