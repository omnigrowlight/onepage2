import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Fingerprint, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import {
  KYC_CHECK_CATALOG,
  type KycAdminOverview,
  type KycCheckType,
  type KycPlatformConfigPublic,
  type KycPricingMap,
} from '../types/kyc';
import { kycApi } from '../utils/kycApi';

interface SuperAdminKycSectionProps {
  onNotify: (msg: string) => void;
}

export const SuperAdminKycSection: React.FC<SuperAdminKycSectionProps> = ({ onNotify }) => {
  const [config, setConfig] = useState<KycPlatformConfigPublic | null>(null);
  const [overview, setOverview] = useState<KycAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [sandbox, setSandbox] = useState(true);
  const [baseUrl, setBaseUrl] = useState('https://www.verifynow.co.za');
  const [allowTenantByok, setAllowTenantByok] = useState(true);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [webhookSecretDraft, setWebhookSecretDraft] = useState('');
  const [pricing, setPricing] = useState<KycPricingMap | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, ovRes] = await Promise.all([
        kycApi.getAdminConfig(),
        kycApi.getAdminOverview(),
      ]);
      const c = cfgRes.config;
      setConfig(c);
      setOverview(ovRes.overview);
      setEnabled(c.enabled);
      setSandbox(c.sandbox);
      setBaseUrl(c.baseUrl);
      setAllowTenantByok(c.allowTenantByok);
      setPricing(c.pricing);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load VerifyNow admin settings.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    if (!pricing) return;
    setSaving(true);
    try {
      const res = await kycApi.updateAdminConfig({
        enabled,
        sandbox,
        baseUrl: baseUrl.trim(),
        allowTenantByok,
        apiKey: apiKeyDraft.trim() || undefined,
        webhookSecret: webhookSecretDraft.trim() || undefined,
        pricing,
      });
      setConfig(res.config);
      setApiKeyDraft('');
      setWebhookSecretDraft('');
      onNotify('Saved platform VerifyNow KYC-as-a-Service settings.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save VerifyNow settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await kycApi.testAdminConfig();
      setConfig(res.config);
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'VerifyNow test failed.');
    } finally {
      setTesting(false);
    }
  };

  const updatePrice = (type: KycCheckType, field: 'zar' | 'ugx', raw: string) => {
    const val = Math.max(0, Number(raw) || 0);
    setPricing((prev) =>
      prev
        ? {
            ...prev,
            [type]: {
              ...prev[type],
              [field]: val,
            },
          }
        : prev
    );
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading VerifyNow KYC-as-a-Service configuration...
      </div>
    );
  }

  const webhookUrl =
    typeof window !== 'undefined' && config
      ? `${window.location.origin}${config.webhookPath}`
      : '/api/webhooks/verifynow';

  return (
    <div className="space-y-5">
      {/* Header / Overview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Fingerprint className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                VerifyNow KYC-as-a-Service (Platform Gateway)
              </h3>
              <p className="text-xs text-slate-500">
                Offer embedded identity verification to every tenant using your master VerifyNow key or allow tenants to bring their own key (BYOK).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {overview && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Total checks</div>
              <div className="mt-0.5 text-xl font-semibold text-slate-900">{overview.totalVerifications}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-[11px] font-medium text-emerald-700">Verified</div>
              <div className="mt-0.5 text-xl font-semibold text-emerald-900">{overview.verifiedCount}</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="text-[11px] font-medium text-amber-700">Pending / Flagged</div>
              <div className="mt-0.5 text-xl font-semibold text-amber-900">
                {overview.pendingCount + overview.flaggedCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Platform KYC billable</div>
              <div className="mt-0.5 text-lg font-semibold text-slate-900">
                R{overview.platformRevenueZar.toFixed(0)}
                {overview.platformRevenueUgx > 0 ? ` · UGX ${overview.platformRevenueUgx.toLocaleString()}` : ''}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Master Config Form */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Enable Platform KYC
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={sandbox}
              onChange={(e) => setSandbox(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Sandbox mode
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={allowTenantByok}
              onChange={(e) => setAllowTenantByok(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Allow tenant BYOK keys
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">VerifyNow API Base URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Master API Key (`x-api-key`)
            </label>
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder={
                config?.hasApiKey
                  ? config.envApiKeyActive
                    ? 'Using VERIFYNOW_API_KEY env'
                    : `Saved: ${config.apiKeyPreview}`
                  : 'Enter VerifyNow API key'
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Webhook Secret (`x-verifynow-signature`)
            </label>
            <input
              type="password"
              value={webhookSecretDraft}
              onChange={(e) => setWebhookSecretDraft(e.target.value)}
              placeholder={
                config?.hasWebhookSecret
                  ? config.envWebhookSecretActive
                    ? 'Using VERIFYNOW_WEBHOOK_SECRET env'
                    : `Saved: ${config.webhookSecretPreview}`
                  : 'Enter HMAC webhook secret'
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          <span className="font-medium text-slate-800">Platform Webhook URL:</span>{' '}
          <code className="rounded bg-white px-1.5 py-0.5 text-slate-800">{webhookUrl}</code>
        </div>

        {config?.lastTestMessage && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              config.lastTestOk
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {config.lastTestOk ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
            <span>{config.lastTestMessage}</span>
          </div>
        )}

        {/* Per-Check Resale Pricing */}
        {pricing && (
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-sm font-semibold text-slate-900">Tenant Resale Pricing (Per Check)</h4>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Check Type</th>
                    <th className="px-3 py-2 font-medium">VerifyNow Endpoint</th>
                    <th className="px-3 py-2 font-medium">Price (ZAR)</th>
                    <th className="py-2 pl-3 font-medium">Price (UGX)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {KYC_CHECK_CATALOG.map((c) => (
                    <tr key={c.type}>
                      <td className="py-2 pr-3 font-medium text-slate-900">{c.label}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{c.endpointPath}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={pricing[c.type]?.zar ?? c.defaultPriceZar}
                          onChange={(e) => updatePrice(c.type, 'zar', e.target.value)}
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2 pl-3">
                        <input
                          type="number"
                          min={0}
                          step="100"
                          value={pricing[c.type]?.ugx ?? c.defaultPriceUgx}
                          onChange={(e) => updatePrice(c.type, 'ugx', e.target.value)}
                          className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save VerifyNow settings'}
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
            Test VerifyNow API
          </button>
        </div>
      </div>

      {/* Per-Tenant Breakdown */}
      {overview && overview.byTenant.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-semibold text-slate-900">Usage by Tenant</h4>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Tenant</th>
                  <th className="px-3 py-2">Total</th>
                  <th className="px-3 py-2">Verified</th>
                  <th className="px-3 py-2">Pending</th>
                  <th className="px-3 py-2">Flagged</th>
                  <th className="py-2 text-right">Billable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.byTenant.map((row) => (
                  <tr key={row.tenantId}>
                    <td className="py-2 font-medium text-slate-900">{row.tenantName}</td>
                    <td className="px-3 py-2">{row.total}</td>
                    <td className="px-3 py-2 text-emerald-700">{row.verified}</td>
                    <td className="px-3 py-2 text-amber-700">{row.pending}</td>
                    <td className="px-3 py-2 text-rose-700">{row.flagged}</td>
                    <td className="py-2 text-right font-medium text-slate-900">
                      R{row.revenueZar.toFixed(0)}
                      {row.revenueUgx > 0 ? ` · UGX ${row.revenueUgx.toLocaleString()}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
