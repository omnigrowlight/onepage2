import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileCheck2,
  ListPlus,
  Receipt,
  ScanLine,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import {
  CONTRACT_CYCLE_LABELS,
  createDefaultContracts,
  getDaysUntil,
} from '../data/contractsConfig';
import {
  getInvoiceBalance,
  isInvoiceOverdue,
  todayIso,
  uid,
} from '../store/storage';
import type { AiWorkspaceActionKind } from '../types/ai';
import type {
  ContractRecord,
  OmniGrowData,
  PayableBill,
  WorkspaceTab,
} from '../types/omnigrow';

interface FinanceIntelligenceViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onRunAiAction?: (action: AiWorkspaceActionKind) => void;
  onNotify: (msg: string) => void;
}

type IntelSection =
  | 'agreements'
  | 'collections'
  | 'duplicates'
  | 'renewals'
  | 'budgets';

interface AgreementAuditRow {
  id: string;
  learnerOrClient: string;
  payerName: string;
  reference: string;
  issueType: 'amount_mismatch' | 'missing_agreement' | 'unbilled_enrolment' | 'matched';
  expectedAmount: number;
  invoicedAmount: number;
  variance: number;
  note: string;
}

interface BillAnomalyRow {
  id: string;
  bill: PayableBill;
  issueType: 'exact_duplicate' | 'near_duplicate' | 'amount_spike' | 'missing_scan' | 'overdue_unpaid';
  severity: 'urgent' | 'attention';
  detail: string;
  matchedBillNumber?: string;
}

interface RenewalRow {
  contract: ContractRecord;
  daysToExpiry: number;
  daysToNotice: number;
  annualizedValue: number;
  urgency: 'overdue' | 'notice_due' | 'soon' | 'watch';
}

function normalizeText(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function annualizedContractValue(contract: ContractRecord): number {
  const val = Math.max(0, Number(contract.value) || 0);
  switch (contract.billingCycle) {
    case 'monthly':
      return val * 12;
    case 'termly':
      return val * 3;
    case 'annual':
      return val;
    default:
      return val;
  }
}

function daysBetweenIso(a: string, b: string): number {
  const t1 = new Date(`${a.slice(0, 10)}T00:00:00Z`).getTime();
  const t2 = new Date(`${b.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 9999;
  return Math.abs(Math.round((t1 - t2) / (1000 * 60 * 60 * 24)));
}

const DEFAULT_SCHOOL_CATEGORIES = [
  'Stationery & books',
  'Utilities',
  'Maintenance',
  'Cleaning & catering',
  'Software / IT',
  'Domain & hosting',
  'Other',
];

const DEFAULT_SALON_CATEGORIES = [
  'Salon stock',
  'Hair & nails consumables',
  'Rent & utilities',
  'Staff commissions',
  'Marketing',
  'Software / IT',
  'Domain & hosting',
  'Other',
];

export const FinanceIntelligenceView: React.FC<FinanceIntelligenceViewProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onRunAiAction,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const country = settings.country;
  const today = todayIso(0);

  const [section, setSection] = useState<IntelSection>('agreements');
  const [vatRate, setVatRate] = useState<number>(isSchool ? 20 : 15);
  const [vatMode, setVatMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [addedTaskKeys, setAddedTaskKeys] = useState<Record<string, boolean>>({});
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [cashDraft, setCashDraft] = useState<string>(
    String(data.openingCashBalance ?? 0)
  );
  const [collectionWeightPct, setCollectionWeightPct] = useState<number>(85);

  const bills = useMemo(() => data.bills ?? [], [data.bills]);
  const contracts = useMemo(
    () =>
      data.contracts ??
      createDefaultContracts(settings.sector, settings.country, settings.businessName),
    [data.contracts, settings.sector, settings.country, settings.businessName]
  );
  const reminderLogs = useMemo(() => data.reminderLogs ?? [], [data.reminderLogs]);
  const savedBudgets = useMemo(() => data.expenseBudgets ?? {}, [data.expenseBudgets]);

  // -------------------------------------------------------------------------
  // 1. Verify Fees vs Parent Agreements (+ VAT Impact Estimator)
  // -------------------------------------------------------------------------
  const agreementRows = useMemo<AgreementAuditRow[]>(() => {
    const rows: AgreementAuditRow[] = [];

    if (isSchool) {
      const parentContracts = contracts.filter(
        (c) =>
          (c.category === 'enrolment_agreement' || c.category === 'payment_plan') &&
          c.status !== 'terminated'
      );

      for (const enr of data.enrolments.filter((e) => e.status === 'active')) {
        const learner = data.learners.find((l) => l.id === enr.learnerId);
        const feePlan = data.feePlans.find((fp) => fp.id === enr.feePlanId);
        const matchedInv = data.invoices.find(
          (i) => i.enrolmentId === enr.id || (i.learnerId === enr.learnerId && i.term === enr.term && i.year === enr.year)
        );
        const matchedContract = parentContracts.find((c) => {
          const cp = normalizeText(c.counterpartyName);
          return (
            (learner?.payerName && cp.includes(normalizeText(learner.payerName))) ||
            (learner?.fullName && normalizeText(c.title).includes(normalizeText(learner.fullName))) ||
            (learner?.fullName && normalizeText(c.bodyText).includes(normalizeText(learner.fullName)))
          );
        });

        const expectedAmount =
          matchedContract && matchedContract.value > 0
            ? matchedContract.value
            : Number(enr.feeAmount) || Number(feePlan?.amount) || 0;
        const invoicedAmount = matchedInv ? Number(matchedInv.amountDue) || 0 : 0;
        const variance = invoicedAmount - expectedAmount;

        if (!matchedInv) {
          rows.push({
            id: `unbilled-${enr.id}`,
            learnerOrClient: learner?.fullName ?? 'Learner',
            payerName: learner?.payerName ?? '—',
            reference: `${enr.gradeLabel} · ${enr.term}`,
            issueType: 'unbilled_enrolment',
            expectedAmount,
            invoicedAmount: 0,
            variance: -expectedAmount,
            note: 'Active enrolment has no fee invoice raised for this term.',
          });
        } else if (Math.abs(variance) >= 1) {
          rows.push({
            id: `mismatch-${enr.id}`,
            learnerOrClient: learner?.fullName ?? 'Learner',
            payerName: matchedInv.payerName,
            reference: matchedInv.invoiceNumber,
            issueType: 'amount_mismatch',
            expectedAmount,
            invoicedAmount,
            variance,
            note: matchedContract
              ? `Invoice differs from ${matchedContract.referenceCode} (${CONTRACT_CYCLE_LABELS[matchedContract.billingCycle]}).`
              : `Invoice differs from enrolled ${enr.feePlanName} fee schedule.`,
          });
        } else if (!matchedContract || matchedContract.status !== 'active') {
          rows.push({
            id: `missing-agr-${enr.id}`,
            learnerOrClient: learner?.fullName ?? 'Learner',
            payerName: matchedInv.payerName,
            reference: matchedInv.invoiceNumber,
            issueType: 'missing_agreement',
            expectedAmount,
            invoicedAmount,
            variance: 0,
            note: matchedContract
              ? `Agreement ${matchedContract.referenceCode} is ${matchedContract.status.replace('_', ' ')} (not signed/active).`
              : 'No signed parent/enrolment agreement linked to this payer.',
          });
        } else {
          rows.push({
            id: `ok-${enr.id}`,
            learnerOrClient: learner?.fullName ?? 'Learner',
            payerName: matchedInv.payerName,
            reference: `${matchedInv.invoiceNumber} · ${matchedContract.referenceCode}`,
            issueType: 'matched',
            expectedAmount,
            invoicedAmount,
            variance: 0,
            note: 'Invoice matches active signed parent agreement.',
          });
        }
      }
    } else {
      // Salon/services equivalent: bookings vs services & client agreements
      const serviceContracts = contracts.filter((c) => c.status !== 'terminated');
      for (const bk of data.bookings.slice(0, 40)) {
        const client = data.clients.find((c) => c.id === bk.clientId);
        const svc = data.services.find((s) => s.id === bk.serviceId);
        const expectedAmount = Number(svc?.price ?? bk.price) || 0;
        const invoicedAmount = Number(bk.price) || 0;
        const variance = invoicedAmount - expectedAmount;
        const hasContract = serviceContracts.some((c) =>
          client?.fullName
            ? normalizeText(c.counterpartyName).includes(normalizeText(client.fullName))
            : false
        );

        rows.push({
          id: `bk-${bk.id}`,
          learnerOrClient: client?.fullName ?? 'Client',
          payerName: bk.serviceName,
          reference: bk.date,
          issueType:
            Math.abs(variance) >= 1
              ? 'amount_mismatch'
              : bk.depositRequired > 0 && !hasContract && bk.depositStatus !== 'paid'
                ? 'missing_agreement'
                : 'matched',
          expectedAmount,
          invoicedAmount,
          variance,
          note:
            Math.abs(variance) >= 1
              ? `Booking price differs from standard ${svc?.name ?? 'service'} rate.`
              : bk.depositRequired > 0 && !hasContract && bk.depositStatus !== 'paid'
                ? 'Deposit required without linked agreement or confirmed payment.'
                : 'Matches standard rate card.',
        });
      }
    }

    const order: Record<AgreementAuditRow['issueType'], number> = {
      amount_mismatch: 0,
      unbilled_enrolment: 1,
      missing_agreement: 2,
      matched: 3,
    };
    return rows.sort((a, b) => order[a.issueType] - order[b.issueType]);
  }, [isSchool, contracts, data.enrolments, data.learners, data.feePlans, data.invoices, data.bookings, data.clients, data.services]);

  const agreementIssues = agreementRows.filter((r) => r.issueType !== 'matched');
  const totalFeeBase = useMemo(() => {
    if (isSchool) {
      return data.invoices.reduce((s, inv) => s + (Number(inv.amountDue) || 0), 0);
    }
    return data.bookings.reduce((s, b) => s + (Number(b.price) || 0), 0);
  }, [isSchool, data.invoices, data.bookings]);

  const vatEstimate = useMemo(() => {
    if (vatRate <= 0) return { net: totalFeeBase, vat: 0, gross: totalFeeBase };
    if (vatMode === 'exclusive') {
      const vat = (totalFeeBase * vatRate) / 100;
      return { net: totalFeeBase, vat, gross: totalFeeBase + vat };
    }
    const net = totalFeeBase / (1 + vatRate / 100);
    return { net, vat: totalFeeBase - net, gross: totalFeeBase };
  }, [totalFeeBase, vatRate, vatMode]);

  // -------------------------------------------------------------------------
  // 2. Payment Collection, Reconciliation & Reminders
  // -------------------------------------------------------------------------
  const collections = useMemo(() => {
    if (isSchool) {
      const expected = data.invoices.reduce((s, inv) => s + (Number(inv.amountDue) || 0), 0);
      const collected = data.invoices.reduce(
        (s, inv) =>
          s + (inv.payments ?? []).reduce((ps, p) => ps + (Number(p.amount) || 0), 0),
        0
      );
      const outstanding = data.invoices.reduce((s, inv) => s + getInvoiceBalance(inv), 0);
      const overdueInvoices = data.invoices.filter((inv) => isInvoiceOverdue(inv));
      const overdueAmount = overdueInvoices.reduce((s, inv) => s + getInvoiceBalance(inv), 0);
      const unremindedOverdue = overdueInvoices.filter(
        (inv) => !reminderLogs.some((r) => r.invoiceId === inv.id)
      );
      const paymentsMissingRef = data.invoices.flatMap((inv) =>
        (inv.payments ?? [])
          .filter((p) => !p.reference || !p.reference.trim())
          .map((p) => ({ invoiceNumber: inv.invoiceNumber, payerName: inv.payerName, amount: p.amount, date: p.date }))
      );
      const collectionRate = expected > 0 ? Math.round((collected / expected) * 100) : 0;

      return {
        expected,
        collected,
        outstanding,
        overdueCount: overdueInvoices.length,
        overdueAmount,
        unremindedOverdue,
        paymentsMissingRef,
        collectionRate,
        partPaidCount: data.invoices.filter((i) => i.status === 'part_paid').length,
      };
    }

    const expected = data.bookings.reduce((s, b) => s + (Number(b.price) || 0), 0);
    const collected = data.bookings.reduce(
      (s, b) => s + (b.payments ?? []).reduce((ps, p) => ps + (Number(p.amount) || 0), 0),
      0
    );
    const outstanding = Math.max(0, expected - collected);
    const unpaidBookings = data.bookings.filter((b) => {
      const paid = (b.payments ?? []).reduce((ps, p) => ps + (Number(p.amount) || 0), 0);
      return paid < b.price;
    });
    return {
      expected,
      collected,
      outstanding,
      overdueCount: unpaidBookings.length,
      overdueAmount: outstanding,
      unremindedOverdue: [],
      paymentsMissingRef: data.bookings.flatMap((b) =>
        (b.payments ?? [])
          .filter((p) => !p.reference || !p.reference.trim())
          .map((p) => ({ invoiceNumber: b.serviceName, payerName: data.clients.find((c) => c.id === b.clientId)?.fullName ?? 'Client', amount: p.amount, date: p.date }))
      ),
      collectionRate: expected > 0 ? Math.round((collected / expected) * 100) : 0,
      partPaidCount: unpaidBookings.filter((b) => b.payments.length > 0).length,
    };
  }, [isSchool, data.invoices, data.bookings, data.clients, reminderLogs]);

  // -------------------------------------------------------------------------
  // 3. Duplicate & Discrepant Supplier Invoices
  // -------------------------------------------------------------------------
  const billAnomalies = useMemo<BillAnomalyRow[]>(() => {
    const out: BillAnomalyRow[] = [];
    const seenPairs = new Set<string>();

    // Compute per-category average for anomaly detection
    const catTotals: Record<string, { sum: number; count: number }> = {};
    for (const b of bills) {
      if (b.status === 'rejected') continue;
      if (!catTotals[b.category]) catTotals[b.category] = { sum: 0, count: 0 };
      catTotals[b.category].sum += Number(b.amount) || 0;
      catTotals[b.category].count += 1;
    }

    for (let i = 0; i < bills.length; i++) {
      const b = bills[i];
      if (b.status === 'rejected') continue;
      const supA = normalizeText(b.supplierName);
      const refA = normalizeText(b.supplierInvoiceRef);

      for (let j = i + 1; j < bills.length; j++) {
        const other = bills[j];
        if (other.status === 'rejected') continue;
        const supB = normalizeText(other.supplierName);
        const refB = normalizeText(other.supplierInvoiceRef);

        if (supA && supA === supB) {
          if (refA && refA === refB) {
            const pairKey = [b.id, other.id].sort().join(':');
            if (!seenPairs.has(pairKey)) {
              seenPairs.add(pairKey);
              out.push({
                id: `dup-ref-${pairKey}`,
                bill: b,
                issueType: 'exact_duplicate',
                severity: 'urgent',
                matchedBillNumber: other.billNumber,
                detail: `Same supplier & invoice reference (${b.supplierInvoiceRef}) as ${other.billNumber}.`,
              });
            }
          } else if (
            Math.abs((Number(b.amount) || 0) - (Number(other.amount) || 0)) < 0.01 &&
            daysBetweenIso(b.dueDate, other.dueDate) <= 14
          ) {
            const pairKey = [b.id, other.id].sort().join(':');
            if (!seenPairs.has(pairKey)) {
              seenPairs.add(pairKey);
              out.push({
                id: `dup-amt-${pairKey}`,
                bill: b,
                issueType: 'near_duplicate',
                severity: 'urgent',
                matchedBillNumber: other.billNumber,
                detail: `Identical amount (${formatMoney(b.amount, country)}) to ${other.billNumber} within 14 days.`,
              });
            }
          }
        }
      }

      const catStat = catTotals[b.category];
      if (catStat && catStat.count >= 2) {
        const otherAvg = (catStat.sum - (Number(b.amount) || 0)) / (catStat.count - 1);
        if (otherAvg > 0 && b.amount >= otherAvg * 2) {
          out.push({
            id: `spike-${b.id}`,
            bill: b,
            issueType: 'amount_spike',
            severity: 'attention',
            detail: `${formatMoney(b.amount, country)} is ${(b.amount / otherAvg).toFixed(1)}× the average in ${b.category} (${formatMoney(Math.round(otherAvg), country)}).`,
          });
        }
      }

      if (!b.sourceDocRef) {
        out.push({
          id: `noscan-${b.id}`,
          bill: b,
          issueType: 'missing_scan',
          severity: 'attention',
          detail: 'No OCR-scanned invoice or receipt linked (sourceDocRef missing).',
        });
      }

      const paid = (b.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
      if (b.status !== 'paid' && paid < b.amount && b.dueDate < today) {
        out.push({
          id: `ovd-${b.id}`,
          bill: b,
          issueType: 'overdue_unpaid',
          severity: 'urgent',
          detail: `Past due date (${b.dueDate}) with ${formatMoney(b.amount - paid, country)} unpaid.`,
        });
      }
    }

    return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'urgent' ? -1 : 1));
  }, [bills, country, today]);

  const duplicateCount = billAnomalies.filter(
    (a) => a.issueType === 'exact_duplicate' || a.issueType === 'near_duplicate'
  ).length;

  // -------------------------------------------------------------------------
  // 4. Supplier Contract & Renewal Deadline Radar
  // -------------------------------------------------------------------------
  const renewalRows = useMemo<RenewalRow[]>(() => {
    return contracts
      .filter((c) => c.status !== 'terminated')
      .map((contract) => {
        const daysToExpiry = getDaysUntil(contract.endDate);
        const daysToNotice = daysToExpiry - (contract.noticePeriodDays || 0);
        const urgency: RenewalRow['urgency'] =
          daysToExpiry < 0
            ? 'overdue'
            : daysToNotice <= 30
              ? 'notice_due'
              : daysToExpiry <= 60
                ? 'soon'
                : 'watch';
        return {
          contract,
          daysToExpiry,
          daysToNotice,
          annualizedValue: annualizedContractValue(contract),
          urgency,
        };
      })
      .sort((a, b) => a.daysToNotice - b.daysToNotice);
  }, [contracts]);

  const urgentRenewalsCount = renewalRows.filter(
    (r) => r.urgency === 'overdue' || r.urgency === 'notice_due' || r.urgency === 'soon'
  ).length;
  const totalCommittedAnnual = renewalRows
    .filter((r) => r.contract.category === 'supplier_sla' || r.contract.category === 'facility_hire')
    .reduce((s, r) => s + r.annualizedValue, 0);

  // -------------------------------------------------------------------------
  // 5. Budget vs Actual Expenditure & 90-Day Cash Flow Forecast
  // -------------------------------------------------------------------------
  const budgetRows = useMemo(() => {
    const baseCats = isSchool ? DEFAULT_SCHOOL_CATEGORIES : DEFAULT_SALON_CATEGORIES;
    const catSet = new Set<string>(baseCats);
    for (const b of bills) {
      if (b.category) catSet.add(b.category);
    }
    for (const k of Object.keys(savedBudgets)) {
      catSet.add(k);
    }

    return Array.from(catSet).map((category) => {
      const actual = bills
        .filter((b) => b.status !== 'rejected' && b.category === category)
        .reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const budget = Math.max(0, Number(savedBudgets[category]) || 0);
      const variance = budget > 0 ? budget - actual : 0;
      const pct = budget > 0 ? Math.min(200, Math.round((actual / budget) * 100)) : 0;
      return { category, actual, budget, variance, pct };
    });
  }, [isSchool, bills, savedBudgets]);

  const totalActualSpend = budgetRows.reduce((s, r) => s + r.actual, 0);
  const totalBudget = budgetRows.reduce((s, r) => s + r.budget, 0);

  const cashFlowBuckets = useMemo(() => {
    const weight = Math.max(0, Math.min(100, collectionWeightPct)) / 100;
    const buckets = [
      { label: 'Days 1–30', min: -9999, max: 30, inflows: 0, outflows: 0 },
      { label: 'Days 31–60', min: 31, max: 60, inflows: 0, outflows: 0 },
      { label: 'Days 61–90', min: 61, max: 90, inflows: 0, outflows: 0 },
    ];

    const addToBucket = (days: number, type: 'inflows' | 'outflows', amount: number) => {
      if (amount <= 0) return;
      const target =
        days <= 30 ? buckets[0] : days <= 60 ? buckets[1] : days <= 90 ? buckets[2] : null;
      if (target) target[type] += amount;
    };

    if (isSchool) {
      for (const inv of data.invoices) {
        const bal = getInvoiceBalance(inv);
        if (bal <= 0) continue;
        addToBucket(getDaysUntil(inv.dueDate), 'inflows', bal * weight);
      }
    } else {
      for (const bk of data.bookings) {
        const paid = (bk.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
        const bal = Math.max(0, (Number(bk.price) || 0) - paid);
        if (bal <= 0) continue;
        addToBucket(getDaysUntil(bk.date), 'inflows', bal * weight);
      }
    }

    for (const b of bills) {
      if (b.status === 'paid' || b.status === 'rejected') continue;
      const paid = (b.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const bal = Math.max(0, (Number(b.amount) || 0) - paid);
      addToBucket(getDaysUntil(b.dueDate), 'outflows', bal);
    }

    for (const r of renewalRows) {
      if (r.contract.status !== 'active') continue;
      if (r.contract.category !== 'supplier_sla' && r.contract.category !== 'facility_hire') {
        continue;
      }
      if (r.contract.billingCycle === 'monthly') {
        const amt = Number(r.contract.value) || 0;
        buckets[0].outflows += amt;
        buckets[1].outflows += amt;
        buckets[2].outflows += amt;
      } else if (r.daysToExpiry >= 0 && r.daysToExpiry <= 90) {
        addToBucket(r.daysToExpiry, 'outflows', Number(r.contract.value) || 0);
      }
    }

    let running = Number(data.openingCashBalance) || 0;
    return buckets.map((b) => {
      const net = b.inflows - b.outflows;
      running += net;
      return { ...b, net, closingBalance: running };
    });
  }, [isSchool, data.invoices, data.bookings, bills, renewalRows, collectionWeightPct, data.openingCashBalance]);

  const maxBarValue = Math.max(
    1,
    ...cashFlowBuckets.flatMap((b) => [b.inflows, b.outflows])
  );

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  const handleCreateTask = (key: string, text: string) => {
    if (addedTaskKeys[key]) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [{ id: uid('tsk'), text, done: false }, ...prev.tasks],
    }));
    setAddedTaskKeys((prev) => ({ ...prev, [key]: true }));
    onNotify('Follow-up task added to your CRM task list.');
  };

  const handleQueueOverdueReminders = () => {
    if (!isSchool || collections.unremindedOverdue.length === 0) return;
    const now = new Date().toISOString();
    const newLogs = collections.unremindedOverdue.map((inv) => {
      const lrn = data.learners.find((l) => l.id === inv.learnerId);
      const bal = getInvoiceBalance(inv);
      return {
        id: uid('rem'),
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        learnerName: lrn?.fullName ?? inv.payerName,
        payerName: inv.payerName,
        payerPhone: inv.payerPhone,
        templateId: 'intel-overdue',
        templateName: 'Finance Intelligence Overdue Notice',
        trigger: 'overdue_1d' as const,
        messagePreview: `Friendly reminder: ${inv.invoiceNumber} has an overdue balance of ${formatMoney(bal, country)} due ${inv.dueDate}.`,
        status: 'queued' as const,
        channel: 'whatsapp_link' as const,
        createdAt: now,
        updatedAt: now,
      };
    });

    onUpdateData((prev) => ({
      ...prev,
      reminderLogs: [...newLogs, ...(prev.reminderLogs ?? [])],
    }));
    onNotify(`Queued ${newLogs.length} overdue reminder${newLogs.length === 1 ? '' : 's'} in Invoices & Reminders.`);
  };

  const handleSaveBudget = (category: string) => {
    const raw = budgetDrafts[category];
    const value = Math.max(0, Number(raw) || 0);
    onUpdateData((prev) => ({
      ...prev,
      expenseBudgets: {
        ...(prev.expenseBudgets ?? {}),
        [category]: value,
      },
    }));
    onNotify(`Saved budget for ${category}: ${formatMoney(value, country)}.`);
  };

  const handleSaveOpeningCash = () => {
    const val = Number(cashDraft) || 0;
    onUpdateData((prev) => ({
      ...prev,
      openingCashBalance: val,
    }));
    onNotify(`Updated opening cash balance to ${formatMoney(val, country)}.`);
  };

  const tabs: { id: IntelSection; label: string; count?: number; urgent?: boolean }[] = [
    {
      id: 'agreements',
      label: isSchool ? 'Fee vs. agreements' : 'Rates & agreements',
      count: agreementIssues.length || undefined,
      urgent: agreementIssues.some((r) => r.issueType === 'amount_mismatch'),
    },
    {
      id: 'collections',
      label: 'Collection & reminders',
      count: collections.overdueCount || undefined,
      urgent: collections.overdueCount > 0,
    },
    {
      id: 'duplicates',
      label: 'Bill discrepancies',
      count: billAnomalies.length || undefined,
      urgent: duplicateCount > 0,
    },
    {
      id: 'renewals',
      label: 'Contract renewals',
      count: urgentRenewalsCount || undefined,
      urgent: renewalRows.some((r) => r.urgency === 'overdue' || r.urgency === 'notice_due'),
    },
    {
      id: 'budgets',
      label: 'Budgets & cash flow',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {isSchool
              ? 'Fee verification, VAT impact, supplier audit, renewal radar & cash flow'
              : 'Rate audit, collection tracking, supplier duplicates, renewals & cash flow'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Finance intelligence
          </h1>
          <p className="text-xs text-[#475569] max-w-2xl">
            Live controls over your real agreements, invoices, OCR-scanned supplier bills, and budgets — turning stored documents into immediate revenue protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Scan bill / doc
          </button>
          {onRunAiAction && (
            <button
              type="button"
              onClick={() => onRunAiAction('bill_audit')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Run AI audit
            </button>
          )}
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-[#E4E7EC] rounded-2xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] overflow-hidden">
        <div className="p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Agreement alerts</p>
          <p className={`mt-1 font-mono-num text-xl font-bold ${agreementIssues.length > 0 ? 'text-[#B45309]' : 'text-[#0F5C4D]'}`}>
            {agreementIssues.length}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">
            {agreementRows.length} checked
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Fee collection rate</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#0F172A]">
            {collections.collectionRate}%
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">
            {formatMoney(collections.overdueAmount, country)} overdue
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Duplicate bills</p>
          <p className={`mt-1 font-mono-num text-xl font-bold ${duplicateCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F5C4D]'}`}>
            {duplicateCount}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">
            {billAnomalies.length} total flags
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Renewals ≤ 60 days</p>
          <p className={`mt-1 font-mono-num text-xl font-bold ${urgentRenewalsCount > 0 ? 'text-[#B45309]' : 'text-[#0F172A]'}`}>
            {urgentRenewalsCount}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">
            {formatMoney(totalCommittedAnnual, country)} / yr
          </p>
        </div>
        <div className="p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium text-[#64748B]">90-day net flow</p>
          <p
            className={`mt-1 font-mono-num text-xl font-bold ${
              cashFlowBuckets.reduce((s, b) => s + b.net, 0) >= 0
                ? 'text-[#0F5C4D]'
                : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(
              cashFlowBuckets.reduce((s, b) => s + b.net, 0),
              country
            )}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">
            Closing {formatMoney(cashFlowBuckets[2]?.closingBalance ?? 0, country)}
          </p>
        </div>
      </div>

      {/* Section Nav Tabs */}
      <div className="border-b border-[#E4E7EC] flex flex-wrap gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'border-[#0F5C4D] text-[#0F5C4D]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num ${
                    tab.urgent
                      ? 'bg-[#FEF2F2] text-[#B91C1C]'
                      : 'bg-[#F2F4F7] text-[#475569]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: FEE VS PARENT AGREEMENTS + VAT IMPACT */}
      {section === 'agreements' && (
        <div className="space-y-5">
          {/* VAT Exposure Estimator */}
          <div className="bg-white border border-[#C6DDD7] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {isSchool ? 'School fees VAT impact estimator (UK 20% ready)' : 'Tax / VAT fee estimator'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Model VAT exposure across your current fee book ({formatMoney(totalFeeBase, country)}) without altering issued invoices.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                {[0, 15, 18, 20].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setVatRate(rate)}
                    className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer ${
                      vatRate === rate
                        ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                        : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#0F5C4D]'
                    }`}
                  >
                    {rate === 20 ? '20% UK VAT' : rate === 0 ? '0% Exempt' : `${rate}%`}
                  </button>
                ))}
                <select
                  value={vatMode}
                  onChange={(e) => setVatMode(e.target.value as 'exclusive' | 'inclusive')}
                  className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#0F172A]"
                >
                  <option value="exclusive">Exclusive (add on top)</option>
                  <option value="inclusive">Inclusive (absorb in fee)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 shrink-0 text-right">
              <div className="rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] px-3.5 py-2.5">
                <p className="text-[10px] uppercase text-[#64748B]">Net fees</p>
                <p className="font-mono-num text-sm font-bold text-[#0F172A] mt-0.5">
                  {formatMoney(Math.round(vatEstimate.net), country)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] px-3.5 py-2.5">
                <p className="text-[10px] uppercase text-[#92400E]">VAT ({vatRate}%)</p>
                <p className="font-mono-num text-sm font-bold text-[#92400E] mt-0.5">
                  {formatMoney(Math.round(vatEstimate.vat), country)}
                </p>
              </div>
              <div className="rounded-xl bg-[#EAF3F1] border border-[#C6DDD7] px-3.5 py-2.5">
                <p className="text-[10px] uppercase text-[#0F5C4D]">Gross total</p>
                <p className="font-mono-num text-sm font-bold text-[#0F5C4D] mt-0.5">
                  {formatMoney(Math.round(vatEstimate.gross), country)}
                </p>
              </div>
            </div>
          </div>

          {/* Agreement Match Table */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {isSchool ? 'Fee invoices vs. parent agreements' : 'Booking rates vs. standard price list'}
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Flags billing mismatches, missing signed contracts, and unbilled enrolments.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('contracts')}
                  className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Open contracts <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {agreementRows.length === 0 ? (
              <p className="p-8 text-xs text-[#64748B] text-center">
                No active {isSchool ? 'enrolments' : 'bookings'} to audit yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                      <th className="py-3 px-4">{isSchool ? 'Learner / Payer' : 'Client / Service'}</th>
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4 text-right">Agreed</th>
                      <th className="py-3 px-4 text-right">Invoiced</th>
                      <th className="py-3 px-4 text-right">Variance</th>
                      <th className="py-3 px-4">Status &amp; finding</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {agreementRows.map((row) => {
                      const done = Boolean(addedTaskKeys[row.id]);
                      const isOk = row.issueType === 'matched';
                      return (
                        <tr key={row.id} className="hover:bg-[#F7F8FA]/60">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F172A]">{row.learnerOrClient}</p>
                            <p className="text-[11px] text-[#64748B]">{row.payerName}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#475569]">
                            {row.reference}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#334155]">
                            {formatMoney(row.expectedAmount, country)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#0F172A] font-medium">
                            {formatMoney(row.invoicedAmount, country)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono-num font-semibold ${
                              row.variance < 0
                                ? 'text-[#B91C1C]'
                                : row.variance > 0
                                  ? 'text-[#B45309]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {row.variance === 0
                              ? '—'
                              : `${row.variance > 0 ? '+' : ''}${formatMoney(row.variance, country)}`}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                                isOk
                                  ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                                  : row.issueType === 'amount_mismatch'
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {isOk ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              {isOk
                                ? 'Verified'
                                : row.issueType === 'amount_mismatch'
                                  ? 'Fee mismatch'
                                  : row.issueType === 'unbilled_enrolment'
                                    ? 'Unbilled'
                                    : 'Agreement missing'}
                            </span>
                            <p className="text-[11px] text-[#64748B] mt-0.5">{row.note}</p>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {!isOk && (
                              <button
                                type="button"
                                disabled={done}
                                onClick={() =>
                                  handleCreateTask(
                                    row.id,
                                    `Verify ${row.learnerOrClient} (${row.reference}): ${row.note}`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] disabled:opacity-60 cursor-pointer"
                              >
                                {done ? <Check className="w-3 h-3 text-[#0F5C4D]" /> : <ListPlus className="w-3 h-3" />}
                                {done ? 'Task added' : 'Add task'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: COLLECTION, RECONCILIATION & REMINDERS */}
      {section === 'collections' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-2">
              <p className="text-xs font-medium text-[#64748B]">Collected vs. billed</p>
              <p className="font-mono-num text-2xl font-bold text-[#0F5C4D]">
                {formatMoney(collections.collected, country)}
              </p>
              <div className="w-full h-2 rounded-full bg-[#F2F4F7] overflow-hidden">
                <div
                  className="h-full bg-[#0F5C4D] rounded-full transition-all"
                  style={{ width: `${Math.min(100, collections.collectionRate)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#64748B]">
                {collections.collectionRate}% of {formatMoney(collections.expected, country)} billed ({collections.partPaidCount} part-paid)
              </p>
            </div>

            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-2">
              <p className="text-xs font-medium text-[#64748B]">Overdue &amp; unreminded</p>
              <p className="font-mono-num text-2xl font-bold text-[#B91C1C]">
                {formatMoney(collections.overdueAmount, country)}
              </p>
              <p className="text-[11px] text-[#64748B]">
                {collections.overdueCount} overdue · {collections.unremindedOverdue.length} with no reminder logged
              </p>
              {isSchool && collections.unremindedOverdue.length > 0 && (
                <button
                  type="button"
                  onClick={handleQueueOverdueReminders}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Queue {collections.unremindedOverdue.length} reminders
                </button>
              )}
            </div>

            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-2">
              <p className="text-xs font-medium text-[#64748B]">Reconciliation gaps</p>
              <p className="font-mono-num text-2xl font-bold text-[#0F172A]">
                {collections.paymentsMissingRef.length}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Payments recorded without a bank/POS reference code
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {onRunAiAction && (
                  <button
                    type="button"
                    onClick={() => onRunAiAction('follow_up_drafts')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Draft WhatsApp reminders
                  </button>
                )}
              </div>
            </div>
          </div>

          {isSchool && (() => {
            const dunningStages = [
              {
                id: 'upcoming_3d' as const,
                label: 'Upcoming (due ≤ 3d)',
                hint: 'Polite heads-up before due date',
                invoices: data.invoices.filter((inv) => {
                  const bal = getInvoiceBalance(inv);
                  const d = getDaysUntil(inv.dueDate);
                  return bal > 0 && d >= 0 && d <= 3;
                }),
              },
              {
                id: 'overdue_1d' as const,
                label: 'Stage 1 · Gentle (1–13d)',
                hint: 'Friendly overdue nudge + payment link',
                invoices: data.invoices.filter((inv) => {
                  const bal = getInvoiceBalance(inv);
                  const d = -getDaysUntil(inv.dueDate);
                  return bal > 0 && d >= 1 && d <= 13;
                }),
              },
              {
                id: 'overdue_14d' as const,
                label: 'Stage 2 · Firm (14–29d)',
                hint: 'Second reminder & instalment offer',
                invoices: data.invoices.filter((inv) => {
                  const bal = getInvoiceBalance(inv);
                  const d = -getDaysUntil(inv.dueDate);
                  return bal > 0 && d >= 14 && d <= 29;
                }),
              },
              {
                id: 'overdue_30d' as const,
                label: 'Stage 3 · Escalation (30d+)',
                hint: 'Bursar review & formal follow-up',
                invoices: data.invoices.filter((inv) => {
                  const bal = getInvoiceBalance(inv);
                  const d = -getDaysUntil(inv.dueDate);
                  return bal > 0 && d >= 30;
                }),
              },
            ];

            const queueStage = (stage: typeof dunningStages[number]) => {
              const now = new Date().toISOString();
              const targets = stage.invoices.filter(
                (inv) => !reminderLogs.some((r) => r.invoiceId === inv.id && r.trigger === stage.id)
              );
              if (targets.length === 0) {
                onNotify(`All ${stage.label} invoices already have a logged notice.`);
                return;
              }
              const newLogs = targets.map((inv) => {
                const lrn = data.learners.find((l) => l.id === inv.learnerId);
                const bal = getInvoiceBalance(inv);
                return {
                  id: uid('rem'),
                  invoiceId: inv.id,
                  invoiceNumber: inv.invoiceNumber,
                  learnerName: lrn?.fullName ?? inv.payerName,
                  payerName: inv.payerName,
                  payerPhone: inv.payerPhone,
                  templateId: `dunning-${stage.id}`,
                  templateName: `Dunning — ${stage.label}`,
                  trigger: stage.id,
                  messagePreview: `Notice for ${inv.invoiceNumber}: balance of ${formatMoney(bal, country)} (due ${inv.dueDate}).`,
                  status: 'queued' as const,
                  channel: 'whatsapp_link' as const,
                  createdAt: now,
                  updatedAt: now,
                };
              });
              onUpdateData((prev) => ({
                ...prev,
                reminderLogs: [...newLogs, ...(prev.reminderLogs ?? [])],
              }));
              onNotify(`Queued ${newLogs.length} ${stage.label} dunning notice${newLogs.length === 1 ? '' : 's'}.`);
            };

            return (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Automated dunning ladder</h3>
                    <p className="text-[11px] text-[#64748B]">
                      Graduated collection stages from pre-due reminder to bursar escalation — queued notices sync straight to Invoices &amp; Reminders.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('invoices')}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    Manage templates <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {dunningStages.map((stage) => {
                    const total = stage.invoices.reduce((s, inv) => s + getInvoiceBalance(inv), 0);
                    return (
                      <div
                        key={stage.id}
                        className="rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#0F172A]">{stage.label}</p>
                          <p className="text-[11px] text-[#64748B]">{stage.hint}</p>
                          <p className="font-mono-num text-lg font-bold text-[#0F172A] pt-1">
                            {formatMoney(total, country)}
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            {stage.invoices.length} invoice{stage.invoices.length === 1 ? '' : 's'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={stage.invoices.length === 0}
                          onClick={() => queueStage(stage)}
                          className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-white border border-[#CBD5E1] hover:border-[#0F5C4D] text-[#0F5C4D] disabled:opacity-40 cursor-pointer"
                        >
                          Queue batch
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Payments missing reconciliation reference
              </h3>
              <button
                type="button"
                onClick={() => onNavigate(isSchool ? 'invoices' : 'billing_engine')}
                className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Open {isSchool ? 'Invoices & AR' : 'Billing'} <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {collections.paymentsMissingRef.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#0F5C4D] flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Every recorded payment includes a reconciliation reference code.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                      <th className="py-2.5 px-4">Invoice / Item</th>
                      <th className="py-2.5 px-4">Payer</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {collections.paymentsMissingRef.map((item, idx) => (
                      <tr key={`${item.invoiceNumber}-${idx}`}>
                        <td className="py-2.5 px-4 font-mono text-[11px]">{item.invoiceNumber}</td>
                        <td className="py-2.5 px-4 text-[#0F172A]">{item.payerName}</td>
                        <td className="py-2.5 px-4 font-mono-num text-[#64748B]">{item.date}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-semibold">
                          {formatMoney(item.amount, country)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 3: DUPLICATE & DISCREPANT SUPPLIER INVOICES */}
      {section === 'duplicates' && (
        <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Supplier bill discrepancies &amp; duplicate detection
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Checks {bills.length} supplier bills &amp; utility invoices for duplicate refs, repeat amounts, spikes, and missing OCR proof.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('payables')}
                className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Open Expenses &amp; bills <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {billAnomalies.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-[#0F5C4D] mx-auto" />
              <p className="text-sm font-semibold text-[#0F172A]">No supplier bill discrepancies found</p>
              <p className="text-xs text-[#64748B]">
                All captured bills have unique invoice references, OCR links, and normal category spend.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {billAnomalies.map((item) => {
                const done = Boolean(addedTaskKeys[item.id]);
                const badgeLabel =
                  item.issueType === 'exact_duplicate'
                    ? 'Duplicate ref'
                    : item.issueType === 'near_duplicate'
                      ? 'Possible duplicate'
                      : item.issueType === 'amount_spike'
                        ? 'Spend spike'
                        : item.issueType === 'overdue_unpaid'
                          ? 'Overdue unpaid'
                          : 'Missing OCR scan';
                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F8FA]/60"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            item.severity === 'urgent'
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          <ShieldAlert className="w-3 h-3" />
                          {badgeLabel}
                        </span>
                        <span className="font-semibold text-xs text-[#0F172A]">
                          {item.bill.supplierName}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {item.bill.billNumber}
                        </span>
                        <span className="font-mono-num text-xs font-semibold text-[#0F172A]">
                          {formatMoney(item.bill.amount, country)}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569]">{item.detail}</p>
                    </div>

                    <button
                      type="button"
                      disabled={done}
                      onClick={() =>
                        handleCreateTask(
                          item.id,
                          `[${badgeLabel}] ${item.bill.supplierName} (${item.bill.billNumber}): ${item.detail}`
                        )
                      }
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] disabled:opacity-60 cursor-pointer"
                    >
                      {done ? <Check className="w-3 h-3 text-[#0F5C4D]" /> : <ListPlus className="w-3 h-3" />}
                      {done ? 'Task added' : 'Flag task'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: CONTRACT RENEWAL RADAR */}
      {section === 'renewals' && (
        <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Contract &amp; renewal deadline radar
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Tracks expiry dates and cancellation notice windows so auto-renewing agreements never surprise your budget.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contracts')}
              className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Manage contracts <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {renewalRows.length === 0 ? (
            <p className="p-8 text-xs text-[#64748B] text-center">No active contracts to track yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                    <th className="py-3 px-4">Contract / Supplier</th>
                    <th className="py-3 px-4">Cycle &amp; value</th>
                    <th className="py-3 px-4 text-right">Annualized</th>
                    <th className="py-3 px-4">Expiry / Notice deadline</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {renewalRows.map((row) => {
                    const c = row.contract;
                    const taskKey = `ren-${c.id}`;
                    const done = Boolean(addedTaskKeys[taskKey]);
                    return (
                      <tr key={c.id} className="hover:bg-[#F7F8FA]/60">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0F172A]">{c.title}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {c.counterpartyName} · <span className="font-mono">{c.referenceCode}</span>
                          </p>
                        </td>
                        <td className="py-3 px-4 text-[#334155]">
                          {formatMoney(c.value, country)} · {CONTRACT_CYCLE_LABELS[c.billingCycle]}
                          {c.autoRenew && (
                            <span className="block text-[10px] text-[#B45309] font-medium">
                              Auto-renews ({c.noticePeriodDays}d notice)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F172A]">
                          {formatMoney(row.annualizedValue, country)}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[11px] text-[#475569]">
                          <div>Expires {c.endDate} ({row.daysToExpiry}d)</div>
                          <div className="text-[#64748B]">
                            Notice cutoff: {row.daysToNotice < 0 ? `${Math.abs(row.daysToNotice)}d ago` : `in ${row.daysToNotice}d`}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                              row.urgency === 'overdue'
                                ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                : row.urgency === 'notice_due'
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : row.urgency === 'soon'
                                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                    : 'bg-[#EAF3F1] text-[#0F5C4D]'
                            }`}
                          >
                            <CalendarClock className="w-3 h-3" />
                            {row.urgency === 'overdue'
                              ? 'Expired'
                              : row.urgency === 'notice_due'
                                ? 'Notice due'
                                : row.urgency === 'soon'
                                  ? 'Renewing soon'
                                  : 'On track'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={done}
                            onClick={() =>
                              handleCreateTask(
                                taskKey,
                                `Review renewal for ${c.title} (${c.counterpartyName}) — expires ${c.endDate}, ${c.noticePeriodDays}d notice required.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] disabled:opacity-60 cursor-pointer"
                          >
                            {done ? <Check className="w-3 h-3 text-[#0F5C4D]" /> : <FileCheck2 className="w-3 h-3" />}
                            {done ? 'Task added' : 'Review renewal'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SECTION 5: BUDGETS VS ACTUAL & 90-DAY CASH FLOW FORECAST */}
      {section === 'budgets' && (
        <div className="space-y-5">
          {/* 90-Day Cash Flow Forecast */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  90-day rolling cash flow forecast
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Projects open fee collections against pending supplier bills and upcoming contract renewals ({profile.currencyCode}).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 text-[#475569]">
                  <span>Opening cash</span>
                  <input
                    type="number"
                    value={cashDraft}
                    onChange={(e) => setCashDraft(e.target.value)}
                    className="w-28 px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={handleSaveOpeningCash}
                    className="px-2.5 py-1.5 bg-[#0F5C4D] text-white rounded-lg font-medium cursor-pointer"
                  >
                    Set
                  </button>
                </label>
                <label className="flex items-center gap-1.5 text-[#475569]">
                  <span>Collection assumption</span>
                  <select
                    value={collectionWeightPct}
                    onChange={(e) => setCollectionWeightPct(Number(e.target.value))}
                    className="px-2 py-1.5 border border-[#CBD5E1] rounded-lg bg-white font-mono-num"
                  >
                    {[60, 75, 85, 95, 100].map((pct) => (
                      <option key={pct} value={pct}>
                        {pct}%
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {cashFlowBuckets.map((b) => {
                const inflowWidth = Math.round((b.inflows / maxBarValue) * 100);
                const outflowWidth = Math.round((b.outflows / maxBarValue) * 100);
                const positive = b.net >= 0;
                return (
                  <div
                    key={b.label}
                    className="rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A]">{b.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold ${
                          positive ? 'text-[#0F5C4D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {positive ? '+' : ''}
                        {formatMoney(Math.round(b.net), country)}
                      </span>
                    </div>

                    <div className="space-y-2 text-[11px]">
                      <div>
                        <div className="flex justify-between text-[#475569] mb-1">
                          <span>Expected inflows</span>
                          <span className="font-mono-num font-medium text-[#0F5C4D]">
                            {formatMoney(Math.round(b.inflows), country)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white border border-[#E4E7EC] overflow-hidden">
                          <div
                            className="h-full bg-[#0F5C4D] rounded-full"
                            style={{ width: `${inflowWidth}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[#475569] mb-1">
                          <span>Committed outflows</span>
                          <span className="font-mono-num font-medium text-[#B91C1C]">
                            {formatMoney(Math.round(b.outflows), country)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white border border-[#E4E7EC] overflow-hidden">
                          <div
                            className="h-full bg-[#D97706] rounded-full"
                            style={{ width: `${outflowWidth}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E4E7EC] flex justify-between text-[11px]">
                      <span className="text-[#64748B]">Projected closing</span>
                      <span className="font-mono-num font-bold text-[#0F172A]">
                        {formatMoney(Math.round(b.closingBalance), country)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Budget vs Actual Table */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Expenditure vs. category budgets
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Total spend {formatMoney(totalActualSpend, country)}
                  {totalBudget > 0 ? ` of ${formatMoney(totalBudget, country)} budgeted` : ' — set budgets below to track variance.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('payables')}
                className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Receipt className="w-3 h-3" /> Open Expenses &amp; bills
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Actual spend</th>
                    <th className="py-3 px-4">Budget allocation</th>
                    <th className="py-3 px-4 w-44">Utilization</th>
                    <th className="py-3 px-4 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {budgetRows.map((row) => {
                    const draftVal =
                      budgetDrafts[row.category] !== undefined
                        ? budgetDrafts[row.category]
                        : row.budget > 0
                          ? String(row.budget)
                          : '';
                    const over = row.budget > 0 && row.actual > row.budget;
                    return (
                      <tr key={row.category} className="hover:bg-[#F7F8FA]/60">
                        <td className="py-3 px-4 font-medium text-[#0F172A]">{row.category}</td>
                        <td className="py-3 px-4 text-right font-mono-num text-[#0F172A]">
                          {formatMoney(row.actual, country)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              placeholder="Set budget"
                              value={draftVal}
                              onChange={(e) =>
                                setBudgetDrafts((prev) => ({
                                  ...prev,
                                  [row.category]: e.target.value,
                                }))
                              }
                              className="w-28 px-2 py-1 border border-[#CBD5E1] rounded-lg font-mono-num text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveBudget(row.category)}
                              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {row.budget > 0 ? (
                            <div className="space-y-1">
                              <div className="h-2 rounded-full bg-[#F2F4F7] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    over
                                      ? 'bg-[#DC2626]'
                                      : row.pct >= 80
                                        ? 'bg-[#D97706]'
                                        : 'bg-[#0F5C4D]'
                                  }`}
                                  style={{ width: `${Math.min(100, row.pct)}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-mono-num text-[#64748B]">
                                {row.pct}% used
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8]">No budget set</span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono-num font-semibold ${
                            row.budget === 0
                              ? 'text-[#94A3B8]'
                              : over
                                ? 'text-[#B91C1C]'
                                : 'text-[#0F5C4D]'
                          }`}
                        >
                          {row.budget === 0
                            ? '—'
                            : over
                              ? `-${formatMoney(Math.abs(row.variance), country)}`
                              : `+${formatMoney(row.variance, country)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
