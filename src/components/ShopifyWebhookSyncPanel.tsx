import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { getAuthToken } from '../utils/saasApi';

interface ShopifySyncLog {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  customerName?: string;
  customerEmail?: string;
  outcome: string;
  status: 'processed' | 'duplicate' | 'ignored';
  receivedAt: string;
  topic?: string;
  entityType?: 'order' | 'customer';
}

interface ShopifyConnectionPublic {
  platform: 'shopify';
  enabled: boolean;
  storeUrl: string;
  storeId: string;
  syncOrdersEnabled?: boolean;
  syncCustomersEnabled?: boolean;
  lastOrderSyncAt?: string;
  lastCustomerSyncAt?: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  webhookPath: string;
  customerWebhookPath?: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  recentLogs: ShopifySyncLog[];
  updatedAt?: string;
}

interface ShopifyWebhookSyncPanelProps {
  tenantSlug: string;
  onNotify: (msg: string) => void;
}

function formatSyncTime(iso?: string): string {
  if (!iso) return 'Not yet synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not yet synced';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ShopifyWebhookSyncPanel: React.FC<ShopifyWebhookSyncPanelProps> = ({
  tenantSlug,
  onNotify,
}) => {
  const [conn, setConn] = useState<ShopifyConnectionPublic | null>(null);
  const [canManage, setCanManage] = useState(true);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [testingKind, setTestingKind] = useState<'order' | 'customer' | null>(null);

  const [storeId, setStoreId] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [syncOrders, setSyncOrders] = useState(true);
  const [syncCustomers, setSyncCustomers] = useState(true);
  const [oneTimeSecret, setOneTimeSecret] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const hydrate = useCallback((next: ShopifyConnectionPublic | null) => {
    setStoreId(next?.storeId ?? '');
    setEnabled(next ? next.enabled : true);
    setSyncOrders(next?.syncOrdersEnabled ?? true);
    setSyncCustomers(next?.syncCustomersEnabled ?? true);
    setWebhookSecret('');
  }, []);

  const loadConnection = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setAuthNeeded(true);
      return;
    }
    setAuthNeeded(false);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/saas/commerce/connections?tenantSlug=${encodeURIComponent(tenantSlug)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 401) {
        setAuthNeeded(true);
        return;
      }
      if (!res.ok) return;
      const payload = (await res.json()) as {
        canManage?: boolean;
        connections?: Array<ShopifyConnectionPublic & { platform: string }>;
      };
      if (typeof payload.canManage === 'boolean') setCanManage(payload.canManage);
      const shopify = payload.connections?.find((c) => c.platform === 'shopify') ?? null;
      setConn(shopify);
      hydrate(shopify);
    } catch {
      // Ignore offline errors in preview
    } finally {
      setLoading(false);
    }
  }, [tenantSlug, hydrate]);

  useEffect(() => {
    void loadConnection();
  }, [loadConnection]);

  const copyValue = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const token = getAuthToken();
    if (!token) {
      onNotify('Sign in to save Shopify webhook sync settings.');
      return;
    }
    const cleanDomain = storeId.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (cleanDomain && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(cleanDomain)) {
      setFormError('Enter your .myshopify.com domain (for example, your-store.myshopify.com).');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/saas/commerce/connections/shopify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantSlug,
          enabled,
          storeId: cleanDomain,
          storeUrl: cleanDomain ? `https://${cleanDomain}` : undefined,
          webhookSecret: webhookSecret.trim() || undefined,
          syncOrdersEnabled: syncOrders,
          syncCustomersEnabled: syncCustomers,
        }),
      });
      const payload = (await res.json()) as {
        connection?: ShopifyConnectionPublic;
        error?: string;
      };
      if (!res.ok || !payload.connection) {
        setFormError(payload.error || 'Could not save Shopify webhook settings.');
        return;
      }
      setConn(payload.connection);
      hydrate(payload.connection);
      onNotify('Saved Shopify webhook sync settings.');
    } catch {
      setFormError('Network error saving Shopify webhook settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateSecret = async () => {
    setFormError(null);
    const token = getAuthToken();
    if (!token) {
      onNotify('Sign in to generate a signing secret.');
      return;
    }
    setGenerating(true);
    try {
      const cleanDomain = storeId.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      const res = await fetch('/api/saas/commerce/connections/shopify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantSlug,
          enabled,
          storeId: cleanDomain || undefined,
          storeUrl: cleanDomain ? `https://${cleanDomain}` : undefined,
          syncOrdersEnabled: syncOrders,
          syncCustomersEnabled: syncCustomers,
          generateSecret: true,
        }),
      });
      const payload = (await res.json()) as {
        connection?: ShopifyConnectionPublic;
        generatedWebhookSecret?: string;
        error?: string;
      };
      if (!res.ok || !payload.connection) {
        setFormError(payload.error || 'Could not generate signing secret.');
        return;
      }
      setConn(payload.connection);
      hydrate(payload.connection);
      if (payload.generatedWebhookSecret) {
        setOneTimeSecret(payload.generatedWebhookSecret);
      }
      onNotify('Generated a new Shopify webhook signing secret.');
    } catch {
      setFormError('Network error generating signing secret.');
    } finally {
      setGenerating(false);
    }
  };

  const handleTestSync = async (kind: 'order' | 'customer') => {
    setFormError(null);
    const token = getAuthToken();
    if (!token) return;
    setTestingKind(kind);
    try {
      const res = await fetch('/api/saas/commerce/connections/shopify/test-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tenantSlug, kind }),
      });
      const payload = (await res.json()) as {
        message?: string;
        error?: string;
        connection?: ShopifyConnectionPublic;
      };
      if (!res.ok) {
        setFormError(payload.error || 'Could not run signed webhook check.');
        return;
      }
      if (payload.connection) setConn(payload.connection);
      onNotify(payload.message || 'Signed Shopify webhook test passed.');
    } catch {
      setFormError('Could not reach server to run webhook test.');
    } finally {
      setTestingKind(null);
    }
  };

  const orderWebhookUrl = `${window.location.origin}${
    conn?.webhookPath || `/api/webhooks/shopify/order?tenantSlug=${encodeURIComponent(tenantSlug)}`
  }`;
  const customerWebhookUrl = `${window.location.origin}${
    conn?.customerWebhookPath || `/api/webhooks/shopify/customer?tenantSlug=${encodeURIComponent(tenantSlug)}`
  }`;
  const isReady = Boolean(conn?.hasWebhookSecret && conn.enabled);
  const statusLabel = authNeeded
    ? 'Preview mode'
    : isReady
    ? 'Active'
    : conn?.hasWebhookSecret && !conn.enabled
    ? 'Paused'
    : 'Setup required';

  const recentLogs = conn?.recentLogs ?? [];
  const readOnly = authNeeded || !canManage;

  return (
    <section
      aria-labelledby="shopify-webhook-sync-heading"
      className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#0F5C4D]" />
            <h2
              id="shopify-webhook-sync-heading"
              className="font-display text-base font-semibold text-[#0F172A]"
            >
              Shopify webhook synchronization
            </h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Sync paid orders, cancellations, and customer profiles from Shopify into bookings and CRM records automatically.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155]">
            <span
              className={`w-2 h-2 rounded-full ${
                isReady ? 'bg-[#15803D]' : conn?.hasWebhookSecret ? 'bg-[#D97706]' : 'bg-[#94A3B8]'
              }`}
            />
            {statusLabel}
          </span>
          <button
            type="button"
            onClick={() => void loadConnection()}
            disabled={loading || authNeeded}
            className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {authNeeded && (
          <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            Sign in to a workspace account to save a Shopify signing secret, toggle live sync, or run signed webhook tests.
          </div>
        )}
        {!authNeeded && !canManage && (
          <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs text-[#475569]">
            Only workspace owners and managers can modify Shopify webhook credentials or run sync tests.
          </div>
        )}

        {oneTimeSecret && (
          <div className="p-3.5 rounded-lg bg-[#EAF3F1] border border-[#BBD6CF] space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#0F5C4D]">
                  Copy your new signing secret now
                </p>
                <p className="text-[11px] text-[#334155]">
                  For security, this secret is shown only once. Paste it into Shopify Admin webhook settings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOneTimeSecret(null)}
                aria-label="Dismiss signing secret"
                className="p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={oneTimeSecret}
                className="flex-1 h-8 px-2.5 rounded-md bg-white border border-[#BBD6CF] font-mono-num text-[11px] text-[#0F172A]"
              />
              <button
                type="button"
                onClick={() => copyValue(oneTimeSecret, 'Shopify signing secret')}
                className="h-8 px-3 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-medium rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            </div>
          </div>
        )}

        {formError && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Configuration Form */}
          <form onSubmit={handleSave} className="lg:col-span-7 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="shopify-sync-domain"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Shopify shop domain
                </label>
                <input
                  id="shopify-sync-domain"
                  type="text"
                  value={storeId}
                  disabled={readOnly}
                  onChange={(e) => setStoreId(e.target.value)}
                  placeholder="your-store.myshopify.com"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs focus:outline-none focus:border-[#0F5C4D] disabled:bg-[#F7F8FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="shopify-sync-secret"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Webhook signing secret
                  {conn?.hasWebhookSecret && (
                    <span className="ml-1.5 font-mono-num text-[11px] text-[#0F5C4D]">
                      saved {conn.webhookSecretPreview}
                    </span>
                  )}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="shopify-sync-secret"
                    type="password"
                    value={webhookSecret}
                    disabled={readOnly}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder={conn?.hasWebhookSecret ? 'Leave blank to keep saved' : 'Paste Shopify signing secret'}
                    className="flex-1 h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs font-mono-num focus:outline-none focus:border-[#0F5C4D] disabled:bg-[#F7F8FA]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateSecret}
                    disabled={readOnly || generating}
                    title="Generate and rotate a new signing secret"
                    className="h-9 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg shrink-0 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    {generating ? '...' : 'Rotate'}
                  </button>
                </div>
              </div>
            </div>

            {/* Sync toggles */}
            <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#E4E7EC]">
              <label className="flex items-start gap-3 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={readOnly}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="mt-0.5 accent-[#0F5C4D]"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#0F172A]">Enable Shopify webhook sync</p>
                  <p className="text-[11px] text-[#64748B]">
                    When paused, incoming signed deliveries are acknowledged safely without updating records.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncOrders}
                  disabled={readOnly}
                  onChange={(e) => setSyncOrders(e.target.checked)}
                  className="mt-0.5 accent-[#0F5C4D]"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Sync orders
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Handles orders/create, orders/paid, orders/updated, and orders/cancelled.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncCustomers}
                  disabled={readOnly}
                  onChange={(e) => setSyncCustomers(e.target.checked)}
                  className="mt-0.5 accent-[#0F5C4D]"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Sync customer profiles
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Handles customers/create and customers/update, plus buyers embedded on orders, without overwriting existing CRM notes.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleTestSync('order')}
                  disabled={readOnly || !conn?.hasWebhookSecret || testingKind !== null}
                  className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingKind === 'order' ? 'animate-spin' : ''}`} />
                  Test order ping
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestSync('customer')}
                  disabled={readOnly || !conn?.hasWebhookSecret || testingKind !== null}
                  className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingKind === 'customer' ? 'animate-spin' : ''}`} />
                  Test customer ping
                </button>
              </div>
              <button
                type="submit"
                disabled={readOnly || saving}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save sync settings'}
              </button>
            </div>

            {conn?.lastTestMessage && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  conn.lastTestOk
                    ? 'bg-[#EAF3F1] border-[#C6DDD7] text-[#0F5C4D]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{conn.lastTestMessage}</span>
              </div>
            )}
          </form>

          {/* Callback URLs & Sync Summary */}
          <div className="lg:col-span-5 space-y-4 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                <span>Order webhook URL</span>
                <span className="text-[11px] font-normal text-[#64748B] font-mono-num">
                  orders/*
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={orderWebhookUrl}
                  aria-label="Shopify order webhook URL"
                  className="flex-1 h-8 px-2.5 rounded-md bg-white border border-[#E4E7EC] font-mono-num text-[11px] text-[#334155]"
                />
                <button
                  type="button"
                  onClick={() => copyValue(orderWebhookUrl, 'order webhook URL')}
                  className="h-8 px-2.5 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                <span>Customer webhook URL</span>
                <span className="text-[11px] font-normal text-[#64748B] font-mono-num">
                  customers/*
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={customerWebhookUrl}
                  aria-label="Shopify customer webhook URL"
                  className="flex-1 h-8 px-2.5 rounded-md bg-white border border-[#E4E7EC] font-mono-num text-[11px] text-[#334155]"
                />
                <button
                  type="button"
                  onClick={() => copyValue(customerWebhookUrl, 'customer webhook URL')}
                  className="h-8 px-2.5 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E4E7EC]">
              <div>
                <p className="text-[11px] text-[#64748B]">Orders last synced</p>
                <p className="text-xs font-semibold text-[#0F172A] tabular-nums mt-0.5">
                  {formatSyncTime(conn?.lastOrderSyncAt)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Customers last synced</p>
                <p className="text-xs font-semibold text-[#0F172A] tabular-nums mt-0.5">
                  {formatSyncTime(conn?.lastCustomerSyncAt)}
                </p>
              </div>
            </div>

            <ol className="space-y-1 text-[11px] text-[#475569] list-decimal list-inside pt-3 border-t border-[#E4E7EC] leading-relaxed">
              <li>Open Shopify Admin → Settings → Notifications → Webhooks.</li>
              <li>Add order events pointing to the order URL and customer events pointing to the customer URL.</li>
              <li>Use the same signing secret above (HMAC-SHA256 verification enabled).</li>
            </ol>

            <p className="text-[11px] text-[#64748B] flex items-start gap-1.5 pt-2 border-t border-[#E4E7EC]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0 mt-0.5" />
              <span>
                Every webhook delivery is signature-verified against raw request bytes, deduplicated on retry, and kept scoped to your workspace.
              </span>
            </p>
          </div>
        </div>

        {/* Recent Sync Activity Table */}
        <div className="border-t border-[#E4E7EC] pt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#0F172A]">
              Recent Shopify sync activity
            </h3>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {recentLogs.length} {recentLogs.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          {recentLogs.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 border border-dashed border-[#E4E7EC] rounded-lg text-center">
              No Shopify webhook deliveries yet. Run a signed test ping or send a live event from Shopify Admin.
            </p>
          ) : (
            <div className="border border-[#E4E7EC] rounded-lg overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-[11px] font-medium text-[#64748B]">
                    <th className="py-2 px-3">Topic</th>
                    <th className="py-2 px-3">Reference</th>
                    <th className="py-2 px-3">Outcome</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {recentLogs.slice(0, 12).map((log) => (
                    <tr key={log.id} className="bg-white">
                      <td className="py-2.5 px-3 font-mono-num text-[#0F172A] whitespace-nowrap">
                        {log.topic || (log.entityType === 'customer' ? 'customers/update' : 'orders/paid')}
                      </td>
                      <td className="py-2.5 px-3 text-[#334155]">
                        {log.entityType === 'customer'
                          ? log.customerName || log.customerEmail || log.orderId
                          : `#${log.orderId}${log.amount > 0 ? ` · ${log.currency} ${log.amount.toFixed(2)}` : ''}`}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">{log.outcome}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium">
                        <span
                          className={
                            log.status === 'processed'
                              ? 'text-[#15803D]'
                              : log.status === 'duplicate'
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                          }
                        >
                          {log.status === 'processed'
                            ? 'Synced'
                            : log.status === 'duplicate'
                            ? 'Duplicate skipped'
                            : 'Ignored'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatSyncTime(log.receivedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
