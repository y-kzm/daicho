import type { VenueSource } from '../../shared/venues';
import { SOURCE_LABELS } from './sources';

/** どこから来た値かを示す小さな印。手入力は既定なので出さない (all を付けると出す) */
export function SourceBadge({ source, date, all = false }: { source: VenueSource; date?: string; all?: boolean }) {
  if (source === 'manual' && !all) return null;
  const l = SOURCE_LABELS[source];
  return (
    <span className={'vn-src-badge s-' + source} title={l.long}>
      {l.short}{date ? ` · ${date.slice(5).replace('-', '/')}` : ''}
    </span>
  );
}
