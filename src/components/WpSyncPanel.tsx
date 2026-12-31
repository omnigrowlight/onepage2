import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { OmniGrowData } from '../types/omnigrow';
import { saasApi, type WpSyncStatus } from '../utils/saasApi';
import { downloadConnectorPluginZip } from '../utils/wpThemeGenerator';

interface Props {
  data: OmniGrowData;
  domain: string;
  onSynced: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const btn =
  'px-3 py-2 text-xs font-semibold bg-white border border-[#E4E7EC] rounded-lg cursor-pointer text-[#0F172A]';

export function WpSyncPanel({ data, domain, onSynced, onNotify }: Props) {
  const slug = data.settings.slug;
  const [status, setStatus] = useState<WpSyncStatus | null>(null);
  const [newKey, setNewKey] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await saasApi.getWpSyncStatus(slug, domain));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load sync status.');
    }
  }, [slug, domain, onNotify]);

  useEffect(() => {
    setNewKey('');
    setConfirmReplace(false);
    void load();
  }, [load]);

  const createKey = async () => {
    if (status?.linked && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    try {
      const res = await saasApi.createWpSyncKey(slug, domain);
      setNewKey(res.key);
      setConfirmReplace(false);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create a sync key.');
    }
  };

  const report = status?.report;

  return (
    <div className="p-5 sm:p-6 space-y-3 bg-white text-xs text-[#334155]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-[#0F172A]">WordPress sync · {domain}</h4>
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={() => downloadConnectorPluginZip(data)}>
            Download connector ZIP
          </button>
          <button type="button" className={btn} onClick={() => void createKey()}>
            {confirmReplace ? 'Confirm: old key stops working' : status?.linked ? 'Replace sync key' : 'Create sync key'}
          </button>
          <button
            type="button"
            className={btn}
            title="Refresh sync status"
            onClick={() => void load().then(onSynced)}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {newKey && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 space-y-1">
          <p>Shown once. In WordPress, open Settings → OmniGrow Sync and enter:</p>
          <p>
            App URL: <code className="break-all select-all">{window.location.origin}</code>
          </p>
          <p>
            Sync key: <code className="break-all select-all">{newKey}</code>
          </p>
        </div>
      )}

      {!status?.linked ? (
        <p>Not connected. Install the connector ZIP in WordPress once, then create a key.</p>
      ) : !report ? (
        <p>Key created. Waiting for WordPress to connect.</p>
      ) : (
        <div className="space-y-2">
          <p className="font-semibold">
            {status.inSync
              ? `In sync (theme v${status.latestVersion})`
              : status.latestVersion
                ? `Out of sync: v${status.latestVersion} not applied yet`
                : 'Connected. Push a theme to sync it.'}
          </p>
          <p>
            Last contact {status.lastSeenAt?.slice(0, 16).replace('T', ' ')} UTC · WordPress {report.wpVersion} ·
            Active theme {report.themeSlug}
          </p>
          <p>{report.message}</p>
          {report.conflicts.length > 0 && (
            <p className="text-amber-800">Edited in WordPress: {report.conflicts.join(', ')}</p>
          )}
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {report.plugins.map((p) => (
              <li key={p.slug + p.name}>
                {p.name} {p.version} {p.active ? '' : '(inactive)'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
