import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Download,
  Eye,
  FileText,
  Landmark,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  formatMoney,
} from '../data/countryConfig';
import { getApRoleLabel, getEffectiveRoleDefinition } from '../data/rolesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { downloadTextFile, todayIso, uid } from '../store/storage';
import type {
  ApproverRole,
  OmniGrowData,
  PayableBill,
  PaymentMethod,
} from '../types/omnigrow';
import type { VertoVirtualCard, VertoWorkspaceResponse } from '../types/vertoFinance';
import { vertoFinanceApi } from '../utils/vertoFinanceApi';

interface PayablesViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onScanBill?: (kind: 'supplier_bill' | 'expense_receipt') => void;
  onOpenDocs?: () => void;
  onOpenDoc?: (refCode: string) => void;
  onRunAiAudit?: () => void;
  onOpenVerto?: () => void;
}

const AP_ROLES: ApproverRole[] = ['Front desk / Clerk', 'Bursar / Manager', 'Owner'];

interface SectorPayablesPreset {
  categories: string[];
  supplierPlaceholder: string;
  descriptionPlaceholder: string;
  eyebrow: string;
}

function getSectorPayablesPreset(categoryKey: string, isSchool: boolean): SectorPayablesPreset {
  if (isSchool) {
    return {
      eyebrow: 'School accounts payable & expenses',
      categories: [
        'Domain & hosting',
        'Stationery & books',
        'Utilities',
        'Maintenance',
        'Cleaning & catering',
        'Software / IT',
        'Other',
      ],
      supplierPlaceholder: 'City Print & Stationery',
      descriptionPlaceholder: 'e.g. Term 1 copy paper & toner',
    };
  }
  switch (categoryKey) {
    case 'events_ticketing':
      return {
        eyebrow: 'Event budgets, suppliers & expenses',
        categories: [
          'Domain & hosting',
          'Venue & staging',
          'AV & production',
          'Catering & hospitality',
          'Security & permits',
          'Speaker / artist fees',
          'Marketing & printing',
          'Software / IT',
          'Other',
        ],
        supplierPlaceholder: 'Apex Sound & Lighting',
        descriptionPlaceholder: 'e.g. Main stage PA & lighting rig hire',
      };
    case 'bnb':
      return {
        eyebrow: 'Property suppliers, maintenance & expenses',
        categories: [
          'Domain & hosting',
          'Housekeeping & linen',
          'Food & beverage',
          'Utilities & backup power',
          'Maintenance & repairs',
          'OTAs & marketing',
          'Software / IT',
          'Other',
        ],
        supplierPlaceholder: 'FreshLinen Hospitality Supply',
        descriptionPlaceholder: 'e.g. Guest towels, amenities & coffee restock',
      };
    case 'travel':
      return {
        eyebrow: 'Suppliers, fleet & tour expenses',
        categories: [
          'Domain & hosting',
          'Transport & fuel',
          'Accommodation partners',
          'Park & permit fees',
          'Guide & driver payouts',
          'Marketing & booking fees',
          'Software / IT',
          'Other',
        ],
        supplierPlaceholder: 'TotalEnergies Fleet / Park Authority',
        descriptionPlaceholder: 'e.g. Safari vehicle fuel & park entry permits',
      };
    case 'salon':
      return {
        eyebrow: 'Salon stock, supplier bills & expenses',
        categories: [
          'Domain & hosting',
          'Salon stock',
          'Hair & nails consumables',
          'Rent & utilities',
          'Staff commissions',
          'Marketing',
          'Software / IT',
          'Other',
        ],
        supplierPlaceholder: 'Braids Supply Co.',
        descriptionPlaceholder: 'e.g. Extension packs, gel polish & gloves',
      };
    default:
      return {
        eyebrow: 'Accounts payable & expenses',
        categories: [
          'Domain & hosting',
          'Supplies & stock',
          'Utilities & rent',
          'Maintenance & repairs',
          'Contractors & services',
          'Marketing',
          'Software / IT',
          'Other',
        ],
        supplierPlaceholder: 'Metro Office & Supplies',
        descriptionPlaceholder: 'e.g. Monthly supplies & service invoice',
      };
  }
}

export const PayablesView: React.FC<PayablesViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  onScanBill,
  onOpenDocs,
  onOpenDoc,
  onRunAiAudit,
  onOpenVerto,
}) => {
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const isSchool = settings.sector === 'school';
  const isSalon = copy.categoryKey === 'salon';
  const profile = COUNTRY_PROFILES[settings.country];
  const bills = data.bills ?? [];
  const preset = useMemo(
    () => getSectorPayablesPreset(copy.categoryKey, isSchool),
    [copy.categoryKey, isSchool]
  );

  // Active workspace role (effective, including sector labels & overrides)
  const effectiveRoleDef = getEffectiveRoleDefinition(settings, settings.activeRole);
  const workspaceApRole = effectiveRoleDef.apRole;
  const isPrivilegedRole =
    settings.activeRole === 'owner' || settings.activeRole === 'manager';

  const [actingAs, setActingAs] = useState<ApproverRole>(workspaceApRole);
  useEffect(() => {
    setActingAs(workspaceApRole);
    setGuardMessage(null);
  }, [workspaceApRole]);

  // Only owner/manager roles can approve, reject, or disburse bills
  const canApproveCurrentActing =
    actingAs === 'Owner' || actingAs === 'Bursar / Manager';

  const [showAddBill, setShowAddBill] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [detailBillId, setDetailBillId] = useState<string | null>(null);
  const [rejectingBillId, setRejectingBillId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  // Verto virtual cards state (loaded silently)
  const [vertoWs, setVertoWs] = useState<VertoWorkspaceResponse | null>(null);
  const [vertoUnavailable, setVertoUnavailable] = useState<'none' | 'auth' | 'error'>('none');

  const refreshVertoCards = useCallback(async () => {
    try {
      const res = await vertoFinanceApi.getWorkspace();
      setVertoWs(res);
      setVertoUnavailable('none');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/401|sign in|unauthoriz|auth/i.test(msg)) {
        setVertoUnavailable('auth');
      } else {
        setVertoUnavailable('error');
      }
    }
  }, []);

  useEffect(() => {
    void refreshVertoCards();
  }, [refreshVertoCards]);

  const vertoCards = useMemo(
    () => (vertoWs?.cards ?? []).filter((c) => c.status !== 'cancelled'),
    [vertoWs]
  );
  const activeVertoCards = useMemo(
    () => vertoCards.filter((c) => c.status === 'active'),
    [vertoCards]
  );
  const isVertoAccountActive = vertoWs?.account?.status === 'active';

  useEffect(() => {
    if (!showAddBill && !payingBillId && !detailBillId && !rejectingBillId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddBill(false);
        setPayingBillId(null);
        setDetailBillId(null);
        setRejectingBillId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAddBill, payingBillId, detailBillId, rejectingBillId]);

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending_approval' | 'open' | 'overdue' | 'paid' | 'rejected' | 'expenses' | 'hosting'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [guardMessage, setGuardMessage] = useState<string | null>(null);
  const [busyCardCharge, setBusyCardCharge] = useState(false);

  // Add bill / expense form state
  const categories = preset.categories;
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState('');
  const [category, setCategory] = useState(categories[1] ?? categories[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('');
  const [dueDate, setDueDate] = useState(todayIso(14));
  const [isDirectExpense, setIsDirectExpense] = useState(false);
  const [directPayMethod, setDirectPayMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [directPosProvider, setDirectPosProvider] = useState(
    settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [directVertoCardId, setDirectVertoCardId] = useState('');
  const [directChargeVertoSandbox, setDirectChargeVertoSandbox] = useState(true);

  // Pay bill modal state
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [payPosProvider, setPayPosProvider] = useState(
    settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [payRef, setPayRef] = useState('');
  const [payVertoCardId, setPayVertoCardId] = useState('');
  const [payChargeVertoSandbox, setPayChargeVertoSandbox] = useState(true);

  // Sync category & payment defaults when sector or country changes
  useEffect(() => {
    setCategory((prev) => (categories.includes(prev) ? prev : categories[1] ?? categories[0]));
  }, [categories]);

  useEffect(() => {
    setDirectPayMethod((prev) =>
      prev === 'verto_card' || profile.paymentMethods.includes(prev)
        ? prev
        : profile.paymentMethods[0]
    );
    setPayMethod((prev) =>
      prev === 'verto_card' || profile.paymentMethods.includes(prev)
        ? prev
        : profile.paymentMethods[0]
    );
    setDirectPosProvider(settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco');
    setPayPosProvider(settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco');
  }, [profile.paymentMethods, settings.country]);

  useEffect(() => {
    if (activeVertoCards.length === 0) return;
    const preferred =
      activeVertoCards.find((c) => c.currency === profile.currencyCode) ?? activeVertoCards[0];
    setDirectVertoCardId((prev) =>
      prev && activeVertoCards.some((c) => c.id === prev) ? prev : preferred.id
    );
    setPayVertoCardId((prev) =>
      prev && activeVertoCards.some((c) => c.id === prev) ? prev : preferred.id
    );
  }, [activeVertoCards, profile.currencyCode]);

  const getBillPaid = (b: PayableBill) => b.payments.reduce((s, p) => s + p.amount, 0);
  const getBillBalance = (b: PayableBill) => Math.max(0, b.amount - getBillPaid(b));

  const totals = useMemo(() => {
    const today = todayIso(0);
    const pendingApproval = bills
      .filter((b) => b.status === 'pending_approval')
      .reduce((s, b) => s + b.amount, 0);
    const approvedUnpaid = bills
      .filter((b) => b.status === 'approved' || b.status === 'part_paid')
      .reduce((s, b) => s + getBillBalance(b), 0);
    const overdue = bills
      .filter(
        (b) =>
          (b.status === 'approved' || b.status === 'part_paid' || b.status === 'pending_approval') &&
          b.dueDate < today
      )
      .reduce((s, b) => s + getBillBalance(b), 0);
    const paidOut = bills.reduce((s, b) => s + getBillPaid(b), 0);
    const totalTax = bills.reduce((s, b) => s + (b.taxAmount ?? 0), 0);
    const scannedCount = bills.filter((b) => Boolean(b.sourceDocRef)).length;
    const rejectedCount = bills.filter((b) => b.status === 'rejected').length;
    const vertoSpendTotal = bills.reduce(
      (s, b) =>
        s + b.payments.filter((p) => p.method === 'verto_card' || p.vertoCardLast4).reduce((ps, p) => ps + p.amount, 0),
      0
    );
    return {
      pendingApproval,
      approvedUnpaid,
      overdue,
      paidOut,
      totalTax,
      scannedCount,
      rejectedCount,
      vertoSpendTotal,
    };
  }, [bills]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, { category: string; billed: number; paid: number; tax: number; count: number }>();
    for (const b of bills) {
      if (b.status === 'rejected') continue;
      const existing = map.get(b.category) ?? {
        category: b.category,
        billed: 0,
        paid: 0,
        tax: 0,
        count: 0,
      };
      existing.billed += b.amount;
      existing.paid += getBillPaid(b);
      existing.tax += b.taxAmount ?? 0;
      existing.count += 1;
      map.set(b.category, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.billed - a.billed);
  }, [bills]);

  const supplierSummary = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number; balance: number }>();
    for (const b of bills) {
      const key = b.supplierName.trim().toLowerCase();
      const existing = map.get(key) ?? {
        name: b.supplierName,
        count: 0,
        total: 0,
        balance: 0,
      };
      existing.count += 1;
      if (b.status !== 'rejected') {
        existing.total += b.amount;
        existing.balance += getBillBalance(b);
      }
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [bills]);

  const knownSuppliers = useMemo(() => supplierSummary.map((s) => s.name), [supplierSummary]);

  const salonCommissionOwed = useMemo(() => {
    if (!isSalon) return 0;
    const payouts = data.staffPayouts ?? [];
    return data.staff.reduce((total, member) => {
      const rate = member.commissionRate ?? settings.commissionRate ?? 40;
      const received = data.bookings
        .filter((b) => b.staffId === member.id)
        .reduce((s, b) => s + b.payments.reduce((ps, p) => ps + p.amount, 0), 0);
      const earned = Math.round(received * rate) / 100;
      const paid = payouts.filter((p) => p.staffId === member.id).reduce((s, p) => s + p.amount, 0);
      return total + Math.max(0, earned - paid);
    }, 0);
  }, [isSalon, data.staff, data.bookings, data.staffPayouts, settings.commissionRate]);

  const spendByRail = useMemo(() => {
    const map = new Map<PaymentMethod, { method: PaymentMethod; total: number; count: number }>();
    for (const b of bills) {
      for (const p of b.payments) {
        const curr = map.get(p.method) ?? { method: p.method, total: 0, count: 0 };
        curr.total += p.amount;
        curr.count += 1;
        map.set(p.method, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [bills]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const today = todayIso(0);
    return bills.filter((b) => {
      if (statusFilter === 'pending_approval' && b.status !== 'pending_approval') return false;
      if (statusFilter === 'open' && b.status !== 'approved' && b.status !== 'part_paid') return false;
      if (
        statusFilter === 'overdue' &&
        (b.status === 'paid' || b.status === 'rejected' || b.dueDate >= today)
      ) {
        return false;
      }
      if (statusFilter === 'expenses' && !b.isDirectExpense) return false;
      if (statusFilter === 'hosting' && b.category !== 'Domain & hosting') return false;
      if (statusFilter === 'paid' && b.status !== 'paid') return false;
      if (statusFilter === 'rejected' && b.status !== 'rejected') return false;
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (q) {
        const hay = `${b.billNumber} ${b.supplierName} ${b.description} ${b.category} ${
          b.supplierInvoiceRef ?? ''
        } ${b.sourceDocRef ?? ''} ${b.payments.map((p) => `${p.reference} ${p.vertoCardLast4 ?? ''}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bills, statusFilter, categoryFilter, searchQuery]);

  const activePayBill = bills.find((b) => b.id === payingBillId) ?? null;
  const activeDetailBill = bills.find((b) => b.id === detailBillId) ?? null;
  const activeRejectBill = bills.find((b) => b.id === rejectingBillId) ?? null;

  const selectedDirectCard: VertoVirtualCard | null =
    vertoCards.find((c) => c.id === directVertoCardId) ?? null;
  const selectedPayCard: VertoVirtualCard | null =
    vertoCards.find((c) => c.id === payVertoCardId) ?? null;

  const allCategoryOptions = useMemo(() => {
    const set = new Set<string>(categories);
    for (const b of bills) {
      if (b.category) set.add(b.category);
    }
    return Array.from(set);
  }, [categories, bills]);

  const getCardIssue = (card: VertoVirtualCard | null, txAmt: number): string | null => {
    if (!card) return 'Select an active Verto virtual card or switch payment rail.';
    if (card.status !== 'active') return `Card •••• ${card.last4} is ${card.status}. Unfreeze it in Verto cards first.`;
    if (card.currency !== profile.currencyCode) {
      return `Card currency (${card.currency}) differs from workspace currency (${profile.currencyCode}). Live sandbox debit disabled; payment reference will still be recorded.`;
    }
    if (txAmt > 0 && txAmt > card.singleTxLimit) {
      return `Amount exceeds this card's single-transaction limit (${card.currency} ${card.singleTxLimit.toLocaleString()}).`;
    }
    if (txAmt > 0 && card.monthlySpent + txAmt > card.monthlyLimit) {
      return `Amount exceeds remaining monthly card limit (${card.currency} ${Math.max(0, card.monthlyLimit - card.monthlySpent).toLocaleString()}).`;
    }
    if (txAmt > 0 && txAmt > card.balance) {
      return `Card balance (${card.currency} ${card.balance.toLocaleString()}) is lower than this payment. Load funds in Verto cards first.`;
    }
    return null;
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    const tax = taxAmount ? Math.round((Number(taxAmount) || 0) * 100) / 100 : undefined;
    if (!supplierName.trim() || !(amt > 0)) return;
    const billNum = `BILL-${settings.currentYear}-${String(bills.length + 1).padStart(3, '0')}`;
    const today = todayIso(0);
    const ref = supplierInvoiceRef.trim() || undefined;

    let vertoCardId: string | undefined;
    let vertoCardLast4: string | undefined;
    let vertoTxRef: string | undefined;
    let earnedPts = 0;

    if (isDirectExpense && directPayMethod === 'verto_card') {
      if (!selectedDirectCard) {
        setGuardMessage('Issue or select an active Verto virtual card before recording a Verto card expense.');
        return;
      }
      vertoCardId = selectedDirectCard.id;
      vertoCardLast4 = selectedDirectCard.last4;
      const canLiveCharge =
        selectedDirectCard.environment === 'sandbox' &&
        directChargeVertoSandbox &&
        selectedDirectCard.status === 'active' &&
        selectedDirectCard.currency === profile.currencyCode;

      if (canLiveCharge) {
        const issue = getCardIssue(selectedDirectCard, amt);
        if (issue) {
          setGuardMessage(issue);
          return;
        }
        setBusyCardCharge(true);
        try {
          const chargeRes = await vertoFinanceApi.simulateCardSpend(selectedDirectCard.id, {
            amount: amt,
            merchant: supplierName.trim(),
            category,
          });
          vertoTxRef = chargeRes.transaction.reference;
          earnedPts = chargeRes.pointsEarned;
          await refreshVertoCards();
        } catch (err) {
          setGuardMessage(err instanceof Error ? err.message : 'Verto card charge failed.');
          setBusyCardCharge(false);
          return;
        }
        setBusyCardCharge(false);
      }
    }

    const bill: PayableBill = {
      id: uid('bill'),
      billNumber: billNum,
      supplierName: supplierName.trim(),
      supplierInvoiceRef: ref,
      category,
      description: description.trim() || category,
      amount: amt,
      taxAmount: tax && tax > 0 ? tax : undefined,
      dueDate: isDirectExpense ? today : dueDate,
      status: isDirectExpense ? 'paid' : 'pending_approval',
      capturedBy: actingAs,
      approvedBy: isDirectExpense ? actingAs : undefined,
      approvedAt: isDirectExpense ? today : undefined,
      isDirectExpense,
      payments: isDirectExpense
        ? [
            {
              id: uid('pay'),
              amount: amt,
              method: directPayMethod,
              reference:
                vertoTxRef ||
                ref ||
                (directPayMethod === 'verto_card' && vertoCardLast4
                  ? `VC-${vertoCardLast4}-${Math.floor(100 + Math.random() * 900)}`
                  : `EXP-${Math.floor(1000 + Math.random() * 9000)}`),
              date: today,
              recordedAt: new Date().toISOString(),
              note:
                directPayMethod === 'verto_card' && vertoCardLast4
                  ? `Direct expense paid via Verto card •••• ${vertoCardLast4}`
                  : 'Direct expense recorded at capture',
              posProvider: ['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(directPayMethod)
                ? directPosProvider
                : undefined,
              vertoCardId,
              vertoCardLast4,
              vertoTxRef,
            },
          ]
        : [],
      createdAt: today,
    };

    onUpdateData((prev) => ({
      ...prev,
      bills: [bill, ...(prev.bills ?? [])],
    }));

    setSupplierName('');
    setSupplierInvoiceRef('');
    setDescription('');
    setAmount('');
    setTaxAmount('');
    setIsDirectExpense(false);
    setShowAddBill(false);
    setGuardMessage(null);
    onNotify(
      isDirectExpense
        ? `Logged direct expense ${billNum} (${formatMoney(amt, settings.country)})${
            vertoCardLast4 ? ` on Verto •••• ${vertoCardLast4}` : ''
          }${earnedPts > 0 ? ` · +${earnedPts} reward pts!` : '.'}`
        : `Captured ${billNum} as ${getApRoleLabel(settings, actingAs)}. A different approver must approve it before payment.`
    );
  };

  const handleApproveBill = (bill: PayableBill) => {
    if (!canApproveCurrentActing) {
      setGuardMessage(
        `Your current role (${getApRoleLabel(settings, actingAs)}) can capture bills and receipts, while a Manager or Owner must approve them.`
      );
      return;
    }
    if (bill.capturedBy === actingAs) {
      setGuardMessage(
        `${bill.billNumber} was captured by "${getApRoleLabel(settings, bill.capturedBy)}". Separation of duties prevents the same role from approving it${
          isPrivilegedRole ? ' — switch "Acting as" to another approver role to test approval.' : '.'
        }`
      );
      return;
    }
    setGuardMessage(null);
    onUpdateData((prev) => ({
      ...prev,
      bills: (prev.bills ?? []).map((b) =>
        b.id === bill.id
          ? {
              ...b,
              status: 'approved',
              approvedBy: actingAs,
              approvedAt: todayIso(0),
              rejectedBy: undefined,
              rejectedAt: undefined,
              rejectionNote: undefined,
            }
          : b
      ),
    }));
    onNotify(`${bill.billNumber} approved by ${getApRoleLabel(settings, actingAs)}. Ready for payment.`);
  };

  const handleRejectBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRejectBill) return;
    if (!canApproveCurrentActing) {
      setGuardMessage('Only a Manager or Owner can reject or return bills.');
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      bills: (prev.bills ?? []).map((b) =>
        b.id === activeRejectBill.id
          ? {
              ...b,
              status: 'rejected',
              rejectedBy: actingAs,
              rejectedAt: todayIso(0),
              rejectionNote: rejectNote.trim() || 'Returned for correction',
            }
          : b
      ),
    }));
    onNotify(`${activeRejectBill.billNumber} returned / rejected by ${getApRoleLabel(settings, actingAs)}.`);
    setRejectingBillId(null);
    setRejectNote('');
  };

  const handleResubmitBill = (bill: PayableBill) => {
    onUpdateData((prev) => ({
      ...prev,
      bills: (prev.bills ?? []).map((b) =>
        b.id === bill.id
          ? {
              ...b,
              status: 'pending_approval',
              capturedBy: actingAs,
              approvedBy: undefined,
              approvedAt: undefined,
              rejectedBy: undefined,
              rejectedAt: undefined,
              rejectionNote: undefined,
            }
          : b
      ),
    }));
    onNotify(`${bill.billNumber} resubmitted for approval.`);
  };

  const handleDeleteBill = (bill: PayableBill) => {
    if (bill.payments.length > 0) {
      setGuardMessage('Paid or part-paid bills cannot be deleted — keep them for your audit trail.');
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      bills: (prev.bills ?? []).filter((b) => b.id !== bill.id),
    }));
    if (detailBillId === bill.id) setDetailBillId(null);
    onNotify(`Deleted draft bill ${bill.billNumber}.`);
  };

  const handleRecordBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayBill) return;
    if (!canApproveCurrentActing) {
      setGuardMessage('Only a Manager or Owner can disburse supplier payments.');
      return;
    }
    const bal = getBillBalance(activePayBill);
    const amt = Math.round((Number(payAmount) || 0) * 100) / 100;
    if (!(amt > 0) || amt > bal + 0.005) return;

    let vertoCardId: string | undefined;
    let vertoCardLast4: string | undefined;
    let vertoTxRef: string | undefined;
    let earnedPts = 0;

    if (payMethod === 'verto_card') {
      if (!selectedPayCard) {
        setGuardMessage('Select an active Verto virtual card or choose another payment rail.');
        return;
      }
      vertoCardId = selectedPayCard.id;
      vertoCardLast4 = selectedPayCard.last4;
      const canLiveCharge =
        selectedPayCard.environment === 'sandbox' &&
        payChargeVertoSandbox &&
        selectedPayCard.status === 'active' &&
        selectedPayCard.currency === profile.currencyCode;
      if (canLiveCharge) {
        const issue = getCardIssue(selectedPayCard, amt);
        if (issue) {
          setGuardMessage(issue);
          return;
        }
        setBusyCardCharge(true);
        try {
          const chargeRes = await vertoFinanceApi.simulateCardSpend(selectedPayCard.id, {
            amount: amt,
            merchant: activePayBill.supplierName,
            category: activePayBill.category,
          });
          vertoTxRef = chargeRes.transaction.reference;
          earnedPts = chargeRes.pointsEarned;
          await refreshVertoCards();
        } catch (err) {
          setGuardMessage(err instanceof Error ? err.message : 'Verto card payment failed.');
          setBusyCardCharge(false);
          return;
        }
        setBusyCardCharge(false);
      }
    }

    const ref =
      vertoTxRef ||
      payRef.trim() ||
      (payMethod === 'verto_card' && vertoCardLast4
        ? `VC-${vertoCardLast4}-${Math.floor(100 + Math.random() * 900)}`
        : `${payMethod.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`);

    onUpdateData((prev) => ({
      ...prev,
      bills: (prev.bills ?? []).map((b) => {
        if (b.id !== activePayBill.id) return b;
        const payments = [
          ...b.payments,
          {
            id: uid('pay'),
            amount: amt,
            method: payMethod,
            reference: ref,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
            note:
              payMethod === 'verto_card' && vertoCardLast4
                ? `Paid via Verto virtual card •••• ${vertoCardLast4}`
                : undefined,
            posProvider: ['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(payMethod)
              ? payPosProvider
              : undefined,
            vertoCardId,
            vertoCardLast4,
            vertoTxRef,
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        return { ...b, payments, status: total >= b.amount - 0.005 ? 'paid' : 'part_paid' };
      }),
    }));

    setPayingBillId(null);
    setPayAmount('');
    setPayRef('');
    setGuardMessage(null);
    onNotify(
      `Recorded payment of ${formatMoney(amt, settings.country)} to ${activePayBill.supplierName}${
        vertoCardLast4 ? ` on Verto •••• ${vertoCardLast4}` : ''
      }${earnedPts > 0 ? ` · +${earnedPts} reward pts!` : '.'}`
    );
  };

  const handleExportExpensesCsv = () => {
    const header = [
      'Bill #',
      'Type',
      'Supplier',
      'Supplier Invoice Ref',
      'Category',
      'Description',
      'Amount',
      'Tax / VAT',
      'Paid',
      'Balance',
      'Due Date',
      'Status',
      'Source Scan',
      'Captured By',
      'Approved By',
      'Payment Methods',
      'Verto Card / Ref',
    ];
    const rows = bills.map((b) => {
      const paid = getBillPaid(b);
      const bal = b.status === 'rejected' ? 0 : Math.max(0, b.amount - paid);
      const methods = b.payments.map((p) => PAYMENT_METHOD_LABELS[p.method] ?? p.method).join(' | ');
      const vertoRefs = b.payments
        .filter((p) => p.vertoCardLast4 || p.vertoTxRef)
        .map((p) => `${p.vertoCardLast4 ? `****${p.vertoCardLast4}` : ''}${p.vertoTxRef ? ` ${p.vertoTxRef}` : ''}`.trim())
        .join(' | ');
      return [
        b.billNumber,
        b.isDirectExpense ? 'Direct expense' : 'Supplier bill',
        b.supplierName,
        b.supplierInvoiceRef ?? '',
        b.category,
        b.description,
        b.amount.toFixed(2),
        (b.taxAmount ?? 0).toFixed(2),
        paid.toFixed(2),
        bal.toFixed(2),
        b.dueDate,
        b.status,
        b.sourceDocRef ?? '',
        getApRoleLabel(settings, b.capturedBy),
        b.approvedBy ? getApRoleLabel(settings, b.approvedBy) : '',
        methods,
        vertoRefs,
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',');
    });
    const filename = `omnigrow-expenses-ap-${settings.slug}-${todayIso(0)}.csv`;
    downloadTextFile(filename, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filename}`);
  };

  const totalBilledAll = bills.filter((b) => b.status !== 'rejected').reduce((s, b) => s + b.amount, 0);

  const renderVertoCardSelector = (
    selectedId: string,
    onSelect: (id: string) => void,
    chargeSandbox: boolean,
    onToggleCharge: (v: boolean) => void,
    txAmount: number,
    selectedCard: VertoVirtualCard | null
  ) => {
    const issue = selectedCard ? getCardIssue(selectedCard, txAmount) : null;
    if (vertoUnavailable === 'auth') {
      return (
        <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] text-xs text-[#475569] space-y-2">
          <p>Sign in to your workspace account to load live Verto virtual cards.</p>
          {onOpenVerto && (
            <button
              type="button"
              onClick={onOpenVerto}
              className="text-[#0F5C4D] font-semibold hover:underline cursor-pointer"
            >
              Open Verto &amp; virtual cards →
            </button>
          )}
        </div>
      );
    }
    if (!isVertoAccountActive || vertoCards.length === 0) {
      return (
        <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] text-xs text-[#475569] space-y-2">
          <p>
            {!isVertoAccountActive
              ? 'Activate your Verto Atlas account to issue staff virtual expense cards and pay suppliers directly.'
              : 'No virtual cards issued yet. Issue a card with monthly spend caps first.'}
          </p>
          {onOpenVerto && (
            <button
              type="button"
              onClick={onOpenVerto}
              className="inline-flex items-center gap-1.5 text-[#0F5C4D] font-semibold hover:underline cursor-pointer"
            >
              <Landmark className="w-3.5 h-3.5" />
              Open Verto &amp; virtual cards →
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-2.5 p-3 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC]">
        <div>
          <label className="block text-xs font-medium text-[#0F172A] mb-1">
            Virtual card
          </label>
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs font-medium text-[#0F172A]"
          >
            {vertoCards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.brand} •••• {card.last4} · {card.cardholderName} ({card.currency}{' '}
                {card.balance.toLocaleString()} avail
                {card.status !== 'active' ? ` · ${card.status.toUpperCase()}` : ''})
              </option>
            ))}
          </select>
        </div>

        {selectedCard && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
            <span>
              Limit {selectedCard.currency} {selectedCard.monthlyLimit.toLocaleString()}/mo · Tx cap{' '}
              {selectedCard.singleTxLimit.toLocaleString()}
            </span>
            {onOpenVerto && (
              <button
                type="button"
                onClick={onOpenVerto}
                className="text-[#0F5C4D] font-medium hover:underline cursor-pointer"
              >
                Manage / load card →
              </button>
            )}
          </div>
        )}

        {selectedCard?.environment === 'sandbox' &&
          selectedCard.status === 'active' &&
          selectedCard.currency === profile.currencyCode && (
            <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={chargeSandbox}
                onChange={(e) => onToggleCharge(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Charge Verto sandbox card balance &amp; earn rewards points
            </label>
          )}

        {issue && (
          <p className="text-[11px] text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] rounded-md px-2.5 py-1.5">
            {issue}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {preset.eyebrow} · Approval separation enforced
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Suppliers, bills &amp; expenses
          </h1>
          <p className="text-sm text-[#475569]">
            Capture supplier invoices by scanning or manually, separate approval from capture, and pay via EFT, mobile money, or Verto virtual cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrivilegedRole ? (
            <label
              className="flex items-center gap-2 text-xs text-[#475569] bg-white border border-[#E4E7EC] rounded-lg px-2.5 h-9"
              title="Preview separation-of-duties approval flow across roles"
            >
              <span>Acting as</span>
              <select
                value={actingAs}
                onChange={(e) => {
                  setActingAs(e.target.value as ApproverRole);
                  setGuardMessage(null);
                }}
                className="bg-transparent font-medium text-[#0F172A] focus:outline-none cursor-pointer"
              >
                {AP_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {getApRoleLabel(settings, r)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#475569] bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg px-3 h-9">
              <span>Role:</span>
              <span className="font-semibold text-[#0F172A]">
                {getApRoleLabel(settings, actingAs)}
              </span>
              <span className="text-[11px] text-[#64748B]">· Capture only</span>
            </div>
          )}

          {onOpenVerto && (
            <button
              type="button"
              onClick={onOpenVerto}
              className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Verto cards
              {activeVertoCards.length > 0 && (
                <span className="font-mono-num text-[11px] font-semibold text-[#0F5C4D] bg-[#EAF3F1] px-1.5 py-0.5 rounded">
                  {activeVertoCards.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportExpensesCsv}
            disabled={bills.length === 0}
            className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {onRunAiAudit && (
            <button
              type="button"
              onClick={onRunAiAudit}
              className="h-9 px-3.5 text-xs font-medium text-[#0F5C4D] bg-white border border-[#0F5C4D]/35 hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI audit
            </button>
          )}
          {onScanBill && (
            <button
              type="button"
              onClick={() => onScanBill('supplier_bill')}
              className="h-9 px-3.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scan bill / receipt
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsDirectExpense(true);
              setShowAddBill(true);
            }}
            className="h-9 px-3.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Log expense
          </button>
          <button
            type="button"
            onClick={() => {
              setIsDirectExpense(false);
              setShowAddBill(true);
            }}
            className="h-9 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Capture bill
          </button>
        </div>
      </div>

      {guardMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-sm flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{guardMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setGuardMessage(null)}
            className="p-1 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Interactive Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] overflow-hidden">
        <button
          type="button"
          onClick={() => setStatusFilter((s) => (s === 'pending_approval' ? 'all' : 'pending_approval'))}
          className={`p-5 text-left transition hover:bg-[#F7F8FA] cursor-pointer ${
            statusFilter === 'pending_approval' ? 'bg-[#FEF3C7]/40' : ''
          }`}
        >
          <p className="text-xs text-[#64748B]">Pending approval</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#B45309]">
            {formatMoney(totals.pendingApproval, settings.country)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter((s) => (s === 'open' ? 'all' : 'open'))}
          className={`p-5 text-left transition hover:bg-[#F7F8FA] cursor-pointer ${
            statusFilter === 'open' ? 'bg-[#EAF3F1]/60' : ''
          }`}
        >
          <p className="text-xs text-[#64748B]">Approved &amp; unpaid</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
            {formatMoney(totals.approvedUnpaid, settings.country)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter((s) => (s === 'overdue' ? 'all' : 'overdue'))}
          className={`p-5 text-left transition hover:bg-[#F7F8FA] cursor-pointer ${
            statusFilter === 'overdue' ? 'bg-[#FEE2E2]/40' : ''
          }`}
        >
          <p className="text-xs text-[#64748B]">Overdue bills</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#B91C1C]">
            {formatMoney(totals.overdue, settings.country)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isSalon) setStatusFilter((s) => (s === 'paid' ? 'all' : 'paid'));
          }}
          className={`p-5 text-left transition ${
            isSalon ? 'cursor-default' : 'hover:bg-[#F7F8FA] cursor-pointer'
          } ${!isSalon && statusFilter === 'paid' ? 'bg-[#DCFCE7]/40' : ''}`}
        >
          <p className="text-xs text-[#64748B]">
            {isSalon ? 'Stylist commissions owed' : 'Total paid out'}
          </p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#15803D]">
            {formatMoney(isSalon ? salonCommissionOwed : totals.paidOut, settings.country)}
          </p>
        </button>
      </div>

      {/* Filter tabs + search + category */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit overflow-x-auto max-w-full">
            {([
              { id: 'all', label: `All (${bills.length})` },
              { id: 'expenses', label: 'Direct expenses' },
              { id: 'hosting', label: 'Domain & hosting' },
              { id: 'pending_approval', label: 'Pending approval' },
              { id: 'open', label: 'Approved & open' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'paid', label: 'Paid' },
              ...(totals.rejectedCount > 0
                ? [{ id: 'rejected' as const, label: `Returned (${totals.rejectedCount})` }]
                : []),
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  statusFilter === t.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#64748B] font-mono-num">
            {totals.scannedCount} OCR-linked · VAT/Tax: {formatMoney(totals.totalTax, settings.country)}
            {totals.vertoSpendTotal > 0
              ? ` · Verto cards: ${formatMoney(totals.vertoSpendTotal, settings.country)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search supplier, bill #, receipt ref, card last 4, or description..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by expense category"
            className="h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#0F5C4D]"
          >
            <option value="all">All categories</option>
            {allCategoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bills table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#475569]">No bills or expenses in this view yet.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onScanBill && (
                <button
                  type="button"
                  onClick={() => onScanBill('expense_receipt')}
                  className="px-4 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Scan receipt or invoice
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsDirectExpense(false);
                  setShowAddBill(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Capture manually
              </button>
            </div>
          </div>
        ) : (
          <table className="w-full text-sm border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                <th className="py-3 px-4">Bill / ref</th>
                <th className="py-3 px-4">Supplier &amp; category</th>
                <th className="py-3 px-4">Captured / approved</th>
                <th className="py-3 px-4">Due date</th>
                <th className="py-3 px-4 text-right">Total / balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filtered.map((bill) => {
                const bal = getBillBalance(bill);
                const overdue =
                  bill.status !== 'paid' && bill.status !== 'rejected' && bill.dueDate < todayIso(0);
                const vertoPayment = bill.payments.find((p) => p.vertoCardLast4 || p.method === 'verto_card');
                return (
                  <tr key={bill.id} className="hover:bg-[#F7F8FA]">
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailBillId(bill.id)}
                          className="font-mono-num font-medium text-[#0F172A] hover:text-[#0F5C4D] hover:underline cursor-pointer"
                        >
                          {bill.billNumber}
                        </button>
                        {bill.isDirectExpense && (
                          <span className="text-[11px] font-medium text-[#475569]">
                            · Direct expense
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#64748B]">{bill.description}</div>
                      <div className="flex flex-wrap items-center gap-2.5 mt-0.5 text-[11px] text-[#64748B]">
                        {bill.supplierInvoiceRef && (
                          <span className="font-mono-num">Inv: {bill.supplierInvoiceRef}</span>
                        )}
                        {bill.sourceDocRef &&
                          (onOpenDoc || onOpenDocs ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDoc && bill.sourceDocRef
                                  ? onOpenDoc(bill.sourceDocRef)
                                  : onOpenDocs?.()
                              }
                              className="inline-flex items-center gap-1 font-mono-num text-[#0F5C4D] hover:underline cursor-pointer"
                              title="View linked scan in Docs & signing"
                            >
                              <FileText className="w-3 h-3" />
                              {bill.sourceDocRef}
                            </button>
                          ) : (
                            <span className="font-mono-num">Scan: {bill.sourceDocRef}</span>
                          ))}
                        {vertoPayment && (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[#0F5C4D] font-medium">
                            <CreditCard className="w-3 h-3" />
                            Verto {vertoPayment.vertoCardLast4 ? `•••• ${vertoPayment.vertoCardLast4}` : 'card'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A]">{bill.supplierName}</div>
                      <div className="text-xs text-[#64748B]">{bill.category}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      <div>By: {getApRoleLabel(settings, bill.capturedBy)}</div>
                      {bill.approvedBy && !bill.isDirectExpense && (
                        <div className="text-[#15803D]">
                          Approved: {getApRoleLabel(settings, bill.approvedBy)}
                        </div>
                      )}
                      {bill.status === 'rejected' && bill.rejectedBy && (
                        <div className="text-[#B91C1C]">
                          Returned: {getApRoleLabel(settings, bill.rejectedBy)}
                        </div>
                      )}
                      {bill.isDirectExpense && (
                        <div className="text-[#64748B]">Paid on capture</div>
                      )}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono-num text-xs ${
                        overdue ? 'text-[#B91C1C] font-medium' : 'text-[#475569]'
                      }`}
                    >
                      {bill.dueDate}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      <div className="font-medium text-[#0F172A]">
                        {formatMoney(
                          bill.status === 'paid' || bill.status === 'rejected' ? bill.amount : bal,
                          settings.country
                        )}
                      </div>
                      {bill.taxAmount ? (
                        <div className="text-[11px] text-[#64748B]">
                          incl. {formatMoney(bill.taxAmount, settings.country)} tax
                        </div>
                      ) : bill.status === 'part_paid' ? (
                        <div className="text-[11px] text-[#64748B]">
                          of {formatMoney(bill.amount, settings.country)}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {bill.status === 'paid' ? (
                        <span className="text-[#15803D]">Paid</span>
                      ) : bill.status === 'rejected' ? (
                        <span className="text-[#B91C1C]">Returned</span>
                      ) : bill.status === 'pending_approval' ? (
                        <span className="text-[#B45309]">Pending approval</span>
                      ) : overdue ? (
                        <span className="text-[#B91C1C]">Overdue</span>
                      ) : bill.status === 'part_paid' ? (
                        <span className="text-[#B45309]">Part-paid</span>
                      ) : (
                        <span className="text-[#0F5C4D]">Approved</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {bill.status === 'pending_approval' && canApproveCurrentActing && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveBill(bill)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingBillId(bill.id);
                                setRejectNote('');
                              }}
                              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEE2E2]/60 rounded-lg cursor-pointer"
                              title="Return / reject bill"
                              aria-label="Return bill"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {bill.status === 'pending_approval' && !canApproveCurrentActing && (
                          <span className="text-xs text-[#64748B]">Awaiting approval</span>
                        )}
                        {(bill.status === 'approved' || bill.status === 'part_paid') &&
                          canApproveCurrentActing && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingBillId(bill.id);
                                setPayAmount(String(bal));
                                setPayRef('');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Pay bill
                            </button>
                          )}
                        {bill.status === 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleResubmitBill(bill)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Resubmit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailBillId(bill.id)}
                          className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
                          title="View bill details & payment history"
                          aria-label="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Expenses by category, payment rails & Suppliers directory */}
      {bills.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">Expenses by category</h2>
              <span className="text-xs font-mono-num text-[#64748B]">
                Total {formatMoney(totalBilledAll, settings.country)}
              </span>
            </div>
            <div className="space-y-3">
              {expenseByCategory.map((row) => {
                const pct = totalBilledAll > 0 ? Math.round((row.billed / totalBilledAll) * 100) : 0;
                return (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryFilter((prev) => (prev === row.category ? 'all' : row.category))
                        }
                        className="text-[#0F172A] font-medium hover:text-[#0F5C4D] cursor-pointer text-left"
                      >
                        {row.category}{' '}
                        <span className="text-[#64748B] font-normal">({row.count})</span>
                      </button>
                      <span className="font-mono-num text-[#0F172A]">
                        {formatMoney(row.billed, settings.country)}
                        <span className="text-[#64748B] ml-1.5">{pct}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#F2F4F7] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0F5C4D] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">Spend by payment rail</h2>
              <span className="text-xs font-mono-num text-[#64748B]">
                Paid {formatMoney(totals.paidOut, settings.country)}
              </span>
            </div>
            {spendByRail.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E4E7EC]">
                {spendByRail.map((rail) => (
                  <div key={rail.method} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-[#0F172A]">
                        {PAYMENT_METHOD_LABELS[rail.method] ?? rail.method}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {rail.count} {rail.count === 1 ? 'payment' : 'payments'}
                      </p>
                    </div>
                    <span className="font-mono-num font-semibold text-[#0F172A]">
                      {formatMoney(rail.total, settings.country)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">Suppliers directory</h2>
              <span className="text-xs text-[#64748B]">{supplierSummary.length} active</span>
            </div>
            <div className="divide-y divide-[#E4E7EC]">
              {supplierSummary.slice(0, 6).map((sup) => (
                <div key={sup.name} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSearchQuery(sup.name)}
                      className="font-medium text-[#0F172A] hover:text-[#0F5C4D] truncate block cursor-pointer"
                    >
                      {sup.name}
                    </button>
                    <p className="text-[#64748B]">
                      {sup.count} {sup.count === 1 ? 'bill' : 'bills'} · Total{' '}
                      <span className="font-mono-num">{formatMoney(sup.total, settings.country)}</span>
                    </p>
                  </div>
                  <span
                    className={`font-mono-num font-medium shrink-0 ${
                      sup.balance > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                    }`}
                  >
                    {sup.balance > 0 ? `Due ${formatMoney(sup.balance, settings.country)}` : 'Settled'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Supplier autocomplete datalist */}
      <datalist id="omnigrow-suppliers-list">
        {knownSuppliers.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Add Bill / Expense slide-over */}
      {showAddBill && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
          onClick={() => setShowAddBill(false)}
        >
          <form
            onSubmit={(e) => void handleAddBill(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-4 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  {isDirectExpense ? 'Record direct expense' : 'Capture supplier bill'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isDirectExpense
                    ? 'Logs a receipt, card purchase, or cash expense as already paid.'
                    : `Recorded as ${getApRoleLabel(settings, actingAs)}. Requires approval from a different role.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBill(false)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Supplier</label>
                  <input
                    type="text"
                    required
                    list="omnigrow-suppliers-list"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder={preset.supplierPlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Invoice / receipt ref
                  </label>
                  <input
                    type="text"
                    value={supplierInvoiceRef}
                    onChange={(e) => setSupplierInvoiceRef(e.target.value)}
                    placeholder="e.g. INV-0419"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    {isDirectExpense ? 'Expense date' : 'Due date'}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={preset.descriptionPlaceholder}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Total amount ({profile.currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Tax / VAT (optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#0F172A] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDirectExpense}
                  onChange={(e) => setIsDirectExpense(e.target.checked)}
                  className="accent-[#0F5C4D]"
                />
                Direct expense (already paid on receipt / card)
              </label>

              {isDirectExpense && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#0F172A] mb-1">Paid via</label>
                    <select
                      value={directPayMethod}
                      onChange={(e) => setDirectPayMethod(e.target.value as PaymentMethod)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                    >
                      <option value="verto_card">Verto virtual card (expense card)</option>
                      {profile.paymentMethods.map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {directPayMethod === 'verto_card' &&
                    renderVertoCardSelector(
                      directVertoCardId,
                      setDirectVertoCardId,
                      directChargeVertoSandbox,
                      setDirectChargeVertoSandbox,
                      Number(amount) || 0,
                      selectedDirectCard
                    )}
                  {['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(directPayMethod) && (
                    <div>
                      <label className="block text-xs font-medium text-[#0F172A] mb-1">
                        POS / payment provider
                      </label>
                      <select
                        value={directPosProvider}
                        onChange={(e) => setDirectPosProvider(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                      >
                        {POS_PROVIDER_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddBill(false)}
                className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyCardCharge}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busyCardCharge
                  ? 'Charging card...'
                  : isDirectExpense
                  ? 'Save paid expense'
                  : 'Save for approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pay Bill slide-over */}
      {activePayBill && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
          onClick={() => setPayingBillId(null)}
        >
          <form
            onSubmit={(e) => void handleRecordBillPayment(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-4 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">Pay supplier bill</h2>
                <p className="text-xs text-[#64748B] font-mono-num">
                  {activePayBill.billNumber} · {activePayBill.supplierName} · Balance{' '}
                  {formatMoney(getBillBalance(activePayBill), settings.country)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingBillId(null)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Amount ({profile.currencyCode})
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  max={getBillBalance(activePayBill)}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                >
                  <option value="verto_card">Verto virtual card (expense card)</option>
                  {profile.paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
              {payMethod === 'verto_card' &&
                renderVertoCardSelector(
                  payVertoCardId,
                  setPayVertoCardId,
                  payChargeVertoSandbox,
                  setPayChargeVertoSandbox,
                  Number(payAmount) || 0,
                  selectedPayCard
                )}
              {['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(payMethod) && (
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    POS / payment provider
                  </label>
                  <select
                    value={payPosProvider}
                    onChange={(e) => setPayPosProvider(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    {POS_PROVIDER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Reference {payMethod === 'verto_card' ? '(optional — auto-filled by Verto)' : ''}
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. EFT-SUP-901"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingBillId(null)}
                className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyCardCharge}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busyCardCharge ? 'Charging card...' : 'Save payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return / Reject Bill Modal */}
      {activeRejectBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 p-4 backdrop-blur-[2px]"
          onClick={() => setRejectingBillId(null)}
        >
          <form
            onSubmit={handleRejectBill}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Return bill {activeRejectBill.billNumber}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {activeRejectBill.supplierName} ·{' '}
                  {formatMoney(activeRejectBill.amount, settings.country)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectingBillId(null)}
                className="p-1 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Reason for returning (shown on audit trail)
              </label>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="e.g. Missing VAT number or wrong quote amount"
                className="w-full p-3 rounded-lg border border-[#D0D5DD] text-sm resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingBillId(null)}
                className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg cursor-pointer"
              >
                Return bill
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bill Detail & Audit Trail Drawer */}
      {activeDetailBill && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
          onClick={() => setDetailBillId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-[#E4E7EC] h-full shadow-lg p-6 space-y-5 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-mono-num text-[#64748B]">
                  {activeDetailBill.billNumber} · {activeDetailBill.category}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  {activeDetailBill.supplierName}
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">{activeDetailBill.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailBillId(null)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E4E7EC] p-3 text-center">
              <div>
                <div className="text-[11px] text-[#64748B]">Total</div>
                <div className="font-mono-num text-sm font-semibold text-[#0F172A]">
                  {formatMoney(activeDetailBill.amount, settings.country)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Paid</div>
                <div className="font-mono-num text-sm font-semibold text-[#15803D]">
                  {formatMoney(getBillPaid(activeDetailBill), settings.country)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Balance</div>
                <div className="font-mono-num text-sm font-semibold text-[#B45309]">
                  {formatMoney(
                    activeDetailBill.status === 'rejected' ? 0 : getBillBalance(activeDetailBill),
                    settings.country
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-[#0F172A]">Approval &amp; document trail</h3>
              <div className="rounded-lg border border-[#E4E7EC] p-3 space-y-1.5 text-[#475569]">
                <div>
                  Captured by: <strong className="text-[#0F172A]">{getApRoleLabel(settings, activeDetailBill.capturedBy)}</strong> ({activeDetailBill.createdAt})
                </div>
                {activeDetailBill.approvedBy && (
                  <div className="text-[#15803D]">
                    Approved by: <strong>{getApRoleLabel(settings, activeDetailBill.approvedBy)}</strong>
                    {activeDetailBill.approvedAt ? ` (${activeDetailBill.approvedAt})` : ''}
                  </div>
                )}
                {activeDetailBill.rejectedBy && (
                  <div className="text-[#B91C1C]">
                    Returned by: <strong>{getApRoleLabel(settings, activeDetailBill.rejectedBy)}</strong>
                    {activeDetailBill.rejectionNote ? ` — "${activeDetailBill.rejectionNote}"` : ''}
                  </div>
                )}
                <div>Due date: <span className="font-mono-num">{activeDetailBill.dueDate}</span></div>
                {activeDetailBill.supplierInvoiceRef && (
                  <div>Supplier ref: <span className="font-mono-num">{activeDetailBill.supplierInvoiceRef}</span></div>
                )}
                {activeDetailBill.sourceDocRef && (
                  <div className="flex items-center justify-between pt-1">
                    <span>Linked OCR scan: <span className="font-mono-num">{activeDetailBill.sourceDocRef}</span></span>
                    {(onOpenDoc || onOpenDocs) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailBillId(null);
                          if (onOpenDoc && activeDetailBill.sourceDocRef) {
                            onOpenDoc(activeDetailBill.sourceDocRef);
                          } else {
                            onOpenDocs?.();
                          }
                        }}
                        className="text-[#0F5C4D] font-semibold hover:underline cursor-pointer"
                      >
                        Open scan →
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-[#0F172A]">Payments ({activeDetailBill.payments.length})</h3>
              {activeDetailBill.payments.length === 0 ? (
                <p className="text-[#64748B] rounded-lg border border-dashed border-[#D0D5DD] p-3">
                  No payments recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E4E7EC] rounded-lg border border-[#E4E7EC]">
                  {activeDetailBill.payments.map((p) => (
                    <div key={p.id} className="p-3 flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-medium text-[#0F172A] flex items-center gap-1.5">
                          {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                          {p.vertoCardLast4 && (
                            <span className="font-mono-num text-[11px] bg-[#EAF3F1] text-[#0F5C4D] px-1.5 py-0.5 rounded">
                              •••• {p.vertoCardLast4}
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num text-[11px] text-[#64748B]">
                          {p.date} · Ref: {p.reference}
                        </div>
                        {p.note && <div className="text-[11px] text-[#64748B]">{p.note}</div>}
                      </div>
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {formatMoney(p.amount, settings.country)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E7EC]">
              {activeDetailBill.payments.length === 0 ? (
                <button
                  type="button"
                  onClick={() => handleDeleteBill(activeDetailBill)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete draft
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                {activeDetailBill.status === 'pending_approval' && canApproveCurrentActing && (
                  <button
                    type="button"
                    onClick={() => {
                      handleApproveBill(activeDetailBill);
                      setDetailBillId(null);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                  >
                    Approve bill
                  </button>
                )}
                {(activeDetailBill.status === 'approved' || activeDetailBill.status === 'part_paid') &&
                  canApproveCurrentActing && (
                    <button
                      type="button"
                      onClick={() => {
                        const bal = getBillBalance(activeDetailBill);
                        setDetailBillId(null);
                        setPayingBillId(activeDetailBill.id);
                        setPayAmount(String(bal));
                        setPayRef('');
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                    >
                      Pay bill
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
