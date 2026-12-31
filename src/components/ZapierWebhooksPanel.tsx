import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import { getAuthToken } from '../utils/saasApi';

type ZapierTrigger = 'all_intake' | 'intake.form_submitted' | 'intake.public_enquiry';

interface ZapierWebhookPublic {
  id: string;
  tenantSlug: string;
  name: string;
  targetUrl: string;
  trigger: ZapierTrigger;
  enabled: boolean;
  hasSigningSecret: boolean;
  signingSecretPreview: string;
  lastTriggeredAt?: string;
  lastStatusCode?: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

interface ZapierDeliveryLog {
  id: string;
  webhookId: string;
  webhookName: string;
  eventId: string;
  eventType: 'intake.form_submitted' | 'intake.public_enquiry';
  statusCode?: number;
  ok: boolean;
  error?: string;
  summary: string;
  isTest?: boolean;
  sentAt: string;
}

interface ZapierWebhooksPanelProps {
  tenantSlug: string;
  onNotify: (msg: string) => void;
}

const TRIGGER_LABELS: Record<ZapierTrigger, string> = {
  all_intake: 'All intake submissions',
  'intake.form_submitted': 'Custom public forms',
  'intake.public_enquiry': 'Website enquiry intake',
};

const SAMPLE_PAYLOAD = {
  eventId: 'zevt_8k2p91q',
  eventType: 'intake.form_submitted',
  tenantSlug: 'your-business',
  timestamp: '2026-12-31T10:15:00.000Z',
  test: false,
  data: {
    submissionId: 'sub_abc123',
    formId: 'frm_intake',
    formTitle: 'New Client Intake',
    name: 'Amara Ndlovu',
    phone: '+27821234567',
    email: 'amara@example.com',
    total: 450,
    currency: 'ZAR',
    pipeline: 'Leads',
    approvalRequired: false,
    memberPlan: '',
    ticketCode: '',
    answers: {
      'Preferred date': '2027-01-12',
      Service: 'Full Consultation',
    },
  },
};

export const ZapierWebhooksPanel: React.FC<ZapierWebhooksPanelProps> = ({
  tenantSlug,
  onNotify,
}) => {
  const [authNeeded, setAuthNeeded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [webhooks, setWebhooks] = useState<ZapierWebhookPublic[]>([]);
  const [logs, setLogs] = useState<ZapierDeliveryLog[]>([]);
  const [showSample, setShowSample] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [trigger, setTrigger] = useState<ZapierTrigger>('all_intake');
  const [signingSecret, setSigningSecret] = useState('');
  const [clearSecret, setClearSecret] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState('');

  const resetForm = useCallback(() => {
    setEditingId(null);
    setName('');
    setTargetUrl('');
    setTrigger('all_intake');
    setSigningSecret('');
    setClearSecret(false);
    setEnabled(true);
    setFormError('');
  }, []);

  const loadWebhooks = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setAuthNeeded(true);
      return;
    }
    setAuthNeeded(false);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/saas/zapier/webhooks?tenantSlug=${encodeURIComponent(tenantSlug)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 401) {
        setAuthNeeded(true);
        return;
      }
      if (!res.ok) return;
      const payload = (await res.json()) as {
        webhooks?: ZapierWebhookPublic[];
        logs?: ZapierDeliveryLog[];
      };
      setWebhooks(payload.webhooks ?? []);
      setLogs(payload.logs ?? []);
    } catch {
      // Keep current state when offline in preview mode
    } finally {
      setLoading(false);
    }
  }, [tenantSlug]);

  useEffect(() => {
    void loadWebhooks();
  }, [loadWebhooks]);

  const handleEdit = (hook: ZapierWebhookPublic) => {
    setEditingId(hook.id);
    setName(hook.name);
    setTargetUrl(hook.targetUrl);
    setTrigger(hook.trigger);
    setSigningSecret('');
    setClearSecret(false);
    setEnabled(hook.enabled);
    setFormError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const token = getAuthToken();
    if (!token) {
      onNotify('Sign in to save Zapier webhook URLs securely on the server.');
      return;
    }
    const cleanName = name.trim();
    const cleanUrl = targetUrl.trim();
    if (!cleanName) {
      setFormError('Enter a name for this webhook (for example, "Send leads to HubSpot").');
      return;
    }
    if (!/^https:\/\//i.test(cleanUrl)) {
      setFormError('Webhook URL must start with https:// (for example, your Zapier Catch Hook URL).');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingId);
      const url = isEdit
        ? `/api/saas/zapier/webhooks/${encodeURIComponent(editingId!)}`
        : '/api/saas/zapier/webhooks';
      const bodyPayload: Record<string, unknown> = {
        tenantSlug,
        name: cleanName,
        targetUrl: cleanUrl,
        trigger,
        enabled,
      };
      if (isEdit) {
        if (clearSecret) bodyPayload.clearSigningSecret = true;
        else if (signingSecret.trim()) bodyPayload.signingSecret = signingSecret.trim();
      } else if (signingSecret.trim()) {
        bodyPayload.signingSecret = signingSecret.trim();
      }
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await res.json()) as { error?: string; webhook?: ZapierWebhookPublic };
      if (!res.ok) {
        setFormError(json.error || 'Could not save webhook.');
        return;
      }
      onNotify(isEdit ? 'Zapier webhook updated.' : 'Zapier webhook added.');
      resetForm();
      await loadWebhooks();
    } catch {
      setFormError('Network error while saving webhook.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (hook: ZapierWebhookPublic) => {
    const token = getAuthToken();
    if (!token) return;
    setTogglingId(hook.id);
    try {
      const res = await fetch(`/api/saas/zapier/webhooks/${encodeURIComponent(hook.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: !hook.enabled }),
      });
      if (!res.ok) {
        onNotify('Could not update webhook status.');
        return;
      }
      setWebhooks((prev) =>
        prev.map((w) => (w.id === hook.id ? { ...w, enabled: !w.enabled } : w))
      );
      onNotify(!hook.enabled ? `"${hook.name}" resumed.` : `"${hook.name}" paused.`);
    } finally {
      setTogglingId(null);
    }
  };

  const handleTest = async (hook: ZapierWebhookPublic) => {
    const token = getAuthToken();
    if (!token) return;
    setTestingId(hook.id);
    try {
      const res = await fetch(`/api/saas/zapier/webhooks/${encodeURIComponent(hook.id)}/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        log?: ZapierDeliveryLog;
        webhook?: ZapierWebhookPublic;
      };
      if (!res.ok) {
        onNotify(json.error || 'Could not send test webhook.');
        return;
      }
      if (json.webhook) {
        setWebhooks((prev) => prev.map((w) => (w.id === hook.id ? json.webhook! : w)));
      }
      if (json.log) {
        setLogs((prev) => [json.log!, ...prev].slice(0, 25));
      }
      onNotify(
        json.ok
          ? `Test event delivered to "${hook.name}" (HTTP ${json.log?.statusCode ?? 200}).`
          : `Test failed: ${json.log?.error || 'Endpoint rejected request.'}`
      );
    } catch {
      onNotify('Network error while sending test webhook.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (hook: ZapierWebhookPublic) => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch(`/api/saas/zapier/webhooks/${encodeURIComponent(hook.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        onNotify('Could not delete webhook.');
        return;
      }
      setConfirmDeleteId(null);
      if (editingId === hook.id) resetForm();
      setWebhooks((prev) => prev.filter((w) => w.id !== hook.id));
      onNotify(`Removed "${hook.name}".`);
    } catch {
      onNotify('Network error while deleting webhook.');
    }
  };

  const copySamplePayload = () => {
    const formatted = JSON.stringify({ ...SAMPLE_PAYLOAD, tenantSlug }, null, 2);
    navigator.clipboard?.writeText(formatted).then(
      () => onNotify('Sample JSON payload copied.'),
      () => onNotify('Could not copy automatically — select the text below.')
    );
  };

  const editingHook = editingId ? webhooks.find((w) => w.id === editingId) : undefined;

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#EAF3F1] border border-[#C6DDD7] flex items-center justify-center shrink-0">
            <Webhook className="w-4.5 h-4.5 text-[#0F5C4D]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Zapier webhooks
            </h2>
            <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed mt-0.5">
              Automatically trigger a Zapier Catch Hook (or any custom HTTPS webhook) whenever a customer
              submits an intake form or website enquiry. Sensitive form fields are excluded from outbound payloads.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSample((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] border border-[#C6DDD7] rounded-lg cursor-pointer"
          >
            {showSample ? 'Hide sample payload' : 'View sample payload'}
          </button>
          <button
            type="button"
            onClick={() => void loadWebhooks()}
            disabled={loading || authNeeded}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-white hover:bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {authNeeded && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Preview mode — sign in to your workspace account to create, edit, test, and view Zapier webhook delivery logs stored on the server.
        </div>
      )}

      {showSample && (
        <div className="rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#0F172A]">Sample outbound JSON payload</p>
              <p className="text-[11px] text-[#64748B]">
                Sent via HTTPS POST with <span className="font-mono">X-OmniGrow-Event</span>,{' '}
                <span className="font-mono">X-OmniGrow-Event-Id</span>, and optional{' '}
                <span className="font-mono">X-OmniGrow-Signature</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={copySamplePayload}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer shrink-0"
            >
              <Copy className="w-3 h-3" />
              Copy JSON
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono overflow-x-auto leading-relaxed">
            {JSON.stringify({ ...SAMPLE_PAYLOAD, tenantSlug }, null, 2)}
          </pre>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add / Edit Webhook Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              {editingId ? 'Edit webhook' : 'Add Zapier webhook'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="zapier-name" className="block text-xs font-medium text-[#334155]">
              Webhook name
            </label>
            <input
              id="zapier-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. New leads to Google Sheets"
              maxLength={80}
              disabled={authNeeded}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D] disabled:opacity-60"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="zapier-url" className="block text-xs font-medium text-[#334155]">
              Zapier Catch Hook URL (HTTPS)
            </label>
            <input
              id="zapier-url"
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://hooks.zapier.com/hooks/catch/123456/abcdef/"
              maxLength={500}
              disabled={authNeeded}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D] disabled:opacity-60"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="zapier-trigger" className="block text-xs font-medium text-[#334155]">
              Trigger event
            </label>
            <select
              id="zapier-trigger"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value as ZapierTrigger)}
              disabled={authNeeded}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D] disabled:opacity-60"
            >
              <option value="all_intake">All intake submissions (forms + enquiries)</option>
              <option value="intake.form_submitted">Custom public forms only</option>
              <option value="intake.public_enquiry">Website enquiry intake only</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="zapier-secret" className="flex items-center gap-1.5 text-xs font-medium text-[#334155]">
              <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Signing secret (optional)
            </label>
            <input
              id="zapier-secret"
              type="password"
              value={signingSecret}
              onChange={(e) => {
                setSigningSecret(e.target.value);
                if (e.target.value) setClearSecret(false);
              }}
              placeholder={
                editingHook?.hasSigningSecret
                  ? `Saved (${editingHook.signingSecretPreview}) — leave blank to keep`
                  : 'Used to sign X-OmniGrow-Signature'
              }
              autoComplete="new-password"
              maxLength={200}
              disabled={authNeeded || clearSecret}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D] disabled:opacity-60"
            />
            {editingHook?.hasSigningSecret && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearSecret}
                  onChange={(e) => {
                    setClearSecret(e.target.checked);
                    if (e.target.checked) setSigningSecret('');
                  }}
                />
                Remove saved signing secret
              </label>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              disabled={authNeeded}
              className="rounded border-[#CBD5E1] accent-[#0F5C4D]"
            />
            Active immediately after saving
          </label>

          {formError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || authNeeded}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : editingId ? 'Save webhook changes' : 'Add Zapier webhook'}
          </button>

          <p className="flex items-start gap-1.5 text-[11px] text-[#64748B] leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0 mt-0.5" />
            Only public HTTPS URLs are accepted, redirects are not followed, and signing secrets are kept strictly on the server.
          </p>
        </form>

        {/* Active Webhooks & Recent Delivery Logs */}
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                Configured webhooks ({webhooks.length})
              </h3>
            </div>

            {webhooks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center space-y-1">
                <p className="text-xs font-medium text-[#334155]">No Zapier webhooks yet</p>
                <p className="text-[11px] text-[#64748B]">
                  In Zapier, create a Zap using <span className="font-medium">Webhooks by Zapier → Catch Hook</span>, then paste the URL on the left.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden">
                {webhooks.map((hook) => (
                  <div key={hook.id} className="p-3.5 bg-white space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#0F172A] truncate">
                            {hook.name}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                              hook.enabled
                                ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'bg-slate-100 text-[#64748B]'
                            }`}
                          >
                            {hook.enabled ? 'Active' : 'Paused'}
                          </span>
                          {hook.hasSigningSecret && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#475569]">
                              <KeyRound className="w-3 h-3 text-[#0F5C4D]" />
                              Signed ({hook.signingSecretPreview})
                            </span>
                          )}
                        </div>
                        <p
                          className="text-[11px] font-mono text-[#64748B] truncate mt-0.5"
                          title={hook.targetUrl}
                        >
                          {hook.targetUrl}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-[#475569]">
                          <span>Trigger: {TRIGGER_LABELS[hook.trigger]}</span>
                          {hook.lastTriggeredAt && (
                            <span className="inline-flex items-center gap-1">
                              {hook.lastError ? (
                                <XCircle className="w-3 h-3 text-rose-600" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3 text-[#0F5C4D]" />
                              )}
                              {hook.lastStatusCode ? `HTTP ${hook.lastStatusCode}` : 'Failed'} ·{' '}
                              {new Date(hook.lastTriggeredAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        {hook.lastError && (
                          <p className="text-[11px] text-rose-700 mt-1">{hook.lastError}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTest(hook)}
                          disabled={testingId === hook.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          {testingId === hook.id ? 'Sending...' : 'Send test'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggle(hook)}
                          disabled={togglingId === hook.id}
                          className="px-2.5 py-1.5 text-[11px] font-medium text-[#334155] bg-white hover:bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {hook.enabled ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(hook)}
                          title="Edit webhook"
                          className="p-1.5 text-[#475569] hover:text-[#0F5C4D] hover:bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === hook.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDelete(hook)}
                              className="px-2 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 text-[11px] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(hook.id)}
                            title="Delete webhook"
                            className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 border border-[#E4E7EC] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Recent deliveries ({logs.length})
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3.5 py-3">
                No webhook deliveries recorded yet. Send a test event or submit an intake form to see results here.
              </p>
            ) : (
              <div className="border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] max-h-60 overflow-y-auto">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                        <span className="font-medium text-[#0F172A] truncate">
                          {entry.summary}
                        </span>
                        {entry.isTest && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-[#475569]">
                            Test
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {entry.webhookName} · <span className="font-mono">{entry.eventType}</span>
                        {entry.error ? ` — ${entry.error}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 text-[11px] text-[#64748B]">
                      <div className="font-mono">
                        {entry.statusCode ? `HTTP ${entry.statusCode}` : 'ERR'}
                      </div>
                      <div>{new Date(entry.sentAt).toLocaleTimeString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
