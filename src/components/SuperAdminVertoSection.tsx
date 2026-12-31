import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Landmark, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import {
  VERTO_ATLAS_DOCS_URL,
  type VertoAdminOverview,
  type VertoPlatformConfigPublic,
} from '../types/vertoFinance';
import { vertoFinanceApi } from '../utils/vertoFinanceApi';

interface SuperAdminVertoSectionProps {
  onNotify: (msg: string) => void;
}

export const SuperAdminVertoSection: React.FC<SuperAdminVertoSectionProps> = ({ onNotify }) => {
  const [config, setConfig] = useState<VertoPlatformConfigPublic | null>(null);
  const [overview, setOverview] = useState<VertoAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [sandbox, setSandbox] = useState(true);
  const [baseUrl, setBaseUrl] = useState('https://api-payment-sandbox.vertofx.com');
  const [clientId, setClientId] = useState('');
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [webhookSecretDraft, setWebhookSecretDraft] = useState('');
  const [requireKyc, setRequireKyc] = useState(true);
  const [fxMarkup, setFxMarkup] = useState('0.75');
  const [earnRate, setEarnRate] = useState('2');
  const [pointVal, setPointVal] = useState('0.5');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, ovRes] = await Promise.all([
        vertoFinanceApi.getAdminConfig(),
        vertoFinanceApi.getAdminOverview(),
      ]);
      const c = cfgRes.config;
      setConfig(c);
      setOverview(ovRes.overview);
      setEnabled(c.enabled);
      setSandbox(c.sandbox);
      setBaseUrl(c.baseUrl);
      setClientId(c.clientId);
      setRequireKyc(c.requireKycForAccount);
      setFxMarkup(String(c.fxMarkupPercent));
      setEarnRate(String(c.rewardsEarnRatePer100));
      setPointVal(String(c.rewardsPointValueZar));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load Verto Atlas config.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await vertoFinanceApi.updateAdminConfig({
        enabled,
        sandbox,
        baseUrl: baseUrl.trim(),
        clientId: clientId.trim(),
        apiKey: apiKeyDraft.trim() || undefined,
        webhookSecret: webhookSecretDraft.trim() || undefined,
        requireKycForAccount: requireKyc,
        fxMarkupPercent: Number(fxMarkup) || 0,
        rewardsEarnRatePer100: Number(earnRate) || 0,
        rewardsPointValueZar: Number(pointVal) || 0.5,
      });
      setConfig(res.config);
      setApiKeyDraft('');
      setWebhookSecretDraft('');
      onNotify('Saved Verto Atlas platform settings.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Verto Atlas settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await vertoFinanceApi.testAdminConfig();
      setConfig(res.config);
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verto Atlas test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleReview = async (tenantId: string, decision: 'approve_tc' | 'activate' | 'suspend') => {
    try {
      await vertoFinanceApi.adminReviewAccount(tenantId, decision);
      await loadAll();
      onNotify(`Updated Verto account status (${decision}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review action failed.');
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Verto Atlas embedded finance configuration...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Landmark className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Verto Atlas for Platform (Embedded Finance)
              </h3>
              <p className="text-xs text-slate-500">
                Manage multi-currency tenant accounts, virtual expense cards, KYC gating, FX markup revenue, and Treasury Rewards.
              </p>
            </div>
          </div>
          <a
            href={VERTO_ATLAS_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Atlas Docs <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {overview && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">Accounts (Active / Total)</div>
              <div className="mt-0.5 text-xl font-semibold text-slate-900">
                {overview.activeAccounts} / {overview.totalAccounts}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">Virtual cards</div>
              <div className="mt-0.5 text-xl font-semibold text-slate-900">{overview.activeCards}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-[11px] text-emerald-700">Volume (ZAR eq.)</div>
              <div className="mt-0.5 text-xl font-semibold text-emerald-900">
                R{overview.totalVolumeZar.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="text-[11px] text-amber-700">Rewards issued</div>
              <div className="mt-0.5 text-xl font-semibold text-amber-900">
                {overview.totalRewardsIssued.toLocaleString()} pts
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="inline-flex items-center gap-2 font-medium text-slate-800">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            Enable Embedded Finance
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700">
            <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            Sandbox mode
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700">
            <input type="checkbox" checked={requireKyc} onChange={(e) => setRequireKyc(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            Require VerifyNow KYC before activation
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Verto API Base URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Verto Client ID</label>
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="VERTO_CLIENT_ID"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Verto API Key</label>
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder={
                config?.hasApiKey
                  ? config.envApiKeyActive
                    ? 'Using VERTO_API_KEY env'
                    : `Saved: ${config.apiKeyPreview}`
                  : 'Enter API key'
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Webhook Secret</label>
            <input
              type="password"
              value={webhookSecretDraft}
              onChange={(e) => setWebhookSecretDraft(e.target.value)}
              placeholder={
                config?.hasWebhookSecret
                  ? config.envWebhookSecretActive
                    ? 'Using VERTO_WEBHOOK_SECRET env'
                    : `Saved: ${config.webhookSecretPreview}`
                  : 'Enter HMAC secret'
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Platform FX markup (%)</label>
            <input type="number" step="0.05" min="0" value={fxMarkup} onChange={(e) => setFxMarkup(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Rewards earn rate (pts / R100)</label>
            <input type="number" step="0.5" min="0" value={earnRate} onChange={(e) => setEarnRate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Point value (ZAR / pt)</label>
            <input type="number" step="0.05" min="0.05" value={pointVal} onChange={(e) => setPointVal(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
        </div>

        {config?.lastTestMessage && (
          <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${config.lastTestOk ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
            {config.lastTestOk ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
            <span>{config.lastTestMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={saving} onClick={() => void handleSave()} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
            <ShieldCheck className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Verto settings'}
          </button>
          <button type="button" disabled={testing} onClick={() => void handleTest()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} /> Test Verto auth
          </button>
        </div>
      </div>

      {overview && overview.accounts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-semibold text-slate-900">Tenant Verto Accounts</h4>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Tenant / Entity</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">KYC</th>
                  <th className="px-3 py-2">Cards / Rewards</th>
                  <th className="py-2 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.accounts.map((row) => (
                  <tr key={row.tenantId}>
                    <td className="py-2">
                      <div className="font-medium text-slate-900">{row.tenantName}</div>
                      <div className="text-[11px] text-slate-500">{row.legalBusinessName}</div>
                    </td>
                    <td className="px-3 py-2 capitalize">{row.status.replace('_', ' ')}</td>
                    <td className="px-3 py-2">{row.kycVerified ? 'Verified' : 'Pending'}</td>
                    <td className="px-3 py-2">{row.cardCount} cards · {row.rewardsPoints} pts</td>
                    <td className="py-2 text-right">
                      <div className="inline-flex gap-1.5">
                        <button type="button" onClick={() => void handleReview(row.tenantId, 'approve_tc')} className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-800">
                          Approve T&amp;C
                        </button>
                        <button type="button" onClick={() => void handleReview(row.tenantId, 'activate')} className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800">
                          Activate
                        </button>
                        <button type="button" onClick={() => void handleReview(row.tenantId, 'suspend')} className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800">
                          Suspend
                        </button>
                      </div>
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
