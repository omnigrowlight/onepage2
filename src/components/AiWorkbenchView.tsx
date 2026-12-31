import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  ListPlus,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  USAGE_UNIT_RATES,
  applyWalletUsage,
  formatWalletMoney,
} from '../data/addonPricing';
import { COUNTRY_PROFILES, buildWhatsAppUrl, formatMoney } from '../data/countryConfig';
import { isModuleEnabled } from '../data/modulesConfig';
import {
  createDefaultDocs,
  getInvoiceBalance,
  isInvoiceOverdue,
  todayIso,
  uid,
} from '../store/storage';
import { getAuthToken } from '../utils/saasApi';
import type {
  AiDocSuggestion,
  AiMessageDraft,
  AiSuggestedTask,
  AiWorkspaceActionKind,
  AiWorkspaceResult,
} from '../types/ai';
import type { DigitisedDocRecord, OmniGrowData, WorkspaceTab } from '../types/omnigrow';

interface AiWorkbenchViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
  initialAction?: AiWorkspaceActionKind;
}

const SEVERITY_STYLES: Record<'info' | 'attention' | 'urgent', string> = {
  info: 'text-[#0F5C4D]',
  attention: 'text-[#B45309]',
  urgent: 'text-[#B91C1C]',
};

const ISSUE_LABELS: Record<string, string> = {
  duplicate: 'Possible duplicate',
  high_amount: 'High amount',
  missing_scan: 'Missing scan proof',
  overdue: 'Overdue unpaid',
  approval_needed: 'Needs approval',
};

export const AiWorkbenchView: React.FC<AiWorkbenchViewProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onNotify,
  initialAction,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const docs = useMemo(
    () => data.docs ?? createDefaultDocs(settings.sector, settings.country),
    [data.docs, settings.sector, settings.country]
  );
  const bills = useMemo(() => data.bills ?? [], [data.bills]);

  const [selectedAction, setSelectedAction] = useState<AiWorkspaceActionKind>(
    initialAction ?? 'briefing'
  );
  const [customPrompt, setCustomPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiWorkspaceResult | null>(null);
  const [addedTasks, setAddedTasks] = useState<Record<string, boolean>>({});
  const [addedDocs, setAddedDocs] = useState<Record<string, boolean>>({});
  const [loggedDrafts, setLoggedDrafts] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialAction) {
      setSelectedAction(initialAction);
    }
  }, [initialAction]);

  const unitCost = USAGE_UNIT_RATES.ai_action.price[settings.country];
  const walletBalance = settings.walletBalance ?? 0;

  const actionCards: {
    id: AiWorkspaceActionKind;
    title: string;
    description: string;
  }[] = isSchool
    ? [
        {
          id: 'briefing',
          title: 'Daily briefing & tasks',
          description: 'Spots urgent overdue fees, pending bills, and missing docs — creates tasks.',
        },
        {
          id: 'follow_up_drafts',
          title: 'Fee & consent follow-ups',
          description: 'Drafts warm WhatsApp reminders grounded in real learner invoices & phones.',
        },
        {
          id: 'doc_triage',
          title: 'Docs & compliance check',
          description: 'Finds missing POPIA/DPPA consents, unscanned bills, and Papermerge gaps.',
        },
        {
          id: 'bill_audit',
          title: 'Bills & AP audit',
          description: 'Flags duplicates, missing scan refs, overdue supplier bills & spikes.',
        },
      ]
    : [
        {
          id: 'briefing',
          title: 'Daily briefing & tasks',
          description: 'Surfaces unconfirmed bookings, pending deposits, bills & follow-up tasks.',
        },
        {
          id: 'follow_up_drafts',
          title: 'Client WhatsApp drafts',
          description: 'Writes deposit nudges, confirmations & rebook messages for real clients.',
        },
        {
          id: 'doc_triage',
          title: 'Waivers & docs check',
          description: 'Spots missing patch-test waivers, chair agreements & receipt scans.',
        },
        {
          id: 'bill_audit',
          title: 'Stock & bills audit',
          description: 'Flags duplicate supplier invoices, missing scans, overdue & high bills.',
        },
      ];

  const buildCompactContext = () => {
    const billsPayload = bills.slice(0, 30).map((b) => ({
      billNumber: b.billNumber,
      supplierName: b.supplierName,
      supplierInvoiceRef: b.supplierInvoiceRef ?? '',
      category: b.category,
      amount: b.amount,
      taxAmount: b.taxAmount ?? 0,
      dueDate: b.dueDate,
      status: b.status,
      isDirectExpense: Boolean(b.isDirectExpense),
      sourceDocRef: b.sourceDocRef ?? '',
      capturedBy: b.capturedBy,
      approvedBy: b.approvedBy ?? '',
    }));

    const docsPayload = docs.slice(0, 30).map((d) => ({
      ref: d.referenceCode,
      title: d.title,
      category: d.category,
      linkedName: d.linkedName,
      linkedBillNumber: d.linkedBillNumber ?? '',
      tool: d.recommendedTool,
      status: d.status,
    }));

    const tasksPayload = data.tasks.slice(0, 20).map((t) => ({ text: t.text, done: t.done }));

    if (isSchool) {
      const learnersPayload = data.learners.slice(0, 40).map((l) => {
        const enr = data.enrolments.find((e) => e.learnerId === l.id);
        return {
          name: l.fullName,
          stage: l.stage,
          grade: enr?.gradeLabel ?? 'Unassigned',
          payerName: l.payerName,
          payerPhone: l.payerPhone,
          consentCaptured: l.consentCaptured,
          consentLaw: l.consentLaw,
          notes: l.notes ?? '',
        };
      });
      const invoicesPayload = data.invoices.slice(0, 40).map((inv) => {
        const lrn = data.learners.find((l) => l.id === inv.learnerId);
        return {
          invoiceNumber: inv.invoiceNumber,
          learnerName: lrn?.fullName ?? '',
          payerName: inv.payerName,
          payerPhone: inv.payerPhone,
          amountDue: inv.amountDue,
          balance: getInvoiceBalance(inv),
          dueDate: inv.dueDate,
          status: inv.status,
          overdue: isInvoiceOverdue(inv),
        };
      });
      return {
        today: todayIso(0),
        currency: profile.currencyCode,
        term: settings.currentTerm,
        learners: learnersPayload,
        invoices: invoicesPayload,
        bills: billsPayload,
        documents: docsPayload,
        openTasks: tasksPayload,
      };
    }

    const bookingsPayload = data.bookings.slice(0, 40).map((b) => {
      const cli = data.clients.find((c) => c.id === b.clientId);
      const paid = b.payments.reduce((s, p) => s + p.amount, 0);
      return {
        clientName: cli?.fullName ?? 'Client',
        phone: cli?.phone ?? '',
        service: b.serviceName,
        staff: b.staffName,
        date: b.date,
        time: b.time,
        stage: b.stage,
        price: b.price,
        balance: Math.max(0, b.price - paid),
        depositStatus: b.depositStatus,
        depositRequired: b.depositRequired,
      };
    });

    const clientsPayload = data.clients.slice(0, 40).map((c) => ({
      name: c.fullName,
      phone: c.phone,
      notes: c.notes ?? '',
    }));

    return {
      today: todayIso(0),
      currency: profile.currencyCode,
      clients: clientsPayload,
      bookings: bookingsPayload,
      bills: billsPayload,
      documents: docsPayload,
      openTasks: tasksPayload,
    };
  };

  const runAiAction = async (actionToRun: AiWorkspaceActionKind) => {
    if (actionToRun === 'custom' && !customPrompt.trim()) {
      setError('Enter a specific task for AI to run against your workspace records.');
      return;
    }
    setSelectedAction(actionToRun);
    setLoading(true);
    setError(null);

    try {
      const authToken = getAuthToken();
      const resp = await fetch('/api/ai/workspace-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          action: actionToRun,
          sector: settings.sector,
          country: settings.country,
          businessName: settings.businessName,
          customPrompt: actionToRun === 'custom' ? customPrompt.trim() : undefined,
          context: buildCompactContext(),
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        result?: AiWorkspaceResult;
        error?: string;
      };

      if (!resp.ok || !payload.result) {
        setError(payload.error || 'AI could not analyze your workspace right now.');
        return;
      }

      setResult(payload.result);
      setAddedTasks({});
      setAddedDocs({});
      setLoggedDrafts({});

      onUpdateData((prev) => {
        const usage = applyWalletUsage(
          prev,
          'ai_action',
          actionToRun.replace(/_/g, ' ')
        );
        return usage.next;
      });
      onNotify('AI analysis complete — review and apply any suggested actions below.');
    } catch {
      setError('Network error reaching the AI service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddTask = (task: AiSuggestedTask, idx: number) => {
    const key = `${idx}-${task.text}`;
    if (addedTasks[key]) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [{ id: uid('tsk'), text: task.text, done: false }, ...prev.tasks],
    }));
    setAddedTasks((prev) => ({ ...prev, [key]: true }));
    onNotify('Added task to your CRM task list.');
  };

  const handleAddAllTasks = () => {
    if (!result || result.suggestedTasks.length === 0) return;
    const toAdd = result.suggestedTasks.filter((t, idx) => !addedTasks[`${idx}-${t.text}`]);
    if (toAdd.length === 0) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        ...toAdd.map((t) => ({ id: uid('tsk'), text: t.text, done: false })),
        ...prev.tasks,
      ],
    }));
    const nextFlags: Record<string, boolean> = { ...addedTasks };
    result.suggestedTasks.forEach((t, idx) => {
      nextFlags[`${idx}-${t.text}`] = true;
    });
    setAddedTasks(nextFlags);
    onNotify(`Added ${toAdd.length} task${toAdd.length === 1 ? '' : 's'} to your workspace.`);
  };

  const handleAddDoc = (docSug: AiDocSuggestion, idx: number) => {
    const key = `${idx}-${docSug.title}`;
    if (addedDocs[key]) return;
    const refNum = 100 + docs.length + Object.keys(addedDocs).length + 1;
    const record: DigitisedDocRecord = {
      id: uid('doc'),
      referenceCode: `DOC-${refNum}`,
      title: docSug.title,
      category: docSug.category || 'Other',
      linkedName: docSug.linkedName || settings.businessName,
      sourceFormat: docSug.recommendedTool === 'DocuSeal' ? 'E-sign form' : 'Paper scan (OCR)',
      recommendedTool: docSug.recommendedTool,
      status: docSug.recommendedTool === 'DocuSeal' ? 'awaiting_signature' : 'to_scan',
      retentionNote: `Queued by AI check · Follow ${profile.privacyLaw}.`,
      createdAt: todayIso(0),
    };
    onUpdateData((prev) => ({
      ...prev,
      docs: [record, ...(prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country))],
    }));
    setAddedDocs((prev) => ({ ...prev, [key]: true }));
    onNotify(`Added ${record.referenceCode} to Docs & signing (${record.recommendedTool}).`);
  };

  const handleLogReminder = (draft: AiMessageDraft, idx: number) => {
    const key = `${idx}-${draft.relatedRef}`;
    if (loggedDrafts[key]) return;
    const matchedInv = data.invoices.find(
      (i) => i.invoiceNumber.toLowerCase() === draft.relatedRef.toLowerCase()
    );
    if (!matchedInv) {
      navigator.clipboard?.writeText(draft.message).catch(() => {});
      onNotify('Copied message draft (no matching invoice ID to log).');
      return;
    }
    const lrn = data.learners.find((l) => l.id === matchedInv.learnerId);
    const now = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      reminderLogs: [
        {
          id: uid('rem'),
          invoiceId: matchedInv.id,
          invoiceNumber: matchedInv.invoiceNumber,
          learnerName: lrn?.fullName ?? draft.recipientName,
          payerName: matchedInv.payerName,
          payerPhone: matchedInv.payerPhone || draft.phone,
          templateId: 'ai-draft',
          templateName: 'AI Follow-up Draft',
          trigger: 'manual',
          messagePreview: draft.message,
          status: 'queued',
          channel: 'whatsapp_link',
          createdAt: now,
          updatedAt: now,
        },
        ...(prev.reminderLogs ?? []),
      ],
    }));
    setLoggedDrafts((prev) => ({ ...prev, [key]: true }));
    onNotify(`Logged reminder for ${matchedInv.invoiceNumber}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            Action-based AI over live {isSchool ? 'learners, invoices, bills & docs' : 'clients, bookings, bills & waivers'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            AI workbench
          </h1>
          <p className="text-sm text-[#475569]">
            Not a chatbot: run one-click checks across your real records and apply tasks, document entries, bill flags, and WhatsApp drafts directly into the system.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num text-[#475569] bg-white border border-[#E4E7EC] rounded-lg px-3 py-2">
          <Wallet className="w-3.5 h-3.5 text-[#0F5C4D]" />
          <span>{formatWalletMoney(unitCost, settings.country)} / run</span>
          <span className="text-[#CBD5E1]">·</span>
          <span className="text-[#0F172A] font-semibold">
            Bal {formatWalletMoney(walletBalance, settings.country)}
          </span>
        </div>
      </div>

      {/* Live data scope strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">{isSchool ? 'Learners scanned' : 'Clients scanned'}</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {isSchool ? data.learners.length : data.clients.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">{isSchool ? 'Invoices checked' : 'Bookings checked'}</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {isSchool ? data.invoices.length : data.bookings.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Bills &amp; expenses</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {bills.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Docs in register</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {docs.length}
          </p>
        </div>
      </div>

      {/* Action selector cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {actionCards.map((card) => {
          const isSelected = selectedAction === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={loading}
              onClick={() => runAiAction(card.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                  : 'border-[#E4E7EC] bg-white hover:border-[#0F5C4D]/60'
              }`}
            >
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">{card.title}</h2>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{card.description}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D]">
                {loading && isSelected ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Run now
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom structured action prompt */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAiAction('custom');
        }}
        className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          placeholder={
            isSchool
              ? 'Ask for an action, e.g. "List Grade 4 learners missing consent and draft WhatsApp reminders"'
              : 'Ask for an action, e.g. "Draft rebook messages for visited clients and flag unpaid deposits"'
          }
          className="flex-1 h-10 px-3.5 rounded-lg border border-[#D0D5DD] text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-10 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          {loading && selectedAction === 'custom' ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Run on live data
            </>
          )}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results area */}
      {result && (
        <div className="space-y-5">
          {/* Headline */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-mono-num uppercase tracking-wide text-[#0F5C4D]">
                Live analysis · {result.action.replace(/_/g, ' ')}
              </p>
              <p className="font-display text-lg font-semibold text-[#0F172A]">
                {result.headline || 'Workspace review complete'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => runAiAction(result.action)}
              disabled={loading}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
            >
              Re-run check
            </button>
          </div>

          {/* Findings */}
          {result.findings.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Priority findings ({result.findings.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.findings.map((f, idx) => {
                  const canJump = isModuleEnabled(settings, f.targetTab);
                  return (
                    <div
                      key={`${f.title}-${idx}`}
                      className="border border-[#E4E7EC] rounded-lg p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold uppercase ${SEVERITY_STYLES[f.severity]}`}>
                            {f.severity}
                          </span>
                          <span className="text-[#64748B] capitalize">{f.category}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#0F172A]">{f.title}</p>
                        <p className="text-xs text-[#475569] leading-relaxed">{f.detail}</p>
                      </div>
                      {canJump && (
                        <button
                          type="button"
                          onClick={() => onNavigate(f.targetTab)}
                          className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                        >
                          Open {f.targetTab === 'payables' ? 'Bills & AP' : f.targetTab}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Suggested Tasks -> One-click add to data.tasks */}
          {result.suggestedTasks.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Actionable tasks ({result.suggestedTasks.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddAllTasks}
                  className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  Add all to tasks
                </button>
              </div>
              <div className="divide-y divide-[#E4E7EC]">
                {result.suggestedTasks.map((t, idx) => {
                  const key = `${idx}-${t.text}`;
                  const added = Boolean(addedTasks[key]);
                  return (
                    <div
                      key={key}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A]">{t.text}</p>
                        {t.reason && <p className="text-xs text-[#64748B] mt-0.5">{t.reason}</p>}
                      </div>
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => handleAddTask(t, idx)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                          added
                            ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                            : 'bg-white border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
                        }`}
                      >
                        {added ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Added
                          </>
                        ) : (
                          'Add task'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* WhatsApp Drafts */}
          {result.messageDrafts.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#0F5C4D]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Ready-to-send WhatsApp drafts ({result.messageDrafts.length})
                </h2>
              </div>
              <div className="space-y-3">
                {result.messageDrafts.map((m, idx) => {
                  const logKey = `${idx}-${m.relatedRef}`;
                  const waUrl = m.phone
                    ? buildWhatsAppUrl(m.phone, m.message, profile.phoneCountryCode)
                    : null;
                  return (
                    <div
                      key={`${m.recipientName}-${idx}`}
                      className="border border-[#E4E7EC] rounded-lg p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-[#0F172A]">{m.recipientName}</span>
                          {m.phone && (
                            <span className="font-mono-num text-[#64748B] ml-2">{m.phone}</span>
                          )}
                        </div>
                        <span className="font-mono-num text-[#64748B]">
                          {m.relatedRef || m.subject}
                        </span>
                      </div>
                      <p className="text-sm text-[#334155] leading-relaxed bg-[#F7F8FA] rounded-lg p-3">
                        {m.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5"
                          >
                            Open WhatsApp
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.message).catch(() => {});
                            onNotify('Draft copied to clipboard.');
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-[#64748B]" />
                          Copy
                        </button>
                        {isSchool && m.relatedRef && (
                          <button
                            type="button"
                            disabled={Boolean(loggedDrafts[logKey])}
                            onClick={() => handleLogReminder(m, idx)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                          >
                            {loggedDrafts[logKey] ? 'Logged in reminders' : 'Log reminder'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Document Register Suggestions */}
          {result.docSuggestions.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FilePlus2 className="w-4 h-4 text-[#0F5C4D]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Documents to queue ({result.docSuggestions.length})
                  </h2>
                </div>
                {isModuleEnabled(settings, 'docs') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('docs')}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Open Docs &amp; signing
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#E4E7EC]">
                {result.docSuggestions.map((d, idx) => {
                  const key = `${idx}-${d.title}`;
                  const added = Boolean(addedDocs[key]);
                  return (
                    <div
                      key={key}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A]">
                          {d.title}{' '}
                          <span className="text-xs font-normal text-[#0F5C4D]">
                            · {d.recommendedTool}
                          </span>
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {d.category} · {d.linkedName} — {d.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => handleAddDoc(d, idx)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                          added
                            ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                            : 'bg-white border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
                        }`}
                      >
                        {added ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Queued
                          </>
                        ) : (
                          'Add to register'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Bills & AP Audit Flags */}
          {result.billFlags.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#B45309]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Bills &amp; expense audit flags ({result.billFlags.length})
                  </h2>
                </div>
                {isModuleEnabled(settings, 'payables') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('payables')}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Open Bills &amp; AP
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#E4E7EC]">
                {result.billFlags.map((bf, idx) => (
                  <div key={`${bf.billNumber}-${idx}`} className="py-3 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {bf.billNumber}
                      </span>
                      <span className="text-[#475569]">{bf.supplierName}</span>
                      <span className="text-[#B45309] font-semibold">
                        · {ISSUE_LABELS[bf.issueType] ?? bf.issueType}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569]">{bf.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Quiet hint before first run */}
      {!result && !loading && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Pick an action above to run AI over your real workspace
            </h2>
            <p className="text-xs text-[#64748B] max-w-2xl">
              Every run analyzes your actual {isSchool ? 'learners, invoices' : 'clients, bookings'}, supplier bills, and documents in {formatMoney(0, settings.country).replace('0', '')} currency — returning structured items you can push straight into Tasks, Docs &amp; signing, or WhatsApp.
            </p>
          </div>
          <span className="text-[11px] text-[#64748B] shrink-0">
            Requests are processed without storing records on the AI server
          </span>
        </div>
      )}
    </div>
  );
};
