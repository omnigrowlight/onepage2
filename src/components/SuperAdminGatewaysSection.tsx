import { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  PaymentGatewayInput,
  PaymentGatewayProviderKey,
  PaymentGatewayPublic,
} from '../types/saas';
import { saasApi } from '../utils/saasApi';

interface SuperAdminGatewaysSectionProps {
  gateways: PaymentGatewayPublic[];
  onChange: (next: PaymentGatewayPublic[]) => void;
  onNotify: (msg: string) => void;
}

const GATEWAY_PRESETS: Record<
  PaymentGatewayProviderKey,
  {
    label: string;
    apiBaseUrl: string;
    currencies: Array<'ZAR' | 'UGX' | 'USD'>;
    countries: Array<'ZA' | 'UG' | 'ALL'>;
    feePercent: number;
    feeFixed: number;
    feeCurrency: 'ZAR' | 'UGX' | 'USD';
    settlementDays: number;
    notes: string;
  }
> = {
  payfast: {
    label: 'PayFast',
    apiBaseUrl: 'https://api.payfast.co.za',
    currencies: ['ZAR'],
    countries: ['ZA'],
    feePercent: 3.5,
    feeFixed: 2.0,
    feeCurrency: 'ZAR',
    settlementDays: 2,
    notes: 'South Africa card, Instant EFT & SnapScan fee collections.',
  },
  yoco: {
    label: 'Yoco',
    apiBaseUrl: 'https://payments.yoco.com/api',
    currencies: ['ZAR'],
    countries: ['ZA'],
    feePercent: 2.95,
    feeFixed: 0,
    feeCurrency: 'ZAR',
    settlementDays: 2,
    notes: 'Card payments and online deposit links for SA salons & schools.',
  },
  ikhokha: {
    label: 'iKhokha',
    apiBaseUrl: 'https://api.ikhokha.com',
    currencies: ['ZAR'],
    countries: ['ZA'],
    feePercent: 2.75,
    feeFixed: 0,
    feeCurrency: 'ZAR',
    settlementDays: 1,
    notes: 'South Africa iK Pay online links & SME settlement.',
  },
  onegate: {
    label: 'OneGate Payments (v2)',
    apiBaseUrl: 'https://payments.onegate.co.za/api/v2',
    currencies: ['ZAR'],
    countries: ['ZA'],
    feePercent: 2.85,
    feeFixed: 0,
    feeCurrency: 'ZAR',
    settlementDays: 2,
    notes: 'PCI-DSS Level 1 South African gateway (cards, Instant EFT, QR, Apple Pay, Google Pay). Use API v2 keys from your OneGate merchant portal.',
  },
  paycloud: {
    label: 'PayCloud Africa (CloudMode & QR)',
    apiBaseUrl: 'https://api.paycloud.africa',
    currencies: ['ZAR', 'UGX', 'USD'],
    countries: ['ALL'],
    feePercent: 2.4,
    feeFixed: 0,
    feeCurrency: 'ZAR',
    settlementDays: 1,
    notes: 'CloudMode ECR/POS terminal push and MPM/CPM QR code payments with RSA2 signing and async notify_url webhooks.',
  },
  pawapay_momo: {
    label: 'pawaPay / Mobile Money',
    apiBaseUrl: 'https://api.pawapay.cloud',
    currencies: ['UGX'],
    countries: ['UG'],
    feePercent: 2.5,
    feeFixed: 0,
    feeCurrency: 'UGX',
    settlementDays: 1,
    notes: 'MTN MoMo & Airtel Money collections for Uganda.',
  },
  stripe: {
    label: 'Stripe',
    apiBaseUrl: 'https://api.stripe.com/v1',
    currencies: ['USD', 'ZAR'],
    countries: ['ALL'],
    feePercent: 2.9,
    feeFixed: 0.3,
    feeCurrency: 'USD',
    settlementDays: 3,
    notes: 'International cards & recurring SaaS billing.',
  },
  custom: {
    label: 'Custom Gateway',
    apiBaseUrl: '',
    currencies: ['ZAR'],
    countries: ['ZA'],
    feePercent: 2.5,
    feeFixed: 0,
    feeCurrency: 'ZAR',
    settlementDays: 2,
    notes: 'Connect any REST-compatible payment processor.',
  },
};

const PROVIDER_ORDER: PaymentGatewayProviderKey[] = [
  'payfast',
  'yoco',
  'ikhokha',
  'onegate',
  'paycloud',
  'pawapay_momo',
  'stripe',
  'custom',
];

interface GatewayFormState {
  id: string | null;
  name: string;
  provider: PaymentGatewayProviderKey;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  currencies: Array<'ZAR' | 'UGX' | 'USD'>;
  countries: Array<'ZA' | 'UG' | 'ALL'>;
  apiBaseUrl: string;
  merchantId: string;
  webhookUrl: string;
  feePercent: string;
  feeFixed: string;
  feeCurrency: 'ZAR' | 'UGX' | 'USD';
  settlementDays: string;
  notes: string;
  merchantKey: string;
  secretKey: string;
  webhookSecret: string;
  hasMerchantKey: boolean;
  merchantKeyPreview: string;
  hasSecretKey: boolean;
  secretKeyPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
}

function emptyForm(provider: PaymentGatewayProviderKey = 'payfast'): GatewayFormState {
  const p = GATEWAY_PRESETS[provider];
  return {
    id: null,
    name: p.label,
    provider,
    enabled: true,
    sandbox: true,
    isDefault: false,
    currencies: [...p.currencies],
    countries: [...p.countries],
    apiBaseUrl: p.apiBaseUrl,
    merchantId: '',
    webhookUrl: '',
    feePercent: String(p.feePercent),
    feeFixed: String(p.feeFixed),
    feeCurrency: p.feeCurrency,
    settlementDays: String(p.settlementDays),
    notes: p.notes,
    merchantKey: '',
    secretKey: '',
    webhookSecret: '',
    hasMerchantKey: false,
    merchantKeyPreview: '',
    hasSecretKey: false,
    secretKeyPreview: '',
    hasWebhookSecret: false,
    webhookSecretPreview: '',
  };
}

function formatTs(iso?: string): string {
  if (!iso) return '';
  return iso.slice(0, 16).replace('T', ' ');
}

export function SuperAdminGatewaysSection({
  gateways,
  onChange,
  onNotify,
}: SuperAdminGatewaysSectionProps) {
  const [form, setForm] = useState<GatewayFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openEdit = (g: PaymentGatewayPublic) => {
    setForm({
      id: g.id,
      name: g.name,
      provider: g.provider,
      enabled: g.enabled,
      sandbox: g.sandbox,
      isDefault: g.isDefault,
      currencies: [...g.currencies],
      countries: [...g.countries],
      apiBaseUrl: g.apiBaseUrl,
      merchantId: g.merchantId,
      webhookUrl: g.webhookUrl,
      feePercent: String(g.feePercent),
      feeFixed: String(g.feeFixed),
      feeCurrency: g.feeCurrency,
      settlementDays: String(g.settlementDays),
      notes: g.notes ?? '',
      merchantKey: '',
      secretKey: '',
      webhookSecret: '',
      hasMerchantKey: g.hasMerchantKey,
      merchantKeyPreview: g.merchantKeyPreview,
      hasSecretKey: g.hasSecretKey,
      secretKeyPreview: g.secretKeyPreview,
      hasWebhookSecret: g.hasWebhookSecret,
      webhookSecretPreview: g.webhookSecretPreview,
    });
  };

  const applyProviderPreset = (provider: PaymentGatewayProviderKey) => {
    const p = GATEWAY_PRESETS[provider];
    setForm((prev) =>
      prev
        ? {
            ...prev,
            provider,
            name: prev.id ? prev.name : p.label,
            apiBaseUrl: p.apiBaseUrl,
            currencies: [...p.currencies],
            countries: [...p.countries],
            feePercent: String(p.feePercent),
            feeFixed: String(p.feeFixed),
            feeCurrency: p.feeCurrency,
            settlementDays: String(p.settlementDays),
            notes: p.notes,
          }
        : null
    );
  };

  const toggleCurrency = (cur: 'ZAR' | 'UGX' | 'USD') => {
    setForm((prev) => {
      if (!prev) return null;
      const exists = prev.currencies.includes(cur);
      const next = exists ? prev.currencies.filter((c) => c !== cur) : [...prev.currencies, cur];
      return { ...prev, currencies: next.length ? next : [cur] };
    });
  };

  const toggleCountry = (c: 'ZA' | 'UG' | 'ALL') => {
    setForm((prev) => {
      if (!prev) return null;
      const exists = prev.countries.includes(c);
      const next = exists ? prev.countries.filter((x) => x !== c) : [...prev.countries, c];
      return { ...prev, countries: next.length ? next : [c] };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payload: PaymentGatewayInput = {
        name: form.name.trim(),
        provider: form.provider,
        enabled: form.enabled,
        sandbox: form.sandbox,
        isDefault: form.isDefault,
        currencies: form.currencies,
        countries: form.countries,
        apiBaseUrl: form.apiBaseUrl.trim(),
        merchantId: form.merchantId.trim(),
        webhookUrl: form.webhookUrl.trim(),
        feePercent: Math.max(0, Number(form.feePercent) || 0),
        feeFixed: Math.max(0, Number(form.feeFixed) || 0),
        feeCurrency: form.feeCurrency,
        settlementDays: Math.max(0, Math.round(Number(form.settlementDays) || 0)),
        notes: form.notes.trim(),
      };
      if (form.merchantKey.trim()) payload.merchantKey = form.merchantKey.trim();
      if (form.secretKey.trim()) payload.secretKey = form.secretKey.trim();
      if (form.webhookSecret.trim()) payload.webhookSecret = form.webhookSecret.trim();

      if (form.id) {
        const res = await saasApi.updatePaymentGateway(form.id, payload);
        onChange(
          gateways.map((g) => {
            if (g.id === res.gateway.id) return res.gateway;
            return res.gateway.isDefault ? { ...g, isDefault: false } : g;
          })
        );
        onNotify(`Updated payment gateway ${res.gateway.name}.`);
      } else {
        const res = await saasApi.createPaymentGateway(payload);
        const base = res.gateway.isDefault
          ? gateways.map((g) => ({ ...g, isDefault: false }))
          : gateways;
        onChange([...base, res.gateway]);
        onNotify(`Added payment gateway ${res.gateway.name}.`);
      }
      setForm(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save payment gateway.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (g: PaymentGatewayPublic) => {
    try {
      const res = await saasApi.updatePaymentGateway(g.id, { enabled: !g.enabled });
      onChange(gateways.map((item) => (item.id === res.gateway.id ? res.gateway : item)));
      onNotify(`${res.gateway.name} ${res.gateway.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update gateway status.');
    }
  };

  const handleTest = async (g: PaymentGatewayPublic) => {
    setTestingId(g.id);
    try {
      const res = await saasApi.testPaymentGateway(g.id);
      onChange(gateways.map((item) => (item.id === res.gateway.id ? res.gateway : item)));
      onNotify(res.ok ? `${g.name}: ${res.message}` : `${g.name} test failed: ${res.message}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gateway test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (g: PaymentGatewayPublic) => {
    try {
      await saasApi.deletePaymentGateway(g.id);
      onChange(gateways.filter((item) => item.id !== g.id));
      setConfirmDeleteId(null);
      onNotify(`Removed ${g.name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove gateway.');
    }
  };

  const enabledCount = gateways.filter((g) => g.enabled).length;
  const keyedCount = gateways.filter((g) => g.hasMerchantKey || g.hasSecretKey).length;

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">Configured gateways</p>
          <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-0.5">
            {gateways.length}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">Enabled</p>
          <p className="font-display text-2xl font-bold font-mono-num text-[#0F5C4D] mt-0.5">
            {enabledCount}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">Keys saved</p>
          <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-0.5">
            {keyedCount}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] text-[#64748B]">Secret storage</p>
            <p className="text-xs font-semibold text-[#0F5C4D] mt-1 flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5" />
              Write-only server
            </p>
          </div>
          <button
            type="button"
            onClick={() => setForm(emptyForm('custom'))}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      {form && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#0F5C4D]/40 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#0F5C4D]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {form.id ? `Edit ${form.name}` : 'Add payment gateway'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Provider</label>
              <select
                value={form.provider}
                disabled={Boolean(form.id)}
                onChange={(e) => applyProviderPreset(e.target.value as PaymentGatewayProviderKey)}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white disabled:bg-[#F7F8FA]"
              >
                {PROVIDER_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {GATEWAY_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Display name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Merchant / Account ID</label>
              <input
                type="text"
                value={form.merchantId}
                onChange={(e) => setForm({ ...form, merchantId: e.target.value })}
                placeholder="e.g. 10023456"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#475569] mb-1">API base URL</label>
              <input
                type="url"
                value={form.apiBaseUrl}
                onChange={(e) => setForm({ ...form, apiBaseUrl: e.target.value })}
                placeholder="https://api.payfast.co.za"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Webhook callback URL</label>
              <input
                type="url"
                value={form.webhookUrl}
                onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
                placeholder="https://api.yourdomain.com/webhooks/pay"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          {/* Fee Rules */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Fee (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={form.feePercent}
                onChange={(e) => setForm({ ...form, feePercent: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Fixed fee</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.feeFixed}
                onChange={(e) => setForm({ ...form, feeFixed: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Fee currency</label>
              <select
                value={form.feeCurrency}
                onChange={(e) =>
                  setForm({ ...form, feeCurrency: e.target.value as 'ZAR' | 'UGX' | 'USD' })
                }
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="ZAR">ZAR</option>
                <option value="UGX">UGX</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Settlement (days)</label>
              <input
                type="number"
                min="0"
                max="90"
                value={form.settlementDays}
                onChange={(e) => setForm({ ...form, settlementDays: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          {/* Write-only Keys */}
          <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                Merchant / Public key{' '}
                {form.hasMerchantKey && (
                  <span className="text-[#0F5C4D] font-mono-num">({form.merchantKeyPreview})</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={form.merchantKey}
                onChange={(e) => setForm({ ...form, merchantKey: e.target.value })}
                placeholder={form.hasMerchantKey ? 'Leave blank to keep saved' : 'Enter key'}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                Secret key / Passphrase{' '}
                {form.hasSecretKey && (
                  <span className="text-[#0F5C4D] font-mono-num">({form.secretKeyPreview})</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={form.secretKey}
                onChange={(e) => setForm({ ...form, secretKey: e.target.value })}
                placeholder={form.hasSecretKey ? 'Leave blank to keep saved' : 'Enter secret'}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                Webhook signing secret{' '}
                {form.hasWebhookSecret && (
                  <span className="text-[#0F5C4D] font-mono-num">({form.webhookSecretPreview})</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={form.webhookSecret}
                onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
                placeholder={form.hasWebhookSecret ? 'Leave blank to keep saved' : 'Optional secret'}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[#64748B]">Currencies:</span>
              {(['ZAR', 'UGX', 'USD'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => toggleCurrency(cur)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono-num cursor-pointer ${
                    form.currencies.includes(cur)
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[#64748B]">Regions:</span>
              {(['ZA', 'UG', 'ALL'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCountry(c)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono-num cursor-pointer ${
                    form.countries.includes(c)
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Enabled
            </label>
            <label className="flex items-center gap-1.5 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={form.sandbox}
                onChange={(e) => setForm({ ...form, sandbox: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Sandbox mode
            </label>
            <label className="flex items-center gap-1.5 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Default gateway
            </label>
          </div>

          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Internal notes (optional)"
            className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setForm(null)}
              className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Save gateway
            </button>
          </div>
        </form>
      )}

      {/* Gateways List */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#F1F5F9]">
        {gateways.map((g) => (
          <div key={g.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#0F172A]">{g.name}</span>
                {g.isDefault && (
                  <span className="text-[11px] font-semibold text-[#0F5C4D] bg-[#EAF3F1] px-2 py-0.5 rounded">
                    Default
                  </span>
                )}
                <span
                  className={`text-[11px] font-medium ${
                    g.enabled ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                  }`}
                >
                  {g.enabled ? 'Enabled' : 'Disabled'}
                </span>
                <span className="text-[11px] text-[#64748B] font-mono-num">
                  · {g.sandbox ? 'Sandbox' : 'Live'}
                </span>
                <span className="text-[11px] text-[#475569] font-mono-num">
                  · {g.currencies.join('/')} ({g.countries.join(',')})
                </span>
              </div>
              <p className="text-xs text-[#64748B] font-mono-num">
                Fee rule: {g.feePercent}%{g.feeFixed > 0 ? ` + ${g.feeCurrency} ${g.feeFixed}` : ''} · T+
                {g.settlementDays} settlement
                {g.hasMerchantKey || g.hasSecretKey ? (
                  <span className="text-[#0F5C4D] ml-2">
                    Keys: {g.merchantKeyPreview || g.secretKeyPreview}
                  </span>
                ) : (
                  <span className="text-[#B45309] ml-2">No keys saved</span>
                )}
              </p>
              {g.notes && <p className="text-xs text-[#64748B]">{g.notes}</p>}
              {g.provider === 'onegate' && (
                <p className="text-[11px] text-[#0F5C4D] font-mono-num">
                  Webhook endpoint: <span className="font-semibold">POST /api/webhooks/onegate</span> (HMAC-SHA256) ·{' '}
                  <a
                    href="https://payments.onegate.co.za"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#0B473C]"
                  >
                    OneGate merchant portal
                  </a>
                </p>
              )}
              {g.provider === 'paycloud' && (
                <p className="text-[11px] text-[#0F5C4D] font-mono-num">
                  Webhook endpoint: <span className="font-semibold">POST /api/webhooks/pay-engine/:providerId</span> (HMAC-SHA256) ·{' '}
                  <a
                    href="https://developers.paycloud.africa/docs/public/CloudMode/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#0B473C]"
                  >
                    CloudMode &amp; QR docs
                  </a>
                </p>
              )}
              {g.lastTestedAt && (
                <p
                  className={`text-[11px] flex items-center gap-1 ${
                    g.lastTestOk ? 'text-[#0F5C4D]' : 'text-rose-700'
                  }`}
                >
                  {g.lastTestOk ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {formatTs(g.lastTestedAt)}: {g.lastTestMessage}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleEnabled(g)}
                className="px-2.5 py-1.5 text-xs font-medium border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] cursor-pointer text-[#334155]"
              >
                {g.enabled ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                disabled={testingId === g.id}
                onClick={() => void handleTest(g)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${testingId === g.id ? 'animate-spin' : ''}`} />
                Test
              </button>
              <button
                type="button"
                onClick={() => openEdit(g)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Configure
              </button>
              {confirmDeleteId === g.id ? (
                <button
                  type="button"
                  onClick={() => void handleDelete(g)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg cursor-pointer"
                >
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(g.id)}
                  className="p-1.5 text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                  title="Remove gateway"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
