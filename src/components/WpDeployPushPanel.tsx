import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  History,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import type { OmniGrowData } from '../types/omnigrow';
import type {
  EnhanceWpStatus,
  WpDeployKind,
  WpDeploymentSummary,
} from '../types/wpDeploy';
import {
  buildSelectedWpPlugins,
  generateOmniGrowConnectorPluginFiles,
  generateWordPressThemeSyncPackage,
} from '../utils/wpThemeGenerator';
import { saasApi } from '../utils/saasApi';
import type { WpThemeVibeConfig } from '../types/wpVibe';
import { WpSyncPanel } from './WpSyncPanel';

interface WpDeployPushPanelProps {
  data: OmniGrowData;
  vibe?: WpThemeVibeConfig;
  onNotify: (msg: string) => void;
}

function formatTs(iso?: string): string {
  if (!iso) return '';
  return iso.slice(0, 16).replace('T', ' ');
}

export function WpDeployPushPanel({ data, vibe, onNotify }: WpDeployPushPanelProps) {
  const { settings } = data;
  const siteCfg = data.siteLaunch;
  const [status, setStatus] = useState<EnhanceWpStatus | null>(null);
  const [deployments, setDeployments] = useState<WpDeploymentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const [kind, setKind] = useState<WpDeployKind>('bundle');
  const [targetDomain, setTargetDomain] = useState(
    siteCfg?.selectedDomain || `${settings.slug}.${settings.country === 'UG' ? 'co.ug' : 'co.za'}`
  );
  const [websiteId, setWebsiteId] = useState(
    siteCfg?.enhanceWebsiteId &&
      !siteCfg.enhanceWebsiteId.startsWith('web_pending') &&
      !siteCfg.enhanceWebsiteId.startsWith('site_pending')
      ? siteCfg.enhanceWebsiteId
      : ''
  );
  const [appId, setAppId] = useState(
    siteCfg?.enhanceAppId &&
      !siteCfg.enhanceAppId.startsWith('app_pending') &&
      !siteCfg.enhanceAppId.startsWith('app_wp_pending')
      ? siteCfg.enhanceAppId
      : ''
  );
  const [releaseNote, setReleaseNote] = useState('');
  const [autoHealthCheck, setAutoHealthCheck] = useState(true);

  const [pushing, setPushing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = useState<{
    ok: boolean;
    message: string;
    rollbackTriggered?: boolean;
  } | null>(null);

  const [inspectTarget, setInspectTarget] = useState<{
    deployment: WpDeploymentSummary;
    path: string;
    content: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, hist] = await Promise.all([
        saasApi.getEnhanceWpStatus(settings.slug),
        saasApi.listWpDeployments({ tenantSlug: settings.slug }),
      ]);
      setStatus(st);
      setDeployments(hist.deployments);
      setAuthRequired(false);
    } catch (err) {
      const statusCode = (err as { status?: number })?.status;
      if (statusCode === 401) {
        setAuthRequired(true);
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not load Enhance deploy status.');
      }
    } finally {
      setLoading(false);
    }
  }, [settings.slug, onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePush = async () => {
    setPushing(true);
    setLastOutcome(null);
    try {
      const themePkg = generateWordPressThemeSyncPackage(data, vibe);
      const pluginPkg = generateOmniGrowConnectorPluginFiles(data, vibe?.sectorCategory);
      const plugins = buildSelectedWpPlugins(data);

      const files =
        kind === 'theme'
          ? themePkg.files.map((f) => ({ path: f.path, content: f.content }))
          : kind === 'plugin'
            ? pluginPkg.files.map((f) => ({ path: f.path, content: f.content }))
            : [
                ...themePkg.files.map((f) => ({ path: f.path, content: f.content })),
                ...pluginPkg.files.map((f) => ({
                  path: `${pluginPkg.pluginSlug}/${f.path}`,
                  content: f.content,
                })),
              ];

      const slug = kind === 'plugin' ? pluginPkg.pluginSlug : themePkg.themeSlug;
      const displayName =
        kind === 'plugin'
          ? 'OmniGrow Connector Plugin'
          : kind === 'theme'
            ? `${themePkg.theme.name} Theme`
            : `${themePkg.theme.name} + Plugins Bundle`;

      const res = await saasApi.pushWpDeploy({
        kind,
        slug,
        displayName,
        tenantSlug: settings.slug,
        businessName: settings.businessName,
        targetDomain: targetDomain.trim(),
        enhanceWebsiteId: websiteId.trim() || undefined,
        enhanceAppId: appId.trim() || undefined,
        files,
        assets: kind === 'plugin' ? [] : themePkg.assets,
        plugins: kind === 'theme' ? [] : plugins,
        note: releaseNote.trim() || undefined,
        autoHealthCheck,
      });

      setReleaseNote('');
      setLastOutcome({
        ok: res.deployment.status !== 'failed' && !res.rollbackTriggered,
        message: res.message,
        rollbackTriggered: res.rollbackTriggered,
      });
      onNotify(res.message);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Push failed.';
      setLastOutcome({ ok: false, message: msg });
      onNotify(msg);
    } finally {
      setPushing(false);
    }
  };

  const handleRollback = async (dep: WpDeploymentSummary) => {
    setRollingBackId(dep.id);
    setLastOutcome(null);
    try {
      const res = await saasApi.rollbackWpDeploy({
        deploymentId: dep.id,
        autoHealthCheck,
        note: `Rolled back to v${dep.version}`,
      });
      setConfirmRollbackId(null);
      const succeeded = res.deployment.status !== 'failed';
      setLastOutcome({ ok: succeeded, message: res.message });
      onNotify(
        succeeded
          ? `Rollback snapshot v${dep.version}: ${res.deployment.status}.`
          : `Rollback to v${dep.version} failed on Enhance.`
      );
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rollback failed.';
      setLastOutcome({ ok: false, message: msg });
      onNotify(msg);
    } finally {
      setRollingBackId(null);
    }
  };

  const handleInspectFile = async (dep: WpDeploymentSummary, filePath: string) => {
    try {
      const res = await saasApi.getWpDeploymentFile(dep.id, filePath);
      setInspectTarget({ deployment: dep, path: res.path, content: res.content });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load snapshot file.');
    }
  };

  if (authRequired) {
    return (
      <div className="px-6 py-4 bg-[#F7F8FA] border-t border-[#E4E7EC] text-xs text-[#64748B] flex items-center justify-between gap-3">
        <span>
          Sign in to your OmniGrow workspace to push themes &amp; plugins directly to Enhance
          hosting and manage version rollbacks.
        </span>
      </div>
    );
  }

  const selectedPlugins = buildSelectedWpPlugins(data);

  return (
    <div className="border-t border-[#E4E7EC] bg-[#F7F8FA]/70 divide-y divide-[#E4E7EC]">
      {/* Push Controls */}
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-[#0F5C4D]" />
              WordPress snapshot staging &amp; Enhance plugin install
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Enhance&apos;s API only installs WordPress.org plugins/themes by slug—custom OmniGrow theme &amp; connector files are saved here as versioned snapshots to upload via the .zip download or WP-CLI.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] shrink-0">
            <span
              className={`font-semibold ${
                status?.configured && status.enabled ? 'text-[#0F5C4D]' : 'text-[#B45309]'
              }`}
            >
              {loading
                ? 'Checking Enhance…'
                : status?.configured && status.enabled
                  ? `Enhance connected (${status.baseUrlHost})`
                  : 'Snapshot staging ready (link Enhance in Super Admin)'}
            </span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="p-1.5 bg-white border border-[#E4E7EC] rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              title="Refresh Enhance status & history"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Target & Package Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#475569] mb-1">
              What to push
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as WpDeployKind)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            >
              <option value="bundle">Full bundle (Theme + {selectedPlugins.length} plugins)</option>
              <option value="theme">Theme template only</option>
              <option value="plugin">OmniGrow Connector + plugins</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#475569] mb-1">
              Customer domain
            </label>
            <input
              type="text"
              list={status && status.sites.length > 0 ? 'enhance-wp-sites' : undefined}
              value={targetDomain}
              onChange={(e) => {
                const raw = e.target.value;
                setTargetDomain(raw);
                const normalized = raw
                  .trim()
                  .toLowerCase()
                  .replace(/^https?:\/\//, '')
                  .replace(/\/.*$/, '');
                const chosen = status?.sites.find(
                  (s) => s.domain.toLowerCase() === normalized
                );
                if (chosen) {
                  setWebsiteId(chosen.websiteId);
                } else {
                  setWebsiteId('');
                  setAppId('');
                }
              }}
              placeholder="existing-site.co.za or sub.domain.com"
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            {status && status.sites.length > 0 && (
              <datalist id="enhance-wp-sites">
                {status.sites.map((s) => (
                  <option key={s.websiteId} value={s.domain} />
                ))}
              </datalist>
            )}
            <p className="text-[11px] text-[#64748B] mt-1">
              Type any existing WordPress domain to sync via Connector, or pick a hosted Enhance site.
            </p>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#475569] mb-1">
              Enhance Website ID (optional)
            </label>
            <input
              type="text"
              value={websiteId}
              onChange={(e) => setWebsiteId(e.target.value)}
              placeholder="e.g. web_01abc..."
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#475569] mb-1">
              WordPress App ID (optional)
            </label>
            <input
              type="text"
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              placeholder="e.g. app_01xyz..."
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="text"
            value={releaseNote}
            onChange={(e) => setReleaseNote(e.target.value)}
            placeholder="Release note (e.g. Updated fee table & WhatsApp CTA)"
            className="flex-1 px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
          />
          <label className="flex items-center gap-1.5 text-xs text-[#334155] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={autoHealthCheck}
              onChange={(e) => setAutoHealthCheck(e.target.checked)}
              className="accent-[#0F5C4D]"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Auto-rollback on error
          </label>
          <button
            type="button"
            disabled={pushing}
            onClick={() => void handlePush()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
          >
            {pushing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UploadCloud className="w-3.5 h-3.5" />
            )}
            {pushing ? 'Checking & pushing…' : 'Push to Enhance'}
          </button>
        </div>

        {lastOutcome && (
          <div
            className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-start gap-2 ${
              lastOutcome.rollbackTriggered
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : lastOutcome.ok
                  ? 'bg-[#EAF3F1] border-[#0F5C4D]/25 text-[#0F5C4D]'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {lastOutcome.rollbackTriggered ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : lastOutcome.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{lastOutcome.message}</span>
          </div>
        )}
      </div>

      <WpSyncPanel data={data} domain={targetDomain.trim()} onSynced={loadAll} onNotify={onNotify} />

      {/* Version History & Rollback */}
      <div className="p-5 sm:p-6 space-y-3 bg-white">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Deployment version history &amp; rollback ({deployments.length})
          </h4>
          {status?.activeThemeVersion && (
            <span className="text-[11px] font-mono-num text-[#64748B]">
              Latest theme v{status.activeThemeVersion}
            </span>
          )}
        </div>

        {deployments.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4">
            No pushes recorded yet. Click <strong>Push to Enhance</strong> above to create your
            first verified, rollback-ready snapshot without downloading a ZIP.
          </p>
        ) : (
          <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#F1F5F9] overflow-hidden">
            {deployments.slice(0, 12).map((dep) => {
              const badgeColor =
                dep.status === 'pushed'
                  ? 'text-[#0F5C4D] bg-[#EAF3F1]'
                  : dep.status === 'rolled_back'
                    ? 'text-[#0F5C4D] bg-[#EAF3F1]'
                    : dep.status === 'staged'
                      ? 'text-[#334155] bg-[#F1F5F9]'
                      : 'text-rose-700 bg-rose-50';
              return (
                <div
                  key={dep.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        v{dep.version}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize ${badgeColor}`}>
                        {dep.status.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] text-[#475569] capitalize">{dep.kind}</span>
                      <span className="text-[11px] font-mono-num text-[#64748B]">
                        {dep.targetDomain} · sha256:{dep.checksum}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      {formatTs(dep.createdAt)} · {dep.fileCount} files ({(dep.totalBytes / 1024).toFixed(1)} KB)
                      {dep.plugins.length > 0
                        ? ` · Plugins: ${dep.plugins.map((p) => p.slug).join(', ')}`
                        : ''}
                      {dep.note ? ` · “${dep.note}”` : ''}
                    </p>
                    <p className="text-[11px] text-[#475569]">{dep.enhanceMessage}</p>
                    {dep.healthCheck && (
                      <p
                        className={`text-[11px] ${
                          dep.healthCheck.ok ? 'text-[#0F5C4D]' : 'text-rose-700'
                        }`}
                      >
                        Health probe: {dep.healthCheck.message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {dep.filePaths.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleInspectFile(dep, dep.filePaths[0])}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#334155] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        Inspect
                      </button>
                    )}
                    {confirmRollbackId === dep.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={rollingBackId === dep.id}
                          onClick={() => void handleRollback(dep)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0F5C4D] rounded-md cursor-pointer disabled:opacity-60"
                        >
                          {rollingBackId === dep.id ? 'Restoring…' : 'Confirm rollback'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackId(null)}
                          className="p-1 text-[#64748B] cursor-pointer"
                          aria-label="Cancel rollback"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRollbackId(dep.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Rollback here
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Snapshot File Inspector Modal */}
      {inspectTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
          onClick={() => setInspectTarget(null)}
        >
          <div
            className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-4xl max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Snapshot v{inspectTarget.deployment.version} · {inspectTarget.deployment.slug}
                </p>
                <p className="text-[11px] font-mono-num text-[#64748B]">
                  sha256:{inspectTarget.deployment.checksum}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 py-2 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-wrap gap-1.5">
              {inspectTarget.deployment.filePaths.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => void handleInspectFile(inspectTarget.deployment, p)}
                  className={`px-2 py-1 text-[11px] font-mono-num rounded border cursor-pointer ${
                    inspectTarget.path === p
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                      : 'bg-white border-[#E4E7EC] text-[#475569]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono-num bg-[#0F172A] text-[#E2E8F0] overflow-auto flex-1">
              {inspectTarget.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
