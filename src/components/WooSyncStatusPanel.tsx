import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import type { OmniGrowData } from '../types/omnigrow';
import type {
  WooSyncLogEntry,
  WooSyncLogFilter,
  WooSyncLogsResponse,
} from '../types/wooSync';
import { saasApi } from '../utils/saasApi';

interface WooSyncStatusPanelProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

const POLL_INTERVAL_MS = 5000;

const FILTER_TABS: Array<{ key: WooSyncLogFilter; label: string }> = [
  { key: 'all', label: 'All events' },
  { key: 'live', label: 'Live pushes' },
  { key: 'staged', label: 'Staged' },
  { key: 'errors', label: 'Errors' },
  { key: 'callbacks', label: 'Callbacks' },
];

const KIND_LABELS: Record<WooSyncLogEntry['kind'], string> = {
  push_live: 'Live push',
  push_staged: 'Staged push',
  push_error: 'Push error',
  connection_test: 'API test',
  order_paid: 'Paid order',
  error_callback: 'Error callback',
};

function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRelative(iso?: string): string {
  if (!iso) return 'None yet';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'Just now';
  const sec = Math.floor(ms / 1000);
  if (sec < 10) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function WooSyncStatusPanel({ data, onNotify }: WooSyncStatusPanelProps) {
  const { settings } = data;
  const [filter, setFilter] = useState<WooSyncLogFilter>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [payload, setPayload] = useState<WooSyncLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ackingId, setAckingId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [showWebhookSetup, setShowWebhookSetup] = useState(false);
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);
  const [secretNote, setSecretNote] = useState<{ ok: boolean; message: string } | null>(null);

  const fetchLogs = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await saasApi.getWooSyncLogs(settings.slug, filter);
        setPayload(res);
        setAuthRequired(false);
        setLoadError(null);
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        if ((err as { status?: number })?.status === 401) {
          setAuthRequired(true);
          setAutoRefresh(false);
        } else {
          setLoadError(err instanceof Error ? err.message : 'Unable to load WooCommerce sync logs.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [settings.slug, filter]
  );

  useEffect(() => {
    void fetchLogs(false);
  }, [fetchLogs]);

  useEffect(() => {
    if (!autoRefresh || authRequired) return;
    const timer = window.setInterval(() => {
      void fetchLogs(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, authRequired, fetchLogs]);

  const webhookUrl = useMemo(() => {
    const path =
      payload?.summary.webhookPath ??
      `/api/webhooks/woo/sync-callback?tenantSlug=${encodeURIComponent(settings.slug)}`;
    if (typeof window === 'undefined') return path;
    return `${window.location.origin}${path}`;
  }, [payload?.summary.webhookPath, settings.slug]);

  const orderWebhookUrl = useMemo(() => {
    const path =
      payload?.summary.orderWebhookPath ??
      `/api/webhooks/woo/order?tenantSlug=${encodeURIComponent(settings.slug)}`;
    if (typeof window === 'undefined') return path;
    return `${window.location.origin}${path}`;
  }, [payload?.summary.orderWebhookPath, settings.slug]);

  const handleAck = async (logId: string) => {
    setAckingId(logId);
    try {
      await saasApi.ackWooSyncLog(logId, settings.slug);
      onNotify('Acknowledged WooCommerce sync error.');
      await fetchLogs(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to acknowledge error.');
    } finally {
      setAckingId(null);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      const res = await saasApi.clearWooSyncLogs(settings.slug, false);
      setConfirmClear(false);
      setExpandedId(null);
      onNotify(`Cleared ${res.removed} WooCommerce sync log entr${res.removed === 1 ? 'y' : 'ies'}.`);
      await fetchLogs(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to clear sync logs.');
    } finally {
      setClearing(false);
    }
  };

  const handleSaveWebhookSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = webhookSecretInput.trim();
    if (cleaned.length < 12) {
      setSecretNote({
        ok: false,
        message: 'Use a signing secret with at least 12 characters.',
      });
      return;
    }
    setSavingSecret(true);
    setSecretNote(null);
    try {
      await saasApi.saveWooConfig({
        tenantSlug: settings.slug,
        webhookSecret: cleaned,
      });
      setWebhookSecretInput('');
      setSecretNote({
        ok: true,
        message: 'Callback signing secret saved write-only on the server.',
      });
      onNotify('Saved WooCommerce error callback secret.');
      await fetchLogs(true);
    } catch (err) {
      setSecretNote({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to save callback secret.',
      });
    } finally {
      setSavingSecret(false);
    }
  };

  const summary = payload?.summary;
  const counts = payload?.counts;
  const logs = payload?.logs ?? [];

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Activity className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                WooCommerce sync status
              </h2>
              {!authRequired && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded-md ${
                    autoRefresh
                      ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F5C4D]'
                      : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      autoRefresh ? 'bg-[#0F5C4D] animate-pulse' : 'bg-[#94A3B8]'
                    }`}
                  />
                  {autoRefresh ? 'Live · 5s' : 'Paused'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Real-time product batch push logs, REST API checks, and signed WooCommerce error callbacks.
              {lastUpdatedAt && (
                <span className="font-mono-num text-[#94A3B8] ml-1.5">
                  Updated {formatTimeShort(lastUpdatedAt)}
                </span>
              )}
            </p>
          </div>
        </div>

        {!authRequired && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {autoRefresh ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-[#64748B]" />
                  Pause live
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  Resume live
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowWebhookSetup((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium border rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                showWebhookSetup
                  ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F5C4D]'
                  : 'bg-white border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A]'
              }`}
            >
              <Webhook className="w-3.5 h-3.5" />
              Callback setup
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchLogs(true)}
              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {logs.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#B91C1C] bg-white border border-[#E4E7EC] hover:border-[#FECACA] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            {confirmClear && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClear()}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {clearing ? 'Clearing…' : 'Confirm clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {authRequired ? (
        <div className="p-6">
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] flex items-center gap-3 text-xs text-[#475569]">
            <Lock className="w-4 h-4 text-[#64748B] shrink-0" />
            <span>
              Sign in through your OmniGrow SaaS account to monitor live WooCommerce product push logs and error callbacks.
            </span>
          </div>
        </div>
      ) : (
        <div className="p-6 space-y-5">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
              <p className="text-[11px] font-medium text-[#64748B]">Total pushes</p>
              <p className="font-display font-mono-num text-xl font-semibold text-[#0F172A] mt-0.5">
                {summary?.totalPushes ?? 0}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Last: {formatRelative(summary?.lastPushAt)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
              <p className="text-[11px] font-medium text-[#64748B]">Live items synced</p>
              <p className="font-display font-mono-num text-xl font-semibold text-[#0F5C4D] mt-0.5">
                {summary?.liveSyncedItems ?? 0}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {summary?.configured && summary?.enabled ? 'REST API live' : 'Staging mode'}
              </p>
            </div>
            <div
              className={`p-3.5 rounded-xl border ${
                (summary?.openErrors ?? 0) > 0
                  ? 'bg-[#FEF2F2] border-[#FECACA]'
                  : 'bg-[#F7F8FA] border-[#E4E7EC]'
              }`}
            >
              <p className="text-[11px] font-medium text-[#64748B]">Open errors</p>
              <p
                className={`font-display font-mono-num text-xl font-semibold mt-0.5 ${
                  (summary?.openErrors ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                }`}
              >
                {summary?.openErrors ?? 0}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {(summary?.openErrors ?? 0) > 0 ? 'Needs review' : 'All clear'}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
              <p className="text-[11px] font-medium text-[#64748B]">Error callbacks</p>
              <p className="font-display font-mono-num text-xl font-semibold text-[#0F172A] mt-0.5">
                {summary?.totalCallbacks ?? 0}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {summary?.hasWebhookSecret
                  ? `Secret set (${summary.webhookSecretPreview})`
                  : 'Secret not set'}
              </p>
            </div>
          </div>

          {/* Collapsible Webhook Callback Configuration */}
          {showWebhookSetup && (
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    WooCommerce error callback endpoint (HMAC-SHA256 verified)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Configure your WooCommerce plugin or webhook to POST failed SKU/sync callbacks here with{' '}
                    <code className="font-mono-num text-[#0F172A]">X-WC-Webhook-Signature</code> (base64) or{' '}
                    <code className="font-mono-num text-[#0F172A]">X-OmniGrow-Signature</code> (hex).
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[#475569]">
                  1. Paid orders webhook (WooCommerce → Settings → Advanced → Webhooks · Topic: Order updated)
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={orderWebhookUrl}
                    aria-label="WooCommerce paid order webhook URL"
                    className="flex-1 h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(orderWebhookUrl).catch(() => {});
                      onNotify('Copied WooCommerce paid order webhook URL.');
                    }}
                    className="px-3 h-9 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                    Copy URL
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[#475569]">
                  2. Sync error callback URL (optional)
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={webhookUrl}
                    aria-label="WooCommerce error callback URL"
                    className="flex-1 h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(webhookUrl).catch(() => {});
                      onNotify('Copied WooCommerce error callback URL.');
                    }}
                    className="px-3 h-9 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                    Copy URL
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveWebhookSecret} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={webhookSecretInput}
                  onChange={(e) => setWebhookSecretInput(e.target.value)}
                  placeholder={
                    summary?.hasWebhookSecret
                      ? `Saved (${summary.webhookSecretPreview}) — enter new secret to rotate`
                      : 'Enter webhook signing secret (min 12 characters)'
                  }
                  className="flex-1 h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
                <button
                  type="submit"
                  disabled={savingSecret}
                  className="px-4 h-9 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {savingSecret ? 'Saving…' : 'Save secret'}
                </button>
              </form>

              {secretNote && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    secretNote.ok ? 'text-[#0F5C4D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {secretNote.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {secretNote.message}
                </p>
              )}
            </div>
          )}

          {loadError && (
            <div className="px-3.5 py-2.5 rounded-lg border bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] text-xs flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {/* Filter tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.key;
                const count = counts?.[tab.key] ?? 0;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                        : 'bg-white border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`ml-1.5 font-mono-num text-[11px] ${
                        active ? 'text-[#EAF3F1]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-[#64748B]">
              Retention: latest 200 events per tenant
            </span>
          </div>

          {/* Log Feed */}
          {loading ? (
            <p className="text-xs text-[#64748B] py-8 text-center">Loading WooCommerce sync logs…</p>
          ) : logs.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl border border-dashed border-[#E4E7EC] bg-[#F7F8FA] space-y-1.5">
              <p className="text-sm font-medium text-[#0F172A]">
                {filter === 'all'
                  ? 'No WooCommerce sync events recorded yet'
                  : `No ${filter} events found`}
              </p>
              <p className="text-xs text-[#64748B]">
                Run a connection test or push setup products above, or send a signed error callback to your webhook endpoint.
              </p>
            </div>
          ) : (
            <div className="border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] overflow-hidden">
              {logs.map((entry) => {
                const expanded = expandedId === entry.id;
                const needsAck =
                  (entry.status === 'error' || entry.status === 'warning') && !entry.acknowledged;
                const statusColor =
                  entry.status === 'ok'
                    ? 'text-[#0F5C4D]'
                    : entry.status === 'warning'
                      ? 'text-[#B45309]'
                      : 'text-[#B91C1C]';
                const rowBg = needsAck ? 'bg-[#FEF2F2]/40' : 'bg-white';

                return (
                  <div key={entry.id} className={rowBg}>
                    <div className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
                      {/* Status icon + Timestamp + Kind */}
                      <div className="flex items-center gap-2.5 shrink-0 md:w-56">
                        {entry.status === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0" />
                        ) : entry.status === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-semibold ${statusColor}`}>
                              {KIND_LABELS[entry.kind]}
                            </span>
                            {entry.httpStatus && (
                              <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-[#F7F8FA] border border-[#E4E7EC] text-[#475569]">
                                HTTP {entry.httpStatus}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-num text-[11px] text-[#64748B]">
                            {formatTimeShort(entry.timestamp)}
                            {entry.durationMs !== undefined ? ` · ${entry.durationMs}ms` : ''}
                          </div>
                        </div>
                      </div>

                      {/* Message + counts */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs text-[#0F172A] leading-relaxed break-words">
                          {entry.message}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num text-[#64748B]">
                          {(entry.createdCount ?? 0) > 0 && (
                            <span className="text-[#0F5C4D]">+{entry.createdCount} created</span>
                          )}
                          {(entry.updatedCount ?? 0) > 0 && (
                            <span className="text-[#0F5C4D]">~{entry.updatedCount} updated</span>
                          )}
                          {(entry.stagedCount ?? 0) > 0 && (
                            <span className="text-[#1D4ED8]">{entry.stagedCount} staged</span>
                          )}
                          {(entry.failedCount ?? 0) > 0 && (
                            <span className="text-[#B91C1C]">!{entry.failedCount} failed</span>
                          )}
                          {entry.sku && <span>SKU: {entry.sku}</span>}
                          {entry.errorCode && <span>code: {entry.errorCode}</span>}
                          {entry.callbackSource && <span>source: {entry.callbackSource}</span>}
                          {entry.actorEmail && <span>by {entry.actorEmail}</span>}
                          {entry.acknowledged && (
                            <span className="inline-flex items-center gap-1 text-[#0F5C4D]">
                              <Check className="w-3 h-3" />
                              Acked{entry.acknowledgedBy ? ` by ${entry.acknowledgedBy}` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {needsAck && (
                          <button
                            type="button"
                            disabled={ackingId === entry.id}
                            onClick={() => void handleAck(entry.id)}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] bg-white border border-[#B7DCD4] hover:bg-[#EAF3F1] rounded-md cursor-pointer disabled:opacity-50"
                          >
                            {ackingId === entry.id ? 'Saving…' : 'Acknowledge'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : entry.id)}
                          className="px-2.5 py-1 text-[11px] font-medium text-[#475569] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          Details
                          {expanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded details */}
                    {expanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-[#E4E7EC] bg-[#F7F8FA] space-y-3">
                        {entry.itemErrors && entry.itemErrors.length > 0 && (
                          <div className="overflow-x-auto border border-[#FECACA] bg-white rounded-lg">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr className="bg-[#FEF2F2] text-left text-[#991B1B] border-b border-[#FECACA]">
                                  <th className="py-1.5 px-3 font-medium">SKU</th>
                                  <th className="py-1.5 px-3 font-medium">Code</th>
                                  <th className="py-1.5 px-3 font-medium">Woo ID</th>
                                  <th className="py-1.5 px-3 font-medium">Error message</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#FEE2E2]">
                                {entry.itemErrors.map((errItem, idx) => (
                                  <tr key={`${errItem.sku}-${idx}`}>
                                    <td className="py-1.5 px-3 font-mono-num font-semibold text-[#0F172A]">
                                      {errItem.sku}
                                    </td>
                                    <td className="py-1.5 px-3 font-mono-num text-[#64748B]">
                                      {errItem.code || '—'}
                                    </td>
                                    <td className="py-1.5 px-3 font-mono-num text-[#64748B]">
                                      {errItem.wooProductId ? `#${errItem.wooProductId}` : '—'}
                                    </td>
                                    <td className="py-1.5 px-3 text-[#B91C1C]">{errItem.message}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        <pre className="bg-[#0F172A] text-[#E2E8F0] p-3 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
                          {JSON.stringify(entry, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
