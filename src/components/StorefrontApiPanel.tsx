import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import { getAuthToken } from '../utils/saasApi';
import { FULFILLMENT_META, FULFILLMENT_ORDER } from '../utils/bookingFulfillment';
import type { OfferingFulfillmentKind } from '../types/omnigrow';

type CommercePlatform = 'shopify' | 'wix' | 'woocommerce' | 'facebook' | 'instagram' | 'tiktok';

const ALL_PLATFORMS: { id: CommercePlatform; label: string; group: 'web' | 'social' }[] = [
  { id: 'shopify', label: 'Shopify', group: 'web' },
  { id: 'wix', label: 'Wix', group: 'web' },
  { id: 'woocommerce', label: 'WooCommerce', group: 'web' },
  { id: 'facebook', label: 'Facebook Shop', group: 'social' },
  { id: 'instagram', label: 'Instagram Shop', group: 'social' },
  { id: 'tiktok', label: 'TikTok Shop', group: 'social' },
];

interface CommerceOrderLog {
  id: string;
  platform: CommercePlatform;
  orderId: string;
  amount: number;
  currency: string;
  customerName?: string;
  customerEmail?: string;
  outcome: string;
  status: 'processed' | 'duplicate' | 'ignored';
  receivedAt: string;
}

interface CommerceConnectionPublic {
  platform: CommercePlatform;
  enabled: boolean;
  storeUrl: string;
  storeId: string;
  checkoutMode: 'webhook_only' | 'api_sync' | 'checkout_redirect';
  defaultOutcome: OfferingFulfillmentKind;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasApiToken: boolean;
  apiTokenPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  webhookPath: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  recentLogs: CommerceOrderLog[];
  updatedAt?: string;
}

const PLATFORM_META: Record<
  CommercePlatform,
  {
    name: string;
    subtitle: string;
    urlPlaceholder: string;
    storeIdLabel: string;
    storeIdPlaceholder: string;
    apiKeyLabel: string;
    apiTokenLabel: string;
    signatureHeader: string;
    setupSteps: string[];
  }
> = {
  shopify: {
    name: 'Shopify Payments / Orders API',
    subtitle: 'Let customers pay on your existing Shopify checkout and sync paid orders straight to OmniGrow.',
    urlPlaceholder: 'https://your-store.myshopify.com',
    storeIdLabel: 'Shop domain / ID',
    storeIdPlaceholder: 'your-store.myshopify.com',
    apiKeyLabel: 'Shopify API Key (Client ID)',
    apiTokenLabel: 'Admin API Access Token (shpat_...)',
    signatureHeader: 'X-Shopify-Hmac-Sha256',
    setupSteps: [
      'In Shopify Admin → Settings → Apps & sales channels → Develop apps, create an app with read_orders scope.',
      'Copy the Admin API access token below (kept strictly server-side).',
      'Under Settings → Notifications → Webhooks, add Order payment pointing to the webhook URL below and paste the signing secret.',
    ],
  },
  wix: {
    name: 'Wix Payments / eCommerce API',
    subtitle: 'Connect your existing Wix site checkout so paid orders automatically issue invoices, tickets, or memberships.',
    urlPlaceholder: 'https://www.your-wix-site.com',
    storeIdLabel: 'Wix Site ID',
    storeIdPlaceholder: 'e.g. 9f12c34b-5678-...',
    apiKeyLabel: 'Wix Account / App ID (optional)',
    apiTokenLabel: 'Wix API Key (Bearer)',
    signatureHeader: 'X-Wix-Signature',
    setupSteps: [
      'In Wix Dashboard → Developer Tools → API Keys, generate an API key with Orders Read permission.',
      'Paste your Wix Site ID and API key below (never exposed in browser code).',
      'Create an Automation / Webhook on "Order Paid" targeting the webhook URL below with your signing secret.',
    ],
  },
  woocommerce: {
    name: 'WooCommerce Checkout & REST API',
    subtitle: 'Accept payments through your existing WordPress + WooCommerce gateways (PayFast, Yoco, Stripe, EFT).',
    urlPlaceholder: 'https://your-wordpress-site.com',
    storeIdLabel: 'Store label (optional)',
    storeIdPlaceholder: 'Main WordPress Shop',
    apiKeyLabel: 'Consumer Key (ck_...)',
    apiTokenLabel: 'Consumer Secret (cs_...)',
    signatureHeader: 'X-WC-Webhook-Signature',
    setupSteps: [
      'In WordPress → WooCommerce → Settings → Advanced → REST API, create a Read/Write key.',
      'In WooCommerce → Settings → Advanced → Webhooks, add an "Order updated" webhook pointing to the URL below.',
      'Use the same Webhook Secret below so OmniGrow verifies every paid callback.',
    ],
  },
  facebook: {
    name: 'Facebook Shop (Meta Commerce)',
    subtitle: 'Sell via Facebook Shop, Page button, or Messenger. Paid Meta Commerce orders sync straight into OmniGrow.',
    urlPlaceholder: 'https://www.facebook.com/yourpage',
    storeIdLabel: 'Meta Commerce / Catalog ID',
    storeIdPlaceholder: 'e.g. 123456789012345',
    apiKeyLabel: 'Meta App ID',
    apiTokenLabel: 'Meta System User Access Token',
    signatureHeader: 'X-Hub-Signature-256',
    setupSteps: [
      'Copy the Link-in-Bio / Page Shop Checkout URL below to start taking orders immediately on your Facebook Page or Messenger.',
      'In Meta Business Suite → Commerce Manager → Catalog, link your OmniGrow offering links as checkout URLs.',
      'In Meta Developers → Webhooks (Commerce Orders), subscribe to the webhook URL below with your App Secret (and set META_VERIFY_TOKEN on server).',
    ],
  },
  instagram: {
    name: 'Instagram Shop (Meta Commerce)',
    subtitle: 'Turn Instagram Bio, Story Links, DMs, and tagged Shop products into paid invoices, tickets, or memberships.',
    urlPlaceholder: 'https://www.instagram.com/yourhandle',
    storeIdLabel: 'Instagram Business / Catalog ID',
    storeIdPlaceholder: 'e.g. 17841400000000000',
    apiKeyLabel: 'Meta App ID',
    apiTokenLabel: 'Instagram / Meta System Token',
    signatureHeader: 'X-Hub-Signature-256',
    setupSteps: [
      'Paste the Instagram Bio / DM Checkout URL below into your Instagram profile bio and quick-reply DMs.',
      'In Meta Commerce Manager, tag products linked to your OmniGrow one-page checkout or connect your existing shop catalog.',
      'Subscribe your Meta App webhook to the URL below with your App Secret so paid orders verify automatically.',
    ],
  },
  tiktok: {
    name: 'TikTok Shop Open API',
    subtitle: 'Connect TikTok Shop orders or use your TikTok Bio checkout link to convert viewers into bookings and passes.',
    urlPlaceholder: 'https://www.tiktok.com/@yourhandle',
    storeIdLabel: 'TikTok Shop ID / Cipher',
    storeIdPlaceholder: 'e.g. 7198765432109876543',
    apiKeyLabel: 'TikTok App Key',
    apiTokenLabel: 'TikTok Shop Access Token',
    signatureHeader: 'X-TikTok-Signature',
    setupSteps: [
      'Paste the TikTok Bio Checkout URL below into your TikTok profile or link-in-bio tool to start taking payments right away.',
      'In TikTok Shop Partner Center, create an app with Order Read permission and enter your App Key and Access Token.',
      'Register the webhook URL below for ORDER_STATUS_CHANGE events and save your signing secret here.',
    ],
  },
};

interface StorefrontApiPanelProps {
  tenantSlug: string;
  onNotify: (msg: string) => void;
}

export const StorefrontApiPanel: React.FC<StorefrontApiPanelProps> = ({
  tenantSlug,
  onNotify,
}) => {
  const [selected, setSelected] = useState<CommercePlatform>('shopify');
  const [connections, setConnections] = useState<Record<CommercePlatform, CommerceConnectionPublic | null>>({
    shopify: null,
    wix: null,
    woocommerce: null,
    facebook: null,
    instagram: null,
    tiktok: null,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [authNeeded, setAuthNeeded] = useState(false);

  const [storeUrl, setStoreUrl] = useState('');
  const [storeId, setStoreId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [checkoutMode, setCheckoutMode] = useState<'webhook_only' | 'api_sync' | 'checkout_redirect'>('webhook_only');
  const [defaultOutcome, setDefaultOutcome] = useState<OfferingFulfillmentKind>('service');

  const hydrateForm = useCallback((conn: CommerceConnectionPublic | null) => {
    setStoreUrl(conn?.storeUrl ?? '');
    setStoreId(conn?.storeId ?? '');
    setEnabled(conn?.enabled ?? true);
    setCheckoutMode(conn?.checkoutMode ?? 'webhook_only');
    setDefaultOutcome(conn?.defaultOutcome ?? 'service');
    setApiKey('');
    setApiToken('');
    setWebhookSecret('');
  }, []);

  const loadConnections = useCallback(async () => {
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
      const payload = (await res.json()) as { connections: CommerceConnectionPublic[] };
      const map: Record<CommercePlatform, CommerceConnectionPublic | null> = {
        shopify: null,
        wix: null,
        woocommerce: null,
        facebook: null,
        instagram: null,
        tiktok: null,
      };
      for (const c of payload.connections ?? []) map[c.platform] = c;
      setConnections(map);
      hydrateForm(map[selected]);
    } catch {
      // Ignore offline errors in local preview
    } finally {
      setLoading(false);
    }
  }, [tenantSlug, selected, hydrateForm]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const handleSelectPlatform = (p: CommercePlatform) => {
    setSelected(p);
    hydrateForm(connections[p]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) {
      onNotify('Sign in to save storefront API credentials securely on the server.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/saas/commerce/connections/${selected}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantSlug,
          enabled,
          storeUrl: storeUrl.trim(),
          storeId: storeId.trim(),
          apiKey: apiKey.trim() || undefined,
          apiToken: apiToken.trim() || undefined,
          webhookSecret: webhookSecret.trim() || undefined,
          checkoutMode,
          defaultOutcome,
        }),
      });
      const data = (await res.json()) as { connection?: CommerceConnectionPublic; error?: string };
      if (!res.ok || !data.connection) {
        onNotify(data.error || 'Could not save connection.');
        return;
      }
      setConnections((prev) => ({ ...prev, [selected]: data.connection! }));
      hydrateForm(data.connection);
      onNotify(`Saved ${PLATFORM_META[selected].name} settings securely on the server.`);
    } catch {
      onNotify('Network error saving commerce settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const token = getAuthToken();
    if (!token) return;
    setTesting(true);
    try {
      const res = await fetch(`/api/saas/commerce/connections/${selected}/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tenantSlug }),
      });
      const data = (await res.json()) as { message?: string; error?: string; connection?: CommerceConnectionPublic };
      if (data.connection) {
        setConnections((prev) => ({ ...prev, [selected]: data.connection! }));
      }
      onNotify(data.message || data.error || 'Test completed.');
    } catch {
      onNotify('Could not reach server to test connection.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch(
      `/api/saas/commerce/connections/${selected}?tenantSlug=${encodeURIComponent(tenantSlug)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConnections((prev) => ({ ...prev, [selected]: null }));
      hydrateForm(null);
      onNotify(`Disconnected ${selected}.`);
    }
  };

  const activeMeta = PLATFORM_META[selected];
  const activeConn = connections[selected];
  const isSocial = selected === 'facebook' || selected === 'instagram' || selected === 'tiktok';
  const defaultWebhookPath =
    selected === 'woocommerce'
      ? `/api/webhooks/woo/order?tenantSlug=${encodeURIComponent(tenantSlug)}`
      : selected === 'facebook' || selected === 'instagram'
      ? `/api/webhooks/meta/order?tenantSlug=${encodeURIComponent(tenantSlug)}&channel=${selected}`
      : `/api/webhooks/${selected}/order?tenantSlug=${encodeURIComponent(tenantSlug)}`;
  const webhookUrl = `${window.location.origin}${activeConn?.webhookPath || defaultWebhookPath}`;
  const socialBioCheckoutUrl = `${window.location.origin}${window.location.pathname}#/checkout/${encodeURIComponent(
    tenantSlug
  )}?utm_source=${selected}`;

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-5">
      <div className="flex flex-col gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Store className="w-4 h-4 text-[#0F5C4D]" />
            Accept payments via Web Stores &amp; Social Storefronts
          </div>
          <p className="text-xs text-[#64748B]">
            Connect Shopify, Wix, WooCommerce, Facebook Shop, Instagram Shop, or TikTok Shop. Keys stay strictly on the server and paid orders trigger the right OmniGrow outcome automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            {ALL_PLATFORMS.filter((p) => p.group === 'web').map((p) => {
              const connected = Boolean(connections[p.id]?.hasWebhookSecret || connections[p.id]?.hasApiToken);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPlatform(p.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                    selected === p.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                  }`}
                >
                  {p.label}
                  {connected && <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1 p-1 bg-[#EAF3F1] rounded-lg">
            {ALL_PLATFORMS.filter((p) => p.group === 'social').map((p) => {
              const connected = Boolean(connections[p.id]?.hasWebhookSecret || connections[p.id]?.hasApiToken);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPlatform(p.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                    selected === p.id ? 'bg-white text-[#0F5C4D] shadow-xs' : 'text-[#0F5C4D]/75 hover:text-[#0F5C4D]'
                  }`}
                >
                  {p.label}
                  {connected && <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {authNeeded && (
        <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
          You are in local preview mode. Sign in to a workspace account to store live storefront or social API credentials on the server.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSave} className="lg:col-span-7 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Store URL (HTTPS required)
              </label>
              <input
                type="url"
                required
                value={storeUrl}
                onChange={(e) => setStoreUrl(e.target.value)}
                placeholder={activeMeta.urlPlaceholder}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                {activeMeta.storeIdLabel}
              </label>
              <input
                type="text"
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                placeholder={activeMeta.storeIdPlaceholder}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                {activeMeta.apiKeyLabel}
                {activeConn?.hasApiKey && (
                  <span className="ml-1.5 font-mono-num text-[10px] text-[#0F5C4D]">
                    (saved: {activeConn.apiKeyPreview})
                  </span>
                )}
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={activeConn?.hasApiKey ? 'Leave blank to keep existing' : 'Paste API key'}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                {activeMeta.apiTokenLabel}
                {activeConn?.hasApiToken && (
                  <span className="ml-1.5 font-mono-num text-[10px] text-[#0F5C4D]">
                    (saved: {activeConn.apiTokenPreview})
                  </span>
                )}
              </label>
              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder={activeConn?.hasApiToken ? 'Leave blank to keep existing' : 'Paste token / secret'}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Webhook Signing Secret ({activeMeta.signatureHeader})
                {activeConn?.hasWebhookSecret && (
                  <span className="ml-1.5 font-mono-num text-[10px] text-[#0F5C4D]">
                    (saved)
                  </span>
                )}
              </label>
              <input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={activeConn?.hasWebhookSecret ? 'Leave blank to keep existing' : 'HMAC-SHA256 secret'}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Default outcome when paid
              </label>
              <select
                value={defaultOutcome}
                onChange={(e) => setDefaultOutcome(e.target.value as OfferingFulfillmentKind)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs focus:outline-none focus:border-[#0F5C4D]"
              >
                {FULFILLMENT_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {FULFILLMENT_META[k].shortLabel} → {FULFILLMENT_META[k].outcomeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Active for receiving paid orders
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || loading || authNeeded}
                className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                Verify config
              </button>
              <button
                type="submit"
                disabled={saving || authNeeded}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save API settings'}
              </button>
              {activeConn && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="h-9 px-2.5 text-xs text-[#B91C1B] hover:bg-[#FEF2F2] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  title="Remove saved credentials"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {activeConn?.lastTestMessage && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                activeConn.lastTestOk
                  ? 'bg-[#EAF3F1] border-[#C6DDD7] text-[#0F5C4D]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{activeConn.lastTestMessage}</span>
            </div>
          )}
        </form>

        {/* Setup & Webhook URL Guide */}
        <div className="lg:col-span-5 space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-xs">
          {isSocial && (
            <div className="p-3 rounded-lg bg-[#EAF3F1] border border-[#C6DDD7] space-y-2">
              <p className="font-semibold text-[#0F5C4D]">
                Instant {activeMeta.name.split(' (')[0]} Bio / DM Checkout Link
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={socialBioCheckoutUrl}
                  className="flex-1 h-8 px-2.5 rounded-md bg-white border border-[#C6DDD7] font-mono-num text-[11px] text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(socialBioCheckoutUrl).catch(() => {});
                    onNotify(`Copied ${selected} bio checkout link.`);
                  }}
                  className="h-8 px-2.5 bg-[#0F5C4D] text-white hover:bg-[#0B4A3E] rounded-md inline-flex items-center gap-1 font-medium cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <p className="text-[11px] text-[#0B4A3E]">
                Works immediately in your bio, stories, or DMs—even before Meta/TikTok Shop API approval.
              </p>
            </div>
          )}

          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Webhook endpoint ({activeMeta.signatureHeader})
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="flex-1 h-8 px-2.5 rounded-md bg-white border border-[#E4E7EC] font-mono-num text-[11px] text-[#334155]"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(webhookUrl).catch(() => {});
                onNotify('Copied webhook URL.');
              }}
              className="h-8 px-2.5 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md inline-flex items-center gap-1 font-medium cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
          </div>

          <ol className="space-y-1.5 text-[#475569] list-decimal list-inside leading-relaxed">
            {activeMeta.setupSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          <p className="text-[11px] text-[#64748B] flex items-start gap-1.5 pt-1 border-t border-[#E4E7EC]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0 mt-0.5" />
            <span>
              Every incoming paid order is HMAC-SHA256 verified and deduplicated by order ID so retries never double-issue a membership certificate, event ticket, or payment.
            </span>
          </p>

          {activeConn && activeConn.recentLogs.length > 0 && (
            <div className="pt-2 border-t border-[#E4E7EC] space-y-1.5">
              <p className="font-semibold text-[#0F172A]">Recent paid order callbacks</p>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {activeConn.recentLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded bg-white border border-[#E4E7EC] flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono-num font-semibold text-[#0F172A]">#{log.orderId}</span>
                      <span className="text-[#64748B]"> · {log.outcome}</span>
                    </div>
                    <span className="font-mono-num text-[#0F5C4D] shrink-0">
                      {log.currency} {log.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
