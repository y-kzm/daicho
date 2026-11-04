import type { VenueInput } from '../../shared/venues';

/** 追加の画面の下に置く、手入力の入口。検索した語を名前に入れて開く */
export function ManualFoot({ what, query, onManual }: { what: string; query: string; onManual: (initial: Partial<VenueInput>) => void }) {
  const q = query.trim();
  return (
    <div className="vn-manual">
      <span>見つからない場合は、名前や締切を自分で入力して追加できます。</span>
      <button type="button" className="sbtn" onClick={() => onManual(q ? { name: q } : {})}>{what}を手入力で追加</button>
    </div>
  );
}
