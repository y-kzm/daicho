import { api } from '../../api';
import { useAppData } from '../../state/AppDataContext';
import { useDialogs } from '../../state/DialogContext';
import { useDrive } from '../../state/DriveContext';
import { useToast } from '../../state/useToast';

/** データの書き出しと、Google Drive の接続 */
export function DataSection() {
  const { data } = useAppData();
  const { status, disconnect } = useDrive();
  const { open } = useDialogs();
  const toast = useToast();
  const askDisconnect = () => open({
    kind: 'confirm', title: 'Google Drive の接続を外す',
    body: '接続を外すと、PDF の追加と削除ができなくなります。Google Drive のファイルと、論文に付けた URL は残ります。',
    confirmLabel: '接続を外す',
    onConfirm: async () => { await disconnect(); toast('Google Drive の接続を外しました'); },
  });
  return (
    <section className="st-sec" aria-labelledby="st-data">
      <h2 id="st-data">データ</h2>
      <ul className="st-list">
        <li className="st-item">
          <div className="st-item-main">
            <div className="st-item-title">エクスポート</div>
            <div className="st-item-note">文献の台帳を書き出します。CSV は表計算ソフト向け、JSON はすべての項目 (PDF の URL、Open Access など) を含みます。</div>
          </div>
          <span className="st-actions">
            <a className="hbtn" href={api.exportUrl('csv')}>CSV</a>
            <a className="hbtn" href={api.exportUrl('json')}>JSON</a>
          </span>
        </li>
        <li className="st-item">
          <div className="st-item-main">
            <div className="st-item-title">Google Drive</div>
            <div className="st-item-note">
              {!status ? '状態を確認しています…'
                : !status.configured ? '設定されていません。手順は BUILD.md の「PDF を Google Drive に保存する」にあります。'
                  : status.connected ? '接続しています。PDF は Drive の「Daicho」フォルダに保存されます。' : '接続していません。'}
            </div>
          </div>
          {status?.configured && (status.connected
            ? <button type="button" className="hbtn" onClick={askDisconnect}>接続を外す</button>
            : <a className="hbtn" href={api.driveConnectUrl}>接続する</a>)}
        </li>
        <li className="st-item">
          <div className="st-item-main">
            <div className="st-item-title">ランクを調べる</div>
            <div className="st-item-note">Impact Factor と CORE Ranking は、公開の API が無いため、それぞれのサイトで調べて入力します。</div>
          </div>
          <span className="st-actions">
            <a className="hbtn" href={data.links.jcr} target="_blank" rel="noopener">JCR ↗</a>
            <a className="hbtn" href={data.links.core} target="_blank" rel="noopener">CORE ↗</a>
          </span>
        </li>
      </ul>
    </section>
  );
}
