import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Fingerprint,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import type { OmniGrowData } from '../types/omnigrow';
import {
  KYC_CHECK_CATALOG,
  type KycCheckType,
  type KycConfigMode,
  type KycStatus,
  type KycTenantConfigPublic,
  type KycVerificationRecord,
} from '../types/kyc';
import { kycApi } from '../utils/kycApi';

interface KycEmbeddedViewProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

type KycSubTab = 'verifications' | 'embed' | 'provider';

const STATUS_META: Record<
  KycStatus,
  { label: string; badge: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pending_link: {
    label: 'Link sent',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock,
  },
  in_progress: {
    label: 'In progress',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: RefreshCw,
  },
  verified: {
    label: 'Verified',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCircle2,
  },
  review_required: {
    label: 'Review required',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    icon: AlertTriangle,
  },
  failed: {
    label: 'Failed',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: XCircle,
  },
  expired: {
    label: 'Expired',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: Clock,
  },
};

const CHECK_MAP = Object.fromEntries(KYC_CHECK_CATALOG.map((c) => [c.type, c])) as Record<
  KycCheckType,
  (typeof KYC_CHECK_CATALOG)[number]
>;

export const KycEmbeddedView: React.FC<KycEmbeddedViewProps> = ({ data, onNotify }) => {
  const { settings } = data;
  const country = settings.country;
  const currency = country === 'UG' ? 'UGX' : 'ZAR';
  const [subTab, setSubTab] = useState<KycSubTab>('verifications');
  const [config, setConfig] = useState<KycTenantConfigPublic | null>(null);
  const [records, setRecords] = useState<KycVerificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | KycStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | KycCheckType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [checkType, setCheckType] = useState<KycCheckType>('home_affairs_id');
  const [subjectName, setSubjectName] = useState('');
  const [subjectEmail, setSubjectEmail] = useState('');
  const [subjectPhone, setSubjectPhone] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [companyRegNumber, setCompanyRegNumber] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [linkedEntityType, setLinkedEntityType] = useState<'guardian' | 'client' | 'staff' | 'supplier' | 'other'>(
    settings.sector === 'school' ? 'guardian' : 'client'
  );
  const [livenessMode, setLivenessMode] = useState<'passive' | 'hybrid' | 'active'>('hybrid');

  // Selected record drawer
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Provider config draft
  const [modeDraft, setModeDraft] = useState<KycConfigMode>('platform');
  const [enabledDraft, setEnabledDraft] = useState(true);
  const [sandboxDraft, setSandboxDraft] = useState(true);
  const [byokApiKeyDraft, setByokApiKeyDraft] = useState('');
  const [byokWebhookSecretDraft, setByokWebhookSecretDraft] = useState('');
  const [returnUrlDraft, setReturnUrlDraft] = useState('');
  const [brandingTitleDraft, setBrandingTitleDraft] = useState('');
  const [consentNoteDraft, setConsentNoteDraft] = useState('');
  const [requiredChecksDraft, setRequiredChecksDraft] = useState<KycCheckType[]>(['home_affairs_id']);
  const [autoCreateDraft, setAutoCreateDraft] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConfig, setTestingConfig] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, listRes] = await Promise.all([
        kycApi.getTenantConfig(),
        kycApi.listVerifications(),
      ]);
      const c = cfgRes.config;
      setConfig(c);
      setRecords(listRes.verifications);
      setModeDraft(c.mode);
      setEnabledDraft(c.enabled);
      setSandboxDraft(c.sandbox);
      setReturnUrlDraft(c.returnUrl);
      setBrandingTitleDraft(c.customBrandingTitle);
      setConsentNoteDraft(c.consentNote);
      setRequiredChecksDraft(c.requiredChecks);
      setAutoCreateDraft(c.autoCreateOnIntake);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load KYC workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (typeFilter !== 'all' && r.checkType !== typeFilter) return false;
      if (
        q &&
        !r.subjectName.toLowerCase().includes(q) &&
        !r.referenceId.toLowerCase().includes(q) &&
        !(r.subjectEmail || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, statusFilter, typeFilter, searchQuery]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) || null,
    [records, selectedId]
  );

  const stats = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let flagged = 0;
    for (const r of records) {
      if (r.status === 'verified') verified++;
      else if (r.status === 'pending_link' || r.status === 'in_progress') pending++;
      else flagged++;
    }
    return { total: records.length, verified, pending, flagged };
  }, [records]);

  const originBase =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  const buildEmbedUrl = (embedToken: string) => `${originBase}#/kyc/${embedToken}`;

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} copied.`);
    } catch {
      onNotify(`Copy failed — select manually.`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) {
      onNotify('Enter the person or business name to verify.');
      return;
    }
    setCreating(true);
    try {
      const res = await kycApi.initiateVerification({
        checkType,
        subjectName: subjectName.trim(),
        subjectEmail: subjectEmail.trim() || undefined,
        subjectPhone: subjectPhone.trim() || undefined,
        idNumber: idNumber.trim() || undefined,
        companyRegNumber: companyRegNumber.trim() || undefined,
        bankCode: bankCode.trim() || undefined,
        accountNumber: accountNumber.trim() || undefined,
        linkedEntityType,
        livenessMode,
      });
      setRecords((prev) => [res.verification, ...prev]);
      setSelectedId(res.verification.id);
      setShowCreate(false);
      setSubjectName('');
      setSubjectEmail('');
      setSubjectPhone('');
      setIdNumber('');
      setCompanyRegNumber('');
      setBankCode('');
      setAccountNumber('');
      onNotify(`KYC check created (${res.verification.referenceId}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create KYC check.');
    } finally {
      setCreating(false);
    }
  };

  const handleSimulate = async (id: string, outcome: 'verified' | 'review_required' | 'failed') => {
    setBusyId(id);
    try {
      const res = await kycApi.simulateVerification(id, outcome);
      setRecords((prev) => prev.map((r) => (r.id === id ? res.verification : r)));
      onNotify(`Simulated sandbox result: ${STATUS_META[outcome].label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePoll = async (id: string) => {
    setBusyId(id);
    try {
      const res = await kycApi.pollVerification(id);
      setRecords((prev) => prev.map((r) => (r.id === id ? res.verification : r)));
      onNotify(`Status refreshed: ${STATUS_META[res.verification.status].label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReview = async (id: string, decision: 'verified' | 'failed') => {
    setBusyId(id);
    try {
      const res = await kycApi.reviewVerification(id, decision, reviewNote.trim());
      setRecords((prev) => prev.map((r) => (r.id === id ? res.verification : r)));
      setReviewNote('');
      onNotify(`Marked as ${decision === 'verified' ? 'Verified' : 'Failed'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await kycApi.updateTenantConfig({
        mode: modeDraft,
        enabled: enabledDraft,
        sandbox: sandboxDraft,
        byokApiKey: byokApiKeyDraft.trim() || undefined,
        byokWebhookSecret: byokWebhookSecretDraft.trim() || undefined,
        returnUrl: returnUrlDraft.trim(),
        customBrandingTitle: brandingTitleDraft.trim(),
        consentNote: consentNoteDraft.trim(),
        autoCreateOnIntake: autoCreateDraft,
        requiredChecks: requiredChecksDraft,
      });
      setConfig(res.config);
      setByokApiKeyDraft('');
      setByokWebhookSecretDraft('');
      onNotify('Saved VerifyNow KYC settings.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save KYC settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestConfig = async () => {
    setTestingConfig(true);
    try {
      const res = await kycApi.testTenantConfig();
      setConfig(res.config);
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTestingConfig(false);
    }
  };

  const toggleRequiredCheck = (t: KycCheckType) => {
    setRequiredChecksDraft((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const sampleEmbedUrl = selectedRecord
    ? buildEmbedUrl(selectedRecord.embedToken)
    : `${originBase}#/kyc/YOUR_SESSION_TOKEN`;

  const iframeSnippet = `<iframe
  src="${sampleEmbedUrl}"
  title="Identity Verification"
  width="100%"
  height="680"
  style="border:0;border-radius:16px;"
  allow="camera; microphone"
></iframe>`;

  const webhookFullUrl =
    typeof window !== 'undefined' && config
      ? `${window.location.origin}${config.webhookPath}`
      : config?.webhookPath || '/api/webhooks/verifynow';

  const priceForCheck = (type: KycCheckType) => {
    const p = config?.platformPricing?.[type];
    if (!p) {
      const m = CHECK_MAP[type];
      return currency === 'UGX' ? m.defaultPriceUgx : m.defaultPriceZar;
    }
    return currency === 'UGX' ? p.ugx : p.zar;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Fingerprint className="h-5 w-5" />
            </span>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              KYC &amp; Identity Verification
            </h1>
            {config && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  config.effectiveEnvironment === 'live'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {config.effectiveEnvironment === 'live' ? 'Live VerifyNow' : 'Sandbox mode'}
              </span>
            )}
            {config && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {config.mode === 'byok' ? 'Own API Key (BYOK)' : 'Platform KYC-as-a-Service'}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            Verify South African IDs, biometric liveness, documents, bank accounts (AVS), AML/PEP, and CIPC companies via{' '}
            <a
              href="https://www.verifynow.co.za/api-docs"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
            >
              VerifyNow
            </a>{' '}
            using embedded iframes or shareable WhatsApp links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            New KYC check
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'verifications', label: 'Verifications', icon: ShieldCheck },
            { id: 'embed', label: 'Embed Studio', icon: Code2 },
            { id: 'provider', label: 'Provider & Pricing', icon: KeyRound },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* TAB 1: VERIFICATIONS */}
      {subTab === 'verifications' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Total checks</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{stats.total}</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="text-xs font-medium text-emerald-700">Verified</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-900">{stats.verified}</div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
              <div className="text-xs font-medium text-amber-700">Pending / Link sent</div>
              <div className="mt-1 text-2xl font-semibold text-amber-900">{stats.pending}</div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4">
              <div className="text-xs font-medium text-rose-700">Flagged / Failed</div>
              <div className="mt-1 text-2xl font-semibold text-rose-900">{stats.flagged}</div>
            </div>
          </div>

          {/* Filter bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, reference ID, or email..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | KycStatus)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">All statuses</option>
              <option value="pending_link">Link sent</option>
              <option value="in_progress">In progress</option>
              <option value="verified">Verified</option>
              <option value="review_required">Review required</option>
              <option value="failed">Failed</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | KycCheckType)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">All check types</option>
              {KYC_CHECK_CATALOG.map((c) => (
                <option key={c.type} value={c.type}>
                  {c.shortLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {loading ? (
              <div className="p-10 text-center text-sm text-slate-500">Loading KYC verifications...</div>
            ) : filteredRecords.length === 0 ? (
              <div className="p-10 text-center">
                <Fingerprint className="mx-auto h-9 w-9 text-slate-300" />
                <div className="mt-3 text-sm font-medium text-slate-900">No KYC checks yet</div>
                <p className="mt-1 text-xs text-slate-500">
                  Create a verification session to generate an embedded iframe or WhatsApp invite link.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create first KYC check
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Subject &amp; Ref</th>
                      <th className="px-4 py-3">Check Type</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Mode / Billing</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.map((rec) => {
                      const sm = STATUS_META[rec.status];
                      const StatusIcon = sm.icon;
                      const url = buildEmbedUrl(rec.embedToken);
                      const waUrl = rec.subjectPhone
                        ? `https://wa.me/${rec.subjectPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                            `Hi ${rec.subjectName}, please complete your quick identity verification for ${settings.businessName}: ${url}`
                          )}`
                        : null;
                      return (
                        <tr
                          key={rec.id}
                          onClick={() => setSelectedId(rec.id)}
                          className="cursor-pointer hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{rec.subjectName}</div>
                            <div className="font-mono text-xs text-slate-500">
                              {rec.referenceId}
                              {rec.idNumberMasked ? ` · ID ${rec.idNumberMasked}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {CHECK_MAP[rec.checkType]?.shortLabel || rec.checkType}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${sm.badge}`}
                            >
                              <StatusIcon className="h-3.5 w-3.5" />
                              {sm.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            <div className="font-medium capitalize text-slate-800">{rec.environment}</div>
                            <div>
                              {rec.billingSource === 'tenant_byok'
                                ? 'Own key (BYOK)'
                                : formatMoney(rec.chargeAmount, country)}
                            </div>
                          </td>
                          <td
                            className="px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void copyText(url, 'Embedded KYC link')}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Copy className="inline h-3.5 w-3.5" /> Link
                              </button>
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                                title="Open embedded KYC page"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-lg bg-emerald-50 px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                                  title="Send on WhatsApp"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EMBED STUDIO */}
      {subTab === 'embed' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Embedded KYC Widget Snippet</h2>
              <p className="mt-1 text-xs text-slate-500">
                Drop this responsive iframe into your WordPress portal, onboarding form, or client dashboard. Camera permission is enabled for biometric liveness and ID OCR.
              </p>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-emerald-300">
              {iframeSnippet}
            </pre>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copyText(iframeSnippet, 'Iframe embed snippet')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy iframe snippet
              </button>
              <button
                type="button"
                onClick={() => void copyText(sampleEmbedUrl, 'Verification URL')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy direct link
              </button>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Branding &amp; Redirect Settings</h3>
              <div>
                <label className="block text-xs font-medium text-slate-700">Portal heading</label>
                <input
                  type="text"
                  value={brandingTitleDraft}
                  onChange={(e) => setBrandingTitleDraft(e.target.value)}
                  placeholder={`${settings.businessName} Identity Verification`}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Return URL (after completion)</label>
                <input
                  type="url"
                  value={returnUrlDraft}
                  onChange={(e) => setReturnUrlDraft(e.target.value)}
                  placeholder="https://yourdomain.co.za/onboarding-complete"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">POPIA / DPPA consent notice</label>
                <textarea
                  rows={3}
                  value={consentNoteDraft}
                  onChange={(e) => setConsentNoteDraft(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSaveConfig()}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {savingConfig ? 'Saving...' : 'Save embed branding'}
              </button>
            </div>
          </div>

          {/* Live Preview */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Live customer embed preview
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                VerifyNow powered
              </span>
            </div>
            <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {brandingTitleDraft.trim() || `${settings.businessName} Verification`}
                  </div>
                  <div className="text-xs text-slate-500">Encrypted identity check · Ref VN-PREVIEW</div>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                {consentNoteDraft || 'I consent to my identity being verified electronically.'}
              </div>
              <div className="mt-4 space-y-2.5">
                <div className="h-9 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-400">
                  13-digit SA ID / Passport number
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked readOnly className="h-4 w-4 accent-emerald-600" />
                  I accept the electronic verification consent notice
                </label>
                <div className="rounded-xl bg-emerald-600 py-2.5 text-center text-xs font-medium text-white">
                  Verify identity securely
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PROVIDER & PRICING */}
      {subTab === 'provider' && config && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">VerifyNow Connection Mode</h2>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={enabledDraft}
                    onChange={(e) => setEnabledDraft(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Enabled for workspace
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setModeDraft('platform')}
                  className={`rounded-xl border p-4 text-left transition ${
                    modeDraft === 'platform'
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">Platform KYC-as-a-Service</div>
                  <p className="mt-1 text-xs text-slate-600">
                    Use OmniGrow’s managed VerifyNow gateway with zero setup. Pay only per completed check.
                  </p>
                </button>
                <button
                  type="button"
                  disabled={!config.allowTenantByok}
                  onClick={() => setModeDraft('byok')}
                  className={`rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    modeDraft === 'byok'
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">Bring Your Own Key (BYOK)</div>
                  <p className="mt-1 text-xs text-slate-600">
                    {config.allowTenantByok
                      ? 'Connect your own VerifyNow API key and webhook secret directly.'
                      : 'Disabled by the platform administrator.'}
                  </p>
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={sandboxDraft}
                  onChange={(e) => setSandboxDraft(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Sandbox mode (non-billable test checks)
              </label>

              {modeDraft === 'byok' && (
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      VerifyNow API Key (`x-api-key`)
                    </label>
                    <input
                      type="password"
                      value={byokApiKeyDraft}
                      onChange={(e) => setByokApiKeyDraft(e.target.value)}
                      placeholder={config.hasByokApiKey ? `Saved: ${config.byokApiKeyPreview}` : 'vn_live_...'}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Webhook Secret (`x-verifynow-signature`)
                    </label>
                    <input
                      type="password"
                      value={byokWebhookSecretDraft}
                      onChange={(e) => setByokWebhookSecretDraft(e.target.value)}
                      placeholder={
                        config.hasByokWebhookSecret ? `Saved: ${config.byokWebhookSecretPreview}` : 'whsec_...'
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-medium text-slate-700">Required checks for onboarding</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {KYC_CHECK_CATALOG.map((c) => {
                    const checked = requiredChecksDraft.includes(c.type);
                    return (
                      <button
                        key={c.type}
                        type="button"
                        onClick={() => toggleRequiredCheck(c.type)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          checked
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {c.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-medium text-slate-700">Signed Webhook URL</div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-800">
                    {webhookFullUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText(webhookFullUrl, 'Webhook URL')}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Copy
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Verifies HMAC-SHA256 `x-verifynow-signature` (`v1=`) with `x-verifynow-timestamp` replay protection and `x-verifynow-event-id` deduplication.
                </p>
              </div>

              {config.lastTestMessage && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    config.lastTestOk
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {config.lastTestMessage}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig()}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingConfig ? 'Saving...' : 'Save provider settings'}
                </button>
                <button
                  type="button"
                  disabled={testingConfig}
                  onClick={() => void handleTestConfig()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${testingConfig ? 'animate-spin' : ''}`} />
                  Test connection
                </button>
              </div>
            </div>
          </div>

          {/* Pricing card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Per-Check Pricing ({currency})</h3>
            <p className="mt-1 text-xs text-slate-500">
              {modeDraft === 'byok'
                ? 'Zero platform fee when using your own VerifyNow API key.'
                : 'Managed VerifyNow rate set by your platform administrator.'}
            </p>
            <div className="mt-4 divide-y divide-slate-100">
              {KYC_CHECK_CATALOG.map((c) => (
                <div key={c.type} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-medium text-slate-800">{c.shortLabel}</div>
                    <div className="text-[11px] text-slate-500">{c.supportsHostedCapture ? 'Embed / hosted' : 'Instant API'}</div>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {modeDraft === 'byok' ? 'BYOK' : formatMoney(priceForCheck(c.type), country)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create KYC Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">New VerifyNow KYC Check</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Verification check</label>
                <select
                  value={checkType}
                  onChange={(e) => setCheckType(e.target.value as KycCheckType)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {KYC_CHECK_CATALOG.map((c) => (
                    <option key={c.type} value={c.type}>
                      {c.label} ({config?.mode === 'byok' ? 'BYOK' : formatMoney(priceForCheck(c.type), country)})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">{CHECK_MAP[checkType]?.description}</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {checkType === 'cipc_company' ? 'Company name *' : 'Full name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    placeholder={checkType === 'cipc_company' ? 'Acme (Pty) Ltd' : 'Thabo Mokoena'}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Record type</label>
                  <select
                    value={linkedEntityType}
                    onChange={(e) => setLinkedEntityType(e.target.value as typeof linkedEntityType)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="guardian">Guardian / Parent</option>
                    <option value="client">Client / Guest</option>
                    <option value="staff">Staff / Stylist</option>
                    <option value="supplier">Supplier / Vendor</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">WhatsApp / Phone</label>
                  <input
                    type="tel"
                    value={subjectPhone}
                    onChange={(e) => setSubjectPhone(e.target.value)}
                    placeholder="+27 82 555 0100"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email (optional)</label>
                  <input
                    type="email"
                    value={subjectEmail}
                    onChange={(e) => setSubjectEmail(e.target.value)}
                    placeholder="name@example.co.za"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {(checkType === 'home_affairs_id' || checkType === 'liveness_session' || checkType === 'face_match') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    SA ID number (optional — stored masked)
                  </label>
                  <input
                    type="text"
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder="13-digit SA ID (can also be entered by user in embed)"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {checkType === 'liveness_session' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">Liveness mode</label>
                  <select
                    value={livenessMode}
                    onChange={(e) => setLivenessMode(e.target.value as 'passive' | 'hybrid' | 'active')}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="hybrid">Hybrid (recommended)</option>
                    <option value="passive">Passive (single selfie)</option>
                    <option value="active">Active (head movement challenge)</option>
                  </select>
                </div>
              )}

              {checkType === 'cipc_company' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">CIPC registration number</label>
                  <input
                    type="text"
                    value={companyRegNumber}
                    onChange={(e) => setCompanyRegNumber(e.target.value)}
                    placeholder="2020/123456/07"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {checkType === 'bank_avs' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Branch / Bank code</label>
                    <input
                      type="text"
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                      placeholder="250655"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Account number (masked)</label>
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="62000123456"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create verification session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-slate-500">{selectedRecord.referenceId}</div>
                <h2 className="mt-0.5 text-lg font-semibold text-slate-900">{selectedRecord.subjectName}</h2>
                <div className="mt-1 text-xs text-slate-600">
                  {CHECK_MAP[selectedRecord.checkType]?.label || selectedRecord.checkType}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    STATUS_META[selectedRecord.status].badge
                  }`}
                >
                  {STATUS_META[selectedRecord.status].label}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                  {selectedRecord.environment}
                </span>
                {typeof selectedRecord.confidenceScore === 'number' && (
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    Score {selectedRecord.confidenceScore}%
                  </span>
                )}
              </div>

              {selectedRecord.resultSummary && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {selectedRecord.resultSummary}
                </div>
              )}

              {/* Embedded Link Box */}
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="text-xs font-semibold text-emerald-900">Embedded Verification Link</div>
                <div className="break-all rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
                  {buildEmbedUrl(selectedRecord.embedToken)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(buildEmbedUrl(selectedRecord.embedToken), 'Embedded KYC link')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Copy link
                  </button>
                  <a
                    href={buildEmbedUrl(selectedRecord.embedToken)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    Open embed
                  </a>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Lifecycle actions</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => void handlePoll(selectedRecord.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Refresh status
                  </button>
                  {selectedRecord.environment === 'sandbox' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() => void handleSimulate(selectedRecord.id, 'verified')}
                        className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        Simulate Pass
                      </button>
                      <button
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() => void handleSimulate(selectedRecord.id, 'review_required')}
                        className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                      >
                        Simulate Review
                      </button>
                      <button
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() => void handleSimulate(selectedRecord.id, 'failed')}
                        className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
                      >
                        Simulate Fail
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Manual Compliance Review */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="text-xs font-semibold text-slate-700">Manual compliance decision</div>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional officer note (e.g. sighted original green ID book)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => void handleReview(selectedRecord.id, 'verified')}
                    className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Approve &amp; Verify
                  </button>
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => void handleReview(selectedRecord.id, 'failed')}
                    className="flex-1 rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-medium text-rose-800 hover:bg-rose-100"
                  >
                    Reject
                  </button>
                </div>
              </div>

              {/* Audit Timeline */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="text-xs font-semibold text-slate-700">Audit timeline</div>
                <div className="space-y-2">
                  {selectedRecord.events.slice().reverse().map((ev) => (
                    <div key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                      <div className="font-medium text-slate-800">{ev.summary}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {new Date(ev.timestamp).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
