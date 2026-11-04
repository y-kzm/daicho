import { lazy, Suspense, useEffect } from 'react';
import { navigate, scopeOf, useRoute, withScope, type Route } from '../lib/router';
import { useAppData } from '../state/AppDataContext';
import { DialogProvider, useDialogs } from '../state/DialogContext';
import { LibraryProvider } from '../state/LibraryContext';
import { ScopeProvider } from '../state/ScopeContext';
import { AppDialogs } from './AppDialogs';
import { LibraryView } from './library/LibraryView';
import { ProjectView } from './project/ProjectView';
import { Shell } from './Shell';
import { SettingsView } from './settings/SettingsView';
import { StatsView } from './StatsView';
import { VenuesProvider } from '../venues/VenuesContext';

// 国際会議と論文誌の画面は、開いたときに読み込む (最初に読む JS を小さくするため)
// 更新の公開後に古いタブで開くと、前の版のファイルが無くて読み込めないので、1 回だけ再読み込みする
const RELOADED = 'daicho.chunkReload';
const VenuesView = lazy(() => import('../venues/VenuesView').then(
  (m) => {
    try { sessionStorage.removeItem(RELOADED); } catch { /* 保存できない環境では何もしない */ }
    return { default: m.VenuesView };
  },
  (err: unknown) => {
    let first = false;
    try { first = !sessionStorage.getItem(RELOADED); if (first) sessionStorage.setItem(RELOADED, '1'); } catch { /* 同上 */ }
    if (first) { location.reload(); return new Promise<never>(() => undefined); }
    throw err;
  },
));

export type { DialogState } from '../state/DialogContext';

export function App() {
  const route = useRoute();
  const { projectById } = useAppData();
  const wanted = scopeOf(route);
  const missing = wanted !== null && !projectById(wanted);
  // 一覧・統計が削除済みのプロジェクトを指していたら全体へ戻す (カンバンは「見つかりません」を出す)
  useEffect(() => {
    if (missing && route.name !== 'project') navigate(withScope(route, null), { replace: true });
  }, [missing, route]);
  const scope = missing ? null : wanted;

  return (
    <DialogProvider>
      {/* 範囲が変わっても読み込み直さないように、LibraryProvider の外に置く */}
      <VenuesProvider active={route.name === 'venues' || route.name === 'settings'}>
        <ScopeProvider scope={scope}>
          {/* key: 範囲ごとに絞り込み・開いている詳細を別々に持つ */}
          <LibraryProvider key={scope ?? 'all'} scope={scope}>
            <Shell route={route}><RouteBody route={route} /></Shell>
            <AppDialogs />
          </LibraryProvider>
        </ScopeProvider>
      </VenuesProvider>
    </DialogProvider>
  );
}

function RouteBody({ route }: { route: Route }) {
  const { open } = useDialogs();
  if (route.name === 'stats') return <StatsView />;
  if (route.name === 'settings') return <SettingsView />;
  // key: 国際会議と論文誌を行き来したときに、選択と表示の状態を作り直す
  if (route.name === 'venues') {
    return (
      <Suspense fallback={<div className="df-note"><span className="spin" />読み込んでいます…</div>}>
        <VenuesView key={route.kind} kind={route.kind} />
      </Suspense>
    );
  }
  if (route.name === 'project') {
    // key: 別プロジェクトへ移ったときに選択・メモ入力状態を作り直す
    return (
      <ProjectView key={route.id} projectId={route.id}
        onEdit={(id) => open({ kind: 'entry', id })}
        onBibtex={(ids) => open({ kind: 'bibtex', ids })} />
    );
  }
  return <LibraryView />;
}
