import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Send,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import {
  createDefaultReminderTemplates,
  downloadTextFile,
  getInvoiceBalance,
  getInvoiceDaysOverdue,
  renderReminderTemplate,
  todayIso,
  uid,
} from '../store/storage';
import type {
  FeeReminderLog,
  FeeReminderTemplate,
  IntegrationEvent,
  Invoice,
  OmniGrowData,
  ReminderDeliveryStatus,
} from '../types/omnigrow';

interface FeeRemindersPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

type PanelTab = 'queue' | 'templates' | 'log';

const MERGE_TOKENS = [
  '{{payerName}}',
  '{{learnerName}}',
  '{{invoiceNumber}}',
  '{{amount}}',
  '{{dueDate}}',
  '{{schoolName}}',
  '{{bankDetails}}',
];

const DELIVERY_STATUS_LABELS: Record<ReminderDeliveryStatus, string> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  replied: 'Replied',
  failed: 'Failed',
};

const DELIVERY_STATUS_COLORS: Record<ReminderDeliveryStatus, string> = {
  queued: 'text-[#64748B]',
  sent: 'text-[#0F5C4D]',
  delivered: 'text-[#0F5C4D]',
  read: 'text-[#15803D]',
  replied: 'text-[#15803D]',
  failed: 'text-[#B91C1C]',
};

export function pickTemplateForInvoice(
  inv: Invoice,
  templates: FeeReminderTemplate[]
): FeeReminderTemplate | null {
  const daysOverdue = getInvoiceDaysOverdue(inv);
  const active = templates.filter((t) => t.active);
  if (active.length === 0) return null;

  if (daysOverdue >= 30) {
    return (
      active.find((t) => t.trigger === 'overdue_30d') ??
      active.find((t) => t.trigger === 'overdue_14d') ??
      active.find((t) => t.trigger === 'overdue_1d') ??
      active[0]
    );
  }
  if (daysOverdue >= 14) {
    return (
      active.find((t) => t.trigger === 'overdue_14d') ??
      active.find((t) => t.trigger === 'overdue_1d') ??
      active[0]
    );
  }
  if (daysOverdue >= 1) {
    return active.find((t) => t.trigger === 'overdue_1d') ?? active[0];
  }
  if (daysOverdue >= -3) {
    return active.find((t) => t.trigger === 'upcoming_3d') ?? null;
  }
  return null;
}

export const FeeRemindersPanel: React.FC<FeeRemindersPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const templates = useMemo(
    () =>
      data.reminderTemplates && data.reminderTemplates.length > 0
        ? data.reminderTemplates
        : createDefaultReminderTemplates(settings.country),
    [data.reminderTemplates, settings.country]
  );
  const logs = useMemo(() => data.reminderLogs ?? [], [data.reminderLogs]);

  const [expanded, setExpanded] = useState(true);
  const [tab, setTab] = useState<PanelTab>('queue');

  const bankSummary = settings.payments.bankName
    ? `${settings.payments.bankName}${settings.payments.accountNumber ? ` (${settings.payments.accountNumber})` : ''}`
    : settings.country === 'UG' && settings.payments.mobileMoneyNumber
    ? `Mobile Money ${settings.payments.mobileMoneyNumber}`
    : `${settings.businessName} office`;

  const queueItems = useMemo(() => {
    return data.invoices
      .filter((inv) => inv.status !== 'draft' && getInvoiceBalance(inv) > 0)
      .map((inv) => {
        const balance = getInvoiceBalance(inv);
        const daysOverdue = getInvoiceDaysOverdue(inv);
        const tpl = pickTemplateForInvoice(inv, templates);
        const learner = data.learners.find((l) => l.id === inv.learnerId);
        const latestLog = logs.find((l) => l.invoiceId === inv.id);
        const rendered = tpl
          ? renderReminderTemplate(tpl.body, {
              payerName: inv.payerName,
              learnerName: learner?.fullName ?? 'your learner',
              invoiceNumber: inv.invoiceNumber,
              amount: formatMoney(balance, settings.country),
              dueDate: inv.dueDate,
              schoolName: settings.businessName,
              bankDetails: bankSummary,
            })
          : '';
        return { inv, learner, balance, daysOverdue, tpl, latestLog, rendered };
      })
      .filter((item) => item.tpl !== null)
      .sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [data.invoices, data.learners, templates, logs, settings.country, settings.businessName, bankSummary]);

  const deliveryStats = useMemo(() => {
    return {
      queued: logs.filter((l) => l.status === 'queued').length,
      sent: logs.filter((l) => l.status === 'sent' || l.status === 'delivered').length,
      readOrReplied: logs.filter((l) => l.status === 'read' || l.status === 'replied').length,
      failed: logs.filter((l) => l.status === 'failed').length,
    };
  }, [logs]);

  const logReminder = (
    inv: Invoice,
    tpl: FeeReminderTemplate,
    messagePreview: string,
    status: ReminderDeliveryStatus,
    channel: FeeReminderLog['channel']
  ) => {
    const learner = data.learners.find((l) => l.id === inv.learnerId);
    const now = new Date().toISOString();
    const entry: FeeReminderLog = {
      id: uid('rem'),
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      learnerName: learner?.fullName ?? 'Learner',
      payerName: inv.payerName,
      payerPhone: inv.payerPhone,
      templateId: tpl.id,
      templateName: tpl.name,
      trigger: tpl.trigger,
      messagePreview,
      status,
      channel,
      createdAt: now,
      updatedAt: now,
    };

    const evt: IntegrationEvent = {
      id: uid('evt'),
      eventType: 'invoice.overdue_draft',
      summary: `WhatsApp fee reminder (${DELIVERY_STATUS_LABELS[status]}): ${inv.invoiceNumber}`,
      targetAction: 'Dispatch via WhatsApp Cloud API / n8n and return delivery receipt webhook',
      payload: {
        reminderId: entry.id,
        invoiceNumber: inv.invoiceNumber,
        payerPhone: inv.payerPhone,
        templateId: tpl.id,
        status,
        balanceDue: getInvoiceBalance(inv),
      },
      status: 'queued',
      createdAt: now,
    };

    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        whatsappBundleRemaining:
          status === 'sent' && prev.settings.whatsappBundleRemaining > 0
            ? prev.settings.whatsappBundleRemaining - 1
            : prev.settings.whatsappBundleRemaining,
      },
      reminderLogs: [entry, ...(prev.reminderLogs ?? [])].slice(0, 100),
      integrationEvents: [evt, ...(prev.integrationEvents ?? [])].slice(0, 30),
    }));
  };

  const handleQueueAllOverdue = () => {
    const overdue = queueItems.filter(
      (item) => item.daysOverdue >= 1 && item.tpl && item.latestLog?.status !== 'queued'
    );
    if (overdue.length === 0) {
      onNotify('All overdue invoices are already queued or up to date.');
      return;
    }

    const now = new Date().toISOString();
    const newLogs: FeeReminderLog[] = overdue.map((item) => ({
      id: uid('rem'),
      invoiceId: item.inv.id,
      invoiceNumber: item.inv.invoiceNumber,
      learnerName: item.learner?.fullName ?? 'Learner',
      payerName: item.inv.payerName,
      payerPhone: item.inv.payerPhone,
      templateId: item.tpl!.id,
      templateName: item.tpl!.name,
      trigger: item.tpl!.trigger,
      messagePreview: item.rendered,
      status: 'queued',
      channel: 'whatsapp_api_queue',
      createdAt: now,
      updatedAt: now,
    }));

    const evt: IntegrationEvent = {
      id: uid('evt'),
      eventType: 'invoice.overdue_draft',
      summary: `Queued batch of ${newLogs.length} overdue WhatsApp reminders`,
      targetAction: 'Review & dispatch batch via WhatsApp Cloud API / n8n webhook',
      payload: {
        batchCount: newLogs.length,
        invoiceNumbers: newLogs.map((l) => l.invoiceNumber).join(', '),
      },
      status: 'queued',
      createdAt: now,
    };

    onUpdateData((prev) => ({
      ...prev,
      reminderLogs: [...newLogs, ...(prev.reminderLogs ?? [])].slice(0, 100),
      integrationEvents: [evt, ...(prev.integrationEvents ?? [])].slice(0, 30),
    }));
    setTab('log');
    onNotify(`Queued ${newLogs.length} overdue reminder${newLogs.length === 1 ? '' : 's'} for review & dispatch.`);
  };

  const handleUpdateDeliveryStatus = (logId: string, status: ReminderDeliveryStatus) => {
    onUpdateData((prev) => ({
      ...prev,
      reminderLogs: (prev.reminderLogs ?? []).map((l) =>
        l.id === logId
          ? {
              ...l,
              status,
              updatedAt: new Date().toISOString(),
              errorNote: status === 'failed' ? 'Number unreachable or opt-out (check phone)' : undefined,
            }
          : l
      ),
    }));
    onNotify(`Delivery status updated to ${DELIVERY_STATUS_LABELS[status]}.`);
  };

  const handleUpdateTemplate = (id: string, patch: Partial<FeeReminderTemplate>) => {
    onUpdateData((prev) => {
      const base =
        prev.reminderTemplates && prev.reminderTemplates.length > 0
          ? prev.reminderTemplates
          : createDefaultReminderTemplates(prev.settings.country);
      return {
        ...prev,
        reminderTemplates: base.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      };
    });
  };

  const handleResetTemplates = () => {
    onUpdateData((prev) => ({
      ...prev,
      reminderTemplates: createDefaultReminderTemplates(prev.settings.country),
    }));
    onNotify('Restored default WhatsApp fee reminder templates.');
  };

  const handleExportLogCsv = () => {
    const header = ['Timestamp', 'Invoice', 'Learner', 'Payer', 'Phone', 'Template', 'Channel', 'Status'];
    const rows = logs.map((l) =>
      [
        l.updatedAt,
        l.invoiceNumber,
        l.learnerName,
        l.payerName,
        l.payerPhone,
        l.templateName,
        l.channel,
        DELIVERY_STATUS_LABELS[l.status],
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const filename = `omnigrow-wa-reminders-${settings.slug}-${todayIso(0)}.csv`;
    downloadTextFile(filename, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filename}`);
  };

  const handleCopyWebhookPayload = () => {
    const payload = {
      source: 'OmniGrow',
      event: 'whatsapp.reminder_batch',
      queuedCount: deliveryStats.queued,
      reminders: logs.slice(0, 10).map((l) => ({
        reminderId: l.id,
        to: l.payerPhone,
        invoiceNumber: l.invoiceNumber,
        templateName: l.templateName,
        text: l.messagePreview,
        status: l.status,
      })),
    };
    navigator.clipboard?.writeText(JSON.stringify(payload, null, 2)).catch(() => {});
    onNotify('Copied WhatsApp API / n8n reminder payload.');
  };

  const sampleItem = queueItems[0];

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      {/* Header bar */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#F7F8FA]/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-[#0F5C4D] shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-[#0F172A]">
              WhatsApp fee reminders &amp; delivery tracking
            </span>
            <p className="text-xs text-[#64748B]">
              {queueItems.filter((q) => q.daysOverdue >= 1).length} overdue matched ·{' '}
              {logs.length} logged ·{' '}
              <span className="font-mono-num">{settings.whatsappBundleRemaining}</span> bundle msgs left
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#64748B] shrink-0">
          <span className="hidden sm:inline font-mono-num">
            {deliveryStats.readOrReplied} read/replied · {deliveryStats.failed} failed
          </span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[#E4E7EC] p-5 space-y-5">
          {/* Sub-tabs + primary batch action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit">
              {([
                { id: 'queue', label: `Overdue queue (${queueItems.length})` },
                { id: 'templates', label: 'Templates & rules' },
                { id: 'log', label: `Delivery log (${logs.length})` },
              ] as { id: PanelTab; label: string }[]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    tab === t.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'queue' && queueItems.some((q) => q.daysOverdue >= 1) && (
              <button
                type="button"
                onClick={handleQueueAllOverdue}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Queue all overdue
              </button>
            )}

            {tab === 'log' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyWebhookPayload}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy API payload
                </button>
                <button
                  type="button"
                  onClick={handleExportLogCsv}
                  disabled={logs.length === 0}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] disabled:text-[#94A3B8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            )}

            {tab === 'templates' && (
              <button
                type="button"
                onClick={handleResetTemplates}
                className="px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset defaults
              </button>
            )}
          </div>

          {/* Honest delivery tracking note */}
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Reminders always draft for bursar approval before dispatch. Clicking <strong>Send on WhatsApp</strong> logs the message and opens WhatsApp; live <span className="font-mono-num">delivered / read / failed</span> receipts sync automatically once your WhatsApp Cloud API + n8n webhook is connected.
          </p>

          {/* TAB 1: OVERDUE & UPCOMING QUEUE */}
          {tab === 'queue' && (
            <div className="space-y-3">
              {queueItems.length === 0 ? (
                <p className="p-6 text-xs text-[#64748B] text-center border border-[#E4E7EC] rounded-lg">
                  No invoices are overdue or due in the next 3 days.
                </p>
              ) : (
                <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg">
                  {queueItems.map((item) => {
                    const tpl = item.tpl!;
                    const waUrl = buildWhatsAppUrl(
                      item.inv.payerPhone,
                      item.rendered,
                      profile.phoneCountryCode
                    );
                    const dueLabel =
                      item.daysOverdue > 0
                        ? `${item.daysOverdue}d overdue`
                        : item.daysOverdue === 0
                        ? 'Due today'
                        : `Due in ${Math.abs(item.daysOverdue)}d`;
                    return (
                      <div key={item.inv.id} className="p-4 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A]">
                              <span className="font-mono-num mr-2">{item.inv.invoiceNumber}</span>
                              {item.learner?.fullName ?? 'Learner'} · {item.inv.payerName}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              <span className={item.daysOverdue > 0 ? 'text-[#B91C1C] font-semibold' : 'text-[#B45309] font-medium'}>
                                {dueLabel}
                              </span>{' '}
                              · Balance{' '}
                              <span className="font-mono-num text-[#0F172A] font-medium">
                                {formatMoney(item.balance, settings.country)}
                              </span>{' '}
                              · Rule: {tpl.name}
                              {item.latestLog && (
                                <>
                                  {' '}· Last:{' '}
                                  <span className={`font-semibold ${DELIVERY_STATUS_COLORS[item.latestLog.status]}`}>
                                    {DELIVERY_STATUS_LABELS[item.latestLog.status]}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                logReminder(item.inv, tpl, item.rendered, 'queued', 'whatsapp_api_queue');
                                onNotify(`Queued reminder for ${item.inv.invoiceNumber}.`);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Queue
                            </button>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                logReminder(item.inv, tpl, item.rendered, 'sent', 'whatsapp_link');
                                onNotify(`Logged & opened WhatsApp reminder for ${item.inv.invoiceNumber}.`);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              Send on WhatsApp
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                        <p className="text-xs text-[#475569] bg-[#F7F8FA] rounded-lg px-3 py-2 leading-relaxed">
                          {item.rendered}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TEMPLATES & RULES */}
          {tab === 'templates' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                <span>Available merge tokens:</span>
                {MERGE_TOKENS.map((tok) => (
                  <code
                    key={tok}
                    className="px-1.5 py-0.5 bg-[#F2F4F7] rounded font-mono-num text-[#0F172A]"
                  >
                    {tok}
                  </code>
                ))}
              </div>

              <div className="space-y-3">
                {templates.map((tpl) => {
                  const preview = renderReminderTemplate(tpl.body, {
                    payerName: sampleItem?.inv.payerName ?? 'Thandi Mokoena',
                    learnerName: sampleItem?.learner?.fullName ?? 'Amina Mokoena',
                    invoiceNumber: sampleItem?.inv.invoiceNumber ?? 'INV-2026-004',
                    amount: formatMoney(sampleItem?.balance ?? 2400, settings.country),
                    dueDate: sampleItem?.inv.dueDate ?? todayIso(-7),
                    schoolName: settings.businessName,
                    bankDetails: bankSummary,
                  });
                  return (
                    <div
                      key={tpl.id}
                      className="border border-[#E4E7EC] rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#0F172A]">{tpl.name}</p>
                          <p className="text-[11px] text-[#64748B] font-mono-num">
                            Trigger offset: {tpl.daysOffset < 0 ? `${Math.abs(tpl.daysOffset)}d before due` : `${tpl.daysOffset}d+ overdue`}
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={tpl.active}
                            onChange={(e) => handleUpdateTemplate(tpl.id, { active: e.target.checked })}
                            className="accent-[#0F5C4D]"
                          />
                          Active
                        </label>
                      </div>
                      <textarea
                        rows={3}
                        value={tpl.body}
                        onChange={(e) => handleUpdateTemplate(tpl.id, { body: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                      <p className="text-[11px] text-[#475569] bg-[#F7F8FA] rounded-lg px-3 py-2">
                        <strong className="text-[#0F172A]">Preview:</strong> {preview}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: DELIVERY LOG */}
          {tab === 'log' && (
            <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
              {logs.length === 0 ? (
                <p className="p-6 text-xs text-[#64748B] text-center">
                  No fee reminders logged yet. Send or queue one from the <strong>Overdue queue</strong> tab.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-4 py-2.5 font-medium">Invoice &amp; payer</th>
                      <th className="px-3 py-2.5 font-medium">Template</th>
                      <th className="px-3 py-2.5 font-medium">Updated</th>
                      <th className="px-4 py-2.5 font-medium text-right">Delivery status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {logs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#F7F8FA]/50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#0F172A]">
                            <span className="font-mono-num mr-1.5">{entry.invoiceNumber}</span>
                            {entry.payerName}
                          </p>
                          <p className="text-[#64748B] font-mono-num">{entry.payerPhone}</p>
                        </td>
                        <td className="px-3 py-3 text-[#475569]">
                          <p>{entry.templateName}</p>
                          {entry.errorNote && (
                            <p className="text-[#B91C1C] mt-0.5">{entry.errorNote}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono-num text-[#64748B]">
                          {entry.updatedAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Delivery status for ${entry.invoiceNumber}`}
                            value={entry.status}
                            onChange={(e) =>
                              handleUpdateDeliveryStatus(
                                entry.id,
                                e.target.value as ReminderDeliveryStatus
                              )
                            }
                            className={`px-2.5 py-1 text-xs font-semibold bg-white border border-[#E4E7EC] rounded-md cursor-pointer ${DELIVERY_STATUS_COLORS[entry.status]}`}
                          >
                            {(Object.keys(DELIVERY_STATUS_LABELS) as ReminderDeliveryStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {DELIVERY_STATUS_LABELS[st]}
                                </option>
                              )
                            )}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
