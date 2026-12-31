import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Fingerprint,
  HelpCircle,
  Landmark,
  Lock,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { getSectorCopy } from '../data/sectorCopy';
import { getEffectiveRoleDefinition } from '../data/rolesConfig';
import { todayIso, uid } from '../store/storage';
import type { OmniGrowData, PayableBill, WorkspaceTab } from '../types/omnigrow';
import {
  VERTO_ATLAS_DOCS_URL,
  VERTO_CARD_CATEGORIES,
  VERTO_CURRENCIES,
  type VertoAccountStatus,
  type VertoCurrency,
  type VertoTransaction,
  type VertoVirtualCard,
  type VertoWorkspaceResponse,
} from '../types/vertoFinance';
import { vertoFinanceApi } from '../utils/vertoFinanceApi';

interface VertoEmbeddedFinanceViewProps {
  data: OmniGrowData;
  onUpdateData?: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onNavigate?: (tab: WorkspaceTab) => void;
}

type FinanceTab = 'overview' | 'cards' | 'rewards' | 'ledger' | 'help';

const STATUS_BADGE: Record<VertoAccountStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  pending_kyc: { label: 'KYC required', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  pending_compliance: { label: 'Compliance review', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  tc_required: { label: 'Accept T&Cs', cls: 'bg-violet-50 text-violet-800 border-violet-200' },
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  suspended: { label: 'Suspended', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

function fmtCurrency(amount: number, currency: VertoCurrency): string {
  const sym: Record<VertoCurrency, string> = {
    ZAR: 'R',
    USD: '$',
    GBP: '£',
    EUR: '€',
    UGX: 'UGX ',
  };
  return `${sym[currency]}${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: currency === 'UGX' ? 0 : 2,
    maximumFractionDigits: currency === 'UGX' ? 0 : 2,
  })}`;
}

export const VertoEmbeddedFinanceView: React.FC<VertoEmbeddedFinanceViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  onNavigate,
}) => {
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const currentApRole = getEffectiveRoleDefinition(settings, settings.activeRole).apRole;
  const defaultCurr: VertoCurrency = settings.country === 'UG' ? 'UGX' : 'ZAR';
  const defaultDept = useMemo(() => {
    if (settings.sector === 'school') return 'Admin & Bursar';
    if (copy.categoryKey === 'events_ticketing') return 'Production & Venues';
    if (copy.categoryKey === 'bnb') return 'Housekeeping & Ops';
    if (copy.categoryKey === 'travel') return 'Fleet & Guides';
    if (copy.categoryKey === 'salon') return 'Floor & Stock';
    return 'Operations';
  }, [settings.sector, copy.categoryKey]);
  const defaultMerchant = useMemo(() => {
    if (settings.sector === 'school') return 'City Print & Stationery';
    if (copy.categoryKey === 'events_ticketing') return 'Apex Sound & Lighting';
    if (copy.categoryKey === 'bnb') return 'FreshLinen Supply';
    if (copy.categoryKey === 'travel') return 'TotalEnergies Fleet';
    if (copy.categoryKey === 'salon') return 'Braids Supply Co.';
    return 'Takealot Business';
  }, [settings.sector, copy.categoryKey]);

  const [tab, setTab] = useState<FinanceTab>('overview');
  const [ws, setWs] = useState<VertoWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  // Onboarding form
  const [legalName, setLegalName] = useState(settings.businessName);
  const [regNo, setRegNo] = useState('');
  const [bizType, setBizType] = useState('Private Company (Pty) Ltd');
  const [directorName, setDirectorName] = useState('');
  const [directorEmail, setDirectorEmail] = useState(settings.businessEmail || '');
  const [directorId, setDirectorId] = useState('');
  const [reqCurrencies, setReqCurrencies] = useState<VertoCurrency[]>(
    settings.country === 'UG' ? ['UGX', 'USD', 'GBP'] : ['ZAR', 'USD', 'GBP', 'EUR']
  );

  // Fund modal (gateway top-up)
  const [showFundModal, setShowFundModal] = useState(false);
  const [fundAmount, setFundAmount] = useState('1000');
  const [fundCurrency, setFundCurrency] = useState<VertoCurrency>(defaultCurr);
  const [fundGatewayId, setFundGatewayId] = useState('');
  const [fundTargetCardId, setFundTargetCardId] = useState('');

  // Load card from wallet modal
  const [walletLoadCard, setWalletLoadCard] = useState<VertoVirtualCard | null>(null);
  const [walletLoadAmount, setWalletLoadAmount] = useState('500');

  // Edit card limits modal
  const [editCard, setEditCard] = useState<VertoVirtualCard | null>(null);
  const [editMonthlyLimit, setEditMonthlyLimit] = useState('5000');
  const [editSingleTxLimit, setEditSingleTxLimit] = useState('2000');
  const [editAllowedCats, setEditAllowedCats] = useState<string[]>([]);

  // Cancel card confirmation
  const [cancelConfirmCardId, setCancelConfirmCardId] = useState<string | null>(null);

  // Create card modal
  const [showCardModal, setShowCardModal] = useState(false);
  const [cardholderName, setCardholderName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [department, setDepartment] = useState(defaultDept);
  const [cardLabel, setCardLabel] = useState('');
  const [cardCurrency, setCardCurrency] = useState<VertoCurrency>(defaultCurr);
  const [cardBrand, setCardBrand] = useState<'Visa' | 'Mastercard'>('Visa');
  const [monthlyLimit, setMonthlyLimit] = useState('5000');
  const [singleTxLimit, setSingleTxLimit] = useState('2000');
  const [initialLoad, setInitialLoad] = useState('0');
  const [allowedCats, setAllowedCats] = useState<string[]>(['Transport & Fuel', 'Supplies & Stock']);

  useEffect(() => {
    setDepartment(defaultDept);
  }, [defaultDept]);

  // Spend simulator modal
  const [spendCard, setSpendCard] = useState<VertoVirtualCard | null>(null);
  const [spendAmount, setSpendAmount] = useState('350');
  const [spendMerchant, setSpendMerchant] = useState(defaultMerchant);
  const [spendCategory, setSpendCategory] = useState('Supplies & Stock');
  const [logSpendToBills, setLogSpendToBills] = useState(true);

  useEffect(() => {
    setSpendMerchant(defaultMerchant);
  }, [defaultMerchant]);

  // Rewards redeem
  const [redeemPoints, setRedeemPoints] = useState('100');
  const [redeemCurrency, setRedeemCurrency] = useState<VertoCurrency>(defaultCurr);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vertoFinanceApi.getWorkspace();
      setWs(res);
      setAuthRequired(false);
      if (res.account) {
        setLegalName(res.account.legalBusinessName || settings.businessName);
        setRegNo(res.account.registrationNumber || '');
        setBizType(res.account.businessType || 'Private Company (Pty) Ltd');
        setDirectorName(res.account.directorName || '');
        setDirectorEmail(res.account.directorEmail || '');
        if (res.account.requestedCurrencies.length > 0) {
          setReqCurrencies(res.account.requestedCurrencies);
        }
      }
      if (!fundGatewayId && res.gateways.length > 0) {
        setFundGatewayId(res.gateways[0].id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load Embedded Finance.';
      if (/401|sign in|unauthoriz|auth/i.test(msg)) {
        setAuthRequired(true);
      } else {
        onNotify(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [fundGatewayId, onNotify, settings.businessName]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const account = ws?.account || null;
  const kycStatus = ws?.kycStatus;
  const activeCards = useMemo(() => (ws?.cards || []).filter((c) => c.status !== 'cancelled'), [ws]);

  const toggleReqCurrency = (curr: VertoCurrency) => {
    setReqCurrencies((prev) =>
      prev.includes(curr) ? (prev.length > 1 ? prev.filter((x) => x !== curr) : prev) : [...prev, curr]
    );
  };

  const toggleCategory = (cat: string) => {
    setAllowedCats((prev) => (prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]));
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await vertoFinanceApi.applyAccount({
        legalBusinessName: legalName.trim(),
        registrationNumber: regNo.trim(),
        country: settings.country,
        businessType: bizType.trim(),
        directorName: directorName.trim(),
        directorEmail: directorEmail.trim(),
        directorIdNumber: directorId.trim() || undefined,
        requestedCurrencies: reqCurrencies,
      });
      await loadWorkspace();
      const blocking = res.issues.filter((i) => i.severity === 'blocking');
      onNotify(
        blocking.length > 0
          ? `Saved application — ${blocking.length} blocking check(s) remaining.`
          : 'Verto Atlas application submitted for compliance review!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateApprove = async () => {
    setBusy(true);
    try {
      await vertoFinanceApi.simulateAccountApproval();
      await loadWorkspace();
      onNotify('Sandbox compliance approved — accept Director T&Cs to activate wallets.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approval simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptTerms = async () => {
    setBusy(true);
    try {
      await vertoFinanceApi.acceptDirectorTerms();
      await loadWorkspace();
      onNotify('Verto Atlas account activated! Multi-currency wallets provisioned.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to accept Terms.');
    } finally {
      setBusy(false);
    }
  };

  const handleFund = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await vertoFinanceApi.topUpViaGateway({
        currency: fundCurrency,
        amount: Number(fundAmount),
        providerId: fundGatewayId || undefined,
        targetCardId: fundTargetCardId || undefined,
      });
      setShowFundModal(false);
      setFundTargetCardId('');
      await loadWorkspace();
      onNotify(
        `Funded ${fmtCurrency(Number(fundAmount), fundCurrency)}${
          res.pointsEarned > 0 ? ` · Earned +${res.pointsEarned} reward pts!` : ''
        }`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gateway top-up failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await vertoFinanceApi.createVirtualCard({
        cardholderName: cardholderName.trim(),
        staffEmail: staffEmail.trim() || undefined,
        department: department.trim(),
        label: cardLabel.trim() || `${cardholderName.trim()} Expenses`,
        currency: cardCurrency,
        brand: cardBrand,
        monthlyLimit: Number(monthlyLimit),
        singleTxLimit: Number(singleTxLimit),
        initialLoadAmount: Number(initialLoad) || 0,
        allowedCategories: allowedCats,
      });
      setShowCardModal(false);
      setCardholderName('');
      setStaffEmail('');
      setCardLabel('');
      setInitialLoad('0');
      await loadWorkspace();
      onNotify(`Issued ${res.card.brand} virtual card •••• ${res.card.last4}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Card creation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCardStatus = async (card: VertoVirtualCard, status: VertoVirtualCard['status']) => {
    setBusy(true);
    try {
      await vertoFinanceApi.updateCard(card.id, { status });
      setCancelConfirmCardId(null);
      await loadWorkspace();
      onNotify(`Card •••• ${card.last4} marked ${status}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update card.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadFromWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletLoadCard) return;
    setBusy(true);
    try {
      await vertoFinanceApi.loadCardFromWallet(walletLoadCard.id, Number(walletLoadAmount));
      setWalletLoadCard(null);
      await loadWorkspace();
      onNotify(`Loaded ${fmtCurrency(Number(walletLoadAmount), walletLoadCard.currency)} from wallet onto •••• ${walletLoadCard.last4}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load card from wallet.');
    } finally {
      setBusy(false);
    }
  };

  const openEditCard = (card: VertoVirtualCard) => {
    setEditCard(card);
    setEditMonthlyLimit(String(card.monthlyLimit));
    setEditSingleTxLimit(String(card.singleTxLimit));
    setEditAllowedCats(card.allowedCategories || []);
  };

  const handleSaveCardLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCard) return;
    setBusy(true);
    try {
      await vertoFinanceApi.updateCard(editCard.id, {
        monthlyLimit: Number(editMonthlyLimit),
        singleTxLimit: Number(editSingleTxLimit),
        allowedCategories: editAllowedCats,
      });
      setEditCard(null);
      await loadWorkspace();
      onNotify(`Updated limits & categories for •••• ${editCard.last4}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update card limits.');
    } finally {
      setBusy(false);
    }
  };

  const linkedBillRefs = useMemo(() => {
    const refs = new Set<string>();
    for (const b of data.bills ?? []) {
      for (const p of b.payments) {
        if (p.vertoTxRef) refs.add(p.vertoTxRef);
        if (p.reference) refs.add(p.reference);
      }
    }
    return refs;
  }, [data.bills]);

  const appendExpenseBillForTx = useCallback(
    (params: {
      merchant: string;
      category: string;
      amount: number;
      cardId?: string;
      cardLast4?: string;
      txRef: string;
      date?: string;
    }) => {
      if (!onUpdateData) return;
      const today = params.date || todayIso(0);
      onUpdateData((prev) => {
        const existingBills = prev.bills ?? [];
        const billNum = `BILL-${prev.settings.currentYear}-${String(existingBills.length + 1).padStart(3, '0')}`;
        const bill: PayableBill = {
          id: uid('bill'),
          billNumber: billNum,
          supplierName: params.merchant,
          supplierInvoiceRef: params.txRef,
          category: params.category,
          description: `Verto card spend${params.cardLast4 ? ` (•••• ${params.cardLast4})` : ''}`,
          amount: params.amount,
          dueDate: today,
          status: 'paid',
          capturedBy: currentApRole,
          approvedBy: currentApRole,
          approvedAt: today,
          isDirectExpense: true,
          payments: [
            {
              id: uid('pay'),
              amount: params.amount,
              method: 'verto_card',
              reference: params.txRef,
              date: today,
              recordedAt: new Date().toISOString(),
              note: `Synced from Verto virtual card${params.cardLast4 ? ` •••• ${params.cardLast4}` : ''}`,
              vertoCardId: params.cardId,
              vertoCardLast4: params.cardLast4,
              vertoTxRef: params.txRef,
            },
          ],
          createdAt: today,
        };
        return { ...prev, bills: [bill, ...existingBills] };
      });
    },
    [onUpdateData, currentApRole]
  );

  const handleLogTxAsExpense = (tx: VertoTransaction) => {
    const parts = tx.description.split(' · ');
    const merchant = parts[0] || tx.description;
    const catPart = (parts[1] || 'Supplies & Stock').replace(/\s*\(••••.*$/, '').trim() || 'Supplies & Stock';
    appendExpenseBillForTx({
      merchant,
      category: catPart,
      amount: tx.amount,
      cardId: tx.cardId,
      cardLast4: tx.cardLast4,
      txRef: tx.reference,
      date: tx.createdAt.slice(0, 10),
    });
    onNotify(`Logged ${tx.reference} in Suppliers, bills & expenses.`);
  };

  const handleSimulateSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spendCard) return;
    setBusy(true);
    try {
      const amountNum = Number(spendAmount);
      const merchantClean = spendMerchant.trim();
      const res = await vertoFinanceApi.simulateCardSpend(spendCard.id, {
        amount: amountNum,
        merchant: merchantClean,
        category: spendCategory,
      });
      if (logSpendToBills && onUpdateData) {
        appendExpenseBillForTx({
          merchant: merchantClean,
          category: spendCategory,
          amount: amountNum,
          cardId: spendCard.id,
          cardLast4: spendCard.last4,
          txRef: res.transaction.reference,
        });
      }
      setSpendCard(null);
      await loadWorkspace();
      onNotify(
        `Card purchase recorded${
          logSpendToBills && onUpdateData ? ' & logged in Bills & AP' : ''
        }${res.pointsEarned > 0 ? ` · +${res.pointsEarned} reward pts earned!` : ''}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Spend simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await vertoFinanceApi.redeemRewards(Number(redeemPoints), redeemCurrency);
      await loadWorkspace();
      onNotify(`Redeemed ${redeemPoints} pts → ${fmtCurrency(res.creditAmount, redeemCurrency)} wallet credit!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Redemption failed.');
    } finally {
      setBusy(false);
    }
  };

  const openFundForCard = (card: VertoVirtualCard) => {
    setFundCurrency(card.currency);
    setFundTargetCardId(card.id);
    setShowFundModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Landmark className="h-5 w-5" />
            </span>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Embedded Finance &amp; Virtual Cards
            </h1>
            {account && (
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[account.status].cls}`}>
                {STATUS_BADGE[account.status].label}
              </span>
            )}
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Verto Atlas · {ws?.platformInfo.sandbox ? 'Sandbox' : 'Live'}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            Request a multi-currency business account via{' '}
            <a
              href={VERTO_ATLAS_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
            >
              Verto Atlas for Platform
            </a>
            , issue virtual staff expense cards funded by your payment gateway, and earn Treasury Rewards points.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('payables')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Receipt className="h-4 w-4 text-emerald-700" />
              Bills &amp; AP
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {account?.status === 'active' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFundTargetCardId('');
                  setFundCurrency(account.wallets[0]?.currency || defaultCurr);
                  setShowFundModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <Wallet className="h-4 w-4" />
                Load via Gateway
              </button>
              <button
                type="button"
                onClick={() => setShowCardModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                New virtual card
              </button>
            </>
          )}
        </div>
      </div>

      {authRequired && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Sign in to your workspace account to apply for a Verto Atlas account, manage multi-currency wallets, and issue virtual expense cards.
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'overview', label: 'Account & Wallets', icon: Landmark },
            { id: 'cards', label: `Virtual Cards (${activeCards.length})`, icon: CreditCard },
            { id: 'rewards', label: `Rewards (${account?.rewardsPoints ?? 0} pts)`, icon: Award },
            { id: 'ledger', label: 'Transactions', icon: ArrowUpRight },
            { id: 'help', label: 'Help & Tips', icon: HelpCircle },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Quick QR + KYC strip */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${kycStatus?.meetsRequirement ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
              <Fingerprint className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                VerifyNow KYC: {kycStatus?.verifiedCount ? `${kycStatus.verifiedCount} verified` : 'Verification pending'}
              </div>
              <div className="text-[11px] text-slate-500">
                {kycStatus?.requireKycForAccount
                  ? 'Required before Verto Atlas Level 3 activation.'
                  : 'Optional for sandbox — recommended for live payouts.'}
              </div>
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('kyc')}
              className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Open KYC
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-semibold text-slate-900">Need payment or intake QR codes?</div>
              <div className="text-[11px] text-slate-500">
                Payment QRs live in Global billing → CloudMode &amp; QR. Form QRs live in Share &amp; QR.
              </div>
            </div>
          </div>
          {onNavigate && (
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => onNavigate('billing_engine')}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Pay QR
              </button>
              <button
                type="button"
                onClick={() => onNavigate('share')}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Form QR
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: OVERVIEW & WALLETS */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Active wallets */}
          {account?.status === 'active' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Multi-Currency Verto Wallets</h2>
                <span className="text-xs text-slate-500">Company ID: {account.vertoCompanyId}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {account.wallets.map((w) => (
                  <div key={w.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                        {w.currency}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFundCurrency(w.currency);
                          setFundTargetCardId('');
                          setShowFundModal(true);
                        }}
                        className="text-xs font-medium text-emerald-700 hover:underline"
                      >
                        + Top up
                      </button>
                    </div>
                    <div className="mt-3 text-2xl font-semibold text-slate-900">
                      {fmtCurrency(w.balance, w.currency)}
                    </div>
                    <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                      <div className="truncate font-medium text-slate-700">{w.bankName}</div>
                      <div>Acct {w.accountNumberMasked} · Code {w.routingOrBranchCode}</div>
                      {w.ibanOrSwift && <div className="truncate font-mono">{w.ibanOrSwift}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending / T&C action banners */}
          {account && account.status === 'pending_compliance' && (
            <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-sky-900">Under Verto Level 3 compliance review</div>
                <p className="mt-0.5 text-xs text-sky-800">
                  All blocking submission checks passed. In sandbox mode you can fast-track compliance review to test Director T&amp;C activation.
                </p>
              </div>
              {account.environment === 'sandbox' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSimulateApprove()}
                  className="shrink-0 rounded-xl bg-sky-700 px-4 py-2 text-xs font-medium text-white hover:bg-sky-800"
                >
                  Simulate compliance pass
                </button>
              )}
            </div>
          )}

          {account && account.status === 'tc_required' && (
            <div className="flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-violet-900">Director Terms &amp; Conditions Acceptance</div>
                <p className="mt-0.5 text-xs text-violet-800">
                  Under Verto Atlas for Platform, director <strong>{account.directorName}</strong> ({account.directorEmail}) must accept Verto’s Terms &amp; Conditions to activate virtual accounts and cards.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAcceptTerms()}
                className="shrink-0 rounded-xl bg-violet-700 px-4 py-2 text-xs font-medium text-white hover:bg-violet-800"
              >
                Accept T&amp;Cs &amp; Activate
              </button>
            </div>
          )}

          {/* Application / Onboarding Check Form */}
          {(!account || account.status === 'draft' || account.status === 'pending_kyc') && (
            <form onSubmit={(e) => void handleApply(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Request Verto Atlas Business Account</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Complete your Level 3 onboarding profile. We run pre-submission validation checks matching Verto Atlas (blocking vs warning issues) and reuse your VerifyNow KYC status automatically.
                </p>
              </div>

              {account && account.submissionIssues.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4" />
                    Pre-submission checks
                  </div>
                  {account.submissionIssues.map((iss, idx) => (
                    <div key={`${iss.code}-${idx}`} className="flex items-center gap-2 text-amber-900">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          iss.severity === 'blocking' ? 'bg-rose-100 text-rose-800' : 'bg-amber-200 text-amber-900'
                        }`}
                      >
                        {iss.severity}
                      </span>
                      <span>{iss.message}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Legal business name *</label>
                  <input
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Registration number (CIPC / URSB) *</label>
                  <input
                    required
                    value={regNo}
                    onChange={(e) => setRegNo(e.target.value)}
                    placeholder="2021/123456/07"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Director full name *</label>
                  <input
                    required
                    value={directorName}
                    onChange={(e) => setDirectorName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Director email *</label>
                  <input
                    required
                    type="email"
                    value={directorEmail}
                    onChange={(e) => setDirectorEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Business type</label>
                  <input
                    value={bizType}
                    onChange={(e) => setBizType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Director ID number (stored masked)</label>
                  <input
                    value={directorId}
                    onChange={(e) => setDirectorId(e.target.value)}
                    placeholder="Optional — speeds review"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-700">Requested multi-currency wallets</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {VERTO_CURRENCIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleReqCurrency(c)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        reqCurrencies.includes(c)
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {busy ? 'Submitting...' : 'Submit Atlas Account Request'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: VIRTUAL CARDS */}
      {tab === 'cards' && (
        <div className="space-y-4">
          {account?.status !== 'active' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <CreditCard className="mx-auto h-9 w-9 text-slate-300" />
              <div className="mt-3 text-sm font-semibold text-slate-900">Activate your Verto account first</div>
              <p className="mt-1 text-xs text-slate-500">
                Complete onboarding and accept Director T&amp;Cs in the Account &amp; Wallets tab to issue staff virtual expense cards.
              </p>
            </div>
          ) : activeCards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <CreditCard className="mx-auto h-9 w-9 text-slate-300" />
              <div className="mt-3 text-sm font-semibold text-slate-900">No virtual staff cards yet</div>
              <p className="mt-1 text-xs text-slate-500">
                Issue cards with monthly spend caps, load them from your wallet or payment gateway, and earn rewards points on every purchase.
              </p>
              <button
                type="button"
                onClick={() => setShowCardModal(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> Issue first virtual card
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activeCards.map((card) => {
                const pct = Math.min(100, Math.round((card.monthlySpent / Math.max(1, card.monthlyLimit)) * 100));
                return (
                  <div key={card.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div
                      className={`rounded-2xl p-5 text-white shadow-sm ${
                        card.status === 'frozen'
                          ? 'bg-gradient-to-br from-slate-500 to-slate-700'
                          : 'bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs opacity-90">
                        <span>{card.department} · {card.currency}</span>
                        <span className="font-semibold uppercase tracking-wider">{card.brand}</span>
                      </div>
                      <div className="mt-5 font-mono text-lg tracking-widest">
                        •••• •••• •••• {card.last4}
                      </div>
                      <div className="mt-4 flex items-end justify-between">
                        <div>
                          <div className="text-[10px] uppercase opacity-70">Cardholder</div>
                          <div className="text-sm font-medium">{card.cardholderName}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase opacity-70">Available</div>
                          <div className="text-base font-semibold">{fmtCurrency(card.balance, card.currency)}</div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Monthly spend: {fmtCurrency(card.monthlySpent, card.currency)}</span>
                        <span>Limit: {fmtCurrency(card.monthlyLimit, card.currency)}</span>
                      </div>
                      <progress
                        value={pct}
                        max={100}
                        className="mt-1 h-1.5 w-full overflow-hidden rounded-full accent-emerald-600"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>Single-tx cap: {fmtCurrency(card.singleTxLimit, card.currency)}</span>
                      <span>
                        {card.allowedCategories.length > 0
                          ? card.allowedCategories.slice(0, 2).join(', ')
                          : 'All categories'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setWalletLoadCard(card);
                          setWalletLoadAmount('500');
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Load from wallet
                      </button>
                      <button
                        type="button"
                        onClick={() => openFundForCard(card)}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        Gateway top-up
                      </button>
                      {card.environment === 'sandbox' && card.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSpendCard(card);
                            setSpendAmount('250');
                            setSpendMerchant(defaultMerchant);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Record spend (+pts)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditCard(card)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Limits
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCardStatus(card, card.status === 'frozen' ? 'active' : 'frozen')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Snowflake className="h-3.5 w-3.5" />
                        {card.status === 'frozen' ? 'Unfreeze' : 'Freeze'}
                      </button>
                      {cancelConfirmCardId === card.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCardStatus(card, 'cancelled')}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
                          >
                            Confirm cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelConfirmCardId(null)}
                            className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 cursor-pointer"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCancelConfirmCardId(card.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                          title="Cancel virtual card"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REWARDS */}
      {tab === 'rewards' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-1">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Treasury Rewards</span>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {account?.rewardsTier || 'Silver'}
                </span>
              </div>
              <div className="mt-2 text-3xl font-bold text-emerald-950">
                {(account?.rewardsPoints ?? 0).toLocaleString()} pts
              </div>
              <div className="mt-1 text-xs text-emerald-800">
                Earn {ws?.platformInfo.rewardsEarnRatePer100 ?? 2} pts per R100 equivalent funded or spent. Worth R
                {((account?.rewardsPoints ?? 0) * (ws?.platformInfo.rewardsPointValueZar ?? 0.5)).toFixed(2)}.
              </div>
            </div>

            {account?.status === 'active' && (
              <form onSubmit={(e) => void handleRedeem(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">Redeem points to wallet</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Points to redeem (min 10)</label>
                  <input
                    type="number"
                    min={10}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Credit currency</label>
                  <select
                    value={redeemCurrency}
                    onChange={(e) => setRedeemCurrency(e.target.value as VertoCurrency)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {VERTO_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy || (account.rewardsPoints ?? 0) < 10}
                  className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Convert points to credit
                </button>
              </form>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900">Rewards Ledger</h3>
            {(!ws?.rewardLedger || ws.rewardLedger.length === 0) ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Top up a Verto wallet via gateway or spend on a staff virtual card to start earning rewards points.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {ws.rewardLedger.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{item.description}</div>
                      <div className="text-[11px] text-slate-500">{new Date(item.createdAt).toLocaleString()}</div>
                    </div>
                    <span className={`font-semibold ${item.points >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {item.points >= 0 ? `+${item.points}` : item.points} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: TRANSACTIONS */}
      {tab === 'ledger' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {(!ws?.transactions || ws.transactions.length === 0) ? (
            <div className="p-10 text-center text-sm text-slate-500">No embedded finance transactions yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Description &amp; Ref</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Rewards</th>
                    <th className="px-4 py-3">Bills &amp; AP</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ws.transactions.map((tx) => {
                    const isCardSpend = tx.type === 'card_spend';
                    const isLogged = linkedBillRefs.has(tx.reference);
                    return (
                      <tr key={tx.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{tx.description}</div>
                          <div className="font-mono text-xs text-slate-500">
                            {tx.reference} · {new Date(tx.createdAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize text-slate-600">{tx.type.replace('_', ' ')}</td>
                        <td className="px-4 py-3 text-xs font-medium text-emerald-700">
                          {tx.pointsEarned > 0 ? `+${tx.pointsEarned} pts` : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {!isCardSpend ? (
                            <span className="text-slate-400">—</span>
                          ) : isLogged ? (
                            onNavigate ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('payables')}
                                className="font-medium text-emerald-700 hover:underline cursor-pointer"
                              >
                                Logged in AP →
                              </button>
                            ) : (
                              <span className="font-medium text-emerald-700">Logged in AP</span>
                            )
                          ) : onUpdateData ? (
                            <button
                              type="button"
                              onClick={() => handleLogTxAsExpense(tx)}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            >
                              + Log expense
                            </button>
                          ) : (
                            <span className="text-slate-400">Not linked</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">
                          <span className={`inline-flex items-center gap-1 ${tx.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'}`}>
                            {tx.direction === 'credit' ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                            {fmtCurrency(tx.amount, tx.currency)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: HELP & TIPS */}
      {tab === 'help' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <QrCode className="h-4 w-4 text-sky-600" />
              Where do I get QR codes?
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>
                <strong>Payment / Invoice QR codes (EMVCo MPM &amp; CPM):</strong> Open <em>Finance → Global billing → CloudMode &amp; QR</em> (or click <strong>QR / Push</strong> on any unpaid invoice).
              </li>
              <li>
                <strong>Enrolment / Booking Form QR codes:</strong> Open <em>Intake &amp; share → Share &amp; QR</em> to print or download your form QR code.
              </li>
            </ul>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Landmark className="h-4 w-4 text-emerald-600" />
              How Verto Atlas for Platform works
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><strong>Step 1 — KYB/KYC:</strong> Verify at least one director or business check in <em>KYC &amp; VerifyNow</em>.</li>
              <li><strong>Step 2 — Pre-submission check:</strong> We catch blocking issues (missing registration number, director email, or KYC) before submission.</li>
              <li><strong>Step 3 — Director T&amp;Cs:</strong> After compliance approval, the nominated director accepts Verto’s Terms &amp; Conditions to unlock multi-currency wallets.</li>
            </ul>
            <a
              href={VERTO_ATLAS_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-emerald-700 hover:underline"
            >
              Read official Verto Atlas docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Tips for staff virtual cards &amp; rewards
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>Set a tight <strong>single-transaction limit</strong> and freeze cards immediately when travel or procurement finishes.</li>
              <li>Fund cards directly from your configured <strong>CloudMode / payment gateway</strong> to earn <strong>{ws?.platformInfo.rewardsEarnRatePer100 ?? 2} pts per R100</strong>.</li>
              <li>Redeem accumulated points directly back into ZAR, USD, GBP, EUR, or UGX wallet credit.</li>
            </ul>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Lock className="h-4 w-4 text-slate-700" />
              Security &amp; Live API setup
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>Virtual cards never expose or store raw card numbers (PAN) or CVVs in browser storage — only masked last 4 digits.</li>
              <li>Platform admins connect live Verto credentials (<code>VERTO_CLIENT_ID</code>, <code>VERTO_API_KEY</code>, <code>VERTO_WEBHOOK_SECRET</code>) under <em>APIs &amp; gateways → Verto Atlas</em>.</li>
              <li>Signed webhook endpoint: <code>{ws?.platformInfo.webhookPath || '/api/webhooks/verto'}</code></li>
            </ul>
          </div>
        </div>
      )}

      {/* Fund via Gateway Modal */}
      {showFundModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {fundTargetCardId ? 'Load Virtual Card via Gateway' : 'Top Up Verto Wallet via Gateway'}
              </h2>
              <button type="button" onClick={() => setShowFundModal(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleFund(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Payment Gateway / CloudMode Provider</label>
                <select
                  value={fundGatewayId}
                  onChange={(e) => setFundGatewayId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {(ws?.gateways || []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.sandbox ? 'Sandbox' : 'Live'})
                    </option>
                  ))}
                  {(!ws?.gateways || ws.gateways.length === 0) && <option value="">Configured Payment Gateway</option>}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Currency</label>
                  <select
                    value={fundCurrency}
                    onChange={(e) => setFundCurrency(e.target.value as VertoCurrency)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {VERTO_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFundModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
                  {busy ? 'Processing...' : 'Confirm & earn rewards'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Virtual Card Modal */}
      {showCardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Issue Staff Virtual Expense Card</h2>
              <button type="button" onClick={() => setShowCardModal(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateCard(e)} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Cardholder name *</label>
                  <input
                    required
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    placeholder="Lindiwe Khumalo"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Department</label>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Currency</label>
                  <select
                    value={cardCurrency}
                    onChange={(e) => setCardCurrency(e.target.value as VertoCurrency)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {VERTO_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Network</label>
                  <select
                    value={cardBrand}
                    onChange={(e) => setCardBrand(e.target.value as 'Visa' | 'Mastercard')}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="Visa">Visa</option>
                    <option value="Mastercard">Mastercard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Monthly spend limit</label>
                  <input
                    type="number"
                    min={100}
                    value={monthlyLimit}
                    onChange={(e) => setMonthlyLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Single-tx limit</label>
                  <input
                    type="number"
                    min={50}
                    value={singleTxLimit}
                    onChange={(e) => setSingleTxLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Initial load from {cardCurrency} wallet (optional)</label>
                <input
                  type="number"
                  min={0}
                  value={initialLoad}
                  onChange={(e) => setInitialLoad(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-700">Allowed spend categories</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {VERTO_CARD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`rounded-lg border px-2.5 py-1 text-xs ${
                        allowedCats.includes(cat)
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCardModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
                  {busy ? 'Issuing...' : 'Issue virtual card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Load Card from Verto Wallet Modal */}
      {walletLoadCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Load •••• {walletLoadCard.last4} from {walletLoadCard.currency} Wallet
              </h2>
              <button type="button" onClick={() => setWalletLoadCard(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Wallet available:{' '}
              {fmtCurrency(
                account?.wallets.find((w) => w.currency === walletLoadCard.currency)?.balance ?? 0,
                walletLoadCard.currency
              )}
            </p>
            <form onSubmit={(e) => void handleLoadFromWallet(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Amount ({walletLoadCard.currency})
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={walletLoadAmount}
                  onChange={(e) => setWalletLoadAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setWalletLoadCard(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
                  {busy ? 'Loading...' : 'Transfer to card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Card Limits Modal */}
      {editCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Card controls · •••• {editCard.last4}
              </h2>
              <button type="button" onClick={() => setEditCard(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCardLimits(e)} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Monthly limit ({editCard.currency})</label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={editMonthlyLimit}
                    onChange={(e) => setEditMonthlyLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Single-tx cap ({editCard.currency})</label>
                  <input
                    type="number"
                    min={50}
                    required
                    value={editSingleTxLimit}
                    onChange={(e) => setEditSingleTxLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-700">Allowed spend categories</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {VERTO_CARD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setEditAllowedCats((prev) =>
                          prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs ${
                        editAllowedCats.includes(cat)
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditCard(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
                  {busy ? 'Saving...' : 'Save limits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simulate Card Spend Modal (sandbox only) */}
      {spendCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Record Card Spend (•••• {spendCard.last4})</h2>
              <button type="button" onClick={() => setSpendCard(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSimulateSpend(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Merchant / Supplier</label>
                <input
                  required
                  value={spendMerchant}
                  onChange={(e) => setSpendMerchant(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Amount ({spendCard.currency})</label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={spendAmount}
                  onChange={(e) => setSpendAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={spendCategory}
                  onChange={(e) => setSpendCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {VERTO_CARD_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
              {onUpdateData && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logSpendToBills}
                    onChange={(e) => setLogSpendToBills(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Log as paid expense in Suppliers, bills &amp; expenses
                </label>
              )}
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700 cursor-pointer">
                <CheckCircle2 className="mr-1 inline h-4 w-4" /> Charge sandbox card
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
