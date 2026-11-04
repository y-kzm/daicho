import { navigate, type Route } from '../../lib/router';
import { SideItem } from './SideItem';

/** showStats: プロジェクトを開いている間は、統計を「このプロジェクト」の中に出すのでここでは出さない */
export function SidebarFooter({ route, showStats = true }: { route: Route; showStats?: boolean }) {
  return (
    <div className="side-foot">
      {showStats && <SideItem label="統計" on={route.name === 'stats'} onClick={() => navigate({ name: 'stats' })} />}
      <SideItem label="設定" on={route.name === 'settings'} onClick={() => navigate({ name: 'settings' })} />
    </div>
  );
}
