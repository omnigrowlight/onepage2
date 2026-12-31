import React, { useEffect, useMemo, useState } from 'react';
import { Coins, ExternalLink, FileText, Plus, Printer, Receipt, X } from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import {
  MONTHS,
  createDefaultReminderTemplates,
  getInvoiceAgeingBucket,
  getInvoiceBalance,
  getInvoiceCreditTotal,
  getInvoiceDisplayStatus,
  getInvoicePaidTotal,
  nextInvoiceNumber,
  renderReminderTemplate,
  todayIso,
  uid,
  type AgeingBucket,
} from '../store/storage';
import type { FeeCadence, FeeReminderLog, OmniGrowData, PaymentMethod } from '../types/omnigrow';
import { FeeRemindersPanel, pickTemplateForInvoice } from './FeeRemindersPanel';
import type { PrintDocumentTarget } from './PrintDocumentModal';

interface InvoicesViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenPrint: (target: PrintDocumentTarget) => void;
  onOpenCustomerLedger?: () => void;
  onNotify: (msg: string) => void;
}

type InvoiceFilter = 'all' | 'draft' | 'overdue' | 'open' | 'paid';

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  data,
  onUpdateData,
  onOpenPrint,
  onOpenCustomerLedger,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];

  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [payPosProvider, setPayPosProvider] = useState<string>(
    settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [payRef, setPayRef] = useState('');

  // Create invoice (termly or monthly) modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newLearnerId, setNewLearnerId] = useState(data.learners[0]?.id ?? '');
  const [newCadence, setNewCadence] = useState<FeeCadence>('month');
  const [newPeriod, setNewPeriod] = useState(MONTHS[new Date().getMonth()]);
  const [newAmount, setNewAmount] = useState('');
  const [newDueDate, setNewDueDate] = useState(todayIso(14));

  // AR Ageing filter + Credit note modal
  const [ageingFilter, setAgeingFilter] = useState<AgeingBucket | 'all'>('all');
  const [creditInvoiceId, setCreditInvoiceId] = useState<string | null>(null);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('Fee adjustment / sibling discount');

  useEffect(() => {
    if (!payingInvoiceId && !showCreateModal && !creditInvoiceId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPayingInvoiceId(null);
        setShowCreateModal(false);
        setCreditInvoiceId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payingInvoiceId, showCreateModal, creditInvoiceId]);

  const rows = useMemo(() => {
    return data.invoices.map((invoice) => {
      const learner = data.learners.find((l) => l.id === invoice.learnerId);
      const status = getInvoiceDisplayStatus(invoice);
      const paid = getInvoicePaidTotal(invoice);
      const credited = getInvoiceCreditTotal(invoice);
      const balance = getInvoiceBalance(invoice);
      const bucket = getInvoiceAgeingBucket(invoice);
      return { invoice, learner, status, paid, credited, balance, bucket };
    });
  }, [data.invoices, data.learners]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (ageingFilter !== 'all' && r.bucket !== ageingFilter) return false;
      if (filter === 'all') return true;
      if (filter === 'draft') return r.status === 'Draft';
      if (filter === 'overdue') return r.status === 'Overdue';
      if (filter === 'open') return r.status === 'Sent' || r.status === 'Part-paid' || r.status === 'Overdue';
      if (filter === 'paid') return r.status === 'Paid';
      return true;
    });
  }, [rows, filter, ageingFilter]);

  const ageingTotals = useMemo(() => {
    const map: Record<AgeingBucket, number> = {
      current: 0,
      '1_30': 0,
      '31_60': 0,
      '61_90': 0,
      '90_plus': 0,
    };
    rows.forEach((r) => {
      if (r.bucket) map[r.bucket] += r.balance;
    });
    return map;
  }, [rows]);

  const totals = useMemo(() => {
    const collected = rows.reduce((s, r) => s + r.paid, 0);
    const outstanding = rows
      .filter((r) => r.status !== 'Draft')
      .reduce((s, r) => s + r.balance, 0);
    const overdueTotal = rows
      .filter((r) => r.status === 'Overdue')
      .reduce((s, r) => s + r.balance, 0);
    const draftCount = rows.filter((r) => r.status === 'Draft').length;
    return { collected, outstanding, overdueTotal, draftCount };
  }, [rows]);

  const railTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inv of data.invoices) {
      for (const p of inv.payments) {
        map[p.method] = (map[p.method] ?? 0) + p.amount;
      }
    }
    return map;
  }, [data.invoices]);

  const activePayRow = rows.find((r) => r.invoice.id === payingInvoiceId) ?? null;

  const approveInvoice = (invoiceId: string, learnerId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) =>
        i.id === invoiceId ? { ...i, status: 'sent', sentAt: todayIso(0) } : i
      ),
      learners: prev.learners.map((l) =>
        l.id === learnerId && (l.stage === 'applied' || l.stage === 'enrolled')
          ? { ...l, stage: 'invoiced' }
          : l
      ),
      enrolments: prev.enrolments.map((e) =>
        e.learnerId === learnerId ? { ...e, status: 'active' } : e
      ),
    }));
    onNotify('Invoice approved and ready to send.');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayRow) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    const clamped = Math.min(amt, activePayRow.balance || amt);
    const ref = payRef.trim() || `${payMethod.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    onUpdateData((prev) => {
      const updated = prev.invoices.map((i) => {
        if (i.id !== activePayRow.invoice.id) return i;
        const payments = [
          ...i.payments,
          {
            id: uid('pay'),
            amount: clamped,
            method: payMethod,
            reference: ref,
            posProvider: payPosProvider.trim() || undefined,
            terminalRef: payRef.trim() || undefined,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        return { ...i, payments, status: total >= i.amountDue ? ('paid' as const) : ('part_paid' as const) };
      });
      const inv = updated.find((i) => i.id === activePayRow.invoice.id);
      const isNowPaid = inv?.status === 'paid';
      return {
        ...prev,
        invoices: updated,
        learners: prev.learners.map((l) =>
          l.id === activePayRow.invoice.learnerId ? { ...l, stage: isNowPaid ? 'paid' : 'invoiced' } : l
        ),
      };
    });

    setPayingInvoiceId(null);
    setPayAmount('');
    setPayRef('');
    onNotify(`Payment of ${formatMoney(clamped, settings.country)} recorded (${PAYMENT_METHOD_LABELS[payMethod]}).`);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const learner = data.learners.find((l) => l.id === newLearnerId);
    const amount = Math.round((Number(newAmount) || 0) * 100) / 100;
    if (!learner || !(amount > 0)) return;
    const enrolment = data.enrolments.find((en) => en.learnerId === learner.id);
    const invNum = nextInvoiceNumber(data.invoices, settings.currentYear);
    onUpdateData((prev) => ({
      ...prev,
      invoices: [
        {
          id: uid('inv'),
          invoiceNumber: invNum,
          learnerId: learner.id,
          enrolmentId: enrolment?.id ?? '',
          payerName: learner.payerName,
          payerPhone: learner.payerPhone,
          description: `${newPeriod} ${settings.currentYear} (${newCadence === 'month' ? 'Monthly fee' : 'Term fee'}) — ${enrolment?.gradeLabel || 'Class'}`,
          term: newPeriod,
          cadence: newCadence,
          year: settings.currentYear,
          amountDue: amount,
          dueDate: newDueDate,
          status: 'draft',
          payments: [],
          createdAt: todayIso(0),
        },
        ...prev.invoices,
      ],
    }));
    setShowCreateModal(false);
    setNewAmount('');
    onNotify(`Created draft invoice ${invNum} (${newPeriod} ${settings.currentYear}).`);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            {onOpenCustomerLedger && (
              <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] p-0.5 text-xs font-medium mb-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-[#0F5C4D] shadow-xs">
                  <Receipt className="h-3.5 w-3.5" />
                  Invoices &amp; AR
                </span>
                <button
                  type="button"
                  onClick={onOpenCustomerLedger}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  <Coins className="h-3.5 w-3.5" />
                  Customer Credits &amp; Ledger
                </button>
              </div>
            )}
            <p className="text-xs text-[#64748B]">
              Fee billing · {profile.currencyCode} · Termly &amp; monthly schedules
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
              Invoices &amp; payments
            </h1>
            <p className="text-sm text-[#475569]">
              Approve drafts, print invoices, receipts, or sibling statements, and record{' '}
              {settings.country === 'UG' ? 'mobile money, bank, or cash part payments' : 'cash and EFT payments'}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data.learners.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const first = data.learners[0];
                  setNewLearnerId(first.id);
                  const enr = data.enrolments.find((e) => e.learnerId === first.id);
                  setNewAmount(String(enr?.feeAmount || ''));
                  setShowCreateModal(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New invoice
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Collected</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#15803D]">
            {formatMoney(totals.collected, settings.country)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Outstanding</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {formatMoney(totals.outstanding, settings.country)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Overdue</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#B91C1C]">
            {formatMoney(totals.overdueTotal, settings.country)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Drafts to approve</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {totals.draftCount}
          </p>
        </div>
      </div>

      {/* AR Ageing Buckets */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#475569]">Accounts Receivable ageing</p>
          {ageingFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setAgeingFilter('all')}
              className="text-xs text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Clear ageing filter
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {([
            { id: 'current', label: 'Current' },
            { id: '1_30', label: '1–30 days' },
            { id: '31_60', label: '31–60 days' },
            { id: '61_90', label: '61–90 days' },
            { id: '90_plus', label: '90+ days' },
          ] as { id: AgeingBucket; label: string }[]).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setAgeingFilter((curr) => (curr === b.id ? 'all' : b.id))}
              className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                ageingFilter === b.id
                  ? 'border-[#0F5C4D] bg-[#EAF3F1]'
                  : 'border-[#E4E7EC] bg-[#F7F8FA] hover:border-[#D0D5DD]'
              }`}
            >
              <span className="block text-[11px] text-[#64748B]">{b.label}</span>
              <span
                className={`block font-mono-num text-sm font-semibold mt-0.5 ${
                  b.id === 'current' ? 'text-[#0F172A]' : ageingTotals[b.id] > 0 ? 'text-[#B91C1C]' : 'text-[#64748B]'
                }`}
              >
                {formatMoney(ageingTotals[b.id], settings.country)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Collections by Payment Rail (Cash, MoMo, Yoco, iKhokho, EFT, Card POS) */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-[#0F172A]">
          Collections by rail (Cash · Mobile Money · Yoco · iKhokho · Any POS)
        </span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {Object.keys(railTotals).length === 0 ? (
            <span className="text-[#64748B]">Record a payment to see daily totals by rail.</span>
          ) : (
            Object.entries(railTotals).map(([m, total]) => (
              <span key={m} className="text-[#475569]">
                {PAYMENT_METHOD_LABELS[m as PaymentMethod] ?? m}:{' '}
                <strong className="font-mono-num text-[#0F5C4D]">
                  {formatMoney(total, settings.country)}
                </strong>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Automated WhatsApp fee reminders & delivery log */}
      <FeeRemindersPanel
        data={data}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
      />

      {/* Segmented filter */}
      <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit overflow-x-auto">
        {([
          { id: 'all', label: 'All' },
          { id: 'draft', label: 'Draft' },
          { id: 'open', label: 'Open' },
          { id: 'overdue', label: 'Overdue' },
          { id: 'paid', label: 'Paid' },
        ] as { id: InvoiceFilter; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              filter === t.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Ledger table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="p-8 text-sm text-[#64748B] text-center">
            No invoices match this filter.
          </p>
        ) : (
          <table className="w-full text-sm border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Learner &amp; payer</th>
                <th className="py-3 px-4">Due date</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Next action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filtered.map(({ invoice, learner, status, balance }) => {
                const templates =
                  data.reminderTemplates && data.reminderTemplates.length > 0
                    ? data.reminderTemplates
                    : createDefaultReminderTemplates(settings.country);
                const matchedTpl = pickTemplateForInvoice(invoice, templates);
                const latestReminder = (data.reminderLogs ?? []).find(
                  (l) => l.invoiceId === invoice.id
                );
                const bankSummary = settings.payments.bankName
                  ? `${settings.payments.bankName}${settings.payments.accountNumber ? ` (${settings.payments.accountNumber})` : ''}`
                  : settings.country === 'UG' && settings.payments.mobileMoneyNumber
                  ? `Mobile Money ${settings.payments.mobileMoneyNumber}`
                  : `${settings.businessName} office`;

                const waMessage = matchedTpl
                  ? renderReminderTemplate(matchedTpl.body, {
                      payerName: invoice.payerName,
                      learnerName: learner?.fullName ?? 'your learner',
                      invoiceNumber: invoice.invoiceNumber,
                      amount: formatMoney(balance, settings.country),
                      dueDate: invoice.dueDate,
                      schoolName: settings.businessName,
                      bankDetails: bankSummary,
                    })
                  : status === 'Overdue'
                  ? `Hello ${invoice.payerName}, invoice ${invoice.invoiceNumber} for ${learner?.fullName ?? 'your learner'} is overdue by ${formatMoney(balance, settings.country)} (due ${invoice.dueDate}). Please share proof of payment or pay via ${bankSummary}.`
                  : `Hello ${invoice.payerName}, here is invoice ${invoice.invoiceNumber} from ${settings.businessName} for ${learner?.fullName ?? 'your learner'}: ${formatMoney(balance, settings.country)} due ${invoice.dueDate}.`;

                const handleRowWhatsApp = () => {
                  const now = new Date().toISOString();
                  const entry: FeeReminderLog = {
                    id: uid('rem'),
                    invoiceId: invoice.id,
                    invoiceNumber: invoice.invoiceNumber,
                    learnerName: learner?.fullName ?? 'Learner',
                    payerName: invoice.payerName,
                    payerPhone: invoice.payerPhone,
                    templateId: matchedTpl?.id ?? 'tpl_manual',
                    templateName: matchedTpl?.name ?? 'Manual invoice message',
                    trigger: matchedTpl?.trigger ?? 'manual',
                    messagePreview: waMessage,
                    status: 'sent',
                    channel: 'whatsapp_link',
                    createdAt: now,
                    updatedAt: now,
                  };
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      whatsappBundleRemaining:
                        prev.settings.whatsappBundleRemaining > 0
                          ? prev.settings.whatsappBundleRemaining - 1
                          : 0,
                    },
                    reminderLogs: [entry, ...(prev.reminderLogs ?? [])].slice(0, 100),
                  }));
                  onNotify(`Logged WhatsApp reminder for ${invoice.invoiceNumber}.`);
                };

                return (
                  <tr key={invoice.id} className="hover:bg-[#F7F8FA]">
                    <td className="py-3 px-4">
                      <div className="font-mono-num font-medium text-[#0F172A]">{invoice.invoiceNumber}</div>
                      <div className="text-xs text-[#64748B]">
                        {invoice.term} · {invoice.cadence === 'month' ? 'Monthly' : 'Termly'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A]">{learner?.fullName || 'Learner'}</div>
                      <div className="text-xs text-[#64748B]">
                        Payer: {invoice.payerName} · <span className="font-mono-num">{invoice.payerPhone}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#475569]">{invoice.dueDate}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#475569]">
                      {formatMoney(invoice.amountDue, settings.country)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F172A]">
                      {formatMoney(balance, settings.country)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          status === 'Overdue'
                            ? 'text-[#B91C1C]'
                            : status === 'Paid'
                            ? 'text-[#15803D]'
                            : status === 'Draft' || status === 'Part-paid'
                            ? 'text-[#B45309]'
                            : 'text-[#475569]'
                        }
                      >
                        {status}
                      </span>
                      {latestReminder && (
                        <div className="text-[10px] font-normal text-[#64748B] mt-0.5 capitalize">
                          WA: {latestReminder.status}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => approveInvoice(invoice.id, invoice.learnerId)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Approve
                          </button>
                        )}
                        {status !== 'Draft' && balance > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPayingInvoiceId(invoice.id);
                                setPayAmount(String(balance));
                                setPayMethod(profile.paymentMethods[0]);
                                setPayRef('');
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Pay
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCreditInvoiceId(invoice.id);
                                setCreditAmount('');
                                setCreditReason('Fee adjustment / sibling discount');
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg cursor-pointer whitespace-nowrap"
                              title="Issue credit note"
                            >
                              Credit
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenPrint({ type: 'invoice', invoice })}
                          title="Print invoice"
                          className="p-1.5 text-[#475569] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPrint({
                              type: 'family_statement',
                              guardianId: learner?.guardianIds[0],
                              payerName: invoice.payerName,
                              payerPhone: invoice.payerPhone,
                            })
                          }
                          title="Print family statement"
                          className="p-1.5 text-[#475569] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        {status !== 'Draft' && balance > 0 && (
                          <a
                            href={buildWhatsAppUrl(invoice.payerPhone, waMessage, profile.phoneCountryCode)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={handleRowWhatsApp}
                            title="Send reminder on WhatsApp & log delivery"
                            className="p-1.5 text-[#475569] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Record payment slide-over */}
      {activePayRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
          onClick={() => setPayingInvoiceId(null)}
        >
          <form
            onSubmit={handleRecordPayment}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-5 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Record payment
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5 font-mono-num">
                  {activePayRow.invoice.invoiceNumber} · Balance {formatMoney(activePayRow.balance, settings.country)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingInvoiceId(null)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#0F172A]">
                  Amount ({profile.currencyCode}) — part payments allowed
                </label>
                <input
                  type="number"
                  min={1}
                  max={activePayRow.balance}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#0F172A]">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                >
                  {profile.paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#0F172A]">
                  External POS / cash box (optional)
                </label>
                <select
                  value={payPosProvider}
                  onChange={(e) => setPayPosProvider(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                >
                  {POS_PROVIDER_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#0F172A]">
                  Reference / receipt number
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder={settings.country === 'UG' ? 'e.g. MOMO-44109 or CASH-12' : 'e.g. YOCO-44109 or EFT-12'}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingInvoiceId(null)}
                className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Save payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Termly / Monthly Invoice slide-over */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateInvoice}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-5 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">New fee invoice</h2>
                <p className="text-xs text-[#64748B] mt-0.5">Choose a termly or monthly billing period.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#0F172A]">Learner</label>
                <select
                  value={newLearnerId}
                  onChange={(e) => {
                    setNewLearnerId(e.target.value);
                    const enr = data.enrolments.find((x) => x.learnerId === e.target.value);
                    if (enr?.feeAmount) setNewAmount(String(enr.feeAmount));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                >
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#0F172A]">Billing schedule</label>
                  <select
                    value={newCadence}
                    onChange={(e) => {
                      const c = e.target.value as FeeCadence;
                      setNewCadence(c);
                      setNewPeriod(c === 'month' ? MONTHS[new Date().getMonth()] : profile.terms[0]);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    <option value="month">Monthly</option>
                    <option value="term">Termly</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#0F172A]">Period</label>
                  <select
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    {(newCadence === 'month' ? MONTHS : profile.terms).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#0F172A]">Amount ({profile.currencyCode})</label>
                  <input
                    type="number"
                    min={1}
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#0F172A]">Due date</label>
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Create draft invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Credit Note Modal */}
      {creditInvoiceId && (() => {
        const target = rows.find((r) => r.invoice.id === creditInvoiceId);
        if (!target) return null;
        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
            onClick={() => setCreditInvoiceId(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Math.round((Number(creditAmount) || 0) * 100) / 100;
                if (!(amt > 0) || amt > target.balance + 0.005) return;
                const creditNum = `CN-${settings.currentYear}-${Math.floor(100 + Math.random() * 900)}`;
                onUpdateData((prev) => {
                  const updated = prev.invoices.map((i) => {
                    if (i.id !== target.invoice.id) return i;
                    const creditNotes = [
                      ...(i.creditNotes ?? []),
                      {
                        id: uid('cn'),
                        creditNumber: creditNum,
                        amount: amt,
                        reason: creditReason.trim() || 'Adjustment',
                        date: todayIso(0),
                      },
                    ];
                    const paid = getInvoicePaidTotal(i);
                    const credited = creditNotes.reduce((s, c) => s + c.amount, 0);
                    return {
                      ...i,
                      creditNotes,
                      status: paid + credited >= i.amountDue - 0.005 ? ('paid' as const) : i.status,
                    };
                  });
                  return { ...prev, invoices: updated };
                });
                setCreditInvoiceId(null);
                setCreditAmount('');
                onNotify(`Issued credit note ${creditNum} for ${formatMoney(amt, settings.country)}.`);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-4 overflow-y-auto"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">Issue credit note</h2>
                  <p className="text-xs text-[#64748B] font-mono-num">
                    {target.invoice.invoiceNumber} · Max {formatMoney(target.balance, settings.country)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreditInvoiceId(null)}
                  className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Credit amount ({profile.currencyCode})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={target.balance}
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Reason</label>
                  <input
                    type="text"
                    value={creditReason}
                    onChange={(e) => setCreditReason(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreditInvoiceId(null)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Issue credit note
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};
