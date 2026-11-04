import { AutomationSection } from './AutomationSection';
import { BatchSection } from './BatchSection';
import { DataSection } from './DataSection';
import { ServicesSection } from './ServicesSection';

/** #/settings。自動の処理、まとめての操作、データ、外部サービスを 1 か所にまとめる */
export function SettingsView() {
  return (
    <div className="st">
      <AutomationSection />
      <BatchSection />
      <DataSection />
      <ServicesSection />
    </div>
  );
}
