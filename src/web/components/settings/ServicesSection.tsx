import { FROM_LABELS, SERVICES } from '../../lib/services';

/** 使っている外部サービスの一覧。何に使い、何を送るか */
export function ServicesSection() {
  return (
    <section className="st-sec" aria-labelledby="st-svc">
      <h2 id="st-svc">外部サービス</h2>
      <p className="st-lead">
        Daicho が問い合わせる先です。「サーバーから」は Cloudflare の Worker から、「ブラウザから」はこの画面を開いているブラウザから問い合わせます。
        どのサービスにも、メモ、タグ、プロジェクト、台帳の一覧は送りません。
      </p>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead><tr><th scope="col">サービス</th><th scope="col">用途</th><th scope="col">送るもの</th><th scope="col">どこから</th></tr></thead>
          <tbody>
            {SERVICES.map((s) => (
              <tr key={s.name}>
                <th scope="row">
                  {s.url ? <a href={s.url} target="_blank" rel="noopener">{s.name} ↗</a> : s.name}
                  {s.needs && <span className="st-needs">{s.needs}</span>}
                </th>
                <td>{s.use}</td>
                <td>{s.sends}</td>
                <td className="st-from">{FROM_LABELS[s.from]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
