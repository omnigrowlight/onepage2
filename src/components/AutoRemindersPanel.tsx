import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { remindersApi } from '../utils/remindersApi';
import type {
  AutoReminderConfig,
  OverdueReminderItem,
  ReminderChannel,
  ReminderDeliveryLog,
  ReminderRunSummary,
} from '../types/reminders';

interface AutoRemindersPanelProps {
  onNotify: (msg: string) => void;
}

type ReminderSubTab = 'queue' | 'rules' | 'logs';

function fmtAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-ZA', {
      style: 'currency',
      currency: currency || 'ZAR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || 'ZAR'} ${Number(amount || 0).toFixed(2)}`;
  }
}

function fmtTs(iso?: string): string {
  if (!iso) return '—';
  return iso.slice(0, 16).replace('T', ' ');
}

function kindLabel(kind: OverdueReminderItem['kind']): string {
  switch (kind) {
    case 'subscription':
      return 'Subscription';
    case 'school_fee':
      return 'Fee invoice';
    case 'tenant_subscription':
      return 'SaaS plan';
    default:
      return 'Invoice';
  }
}

function statusPillClass(status: ReminderDeliveryLog['status']): string {
  switch (status) {
    case 'sent':
      return 'bg-[#EAF3F1] text-[#0F5C4D]';
    case 'simulated_sent':
      return 'bg-sky-50 text-sky-800';
    case 'failed':
      return 'bg-rose-50 text-rose-800';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

export function AutoRemindersPanel({ onNotify }: AutoRemindersPanelProps) {
  const [subTab, setSubTab] = useState<ReminderSubTab>('queue');
  const [config, setConfig] = useState<AutoReminderConfig | null>(null);
  const [items, setItems] = useState<OverdueReminderItem[]>([]);
  const [logs, setLogs] = useState<ReminderDeliveryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [previewSummary, setPreviewSummary] = useState<ReminderRunSummary | null>(null);

  // Editable rules state
  const [scheduleInput, setScheduleInput] = useState('1, 7, 14, 30');
  const [logChannelFilter, setLogChannelFilter] = useState<'all' | ReminderChannel>('all');
  const [logStatusFilter, setLogStatusFilter] = useState<string>('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, overRes, logRes] = await Promise.all([
        remindersApi.getConfig(),
        remindersApi.listOverdue(),
        remindersApi.listLogs({
          channel: logChannelFilter,
          status: logStatusFilter,
        }),
      ]);
      setConfig(cfgRes.config);
      setScheduleInput((cfgRes.config.scheduleDays ?? [1, 7, 14, 30]).join(', '));
      setItems(overRes.items ?? []);
      setLogs(logRes.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load automated reminder settings.');
    } finally {
      setLoading(false);
    }
  }, [logChannelFilter, logStatusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveRules = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const parsedDays = scheduleInput
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365);
      const uniqueDays = Array.from(new Set(parsedDays)).sort((a, b) => a - b);
      const res = await remindersApi.updateConfig({
        enabled: config.enabled,
        channels: config.channels,
        scheduleDays: uniqueDays.length > 0 ? uniqueDays : [1, 7, 14, 30],
        preDueDays: Number(config.preDueDays) || 0,
        includeInvoices: config.includeInvoices,
        includeSubscriptions: config.includeSubscriptions,
        cooldownHours: Math.max(1, Number(config.cooldownHours) || 24),
        sendHourUtc: Math.min(23, Math.max(0, Number(config.sendHourUtc) || 7)),
        emailFromName: config.emailFromName,
        smsSenderId: config.smsSenderId,
        emailSubjectTemplate: config.emailSubjectTemplate,
        emailBodyTemplate: config.emailBodyTemplate,
        smsBodyTemplate: config.smsBodyTemplate,
        paymentLinkBase: config.paymentLinkBase,
      });
      setConfig(res.config);
      setScheduleInput(res.config.scheduleDays.join(', '));
      onNotify('Saved automated SMS & email reminder rules.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save reminder rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSweep = async (dryRun: boolean) => {
    setRunning(true);
    try {
      const summary = await remindersApi.runSweep({ dryRun });
      if (dryRun) {
        setPreviewSummary(summary);
        onNotify(
          `Dry-run complete: checked ${summary.checkedCount} item(s), ${
            summary.preview?.length ?? 0
          } message(s) queued.`
        );
      } else {
        setPreviewSummary(null);
        onNotify(
          `Sweep complete: ${summary.sentCount} live sent, ${summary.simulatedCount} sandbox simulated, ${summary.skippedCount} skipped, ${summary.failedCount} failed.`
        );
        await loadAll();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reminder sweep failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSendOne = async (item: OverdueReminderItem, channel: ReminderChannel) => {
    const key = `${item.id}:${channel}`;
    setSendingKey(key);
    try {
      const res = await remindersApi.sendOne({ entityId: item.id, channel });
      const modeTag = res.log.mode === 'live' ? 'sent live' : 'simulated in sandbox';
      onNotify(`${channel.toUpperCase()} reminder for ${item.reference} ${modeTag}.`);
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Could not send ${channel} reminder.`);
    } finally {
      setSendingKey(null);
    }
  };

  const appendToken = (
    field: 'emailSubjectTemplate' | 'emailBodyTemplate' | 'smsBodyTemplate',
    token: string
  ) => {
    if (!config) return;
    setConfig({
      ...config,
      [field]: `${config[field]}${config[field].endsWith(' ') || !config[field] ? '' : ' '}${token}`,
    });
  };

  const eligibleEmailCount = items.filter((i) => i.eligibleEmail).length;
  const eligibleSmsCount = items.filter((i) => i.eligibleSms).length;
  const sentOrSimCount = logs.filter((l) => l.status === 'sent' || l.status === 'simulated_sent').length;

  return (
    <div className="space-y-5">
      {/* Header & Provider Readiness */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="w-4 h-4 text-[#0F5C4D]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Automated SMS &amp; email payment reminders
            </h2>
            {config && (
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  config.enabled ? 'bg-[#EAF3F1] text-[#0F5C4D]' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {config.enabled ? 'Auto-scheduler ON' : 'Auto-scheduler PAUSED'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748B]">
            Scans overdue invoices, recurring subscriptions, and fee plans on your escalation ladder.
            Respects cooldowns, masks recipients in logs, and uses server-side provider keys only.
          </p>
          {config && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] pt-0.5">
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  config.emailLiveReady ? 'text-[#0F5C4D]' : 'text-amber-700'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email ({config.emailProviderName}): {config.emailLiveReady ? 'Live ready' : 'Sandbox mode'}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  config.smsLiveReady ? 'text-[#0F5C4D]' : 'text-amber-700'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                SMS ({config.smsProviderName}): {config.smsLiveReady ? 'Live ready' : 'Sandbox mode'}
              </span>
              {config.lastRunAt && (
                <span className="text-[#64748B] font-mono-num">
                  Last run: {fmtTs(config.lastRunAt)} UTC
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={running || loading}
            onClick={() => void handleRunSweep(true)}
            className="px-3 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview (dry run)
          </button>
          <button
            type="button"
            disabled={running || loading}
            onClick={() => void handleRunSweep(false)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running…' : 'Run auto-trigger now'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Dry-run Preview Drawer/Card */}
      {previewSummary && (
        <div className="bg-white border border-[#0F5C4D]/35 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[#EAF3F1]/60 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#0F5C4D] flex items-center gap-2">
              <Eye className="w-4 h-4" />
              Dry-run preview: {previewSummary.checkedCount} overdue item(s) checked ·{' '}
              {previewSummary.preview?.length ?? 0} reminder(s) eligible
            </div>
            <button
              type="button"
              onClick={() => setPreviewSummary(null)}
              className="p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              aria-label="Close dry-run preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-[#F1F5F9]">
            {(previewSummary.preview ?? []).length === 0 ? (
              <p className="px-4 py-4 text-xs text-[#64748B]">
                No eligible reminders would be sent right now (all caught up or inside cooldown window).
              </p>
            ) : (
              (previewSummary.preview ?? []).map((p, idx) => (
                <div key={`${p.entityId}-${p.channel}-${idx}`} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono-num font-semibold text-[#0F172A] mr-2">{p.reference}</span>
                    <span className="text-[#334155] mr-2">{p.customerName}</span>
                    <span className="text-[#64748B] font-mono-num">→ {p.recipientMasked}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase font-semibold">
                      {p.channel}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-mono-num">
                      {p.milestone}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 border-b border-[#E4E7EC]">
        {(
          [
            { id: 'queue', label: `Overdue queue (${items.length})` },
            { id: 'rules', label: 'Schedule & templates' },
            { id: 'logs', label: `Delivery logs (${logs.length})` },
          ] as Array<{ id: ReminderSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              subTab === t.id
                ? 'border-[#0F5C4D] text-[#0F5C4D]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Overdue Queue */}
      {subTab === 'queue' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Overdue &amp; due soon</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {items.length}
              </p>
              <p className="text-[11px] text-[#64748B]">Invoices &amp; subscriptions</p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Eligible for email</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                {eligibleEmailCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Valid email on record</p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Eligible for SMS</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                {eligibleSmsCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Mobile number on record</p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Delivered / simulated</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {sentOrSimCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Recorded in audit log</p>
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            {items.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-[#0F5C4D] mx-auto" />
                <p className="text-sm font-semibold text-[#0F172A]">All caught up</p>
                <p className="text-xs text-[#64748B]">
                  No overdue invoices, recurring subscriptions, or upcoming fee reminders match your rules right now.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-4 py-2.5 font-medium">Reference</th>
                      <th className="px-4 py-2.5 font-medium">Customer</th>
                      <th className="px-4 py-2.5 font-medium">Due / Stage</th>
                      <th className="px-4 py-2.5 font-medium text-right">Amount due</th>
                      <th className="px-4 py-2.5 font-medium">Last reminded</th>
                      <th className="px-4 py-2.5 font-medium text-right">Send now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F7F8FA]/60">
                        <td className="px-4 py-3">
                          <div className="font-mono-num font-semibold text-[#0F172A]">
                            {item.reference}
                          </div>
                          <span className="inline-block mt-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {kindLabel(item.kind)}
                            {item.billingCycle ? ` · ${item.billingCycle}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#0F172A]">{item.customerName}</div>
                          <div className="text-[11px] text-[#64748B] font-mono-num">
                            {item.customerEmail ? 'Email ready' : 'No email'} ·{' '}
                            {item.customerPhone ? 'SMS ready' : 'No phone'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono-num text-[#0F172A]">{item.dueDate}</div>
                          <span
                            className={`inline-flex items-center gap-1 mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              item.daysOverdue > 0
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {item.daysOverdue > 0
                              ? `${item.daysOverdue}d overdue (${item.milestone})`
                              : `Due soon (${item.milestone})`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#0F172A]">
                          {fmtAmount(item.amountDue, item.currency)}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[#64748B]">
                          {item.lastRemindedAt ? (
                            <>
                              <div className="font-mono-num">{fmtTs(item.lastRemindedAt)}</div>
                              <div>{item.lastMilestone}</div>
                            </>
                          ) : (
                            'Never'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!item.eligibleEmail || sendingKey === `${item.id}:email`}
                              onClick={() => void handleSendOne(item, 'email')}
                              className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] disabled:opacity-40 rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Mail className="w-3 h-3" />
                              Email
                            </button>
                            <button
                              type="button"
                              disabled={!item.eligibleSms || sendingKey === `${item.id}:sms`}
                              onClick={() => void handleSendOne(item, 'sms')}
                              className="px-2.5 py-1.5 text-[11px] font-medium bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] disabled:opacity-40 rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              SMS
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Rules & Templates */}
      {subTab === 'rules' && config && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="flex items-start gap-2.5 p-3 border border-[#E4E7EC] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                <strong className="text-[#0F172A] block">Enable daily auto-trigger</strong>
                <span className="text-[#64748B]">Runs automatically once per day</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 p-3 border border-[#E4E7EC] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={config.channels.email}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    channels: { ...config.channels, email: e.target.checked },
                  })
                }
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                <strong className="text-[#0F172A] block">Email reminders</strong>
                <span className="text-[#64748B]">{config.emailProviderName}</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 p-3 border border-[#E4E7EC] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={config.channels.sms}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    channels: { ...config.channels, sms: e.target.checked },
                  })
                }
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                <strong className="text-[#0F172A] block">SMS reminders</strong>
                <span className="text-[#64748B]">{config.smsProviderName}</span>
              </span>
            </label>
            <div className="p-3 border border-[#E4E7EC] rounded-lg space-y-1.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeInvoices}
                  onChange={(e) => setConfig({ ...config, includeInvoices: e.target.checked })}
                  className="accent-[#0F5C4D]"
                />
                <span>Include invoices &amp; fees</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeSubscriptions}
                  onChange={(e) => setConfig({ ...config, includeSubscriptions: e.target.checked })}
                  className="accent-[#0F5C4D]"
                />
                <span>Include subscriptions</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Escalation days overdue</span>
              <input
                type="text"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                placeholder="1, 7, 14, 30"
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Pre-due reminder (days before)</span>
              <input
                type="number"
                min={0}
                max={30}
                value={config.preDueDays}
                onChange={(e) => setConfig({ ...config, preDueDays: Number(e.target.value) })}
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Cooldown (hours)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={config.cooldownHours}
                onChange={(e) => setConfig({ ...config, cooldownHours: Number(e.target.value) })}
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Daily run hour (UTC 0–23)</span>
              <input
                type="number"
                min={0}
                max={23}
                value={config.sendHourUtc}
                onChange={(e) => setConfig({ ...config, sendHourUtc: Number(e.target.value) })}
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Email sender display name</span>
              <input
                type="text"
                value={config.emailFromName}
                onChange={(e) => setConfig({ ...config, emailFromName: e.target.value })}
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">SMS Sender ID</span>
              <input
                type="text"
                value={config.smsSenderId}
                onChange={(e) => setConfig({ ...config, smsSenderId: e.target.value })}
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Payment link base URL (https://)</span>
              <input
                type="url"
                value={config.paymentLinkBase}
                onChange={(e) => setConfig({ ...config, paymentLinkBase: e.target.value })}
                placeholder="https://pay.yourdomain.co.za"
                className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
            <p className="text-[11px] font-medium text-[#475569]">
              Click to insert merge token into message templates:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                '{{customerName}}',
                '{{reference}}',
                '{{amount}}',
                '{{currency}}',
                '{{dueDate}}',
                '{{daysOverdue}}',
                '{{businessName}}',
                '{{paymentLink}}',
              ].map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => appendToken('smsBodyTemplate', tok)}
                  className="px-2 py-1 text-[11px] font-mono-num bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="font-medium text-[#334155]">Email subject template</span>
                <input
                  type="text"
                  value={config.emailSubjectTemplate}
                  onChange={(e) => setConfig({ ...config, emailSubjectTemplate: e.target.value })}
                  className="w-full h-9 px-3 border border-[#E4E7EC] rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#334155]">Email body template</span>
                <textarea
                  rows={5}
                  value={config.emailBodyTemplate}
                  onChange={(e) => setConfig({ ...config, emailBodyTemplate: e.target.value })}
                  className="w-full p-3 border border-[#E4E7EC] rounded-lg leading-relaxed"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-[#334155]">SMS body template (concise)</span>
              <textarea
                rows={7}
                value={config.smsBodyTemplate}
                onChange={(e) => setConfig({ ...config, smsBodyTemplate: e.target.value })}
                className="w-full p-3 border border-[#E4E7EC] rounded-lg leading-relaxed"
              />
              <span className="text-[11px] text-[#64748B]">
                {config.smsBodyTemplate.length} chars (before merge tags)
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E4E7EC]">
            <p className="text-[11px] text-[#64748B] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Configure live keys server-side via Super Admin System APIs or environment secrets.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveRules()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : 'Save reminder rules'}
            </button>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Delivery Logs */}
      {subTab === 'logs' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F172A]">Audit &amp; delivery history</span>
            <div className="flex items-center gap-2">
              <select
                value={logChannelFilter}
                onChange={(e) => setLogChannelFilter(e.target.value as 'all' | ReminderChannel)}
                className="px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="all">All channels</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
              </select>
              <select
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="all">All statuses</option>
                <option value="sent">Sent (live)</option>
                <option value="simulated_sent">Simulated (sandbox)</option>
                <option value="failed">Failed</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
          </div>

          {logs.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#64748B]">
              No reminder deliveries logged yet. Run a dry-run preview or send a reminder from the queue.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                    <th className="px-4 py-2.5 font-medium">Time (UTC)</th>
                    <th className="px-4 py-2.5 font-medium">Ref / Recipient</th>
                    <th className="px-4 py-2.5 font-medium">Channel / Milestone</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Preview / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono-num text-[11px] text-[#475569] whitespace-nowrap">
                        {fmtTs(log.createdAt)}
                        <div className="text-[10px] text-[#94A3B8]">{log.triggeredBy.replace(/_/g, ' ')}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-mono-num font-semibold text-[#0F172A]">{log.reference}</div>
                        <div className="text-[11px] text-[#64748B] font-mono-num">{log.recipientMasked}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="uppercase font-semibold text-[#0F172A] mr-1.5">
                          {log.channel}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#64748B]">{log.milestone}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${statusPillClass(log.status)}`}>
                          {log.status.replace('_', ' ')} ({log.mode})
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-[#475569] max-w-md">
                        <p className="line-clamp-2">{log.error || log.messagePreview}</p>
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
