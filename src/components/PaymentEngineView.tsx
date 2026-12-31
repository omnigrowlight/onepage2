import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AUTH_MODE_LABELS,
  PAY_SCENARIO_OPTIONS,
  PAYMENT_ENGINE_PRESET_ORDER,
  PAYMENT_ENGINE_PRESETS,
  PAYMENT_MODE_LABELS,
} from '../data/paymentEnginePresets';
import { formatGlobalMoney } from '../data/enginesConfig';
import type { BillingEngineInvoice, GlobalCurrencyCode, GlobalPaymentMethod } from '../types/engines';
import type {
  PaymentEngineAuthMode,
  PaymentEngineCategory,
  PaymentEngineCustomHeader,
  PaymentEngineMode,
  PaymentEngineProviderInput,
  PaymentEngineProviderKey,
  PaymentEngineProviderPublic,
  PaymentEngineTransaction,
  PaymentEngineTxStatus,
} from '../types/paymentEngine';
import { paymentEngineApi } from '../utils/paymentEngineApi';

interface PaymentEngineViewProps {
  defaultCurrency: GlobalCurrencyCode;
  defaultMerchantName: string;
  invoices: BillingEngineInvoice[];
  initialInvoice?: BillingEngineInvoice | null;
  onClearInitialInvoice?: () => void;
  onSyncPaidToInvoice: (
    invoiceId: string,
    amount: number,
    method: GlobalPaymentMethod,
    reference: string,
    note: string
  ) => void;
  onNotify: (msg: string) => void;
}

type ConsoleTab = 'collect' | 'providers' | 'transactions';

interface ProviderFormState {
  id: string | null;
  name: string;
  providerKey: PaymentEngineProviderKey;
  category: PaymentEngineCategory;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  supportedModes: PaymentEngineMode[];
  currenciesText: string;
  defaultCurrency: string;
  apiBaseUrl: string;
  initiatePath: string;
  statusPath: string;
  refundPath: string;
  cancelPath: string;
  authMode: PaymentEngineAuthMode;
  authHeaderName: string;
  merchantId: string;
  storeId: string;
  terminalId: string;
  appId: string;
  payScenario: string;
  qrMerchantName: string;
  qrMerchantCity: string;
  qrBaseUri: string;
  callbackUrl: string;
  customHeaders: PaymentEngineCustomHeader[];
  timeoutSeconds: string;
  qrExpiryMinutes: string;
  notes: string;
  apiKey: string;
  secretKey: string;
  webhookSecret: string;
  rsaPrivateKeyPem: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasSecretKey: boolean;
  secretKeyPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  hasRsaPrivateKey: boolean;
}

const ALL_MODES: PaymentEngineMode[] = ['mpm_qr', 'cpm_qr', 'cloud_push', 'gateway_link'];

const STATUS_STYLE: Record<PaymentEngineTxStatus, string> = {
  pending: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  processing: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  paid: 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]',
  failed: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  cancelled: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  expired: 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]',
  refunded: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
  partially_refunded: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
};

function makeEmptyForm(
  key: PaymentEngineProviderKey,
  merchantName: string,
  defaultCurrency: string
): ProviderFormState {
  const p = PAYMENT_ENGINE_PRESETS[key];
  return {
    id: null,
    name: p.label,
    providerKey: key,
    category: p.category,
    enabled: true,
    sandbox: true,
    isDefault: false,
    supportedModes: [...p.supportedModes],
    currenciesText: p.currencies.join(', '),
    defaultCurrency: p.currencies.includes(defaultCurrency) ? defaultCurrency : p.defaultCurrency,
    apiBaseUrl: p.apiBaseUrl,
    initiatePath: p.initiatePath,
    statusPath: p.statusPath,
    refundPath: p.refundPath,
    cancelPath: p.cancelPath,
    authMode: p.authMode,
    authHeaderName: p.authHeaderName,
    merchantId: '',
    storeId: '',
    terminalId: '',
    appId: '',
    payScenario: p.payScenario,
    qrMerchantName: merchantName.slice(0, 25) || 'OmniGrow Merchant',
    qrMerchantCity: 'JOHANNESBURG',
    qrBaseUri: p.qrBaseUri,
    callbackUrl: '',
    customHeaders: [],
    timeoutSeconds: '15',
    qrExpiryMinutes: '10',
    notes: p.description,
    apiKey: '',
    secretKey: '',
    webhookSecret: '',
    rsaPrivateKeyPem: '',
    hasApiKey: false,
    apiKeyPreview: '',
    hasSecretKey: false,
    secretKeyPreview: '',
    hasWebhookSecret: false,
    webhookSecretPreview: '',
    hasRsaPrivateKey: false,
  };
}

function mapModeToGlobalMethod(mode: PaymentEngineMode, providerKey: string): GlobalPaymentMethod {
  if (providerKey.includes('momo') || providerKey.includes('airtel')) return 'mobile_money';
  if (mode === 'gateway_link') return 'online_link';
  if (mode === 'mpm_qr' || mode === 'cpm_qr' || mode === 'cloud_push') return 'card';
  return 'online_link';
}

function txMoney(amount: number, currency: string): string {
  try {
    return formatGlobalMoney(amount, currency as GlobalCurrencyCode);
  } catch {
    return `${currency} ${amount.toFixed(currency === 'UGX' ? 0 : 2)}`;
  }
}

export function PaymentEngineView({
  defaultCurrency,
  defaultMerchantName,
  invoices,
  initialInvoice,
  onClearInitialInvoice,
  onSyncPaidToInvoice,
  onNotify,
}: PaymentEngineViewProps) {
  const [subTab, setSubTab] = useState<ConsoleTab>('collect');
  const [providers, setProviders] = useState<PaymentEngineProviderPublic[]>([]);
  const [transactions, setTransactions] = useState<PaymentEngineTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Collect form
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [selectedMode, setSelectedMode] = useState<PaymentEngineMode>('mpm_qr');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [amount, setAmount] = useState('250');
  const [currency, setCurrency] = useState<string>(defaultCurrency);
  const [merchantOrderNo, setMerchantOrderNo] = useState('');
  const [description, setDescription] = useState('Fee / Service payment');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [payScenario, setPayScenario] = useState('BSCANQR_PAY');
  const [cpmBarcode, setCpmBarcode] = useState('');
  const [initiating, setInitiating] = useState(false);

  // Active tx + rendered QR
  const [activeTx, setActiveTx] = useState<PaymentEngineTransaction | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [syncedTxIds, setSyncedTxIds] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<PaymentEngineTxStatus | 'all'>('all');

  // Provider editor
  const [form, setForm] = useState<ProviderFormState | null>(null);
  const [savingProvider, setSavingProvider] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, tRes] = await Promise.all([
        paymentEngineApi.listProviders(),
        paymentEngineApi.listTransactions(),
      ]);
      setProviders(pRes.providers);
      setTransactions(tRes.transactions);
      setSelectedProviderId((curr) => {
        if (curr && pRes.providers.some((p) => p.id === curr)) return curr;
        const def = pRes.providers.find((p) => p.isDefault && p.enabled) ?? pRes.providers.find((p) => p.enabled) ?? pRes.providers[0];
        return def?.id ?? '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load payment engine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === selectedProviderId) ?? null,
    [providers, selectedProviderId]
  );

  // Sync mode, scenario, currency & terminalId defaults when switching provider
  useEffect(() => {
    if (!activeProvider) return;
    if (!activeProvider.supportedModes.includes(selectedMode)) {
      setSelectedMode(activeProvider.supportedModes[0] ?? 'mpm_qr');
    }
    if (activeProvider.terminalId && !terminalId) {
      setTerminalId(activeProvider.terminalId);
    }
    if (activeProvider.payScenario) {
      setPayScenario(activeProvider.payScenario);
    }
  }, [activeProvider, selectedMode, terminalId]);

  // Pre-fill when launched from an invoice row
  useEffect(() => {
    if (!initialInvoice) return;
    setSubTab('collect');
    setSelectedInvoiceId(initialInvoice.id);
    setAmount(String(initialInvoice.balanceDue));
    setCurrency(initialInvoice.currency);
    setCustomerName(initialInvoice.customerName);
    setCustomerPhone(initialInvoice.customerPhone || '');
    setDescription(`Invoice ${initialInvoice.invoiceNumber} — ${initialInvoice.customerName}`);
    setMerchantOrderNo(initialInvoice.invoiceNumber);
    onClearInitialInvoice?.();
  }, [initialInvoice, onClearInitialInvoice]);

  // Render crisp QR image whenever activeTx has a qrPayload
  useEffect(() => {
    if (!activeTx?.qrPayload) {
      setQrDataUrl(null);
      return;
    }
    let alive = true;
    QRCode.toDataURL(activeTx.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [activeTx?.qrPayload]);

  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.balanceDue > 0 && i.status !== 'void'),
    [invoices]
  );

  const filteredTransactions = useMemo(() => {
    if (statusFilter === 'all') return transactions;
    return transactions.filter((t) => t.status === statusFilter);
  }, [transactions, statusFilter]);

  const copyText = (text: string, key: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    onNotify(msg);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
  };

  const replaceTx = (updated: PaymentEngineTransaction) => {
    setActiveTx((curr) => (curr?.id === updated.id ? updated : curr));
    setTransactions((prev) => {
      const idx = prev.findIndex((t) => t.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  };

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    const inv = unpaidInvoices.find((i) => i.id === invId);
    if (!inv) return;
    setAmount(String(inv.balanceDue));
    setCurrency(inv.currency);
    setCustomerName(inv.customerName);
    setCustomerPhone(inv.customerPhone || '');
    setDescription(`Invoice ${inv.invoiceNumber} — ${inv.customerName}`);
    setMerchantOrderNo(`${inv.invoiceNumber}-${Date.now().toString(36).slice(-3).toUpperCase()}`);
  };

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProvider) {
      onNotify('Add or enable a payment provider first.');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Enter a valid amount greater than zero.');
      return;
    }
    setInitiating(true);
    setError(null);
    const inv = unpaidInvoices.find((i) => i.id === selectedInvoiceId);
    try {
      const res = await paymentEngineApi.initiateTransaction({
        providerId: activeProvider.id,
        mode: selectedMode,
        amount: amt,
        currency,
        merchantOrderNo: merchantOrderNo.trim() || undefined,
        description: description.trim() || 'OmniGrow payment',
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        invoiceId: inv?.id,
        invoiceNumber: inv?.invoiceNumber,
        terminalId: selectedMode === 'cloud_push' ? terminalId.trim() || undefined : undefined,
        payScenario: payScenario.trim() || undefined,
        cpmBarcode: selectedMode === 'cpm_qr' ? cpmBarcode.trim() : undefined,
      });
      setActiveTx(res.transaction);
      replaceTx(res.transaction);
      if (selectedMode === 'cpm_qr') setCpmBarcode('');
      if (res.idempotentReplay) {
        onNotify(`Returned existing order ${res.transaction.merchantOrderNo} (idempotent replay).`);
      } else {
        onNotify(
          selectedMode === 'mpm_qr'
            ? `Generated dynamic QR for ${txMoney(res.transaction.amount, res.transaction.currency)}.`
            : selectedMode === 'cloud_push'
            ? `Pushed ${txMoney(res.transaction.amount, res.transaction.currency)} to terminal ${res.transaction.terminalId || 'default'}.`
            : `Initiated ${res.transaction.merchantOrderNo} via ${res.transaction.providerName}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate payment.');
    } finally {
      setInitiating(false);
    }
  };

  const handleTxAction = async (
    tx: PaymentEngineTransaction,
    kind: 'query' | 'cancel' | 'refund' | 'sim_paid' | 'sim_failed' | 'sim_expired'
  ) => {
    setBusyAction(`${tx.id}:${kind}`);
    try {
      const res =
        kind === 'query'
          ? await paymentEngineApi.queryTransaction(tx.id)
          : kind === 'cancel'
          ? await paymentEngineApi.cancelTransaction(tx.id, 'Cancelled from CloudMode console')
          : kind === 'refund'
          ? await paymentEngineApi.refundTransaction(tx.id, undefined, 'Refunded from CloudMode console')
          : await paymentEngineApi.simulateTransaction(
              tx.id,
              kind === 'sim_paid' ? 'paid' : kind === 'sim_failed' ? 'failed' : 'expired'
            );
      replaceTx(res.transaction);
      onNotify(
        kind === 'query'
          ? `Order ${tx.merchantOrderNo} status: ${res.transaction.status.toUpperCase()}.`
          : kind === 'sim_paid'
          ? `Sandbox callback confirmed payment for ${tx.merchantOrderNo}.`
          : `Updated ${tx.merchantOrderNo} → ${res.transaction.status}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Transaction action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncToInvoice = (tx: PaymentEngineTransaction) => {
    if (!tx.invoiceId || syncedTxIds[tx.id]) return;
    const method = mapModeToGlobalMethod(tx.mode, tx.providerKey);
    onSyncPaidToInvoice(
      tx.invoiceId,
      tx.amount,
      method,
      tx.providerOrderNo || tx.merchantOrderNo,
      `Settled via ${tx.providerName} (${PAYMENT_MODE_LABELS[tx.mode].short}${tx.sandbox ? ' · Sandbox' : ''})`
    );
    setSyncedTxIds((prev) => ({ ...prev, [tx.id]: true }));
  };

  const openEditProvider = (p: PaymentEngineProviderPublic) => {
    setForm({
      id: p.id,
      name: p.name,
      providerKey: p.providerKey,
      category: p.category,
      enabled: p.enabled,
      sandbox: p.sandbox,
      isDefault: p.isDefault,
      supportedModes: [...p.supportedModes],
      currenciesText: p.currencies.join(', '),
      defaultCurrency: p.defaultCurrency,
      apiBaseUrl: p.apiBaseUrl,
      initiatePath: p.initiatePath,
      statusPath: p.statusPath,
      refundPath: p.refundPath,
      cancelPath: p.cancelPath,
      authMode: p.authMode,
      authHeaderName: p.authHeaderName,
      merchantId: p.merchantId,
      storeId: p.storeId,
      terminalId: p.terminalId,
      appId: p.appId,
      payScenario: p.payScenario,
      qrMerchantName: p.qrMerchantName,
      qrMerchantCity: p.qrMerchantCity,
      qrBaseUri: p.qrBaseUri,
      callbackUrl: p.callbackUrl,
      customHeaders: p.customHeaders.map((h) => ({ ...h })),
      timeoutSeconds: String(p.timeoutSeconds),
      qrExpiryMinutes: String(p.qrExpiryMinutes),
      notes: p.notes ?? '',
      apiKey: '',
      secretKey: '',
      webhookSecret: '',
      rsaPrivateKeyPem: '',
      hasApiKey: p.hasApiKey,
      apiKeyPreview: p.apiKeyPreview,
      hasSecretKey: p.hasSecretKey,
      secretKeyPreview: p.secretKeyPreview,
      hasWebhookSecret: p.hasWebhookSecret,
      webhookSecretPreview: p.webhookSecretPreview,
      hasRsaPrivateKey: p.hasRsaPrivateKey,
    });
  };

  const applyPreset = (key: PaymentEngineProviderKey) => {
    const p = PAYMENT_ENGINE_PRESETS[key];
    setForm((prev) =>
      prev
        ? {
            ...prev,
            providerKey: key,
            name: prev.id ? prev.name : p.label,
            category: p.category,
            supportedModes: [...p.supportedModes],
            currenciesText: p.currencies.join(', '),
            defaultCurrency: p.defaultCurrency,
            apiBaseUrl: p.apiBaseUrl,
            initiatePath: p.initiatePath,
            statusPath: p.statusPath,
            refundPath: p.refundPath,
            cancelPath: p.cancelPath,
            authMode: p.authMode,
            authHeaderName: p.authHeaderName,
            payScenario: p.payScenario,
            qrBaseUri: p.qrBaseUri,
            notes: p.description,
          }
        : null
    );
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSavingProvider(true);
    try {
      const currencies = form.currenciesText
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{3}$/.test(c));
      const payload: PaymentEngineProviderInput = {
        name: form.name.trim(),
        providerKey: form.providerKey,
        category: form.category,
        enabled: form.enabled,
        sandbox: form.sandbox,
        isDefault: form.isDefault,
        supportedModes: form.supportedModes.length > 0 ? form.supportedModes : ['mpm_qr'],
        currencies: currencies.length > 0 ? currencies : [defaultCurrency],
        defaultCurrency: form.defaultCurrency.trim().toUpperCase() || defaultCurrency,
        apiBaseUrl: form.apiBaseUrl.trim(),
        initiatePath: form.initiatePath.trim(),
        statusPath: form.statusPath.trim(),
        refundPath: form.refundPath.trim(),
        cancelPath: form.cancelPath.trim(),
        authMode: form.authMode,
        authHeaderName: form.authHeaderName.trim(),
        merchantId: form.merchantId.trim(),
        storeId: form.storeId.trim(),
        terminalId: form.terminalId.trim(),
        appId: form.appId.trim(),
        payScenario: form.payScenario.trim() || 'MPM_QR',
        qrMerchantName: form.qrMerchantName.trim() || defaultMerchantName,
        qrMerchantCity: form.qrMerchantCity.trim() || 'JOHANNESBURG',
        qrBaseUri: form.qrBaseUri.trim(),
        callbackUrl: form.callbackUrl.trim(),
        customHeaders: form.customHeaders.filter((h) => h.key.trim() && h.value.trim()),
        timeoutSeconds: Math.max(5, Math.min(60, Number(form.timeoutSeconds) || 15)),
        qrExpiryMinutes: Math.max(1, Math.min(1440, Number(form.qrExpiryMinutes) || 10)),
        notes: form.notes.trim() || undefined,
        ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
        ...(form.secretKey.trim() ? { secretKey: form.secretKey.trim() } : {}),
        ...(form.webhookSecret.trim() ? { webhookSecret: form.webhookSecret.trim() } : {}),
        ...(form.rsaPrivateKeyPem.trim() ? { rsaPrivateKeyPem: form.rsaPrivateKeyPem.trim() } : {}),
      };
      if (form.id) {
        const res = await paymentEngineApi.updateProvider(form.id, payload);
        setProviders((prev) =>
          prev.map((x) => {
            if (x.id === res.provider.id) return res.provider;
            return res.provider.isDefault ? { ...x, isDefault: false } : x;
          })
        );
        onNotify(`Updated ${res.provider.name}.`);
      } else {
        const res = await paymentEngineApi.createProvider(payload);
        setProviders((prev) => [
          ...(res.provider.isDefault ? prev.map((x) => ({ ...x, isDefault: false })) : prev),
          res.provider,
        ]);
        if (!selectedProviderId) setSelectedProviderId(res.provider.id);
        onNotify(`Added provider ${res.provider.name}.`);
      }
      setForm(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save provider.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTestProvider = async (p: PaymentEngineProviderPublic) => {
    setTestingId(p.id);
    try {
      const res = await paymentEngineApi.testProvider(p.id);
      setProviders((prev) => prev.map((x) => (x.id === p.id ? res.provider : x)));
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Provider test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteProvider = async (p: PaymentEngineProviderPublic) => {
    try {
      await paymentEngineApi.deleteProvider(p.id);
      setProviders((prev) => prev.filter((x) => x.id !== p.id));
      if (selectedProviderId === p.id) {
        const remaining = providers.find((x) => x.id !== p.id);
        setSelectedProviderId(remaining?.id ?? '');
      }
      onNotify(`Removed ${p.name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove provider.');
    }
  };

  const toggleModeInForm = (mode: PaymentEngineMode) => {
    setForm((prev) => {
      if (!prev) return null;
      const has = prev.supportedModes.includes(mode);
      const next = has ? prev.supportedModes.filter((m) => m !== mode) : [...prev.supportedModes, mode];
      return { ...prev, supportedModes: next.length > 0 ? next : [mode] };
    });
  };

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold text-[#0F172A]">
            CloudMode &amp; QR Payment Engine
          </h3>
          <p className="text-xs text-[#64748B] max-w-2xl">
            Provider-agnostic orchestration for ECR terminal push (CloudMode), Merchant-Presented (MPM) and
            Customer-Presented (CPM) QR codes, and hosted gateway or Mobile Money requests — with RSA2/HMAC
            signing, idempotent order keys, and verified webhook reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('providers');
              setForm(makeEmptyForm('paycloud_africa', defaultMerchantName, defaultCurrency));
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add provider
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 border-b border-[#E4E7EC]">
        {(
          [
            { id: 'collect', label: 'Collect (QR & Terminal)' },
            { id: 'providers', label: `Providers (${providers.length})` },
            { id: 'transactions', label: `Transactions (${transactions.length})` },
          ] as { id: ConsoleTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              subTab === t.id
                ? 'border-[#0F5C4D] text-[#0F5C4D]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-[#64748B]">Loading payment engine…</div>
      ) : subTab === 'collect' ? (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left: Unified payment initiation form */}
          <form
            onSubmit={handleInitiate}
            className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Payment gateway or QR provider
                </label>
                <select
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id} disabled={!p.enabled}>
                      {p.name} ({p.sandbox ? 'Sandbox' : 'Live'}){!p.enabled ? ' — disabled' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Link unpaid invoice (optional)
                </label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => handleSelectInvoice(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  <option value="">Standalone order / walk-in</option>
                  {unpaidInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · {inv.customerName} ({formatGlobalMoney(inv.balanceDue, inv.currency)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mode selector */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#334155]">Payment mode</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALL_MODES.map((m) => {
                  const supported = activeProvider?.supportedModes.includes(m) ?? false;
                  const active = selectedMode === m;
                  const Icon =
                    m === 'mpm_qr'
                      ? QrCode
                      : m === 'cpm_qr'
                      ? ScanLine
                      : m === 'cloud_push'
                      ? Smartphone
                      : Link2;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!supported}
                      onClick={() => setSelectedMode(m)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D] cursor-pointer'
                          : supported
                          ? 'border-[#E4E7EC] hover:border-[#0F5C4D]/50 text-[#334155] cursor-pointer'
                          : 'border-[#F1F5F9] bg-[#F8FAFC] text-[#94A3B8] cursor-not-allowed'
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <p className="text-[11px] font-semibold leading-tight">
                        {PAYMENT_MODE_LABELS[m].short}
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#64748B]">
                {PAYMENT_MODE_LABELS[selectedMode].detail}
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Amount</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Currency</label>
                <input
                  type="text"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Order ref (idempotency)
                </label>
                <input
                  type="text"
                  value={merchantOrderNo}
                  onChange={(e) => setMerchantOrderNo(e.target.value)}
                  placeholder="Auto-generated"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                />
              </div>
            </div>

            {selectedMode === 'cloud_push' && (
              <div className="grid sm:grid-cols-2 gap-3 p-3 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Terminal ID (CloudMode)
                  </label>
                  <input
                    type="text"
                    value={terminalId}
                    onChange={(e) => setTerminalId(e.target.value)}
                    placeholder="e.g. TERM-ECR-01"
                    className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    pay_scenario
                  </label>
                  <select
                    value={payScenario}
                    onChange={(e) => setPayScenario(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  >
                    {PAY_SCENARIO_OPTIONS.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {selectedMode === 'cpm_qr' && (
              <div className="p-3 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg space-y-2">
                <label className="block text-xs font-medium text-[#334155]">
                  Scanned customer QR / barcode payload (CPM)
                </label>
                <input
                  type="text"
                  required
                  value={cpmBarcode}
                  onChange={(e) => setCpmBarcode(e.target.value)}
                  placeholder="Scan with USB/camera reader or paste e.g. 289401234567890123"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                />
                <p className="text-[11px] text-[#64748B]">
                  The raw customer code is masked immediately after dispatch and never persisted in plain text.
                </p>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Customer name (optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-[#64748B]">
                {activeProvider ? (
                  <>
                    Signing:{' '}
                    <span className="font-mono-num text-[#0F172A]">
                      {AUTH_MODE_LABELS[activeProvider.authMode]}
                    </span>
                    {' · '}
                    <span className={activeProvider.sandbox ? 'text-[#92400E]' : 'text-[#0F5C4D]'}>
                      {activeProvider.sandbox ? 'Sandbox mode' : 'Live HTTPS'}
                    </span>
                  </>
                ) : (
                  'No provider selected'
                )}
              </div>
              <button
                type="submit"
                disabled={initiating || !activeProvider?.enabled}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                {initiating
                  ? 'Dispatching…'
                  : selectedMode === 'mpm_qr'
                  ? 'Generate dynamic QR'
                  : selectedMode === 'cpm_qr'
                  ? 'Charge scanned QR'
                  : selectedMode === 'cloud_push'
                  ? 'Push to terminal'
                  : 'Create payment request'}
              </button>
            </div>
          </form>

          {/* Right: Live QR / active transaction monitor */}
          <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
            {!activeTx ? (
              <div className="py-12 text-center space-y-2">
                <QrCode className="w-8 h-8 text-[#CBD5E1] mx-auto" />
                <p className="text-sm font-medium text-[#0F172A]">Ready to collect</p>
                <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                  Generate an EMVCo MPM QR code, push a CloudMode order to a terminal, or inspect any
                  transaction from the ledger.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono-num text-[#64748B]">
                      {activeTx.merchantOrderNo}
                    </p>
                    <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A]">
                      {txMoney(activeTx.amount, activeTx.currency)}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {activeTx.providerName} · {PAYMENT_MODE_LABELS[activeTx.mode].short}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide border rounded-md ${
                      STATUS_STYLE[activeTx.status]
                    }`}
                  >
                    {activeTx.status.replace('_', ' ')}
                  </span>
                </div>

                {activeTx.qrPayload && (
                  <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl text-center space-y-2.5">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt={`Payment QR code for ${activeTx.merchantOrderNo}`}
                        className="w-48 h-48 mx-auto rounded-lg bg-white border border-[#E4E7EC]"
                      />
                    )}
                    <p className="text-[11px] font-medium text-[#475569]">
                      {activeTx.qrFormat === 'emvco'
                        ? 'EMVCo Merchant-Presented QR (CRC16 verified)'
                        : activeTx.qrFormat === 'provider'
                        ? 'Live provider QR payload'
                        : 'Custom payment URI QR'}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyText(activeTx.qrPayload || '', 'qr', 'Copied QR payload.')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-md cursor-pointer"
                    >
                      {copiedKey === 'qr' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      Copy payload
                    </button>
                  </div>
                )}

                {activeTx.checkoutUrl && (
                  <a
                    href={activeTx.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 w-full py-2 px-3 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] border border-[#C6DDD7] rounded-lg"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open checkout URL
                  </a>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleTxAction(activeTx, 'query')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Query status
                  </button>
                  {(activeTx.status === 'pending' || activeTx.status === 'processing') && (
                    <>
                      {activeTx.sandbox && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleTxAction(activeTx, 'sim_paid')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Simulate paid
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleTxAction(activeTx, 'sim_failed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#991B1B] border border-[#FECACA] bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            Simulate fail
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleTxAction(activeTx, 'cancel')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#64748B] border border-[#E4E7EC] rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {(activeTx.status === 'paid' || activeTx.status === 'partially_refunded') && (
                    <>
                      {activeTx.invoiceId && !syncedTxIds[activeTx.id] && (
                        <button
                          type="button"
                          onClick={() => handleSyncToInvoice(activeTx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Sync to {activeTx.invoiceNumber || 'invoice'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleTxAction(activeTx, 'refund')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5B21B6] border border-[#DDD6FE] bg-[#F5F3FF] rounded-lg cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Refund
                      </button>
                    </>
                  )}
                </div>

                {/* Signed request metadata */}
                <div className="p-3 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg text-[11px] space-y-1 font-mono-num">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Provider ref</span>
                    <span className="text-[#0F172A]">{activeTx.providerOrderNo}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Algorithm</span>
                    <span className="text-[#0F172A]">{activeTx.signatureAlgorithm}</span>
                  </div>
                  {activeTx.terminalId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Terminal ID</span>
                      <span className="text-[#0F172A]">{activeTx.terminalId}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Signature</span>
                    <span className="text-[#0F172A]">{activeTx.signaturePreview}</span>
                  </div>
                </div>

                {/* Event timeline */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Event &amp; webhook timeline
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {activeTx.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#0F172A]">{ev.summary}</span>
                          <span className="font-mono-num text-[10px] text-[#94A3B8] shrink-0">
                            {ev.timestamp.slice(11, 19)}
                          </span>
                        </div>
                        {ev.rawSnippet && (
                          <p className="mt-1 font-mono-num text-[10px] text-[#64748B] truncate">
                            {ev.rawSnippet}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : subTab === 'providers' ? (
        <div className="space-y-4">
          {form && (
            <form
              onSubmit={handleSaveProvider}
              className="bg-white border border-[#0F5C4D]/40 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold text-[#0F172A]">
                  {form.id ? `Edit ${form.name}` : 'Configure gateway or QR service provider'}
                </h4>
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Provider preset
                  </label>
                  <select
                    value={form.providerKey}
                    onChange={(e) => applyPreset(e.target.value as PaymentEngineProviderKey)}
                    className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                  >
                    {PAYMENT_ENGINE_PRESET_ORDER.map((k) => (
                      <option key={k} value={k}>
                        {PAYMENT_ENGINE_PRESETS[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Display name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Signing / Auth mode
                  </label>
                  <select
                    value={form.authMode}
                    onChange={(e) =>
                      setForm({ ...form, authMode: e.target.value as PaymentEngineAuthMode })
                    }
                    className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                  >
                    {(Object.keys(AUTH_MODE_LABELS) as PaymentEngineAuthMode[]).map((m) => (
                      <option key={m} value={m}>
                        {AUTH_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                {ALL_MODES.map((m) => (
                  <label key={m} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.supportedModes.includes(m)}
                      onChange={() => toggleModeInForm(m)}
                      className="accent-[#0F5C4D]"
                    />
                    {PAYMENT_MODE_LABELS[m].short}
                  </label>
                ))}
                <label className="inline-flex items-center gap-1.5 cursor-pointer ml-auto">
                  <input
                    type="checkbox"
                    checked={form.sandbox}
                    onChange={(e) => setForm({ ...form, sandbox: e.target.checked })}
                    className="accent-[#0F5C4D]"
                  />
                  Sandbox mode
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                    className="accent-[#0F5C4D]"
                  />
                  Enabled
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                    className="accent-[#0F5C4D]"
                  />
                  Default
                </label>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    API Base URL (optional for local EMVCo QR)
                  </label>
                  <input
                    type="text"
                    value={form.apiBaseUrl}
                    onChange={(e) => setForm({ ...form, apiBaseUrl: e.target.value })}
                    placeholder="https://api.paycloud.africa"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Initiate path
                  </label>
                  <input
                    type="text"
                    value={form.initiatePath}
                    onChange={(e) => setForm({ ...form, initiatePath: e.target.value })}
                    placeholder="/open/api/v1/trade/pay"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Status query path
                  </label>
                  <input
                    type="text"
                    value={form.statusPath}
                    onChange={(e) => setForm({ ...form, statusPath: e.target.value })}
                    placeholder="/open/api/v1/trade/query"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Merchant ID
                  </label>
                  <input
                    type="text"
                    value={form.merchantId}
                    onChange={(e) => setForm({ ...form, merchantId: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    App ID (PayCloud)
                  </label>
                  <input
                    type="text"
                    value={form.appId}
                    onChange={(e) => setForm({ ...form, appId: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Default Terminal ID
                  </label>
                  <input
                    type="text"
                    value={form.terminalId}
                    onChange={(e) => setForm({ ...form, terminalId: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Auth Header Name
                  </label>
                  <input
                    type="text"
                    value={form.authHeaderName}
                    onChange={(e) => setForm({ ...form, authHeaderName: e.target.value })}
                    placeholder="X-Signature"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    QR Merchant Name
                  </label>
                  <input
                    type="text"
                    value={form.qrMerchantName}
                    onChange={(e) => setForm({ ...form, qrMerchantName: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Custom QR URI prefix (optional)
                  </label>
                  <input
                    type="text"
                    value={form.qrBaseUri}
                    onChange={(e) => setForm({ ...form, qrBaseUri: e.target.value })}
                    placeholder="Leave blank for EMVCo TLV QR"
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Currencies (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.currenciesText}
                    onChange={(e) => setForm({ ...form, currenciesText: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg space-y-3">
                <p className="text-[11px] font-semibold text-[#334155] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  Credentials (write-only, stored server-side, never returned to browser)
                </p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="password"
                    value={form.apiKey}
                    onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                    placeholder={form.hasApiKey ? `Saved (${form.apiKeyPreview}) — leave blank to keep` : 'API Key / Bearer Token'}
                    className="px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                  <input
                    type="password"
                    value={form.secretKey}
                    onChange={(e) => setForm({ ...form, secretKey: e.target.value })}
                    placeholder={form.hasSecretKey ? `Saved (${form.secretKeyPreview}) — leave blank to keep` : 'Secret Key (HMAC / Basic)'}
                    className="px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                  <input
                    type="password"
                    value={form.webhookSecret}
                    onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
                    placeholder={form.hasWebhookSecret ? `Saved (${form.webhookSecretPreview}) — leave blank to keep` : 'Webhook Signing Secret'}
                    className="px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                {form.authMode === 'rsa2_paycloud' && (
                  <textarea
                    rows={3}
                    value={form.rsaPrivateKeyPem}
                    onChange={(e) => setForm({ ...form, rsaPrivateKeyPem: e.target.value })}
                    placeholder={
                      form.hasRsaPrivateKey
                        ? 'RSA private key PEM saved on server — paste to replace'
                        : 'Optional: -----BEGIN PRIVATE KEY----- (PayCloud RSA2 signing)'
                    }
                    className="w-full px-3 py-2 text-[11px] font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProvider}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingProvider ? 'Saving…' : form.id ? 'Save changes' : 'Add provider'}
                </button>
              </div>
            </form>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            {providers.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-[#E4E7EC] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{p.name}</p>
                      {p.isDefault && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#EAF3F1] text-[#0F5C4D] rounded">
                          Default
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${
                          p.sandbox
                            ? 'bg-[#FFFBEB] text-[#92400E]'
                            : 'bg-[#ECFDF5] text-[#065F46]'
                        }`}
                      >
                        {p.sandbox ? 'Sandbox' : 'Live'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono-num text-[#64748B] mt-0.5">
                      {AUTH_MODE_LABELS[p.authMode]} · {p.currencies.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTestProvider(p)}
                      disabled={testingId === p.id}
                      className="px-2 py-1 text-[11px] font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer"
                    >
                      {testingId === p.id ? 'Testing…' : 'Test'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditProvider(p)}
                      aria-label={`Edit ${p.name}`}
                      className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProvider(p)}
                      aria-label={`Delete ${p.name}`}
                      className="p-1.5 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {p.supportedModes.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 text-[10px] font-medium text-[#475569] bg-[#F7F8FA] border border-[#E4E7EC] rounded"
                    >
                      {PAYMENT_MODE_LABELS[m].short}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 p-2 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[10px] font-mono-num">
                  <span className="text-[#475569] truncate">
                    notify_url: POST {p.webhookPath}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(`${origin}${p.webhookPath}`, p.id, 'Copied webhook notify_url.')
                    }
                    className="text-[#0F5C4D] font-semibold shrink-0 cursor-pointer"
                  >
                    {copiedKey === p.id ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {p.lastTestedAt && (
                  <p
                    className={`text-[11px] flex items-center gap-1 ${
                      p.lastTestOk ? 'text-[#0F5C4D]' : 'text-[#991B1B]'
                    }`}
                  >
                    {p.lastTestOk ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{p.lastTestMessage}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#0F172A]">
              Authoritative CloudMode &amp; QR transaction log
            </p>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PaymentEngineTxStatus | 'all')}
              className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-lg bg-white"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
          {filteredTransactions.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No transactions yet. Initiate a QR code or CloudMode terminal push from the Collect tab.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E4E7EC]">
                  <tr>
                    <th className="text-left font-medium py-2.5 px-4">Order ref</th>
                    <th className="text-left font-medium py-2.5 px-3">Provider / mode</th>
                    <th className="text-left font-medium py-2.5 px-3">Status</th>
                    <th className="text-right font-medium py-2.5 px-3">Amount</th>
                    <th className="text-right font-medium py-2.5 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono-num">
                        <p className="font-semibold text-[#0F172A]">{tx.merchantOrderNo}</p>
                        <p className="text-[10px] text-[#94A3B8]">
                          {tx.createdAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="text-[#0F172A] font-medium">{tx.providerName}</p>
                        <p className="text-[10px] text-[#64748B] flex items-center gap-1">
                          {PAYMENT_MODE_LABELS[tx.mode].short}
                          {tx.webhookVerified && (
                            <span className="inline-flex items-center gap-0.5 text-[#0F5C4D]">
                              · <ShieldCheck className="w-3 h-3" /> Verified
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase border rounded ${
                            STATUS_STYLE[tx.status]
                          }`}
                        >
                          {tx.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#0F172A]">
                        {txMoney(tx.amount, tx.currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTx(tx);
                            setSubTab('collect');
                          }}
                          className="text-[#0F5C4D] font-medium hover:underline cursor-pointer"
                        >
                          Inspect
                        </button>
                        {tx.status === 'paid' && tx.invoiceId && !syncedTxIds[tx.id] && (
                          <button
                            type="button"
                            onClick={() => handleSyncToInvoice(tx)}
                            className="text-[#0F172A] font-medium hover:underline cursor-pointer"
                          >
                            Sync invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
