import { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  SystemApiInput,
  SystemApiProviderKey,
  SystemApiPublic,
} from '../types/saas';
import { saasApi } from '../utils/saasApi';

interface SuperAdminSystemApisSectionProps {
  apis: SystemApiPublic[];
  onChange: (next: SystemApiPublic[]) => void;
  onNotify: (msg: string) => void;
}

const API_PRESETS: Record<
  SystemApiProviderKey,
  {
    label: string;
    category: SystemApiPublic['category'];
    baseUrl: string;
    modelOrSender: string;
    notes: string;
  }
> = {
  gemini: {
    label: 'Gemini AI',
    category: 'ai',
    baseUrl: 'https://generativelanguage.googleapis.com',
    modelOrSender: 'gemini-helium',
    notes: 'Workspace actions, record briefs, and operational analysis.',
  },
  ocr: {
    label: 'Document OCR Scanner',
    category: 'ai',
    baseUrl: 'https://generativelanguage.googleapis.com',
    modelOrSender: 'gemini-helium',
    notes: 'Extracts supplier bills, receipts, report cards, and consent slips.',
  },
  whatsapp: {
    label: 'WhatsApp Business Cloud',
    category: 'messaging',
    baseUrl: 'https://graph.facebook.com/v20.0',
    modelOrSender: '',
    notes: 'Fee reminders, booking confirmations & intake follow-ups.',
  },
  sms: {
    label: 'SMS Gateway',
    category: 'messaging',
    baseUrl: 'https://api.africastalking.com/version1',
    modelOrSender: 'OMNIGROW',
    notes: 'Fallback SMS alerts for guardians & salon clients.',
  },
  email: {
    label: 'Transactional Email',
    category: 'messaging',
    baseUrl: 'https://api.resend.com',
    modelOrSender: 'noreply@omnigrow365.com',
    notes: 'Invoices, statements, e-sign invitations, and password resets.',
  },
  docuseal: {
    label: 'DocuSeal E-Signatures',
    category: 'documents',
    baseUrl: 'https://api.docuseal.com',
    modelOrSender: '',
    notes: 'Enrolment contracts, POPIA/DPPA consents, and waivers.',
  },
  storage: {
    label: 'S3 / R2 Object Storage',
    category: 'storage',
    baseUrl: '',
    modelOrSender: 'omnigrow-dam',
    notes: 'Cloud DAM vault backing tenant document archives.',
  },
  moodle: {
    label: 'Moodle LMS Bridge',
    category: 'lms',
    baseUrl: '',
    modelOrSender: 'rest',
    notes: 'Syncs enrolled learners and courses for school tenants.',
  },
  n8n: {
    label: 'n8n Automation Engine',
    category: 'automation',
    baseUrl: '',
    modelOrSender: '',
    notes: 'Cross-app workflow triggers and webhook orchestrations.',
  },
  custom: {
    label: 'Custom System API',
    category: 'custom',
    baseUrl: '',
    modelOrSender: '',
    notes: 'Connect any external REST service or webhook endpoint.',
  },
};

const PROVIDER_ORDER: SystemApiProviderKey[] = [
  'gemini',
  'ocr',
  'whatsapp',
  'sms',
  'email',
  'docuseal',
  'storage',
  'moodle',
  'n8n',
  'custom',
];

const CATEGORY_LABELS: Record<SystemApiPublic['category'], string> = {
  ai: 'AI & OCR',
  messaging: 'Messaging',
  documents: 'Documents',
  storage: 'Storage',
  lms: 'LMS',
  automation: 'Automation',
  custom: 'Custom',
};

interface ApiFormState {
  id: string | null;
  name: string;
  provider: SystemApiProviderKey;
  category: SystemApiPublic['category'];
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  accountId: string;
  modelOrSender: string;
  notes: string;
  apiKey: string;
  apiSecret: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasApiSecret: boolean;
  apiSecretPreview: string;
  envFallbackKey?: string;
  envFallbackActive?: boolean;
}

function emptyForm(provider: SystemApiProviderKey = 'custom'): ApiFormState {
  const p = API_PRESETS[provider];
  return {
    id: null,
    name: p.label,
    provider,
    category: p.category,
    enabled: true,
    sandbox: false,
    baseUrl: p.baseUrl,
    accountId: '',
    modelOrSender: p.modelOrSender,
    notes: p.notes,
    apiKey: '',
    apiSecret: '',
    hasApiKey: false,
    apiKeyPreview: '',
    hasApiSecret: false,
    apiSecretPreview: '',
  };
}

function formatTs(iso?: string): string {
  if (!iso) return '';
  return iso.slice(0, 16).replace('T', ' ');
}

export function SuperAdminSystemApisSection({
  apis,
  onChange,
  onNotify,
}: SuperAdminSystemApisSectionProps) {
  const [form, setForm] = useState<ApiFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<'all' | SystemApiPublic['category']>('all');

  const openEdit = (a: SystemApiPublic) => {
    setForm({
      id: a.id,
      name: a.name,
      provider: a.provider,
      category: a.category,
      enabled: a.enabled,
      sandbox: a.sandbox,
      baseUrl: a.baseUrl,
      accountId: a.accountId,
      modelOrSender: a.modelOrSender,
      notes: a.notes ?? '',
      apiKey: '',
      apiSecret: '',
      hasApiKey: a.hasApiKey,
      apiKeyPreview: a.apiKeyPreview,
      hasApiSecret: a.hasApiSecret,
      apiSecretPreview: a.apiSecretPreview,
      envFallbackKey: a.envFallbackKey,
      envFallbackActive: a.envFallbackActive,
    });
  };

  const applyPreset = (provider: SystemApiProviderKey) => {
    const p = API_PRESETS[provider];
    setForm((prev) =>
      prev
        ? {
            ...prev,
            provider,
            name: prev.id ? prev.name : p.label,
            category: p.category,
            baseUrl: p.baseUrl,
            modelOrSender: p.modelOrSender,
            notes: p.notes,
          }
        : null
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payload: SystemApiInput = {
        name: form.name.trim(),
        provider: form.provider,
        category: form.category,
        enabled: form.enabled,
        sandbox: form.sandbox,
        baseUrl: form.baseUrl.trim(),
        accountId: form.accountId.trim(),
        modelOrSender: form.modelOrSender.trim(),
        notes: form.notes.trim(),
      };
      if (form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
      if (form.apiSecret.trim()) payload.apiSecret = form.apiSecret.trim();

      if (form.id) {
        const res = await saasApi.updateSystemApi(form.id, payload);
        onChange(apis.map((item) => (item.id === res.api.id ? res.api : item)));
        onNotify(`Updated ${res.api.name}.`);
      } else {
        const res = await saasApi.createSystemApi(payload);
        onChange([...apis, res.api]);
        onNotify(`Added ${res.api.name}.`);
      }
      setForm(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save API config.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (a: SystemApiPublic) => {
    try {
      const res = await saasApi.updateSystemApi(a.id, { enabled: !a.enabled });
      onChange(apis.map((item) => (item.id === res.api.id ? res.api : item)));
      onNotify(`${res.api.name} ${res.api.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleTest = async (a: SystemApiPublic) => {
    setTestingId(a.id);
    try {
      const res = await saasApi.testSystemApi(a.id);
      onChange(apis.map((item) => (item.id === res.api.id ? res.api : item)));
      onNotify(res.ok ? `${a.name}: ${res.message}` : `${a.name} test failed: ${res.message}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'API connection test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (a: SystemApiPublic) => {
    try {
      await saasApi.deleteSystemApi(a.id);
      onChange(apis.filter((item) => item.id !== a.id));
      setConfirmDeleteId(null);
      onNotify(`Removed ${a.name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove API.');
    }
  };

  const visibleApis = catFilter === 'all' ? apis : apis.filter((a) => a.category === catFilter);
  const configuredCount = apis.filter((a) => a.hasApiKey || a.envFallbackActive).length;

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'ai', 'messaging', 'documents', 'storage', 'lms', 'automation', 'custom'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 text-xs rounded-lg border cursor-pointer transition-colors ${
                  catFilter === cat
                    ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                    : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {cat === 'all' ? `All (${apis.length})` : CATEGORY_LABELS[cat]}
              </button>
            )
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-[#64748B] font-mono-num">
            {configuredCount}/{apis.length} ready
          </span>
          <button
            type="button"
            onClick={() => setForm(emptyForm('custom'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add API
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      {form && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#0F5C4D]/40 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0F5C4D]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {form.id ? `Configure ${form.name}` : 'Add system API'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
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
                onChange={(e) => applyPreset(e.target.value as SystemApiProviderKey)}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white disabled:bg-[#F7F8FA]"
              >
                {PROVIDER_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {API_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as SystemApiPublic['category'] })
                }
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#475569] mb-1">API base URL</label>
              <input
                type="url"
                value={form.baseUrl}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                placeholder="https://api.example.com"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Model / Sender / Bucket
              </label>
              <input
                type="text"
                value={form.modelOrSender}
                onChange={(e) => setForm({ ...form, modelOrSender: e.target.value })}
                placeholder="e.g. gemini-helium or OMNIGROW"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Account / Workspace ID
              </label>
              <input
                type="text"
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                placeholder="Optional account or phone ID"
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                API key{' '}
                {form.hasApiKey && (
                  <span className="text-[#0F5C4D] font-mono-num">({form.apiKeyPreview})</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                placeholder={
                  form.hasApiKey
                    ? 'Leave blank to keep saved'
                    : form.envFallbackActive
                      ? `Using ${form.envFallbackKey} fallback`
                      : 'Write-only API key'
                }
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                API secret / Token{' '}
                {form.hasApiSecret && (
                  <span className="text-[#0F5C4D] font-mono-num">({form.apiSecretPreview})</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={form.apiSecret}
                onChange={(e) => setForm({ ...form, apiSecret: e.target.value })}
                placeholder={form.hasApiSecret ? 'Leave blank to keep saved' : 'Optional secret'}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
          </div>

          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Notes about usage or webhook setup"
            className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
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
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                Save API config
              </button>
            </div>
          </div>
        </form>
      )}

      {/* List */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#F1F5F9]">
        {visibleApis.map((a) => (
          <div
            key={a.id}
            className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#0F172A]">{a.name}</span>
                <span className="text-[11px] font-medium text-[#475569] bg-[#F1F5F9] px-2 py-0.5 rounded">
                  {CATEGORY_LABELS[a.category]}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    a.enabled ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                  }`}
                >
                  {a.enabled ? 'Enabled' : 'Disabled'}
                </span>
                {a.modelOrSender && (
                  <span className="text-[11px] text-[#64748B] font-mono-num">
                    · {a.modelOrSender}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] flex flex-wrap items-center gap-2">
                <span className="font-mono-num truncate max-w-md">{a.baseUrl || 'No base URL set'}</span>
                {a.hasApiKey ? (
                  <span className="inline-flex items-center gap-1 text-[#0F5C4D] font-mono-num">
                    <KeyRound className="w-3 h-3" />
                    {a.apiKeyPreview}
                  </span>
                ) : a.envFallbackActive ? (
                  <span className="inline-flex items-center gap-1 text-[#0F5C4D] font-mono-num">
                    <KeyRound className="w-3 h-3" />
                    env: {a.envFallbackKey}
                  </span>
                ) : (
                  <span className="text-[#B45309]">Key missing</span>
                )}
              </p>
              {a.notes && <p className="text-xs text-[#64748B]">{a.notes}</p>}
              {a.lastTestedAt && (
                <p
                  className={`text-[11px] flex items-center gap-1 ${
                    a.lastTestOk ? 'text-[#0F5C4D]' : 'text-rose-700'
                  }`}
                >
                  {a.lastTestOk ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {formatTs(a.lastTestedAt)}: {a.lastTestMessage}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggle(a)}
                className="px-2.5 py-1.5 text-xs font-medium border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] cursor-pointer text-[#334155]"
              >
                {a.enabled ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                disabled={testingId === a.id}
                onClick={() => void handleTest(a)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${testingId === a.id ? 'animate-spin' : ''}`} />
                Test
              </button>
              <button
                type="button"
                onClick={() => openEdit(a)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Configure
              </button>
              {confirmDeleteId === a.id ? (
                <button
                  type="button"
                  onClick={() => void handleDelete(a)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg cursor-pointer"
                >
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(a.id)}
                  className="p-1.5 text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                  title="Remove API"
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
