import { navigate, type Route } from '../../lib/router';

/** showStats: プロジェクトを開いている間は、統計を「このプロジェクト」の中に出すのでここでは出さない */
export function SidebarFooter({ route, showStats = true }: { route: Route; showStats?: boolean }) {
  const item = (label: string, on: boolean, to: Route) => (
    <button type="button" className={'side-foot-item' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} onClick={() => navigate(to)}>{label}</button>
  );
  // 統計と設定は、1 行に並べる (縦に積むと、サイドバーの下が長くなるため)
  return (
    <div className="side-foot">
      {showStats && item('統計', route.name === 'stats', { name: 'stats' })}
      {item('設定', route.name === 'settings', { name: 'settings' })}
    </div>
  );
}
