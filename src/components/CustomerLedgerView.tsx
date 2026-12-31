import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  Layers,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import {
  allocateExistingUnallocatedCredit,
  createCreditPack,
  createLedgerContact,
  createManualInvoice,
  ensureLedgerRoot,
  fetchLedgerSnapshot,
  issueInvoiceCreditNote,
  logUsageCharge,
  recordPaymentWithAllocations,
  redeemCreditPackSession,
  rollUpChargesToInvoice,
  seedStarterLedgerRecords,
  syncWorkspaceContactsToLedger,
  voidLedgerInvoice,
  waiveUsageCharge,
} from '../services/customerLedgerService';
import { buildLocalLedgerId } from '../services/localLedgerStore';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import {
  LEDGER_METHOD_LABELS,
  type CustomerLedgerSnapshot,
  type LedgerAllocationMode,
  type LedgerContactSource,
  type LedgerCurrency,
  type LedgerPaymentMethod,
  type PendingLedgerDraft,
} from '../types/customerLedger';
import type { OmniGrowData } from '../types/omnigrow';
import {
  buildLedgerId,
  computeInvoiceBalances,
  computePaymentBalances,
  formatCents,
  getEffectivePackStatus,
  multiplyCents,
  parseCents,
  planFifoAllocations,
  randomIdempotencyKey,
} from '../utils/cents';
import {
  buildCustomerStatement,
  buildWhatsAppInvoiceUrl,
  buildWhatsAppStatementUrl,
  computeAgingBuckets,
  exportLedgerCsv,
  getPackAlert,
} from '../utils/ledgerOutputs';
import { BatchAllocationPanel } from './BatchAllocationPanel';
import { LedgerPrintModal, type LedgerPrintTarget } from './LedgerPrintModal';

interface CustomerLedgerViewProps {
  data: OmniGrowData;
  tenantKey: string;
  pendingDraft?: PendingLedgerDraft | null;
  onClearPendingDraft?: () => void;
  onOpenInvoices: () => void;
  onNotify: (msg: string) => void;
}

type LedgerSubTab = 'overview' | 'usage' | 'packs' | 'invoices' | 'payments';

const EMPTY_SNAPSHOT: CustomerLedgerSnapshot = {
  contacts: [],
  invoices: [],
  invoiceLines: [],
  payments: [],
  allocations: [],
  creditNotes: [],
  usageCharges: [],
  creditPacks: [],
  packRedemptions: [],
};

const TODAY = () => new Date().toISOString().slice(0, 10);

function extractFriendlyError(err: unknown): string {
  const raw =
    err instanceof Error
      ? (() => {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            return parsed?.error || err.message;
          } catch {
            return err.message;
          }
        })()
      : 'Something went wrong. Please try again.';
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. You can keep using the ledger right now with local storage — or allow popups for this site / open the app in a new tab to enable cloud sync.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in was closed before finishing. You can keep working locally anytime.';
  }
  return raw;
}

export const CustomerLedgerView: React.FC<CustomerLedgerViewProps> = ({
  data,
  tenantKey,
  pendingDraft,
  onClearPendingDraft,
  onOpenInvoices,
  onNotify,
}) => {
  const isSchool = data.settings.sector === 'school';
  const defaultCurrency: LedgerCurrency =
    data.settings.country === 'UG' ? 'UGX' : 'ZAR';
  const dialCode = COUNTRY_PROFILES[data.settings.country].phoneCountryCode;

  const [fbUser, setFbUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [snapshot, setSnapshot] = useState<CustomerLedgerSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<LedgerSubTab>('overview');
  const [printTarget, setPrintTarget] = useState<LedgerPrintTarget | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<'all' | 'active_packs' | 'overdue'>('all');

  // Add contact form
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactSource, setNewContactSource] = useState<LedgerContactSource>(
    isSchool ? 'learner' : 'client'
  );

  // Usage charge form
  const [chgContactId, setChgContactId] = useState('');
  const [chgService, setChgService] = useState(isSchool ? 'Aftercare Session' : 'Salon Visit');
  const [chgDesc, setChgDesc] = useState('');
  const [chgQty, setChgQty] = useState('1');
  const [chgUnitPrice, setChgUnitPrice] = useState('');
  const [chgDate, setChgDate] = useState(TODAY());
  const [selectedChargeIds, setSelectedChargeIds] = useState<string[]>([]);
  const [rollupExternalKey, setRollupExternalKey] = useState(() => randomIdempotencyKey('ROLLUP'));
  const [rollupDueDate, setRollupDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [rollupNotes, setRollupNotes] = useState('');

  // Credit pack form
  const [packContactId, setPackContactId] = useState('');
  const [packService, setPackService] = useState(isSchool ? 'Aftercare Session' : 'Salon Visit');
  const [packLabel, setPackLabel] = useState(
    isSchool ? '10 Aftercare Sessions Pack' : '10 Salon Visits Bundle'
  );
  const [packSessions, setPackSessions] = useState('10');
  const [packPrice, setPackPrice] = useState('');
  const [packExpiry, setPackExpiry] = useState('');
  const [redeemPackId, setRedeemPackId] = useState<string | null>(null);
  const [redeemSessions, setRedeemSessions] = useState('1');
  const [redeemNote, setRedeemNote] = useState('');

  // Manual invoice form
  const [invContactId, setInvContactId] = useState('');
  const [invExternalKey, setInvExternalKey] = useState(() => randomIdempotencyKey('INV'));
  const [invDueDate, setInvDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [invNotes, setInvNotes] = useState('');
  const [invLines, setInvLines] = useState<Array<{ description: string; qty: string; unitPrice: string }>>([
    { description: '', qty: '1', unitPrice: '' },
  ]);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  // Credit note modal-inline state
  const [creditInvoiceId, setCreditInvoiceId] = useState<string | null>(null);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');

  // Payment & allocation form
  const [payContactId, setPayContactId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<LedgerPaymentMethod>('eft');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(TODAY());
  const [payIdemKey, setPayIdemKey] = useState(() => randomIdempotencyKey('PAY'));
  const [allocMode, setAllocMode] = useState<LedgerAllocationMode>('fifo');
  const [manualAllocInputs, setManualAllocInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const ledgerId = useMemo(() => {
    const key = tenantKey || data.settings.businessName || 'workspace';
    if (!fbUser) return buildLocalLedgerId(key);
    return buildLedgerId(fbUser.uid, key);
  }, [fbUser, tenantKey, data.settings.businessName]);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (fbUser) {
        await ensureLedgerRoot(
          ledgerId,
          fbUser.uid,
          tenantKey || data.settings.businessName || 'workspace',
          defaultCurrency
        );
      }
      const snap = await fetchLedgerSnapshot(ledgerId);
      setSnapshot(snap);
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [fbUser, ledgerId, tenantKey, data.settings.businessName, defaultCurrency]);

  useEffect(() => {
    if (authReady) {
      void loadLedger();
    }
  }, [authReady, ledgerId, loadLedger]);

  useEffect(() => {
    setSelectedChargeIds([]);
    setManualAllocInputs({});
    setSelectedContactId('');
  }, [ledgerId]);

  // Keep contact pickers valid and populated for the active ledger
  useEffect(() => {
    if (snapshot.contacts.length === 0) {
      if (selectedContactId) setSelectedContactId('');
      if (chgContactId) setChgContactId('');
      if (packContactId) setPackContactId('');
      if (invContactId) setInvContactId('');
      if (payContactId) setPayContactId('');
      return;
    }
    const validIds = new Set(snapshot.contacts.map((c) => c.id));
    const first = snapshot.contacts[0].id;
    if (selectedContactId && !validIds.has(selectedContactId)) setSelectedContactId('');
    if (!chgContactId || !validIds.has(chgContactId)) setChgContactId(first);
    if (!packContactId || !validIds.has(packContactId)) setPackContactId(first);
    if (!invContactId || !validIds.has(invContactId)) setInvContactId(first);
    if (!payContactId || !validIds.has(payContactId)) setPayContactId(first);
  }, [snapshot.contacts, selectedContactId, chgContactId, packContactId, invContactId, payContactId]);

  const contactMap = useMemo(
    () => new Map(snapshot.contacts.map((c) => [c.id, c])),
    [snapshot.contacts]
  );

  const invoiceBalances = useMemo(() => computeInvoiceBalances(snapshot), [snapshot]);
  const paymentBalances = useMemo(() => computePaymentBalances(snapshot), [snapshot]);

  const todayStr = TODAY();

  const agingBuckets = useMemo(
    () => computeAgingBuckets(invoiceBalances, todayStr),
    [invoiceBalances, todayStr]
  );

  const kpis = useMemo(() => {
    const openReceivablesCents = invoiceBalances
      .filter((b) => b.derivedStatus !== 'void')
      .reduce((s, b) => s + b.balanceDueCents, 0);
    const unbilledCents = snapshot.usageCharges
      .filter((c) => c.status === 'unbilled')
      .reduce((s, c) => s + c.amountCents, 0);
    const unallocatedCents = paymentBalances.reduce((s, p) => s + p.unallocatedCents, 0);
    const remainingSessions = snapshot.creditPacks
      .filter((p) => getEffectivePackStatus(p, todayStr) === 'active')
      .reduce((s, p) => s + p.remainingSessions, 0);
    const packAlertsCount = snapshot.creditPacks.filter(
      (p) => getPackAlert(p, todayStr).kind !== 'none'
    ).length;
    return {
      openReceivablesCents,
      unbilledCents,
      unallocatedCents,
      remainingSessions,
      packAlertsCount,
    };
  }, [invoiceBalances, snapshot.usageCharges, paymentBalances, snapshot.creditPacks, todayStr]);

  useEffect(() => {
    if (pendingDraft) {
      setActiveSubTab('usage');
      setChgService(pendingDraft.serviceName);
      setChgDesc(pendingDraft.description);
      setChgQty(String(Math.max(1, pendingDraft.qty)));
      const whole = Math.floor(Math.max(0, pendingDraft.unitAmountCents) / 100);
      const frac = Math.abs(Math.trunc(pendingDraft.unitAmountCents)) % 100;
      setChgUnitPrice(`${whole}.${String(frac).padStart(2, '0')}`);
      setChgDate(pendingDraft.occurredAt || TODAY());
    }
  }, [pendingDraft]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onNotify('Connected to cloud billing ledger.');
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    onNotify('Switched to local browser ledger.');
  };

  const runAction = async (fn: () => Promise<void>) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await fn();
      await loadLedger();
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const activePackList = useMemo(
    () => snapshot.creditPacks.filter((p) => getEffectivePackStatus(p, todayStr) === 'active'),
    [snapshot.creditPacks, todayStr]
  );

  const overdueInvoiceList = useMemo(
    () =>
      invoiceBalances.filter(
        (b) =>
          b.derivedStatus !== 'void' &&
          b.balanceDueCents > 0 &&
          b.invoice.dueDate < todayStr
      ),
    [invoiceBalances, todayStr]
  );

  const activePackContactIds = useMemo(
    () => new Set(activePackList.map((p) => p.contactId)),
    [activePackList]
  );

  const overdueContactIds = useMemo(
    () => new Set(overdueInvoiceList.map((b) => b.invoice.contactId)),
    [overdueInvoiceList]
  );

  // Filtered views by selected contact + quick filter chips
  const visibleContacts = useMemo(
    () =>
      snapshot.contacts.filter((c) => {
        if (selectedContactId && c.id !== selectedContactId) return false;
        if (quickFilter === 'active_packs') return activePackContactIds.has(c.id);
        if (quickFilter === 'overdue') return overdueContactIds.has(c.id);
        return true;
      }),
    [snapshot.contacts, selectedContactId, quickFilter, activePackContactIds, overdueContactIds]
  );
  const visibleUsage = useMemo(
    () =>
      snapshot.usageCharges
        .filter((c) => !selectedContactId || c.contactId === selectedContactId)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [snapshot.usageCharges, selectedContactId]
  );
  const visiblePacks = useMemo(
    () =>
      snapshot.creditPacks.filter((p) => {
        if (selectedContactId && p.contactId !== selectedContactId) return false;
        if (quickFilter === 'active_packs') {
          return getEffectivePackStatus(p, todayStr) === 'active';
        }
        return true;
      }),
    [snapshot.creditPacks, selectedContactId, quickFilter, todayStr]
  );
  const visibleInvoices = useMemo(
    () =>
      invoiceBalances.filter((b) => {
        if (selectedContactId && b.invoice.contactId !== selectedContactId) return false;
        if (quickFilter === 'overdue') {
          return (
            b.derivedStatus !== 'void' &&
            b.balanceDueCents > 0 &&
            b.invoice.dueDate < todayStr
          );
        }
        return true;
      }),
    [invoiceBalances, selectedContactId, quickFilter, todayStr]
  );

  // Payment FIFO preview
  const payOpenInvoices = useMemo(
    () =>
      invoiceBalances.filter(
        (b) =>
          b.invoice.contactId === payContactId &&
          b.invoice.currency === defaultCurrency &&
          b.derivedStatus !== 'void' &&
          b.balanceDueCents > 0
      ),
    [invoiceBalances, payContactId, defaultCurrency]
  );

  const payAmountCents = parseCents(payAmount) ?? 0;
  const fifoPreview = useMemo(
    () => planFifoAllocations(payAmountCents, payOpenInvoices),
    [payAmountCents, payOpenInvoices]
  );

  const nextInvoiceNumber = useMemo(() => {
    const seq = 1001 + snapshot.invoices.length;
    return `LED-${seq}`;
  }, [snapshot.invoices.length]);

  const nextCreditNumber = useMemo(() => {
    const seq = 101 + snapshot.creditNotes.length;
    return `CN-${seq}`;
  }, [snapshot.creditNotes.length]);

  const selectedUnbilledCharges = useMemo(
    () =>
      snapshot.usageCharges.filter(
        (c) => selectedChargeIds.includes(c.id) && c.status === 'unbilled'
      ),
    [snapshot.usageCharges, selectedChargeIds]
  );

  const handleToggleCharge = (id: string) => {
    setSelectedChargeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  if (!authReady) {
    return (
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-8 text-center text-sm text-[#64748B]">
        Loading Customer Credits &amp; Ledger…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Unified Finance Header */}
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={onOpenInvoices}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                <Receipt className="h-3.5 w-3.5" />
                {isSchool ? 'Invoices & AR' : 'Global billing'}
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-[#0F5C4D] shadow-xs">
                <Coins className="h-3.5 w-3.5" />
                Customer Credits &amp; Ledger
              </span>
            </div>
            <h1 className="font-display mt-3 text-2xl font-semibold tracking-tight text-[#0F172A]">
              Customer Credits &amp; Ledger
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Whole-cents accounting for pay-as-you-use charges, prepaid session bundles,
              itemized invoices, FIFO/manual allocations, and credit notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportLedgerCsv(snapshot, data.settings.businessName || 'OmniGrow');
                onNotify('Exported whole-cents ledger CSV.');
              }}
              disabled={loading || busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadLedger()}
              disabled={loading || busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {fbUser ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-3 py-2 text-xs font-medium text-[#027A48] hover:bg-[#DCFCE7]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Cloud synced · Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#0F5C4D] hover:bg-[#EAF3F1] disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy ? 'Connecting…' : 'Local mode · Sync to cloud'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pending draft handoff banner from Appointments / Attendance / Reservations */}
      {pendingDraft && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#CBE0DB] bg-[#EAF3F1] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#0F172A]">
            <p className="font-semibold">
              Ready to record from {pendingDraft.source}: {pendingDraft.contactName}
            </p>
            <p className="mt-0.5 text-[#334155]">
              {pendingDraft.serviceName} — {pendingDraft.description} · Qty {pendingDraft.qty} ×{' '}
              <span className="font-mono-num font-medium">
                {formatCents(pendingDraft.unitAmountCents, defaultCurrency)}
              </span>{' '}
              ({pendingDraft.occurredAt})
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ledgerId && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      let match = snapshot.contacts.find(
                        (c) =>
                          (pendingDraft.contactExternalRef &&
                            c.externalRef === pendingDraft.contactExternalRef) ||
                          c.name.toLowerCase() === pendingDraft.contactName.toLowerCase()
                      );
                      let contactId = match?.id;
                      if (!contactId) {
                        contactId = await createLedgerContact(ledgerId, {
                          name: pendingDraft.contactName,
                          phone: pendingDraft.contactPhone,
                          email: pendingDraft.contactEmail,
                          sourceType: pendingDraft.contactSourceType,
                          externalRef: pendingDraft.contactExternalRef,
                        });
                      }
                      await logUsageCharge(ledgerId, {
                        contactId,
                        serviceName: pendingDraft.serviceName,
                        description: pendingDraft.description,
                        qty: pendingDraft.qty,
                        unitAmountCents: pendingDraft.unitAmountCents,
                        currency: defaultCurrency,
                        occurredAt: pendingDraft.occurredAt,
                      });
                      onClearPendingDraft?.();
                      onNotify(`Queued usage charge for ${pendingDraft.contactName}.`);
                    })
                  }
                  className="rounded-lg bg-[#0F5C4D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                >
                  Save to usage queue
                </button>
                {(() => {
                  const matchContact = snapshot.contacts.find(
                    (c) =>
                      (pendingDraft.contactExternalRef &&
                        c.externalRef === pendingDraft.contactExternalRef) ||
                      c.name.toLowerCase() === pendingDraft.contactName.toLowerCase()
                  );
                  const matchPack = matchContact
                    ? snapshot.creditPacks.find(
                        (p) =>
                          p.contactId === matchContact.id &&
                          p.serviceName.toLowerCase() === pendingDraft.serviceName.toLowerCase() &&
                          getEffectivePackStatus(p, todayStr) === 'active' &&
                          p.remainingSessions >= pendingDraft.qty
                      )
                    : undefined;
                  if (!matchPack) return null;
                  return (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await redeemCreditPackSession(ledgerId, {
                            packId: matchPack.id,
                            sessionsUsed: pendingDraft.qty,
                            note: `${pendingDraft.source}: ${pendingDraft.description}`,
                            redeemedAt: pendingDraft.occurredAt,
                          });
                          onClearPendingDraft?.();
                          onNotify(`Redeemed ${pendingDraft.qty} session from ${matchPack.packLabel}.`);
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#0F5C4D] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] hover:bg-[#F8FAFC] disabled:opacity-50"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      Redeem from {matchPack.packLabel}
                    </button>
                  );
                })()}
              </>
            )}
            <button
              type="button"
              onClick={() => onClearPendingDraft?.()}
              className="rounded-lg border border-[#B7D4CD] bg-white px-2.5 py-1.5 text-xs text-[#334155] hover:bg-[#F8FAFC]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-medium text-rose-700 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Ledger workspace (always accessible locally; optional Google Cloud Sync above) */}
      <>
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Open Receivables</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
                {formatCents(kpis.openReceivablesCents, defaultCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {invoiceBalances.filter((b) => b.balanceDueCents > 0 && b.derivedStatus !== 'void').length} unpaid invoice(s)
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Unbilled Usage Queue</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
                {formatCents(kpis.unbilledCents, defaultCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {snapshot.usageCharges.filter((c) => c.status === 'unbilled').length} queued charge(s)
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Unallocated Credit</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F5C4D]">
                {formatCents(kpis.unallocatedCents, defaultCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Leftover payment credit ready to apply
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Active Pack Sessions</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[#0F172A]">
                {kpis.remainingSessions}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {kpis.packAlertsCount > 0 ? (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                    <AlertTriangle className="h-3 w-3" />
                    {kpis.packAlertsCount} low / expiring alert(s)
                  </span>
                ) : (
                  `Across ${snapshot.creditPacks.filter((p) => getEffectivePackStatus(p, todayStr) === 'active').length} active bundle(s)`
                )}
              </p>
            </div>
          </div>

          {/* AR Aging Buckets (whole cents) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {agingBuckets.map((b) => (
              <div
                key={b.key}
                className="flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2.5"
              >
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">{b.label}</p>
                  <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                    {formatCents(b.amountCents, defaultCurrency)}
                  </p>
                </div>
                <span className="rounded bg-[#F2F4F7] px-2 py-0.5 font-mono-num text-[11px] text-[#475569]">
                  {b.count}
                </span>
              </div>
            ))}
          </div>

          {/* Sub-navigation + Quick filter chips + Customer filter */}
          <div className="space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'overview', label: 'Customers', icon: Users },
                    { id: 'usage', label: 'Usage queue', icon: Layers },
                    { id: 'packs', label: 'Session packs', icon: Ticket },
                    { id: 'invoices', label: 'Invoices & credits', icon: FileCheck2 },
                    { id: 'payments', label: 'Payments & allocations', icon: CreditCard },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = activeSubTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveSubTab(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-[#0F5C4D] text-white'
                          : 'text-[#475569] hover:bg-[#F2F4F7] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="ledger-contact-filter" className="text-xs font-medium text-[#64748B]">
                  Customer:
                </label>
                <select
                  id="ledger-contact-filter"
                  value={selectedContactId}
                  onChange={(e) => {
                    setSelectedContactId(e.target.value);
                    setSelectedChargeIds([]);
                  }}
                  className="rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                >
                  <option value="">All customers ({snapshot.contacts.length})</option>
                  {snapshot.contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick filter chips */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2.5">
              <span className="text-[11px] font-medium text-[#64748B]">Quick view:</span>
              <button
                type="button"
                aria-pressed={quickFilter === 'all'}
                onClick={() => setQuickFilter('all')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  quickFilter === 'all'
                    ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                    : 'border-[#E4E7EC] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                All records
              </button>
              <button
                type="button"
                aria-pressed={quickFilter === 'active_packs'}
                onClick={() => {
                  const next = quickFilter === 'active_packs' ? 'all' : 'active_packs';
                  setQuickFilter(next);
                  if (next === 'active_packs' && activeSubTab !== 'overview' && activeSubTab !== 'packs') {
                    setActiveSubTab('packs');
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  quickFilter === 'active_packs'
                    ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                    : 'border-[#E4E7EC] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <Ticket className="h-3.5 w-3.5" />
                Active packs
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono-num text-[11px] text-[#0F172A]">
                  {activePackList.length}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={quickFilter === 'overdue'}
                onClick={() => {
                  const next = quickFilter === 'overdue' ? 'all' : 'overdue';
                  setQuickFilter(next);
                  if (next === 'overdue' && activeSubTab !== 'overview' && activeSubTab !== 'invoices') {
                    setActiveSubTab('invoices');
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  quickFilter === 'overdue'
                    ? 'border-rose-300 bg-rose-50 text-rose-800'
                    : 'border-[#E4E7EC] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Overdue balances
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono-num text-[11px] text-rose-700">
                  {overdueInvoiceList.length}
                </span>
              </button>
            </div>
          </div>

          {/* Starter banner when empty */}
          {!loading && snapshot.contacts.length === 0 && ledgerId && (
            <div className="flex flex-col gap-3 rounded-xl border border-[#CBE0DB] bg-[#EAF3F1] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 text-[#0F5C4D]" />
                <div className="text-sm text-[#0F172A]">
                  <p className="font-semibold">Your ledger is ready</p>
                  <p className="text-xs text-[#334155]">
                    Import your existing OmniGrow {isSchool ? 'learners' : 'clients'} or load a
                    small starter dataset to test usage rollups, session bundles, and FIFO splits.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const count = await syncWorkspaceContactsToLedger(
                        ledgerId,
                        data,
                        snapshot.contacts
                      );
                      onNotify(
                        count > 0
                          ? `Imported ${count} contact(s) into the ledger.`
                          : 'No new contacts to import.'
                      );
                    })
                  }
                  className="rounded-lg border border-[#0F5C4D] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  Import from OmniGrow
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await seedStarterLedgerRecords(ledgerId, defaultCurrency, isSchool);
                      onNotify('Starter contacts, pack, usage charges, and invoice added.');
                    })
                  }
                  className="rounded-lg bg-[#0F5C4D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                >
                  Load starter example
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: OVERVIEW & CUSTOMERS */}
          {activeSubTab === 'overview' && ledgerId && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Add contact */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    Add customer
                  </h2>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        const count = await syncWorkspaceContactsToLedger(
                          ledgerId,
                          data,
                          snapshot.contacts
                        );
                        onNotify(
                          count > 0
                            ? `Synced ${count} new contact(s) from OmniGrow.`
                            : 'All workspace contacts are already synced.'
                        );
                      })
                    }
                    className="text-xs font-medium text-[#0F5C4D] hover:underline disabled:opacity-50"
                  >
                    Sync workspace
                  </button>
                </div>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newContactName.trim()) return;
                    void runAction(async () => {
                      await createLedgerContact(ledgerId, {
                        name: newContactName,
                        phone: newContactPhone,
                        email: newContactEmail,
                        sourceType: newContactSource,
                      });
                      setNewContactName('');
                      setNewContactPhone('');
                      setNewContactEmail('');
                      onNotify('Customer added to ledger.');
                    });
                  }}
                >
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Full name</label>
                    <input
                      required
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder={isSchool ? 'Parent / learner name' : 'Client name'}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Phone</label>
                      <input
                        value={newContactPhone}
                        onChange={(e) => setNewContactPhone(e.target.value)}
                        placeholder="+27…"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Type</label>
                      <select
                        value={newContactSource}
                        onChange={(e) => setNewContactSource(e.target.value as LedgerContactSource)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-2 text-sm"
                      >
                        <option value="customer">Customer</option>
                        <option value="client">Client</option>
                        <option value="learner">Learner</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Email</label>
                    <input
                      type="email"
                      value={newContactEmail}
                      onChange={(e) => setNewContactEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Save customer
                  </button>
                </form>
              </div>

              {/* Customer ledger summary table */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-2">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Customer balances ({visibleContacts.length})
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E7EC] text-[#64748B]">
                        <th className="py-2 font-medium">Customer</th>
                        <th className="py-2 text-right font-medium">Open Due</th>
                        <th className="py-2 text-right font-medium">Unbilled Usage</th>
                        <th className="py-2 text-right font-medium">Unallocated Credit</th>
                        <th className="py-2 text-right font-medium">Active Sessions</th>
                        <th className="py-2 text-right font-medium">Outputs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {visibleContacts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-[#64748B]">
                            {quickFilter === 'active_packs'
                              ? 'No customers currently have active prepaid session packs. '
                              : quickFilter === 'overdue'
                                ? 'No customers have overdue balances. '
                                : 'No customers yet. Add one on the left or sync from OmniGrow.'}
                            {quickFilter !== 'all' && (
                              <button
                                type="button"
                                onClick={() => setQuickFilter('all')}
                                className="font-medium text-[#0F5C4D] underline cursor-pointer"
                              >
                                Show all
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        visibleContacts.map((c) => {
                          const dueCents = invoiceBalances
                            .filter((b) => b.invoice.contactId === c.id && b.derivedStatus !== 'void')
                            .reduce((s, b) => s + b.balanceDueCents, 0);
                          const unbilledCents = snapshot.usageCharges
                            .filter((u) => u.contactId === c.id && u.status === 'unbilled')
                            .reduce((s, u) => s + u.amountCents, 0);
                          const creditCents = paymentBalances
                            .filter((p) => p.payment.contactId === c.id)
                            .reduce((s, p) => s + p.unallocatedCents, 0);
                          const sessions = snapshot.creditPacks
                            .filter(
                              (p) =>
                                p.contactId === c.id &&
                                getEffectivePackStatus(p, todayStr) === 'active'
                            )
                            .reduce((s, p) => s + p.remainingSessions, 0);
                          const stmtSummary = buildCustomerStatement(c.id, snapshot);

                          return (
                            <tr
                              key={c.id}
                              className="cursor-pointer hover:bg-[#F8FAFC]"
                              onClick={() => {
                                setSelectedContactId(c.id);
                                setActiveSubTab('usage');
                              }}
                            >
                              <td className="py-2.5">
                                <p className="font-medium text-[#0F172A]">{c.name}</p>
                                <p className="text-[11px] text-[#64748B]">
                                  {c.phone || c.email || c.sourceType}
                                </p>
                              </td>
                              <td className="py-2.5 text-right font-mono-num font-medium text-[#0F172A]">
                                {formatCents(dueCents, defaultCurrency)}
                              </td>
                              <td className="py-2.5 text-right font-mono-num text-[#475569]">
                                {formatCents(unbilledCents, defaultCurrency)}
                              </td>
                              <td className="py-2.5 text-right font-mono-num text-[#0F5C4D]">
                                {formatCents(creditCents, defaultCurrency)}
                              </td>
                              <td className="py-2.5 text-right font-mono-num text-[#0F172A]">
                                {sessions}
                              </td>
                              <td
                                className="py-2.5 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    title="Print customer statement"
                                    onClick={() => setPrintTarget({ kind: 'statement', contact: c })}
                                    className="rounded border border-[#D0D5DD] p-1 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                  </button>
                                  <a
                                    href={buildWhatsAppStatementUrl(
                                      data.settings.businessName || 'OmniGrow',
                                      c,
                                      stmtSummary.closingBalanceCents,
                                      defaultCurrency,
                                      sessions,
                                      dialCode
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Share statement on WhatsApp"
                                    className="rounded border border-[#D0D5DD] p-1 text-[#0F5C4D] hover:bg-[#EAF3F1]"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: USAGE QUEUE (PAY-AS-YOU-USE) */}
          {activeSubTab === 'usage' && ledgerId && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Log pay-as-you-use charge */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Log pay-as-you-use charge
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Queue per-visit, booking, or extra-service charges before rolling up to an
                  itemized invoice.
                </p>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cents = parseCents(chgUnitPrice);
                    const qty = Math.max(1, Number.parseInt(chgQty, 10) || 1);
                    if (!chgContactId) {
                      setErrorMsg('Select or add a customer first.');
                      return;
                    }
                    if (cents === null) {
                      setErrorMsg('Enter a valid unit price (up to 2 decimal places).');
                      return;
                    }
                    void runAction(async () => {
                      await logUsageCharge(ledgerId, {
                        contactId: chgContactId,
                        serviceName: chgService,
                        description: chgDesc || chgService,
                        qty,
                        unitAmountCents: cents,
                        currency: defaultCurrency,
                        occurredAt: chgDate,
                      });
                      setChgDesc('');
                      setChgQty('1');
                      setChgUnitPrice('');
                      onNotify('Usage charge queued.');
                    });
                  }}
                >
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Customer</label>
                    <select
                      required
                      value={chgContactId}
                      onChange={(e) => setChgContactId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-2 text-sm"
                    >
                      <option value="">Select customer…</option>
                      {snapshot.contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Service name</label>
                    <input
                      required
                      value={chgService}
                      onChange={(e) => setChgService(e.target.value)}
                      placeholder="e.g. Salon Visit, Cleaning Session"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Description</label>
                    <input
                      required
                      value={chgDesc}
                      onChange={(e) => setChgDesc(e.target.value)}
                      placeholder="e.g. Extra blow-dry add-on"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Qty</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={chgQty}
                        onChange={(e) => setChgQty(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-xs font-medium text-[#475569]">
                        Unit price ({defaultCurrency})
                      </label>
                      <input
                        required
                        inputMode="decimal"
                        value={chgUnitPrice}
                        onChange={(e) => setChgUnitPrice(e.target.value)}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono-num text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Service date</label>
                    <input
                      type="date"
                      required
                      value={chgDate}
                      onChange={(e) => setChgDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || snapshot.contacts.length === 0}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Queue charge
                  </button>
                </form>
              </div>

              {/* Usage queue list + Roll up panel */}
              <div className="space-y-4 lg:col-span-2">
                {selectedUnbilledCharges.length > 0 && (
                  <div className="rounded-xl border border-[#CBE0DB] bg-[#EAF3F1] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          Roll up {selectedUnbilledCharges.length} selected charge(s) into{' '}
                          {nextInvoiceNumber}
                        </p>
                        <p className="font-mono-num text-xs text-[#0F5C4D]">
                          Total:{' '}
                          {formatCents(
                            selectedUnbilledCharges.reduce((s, c) => s + c.amountCents, 0),
                            defaultCurrency
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const uniqueContacts = new Set(
                            selectedUnbilledCharges.map((c) => c.contactId)
                          );
                          if (uniqueContacts.size !== 1) {
                            setErrorMsg(
                              'Select unbilled charges for one customer at a time to roll up an invoice.'
                            );
                            return;
                          }
                          const contactId = selectedUnbilledCharges[0].contactId;
                          void runAction(async () => {
                            const res = await rollUpChargesToInvoice(ledgerId, {
                              contactId,
                              charges: selectedUnbilledCharges,
                              externalKey: rollupExternalKey,
                              invoiceNumber: nextInvoiceNumber,
                              currency: defaultCurrency,
                              dueDate: rollupDueDate,
                              notes: rollupNotes || 'Rolled up from queued usage charges.',
                            });
                            setSelectedChargeIds([]);
                            setRollupExternalKey(randomIdempotencyKey('ROLLUP'));
                            setRollupNotes('');
                            onNotify(
                              res.duplicate
                                ? 'Invoice external key already existed — prevented duplicate.'
                                : `Created itemized invoice ${nextInvoiceNumber} (${formatCents(res.totalCents, defaultCurrency)}).`
                            );
                            setActiveSubTab('invoices');
                          });
                        }}
                        className="rounded-lg bg-[#0F5C4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                      >
                        Create itemized invoice
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <label className="text-[11px] font-medium text-[#334155]">
                          External key (unique)
                        </label>
                        <input
                          value={rollupExternalKey}
                          onChange={(e) => setRollupExternalKey(e.target.value)}
                          className="mt-0.5 w-full rounded-md border border-[#B7D4CD] bg-white px-2.5 py-1.5 font-mono-num text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[#334155]">Due date</label>
                        <input
                          type="date"
                          value={rollupDueDate}
                          onChange={(e) => setRollupDueDate(e.target.value)}
                          className="mt-0.5 w-full rounded-md border border-[#B7D4CD] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[#334155]">Notes</label>
                        <input
                          value={rollupNotes}
                          onChange={(e) => setRollupNotes(e.target.value)}
                          placeholder="Optional note"
                          className="mt-0.5 w-full rounded-md border border-[#B7D4CD] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    Usage charges ({visibleUsage.length})
                  </h2>
                  <div className="mt-3 space-y-2">
                    {visibleUsage.length === 0 ? (
                      <p className="py-6 text-center text-sm text-[#64748B]">
                        No queued usage charges yet.
                      </p>
                    ) : (
                      visibleUsage.map((ch) => {
                        const contact = contactMap.get(ch.contactId);
                        const matchingPack = snapshot.creditPacks.find(
                          (p) =>
                            p.contactId === ch.contactId &&
                            p.serviceName.toLowerCase() === ch.serviceName.toLowerCase() &&
                            getEffectivePackStatus(p, todayStr) === 'active' &&
                            p.remainingSessions >= ch.qty
                        );
                        const isSelected = selectedChargeIds.includes(ch.id);

                        return (
                          <div
                            key={ch.id}
                            className={`flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${
                              isSelected
                                ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                                : 'border-[#E4E7EC] bg-white'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              {ch.status === 'unbilled' && (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleCharge(ch.id)}
                                  className="mt-1 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F5C4D]"
                                />
                              )}
                              <div>
                                <p className="text-sm font-medium text-[#0F172A]">
                                  {ch.serviceName} — {ch.description}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  {contact?.name ?? 'Unknown'} · {ch.occurredAt} · Qty {ch.qty} ×{' '}
                                  <span className="font-mono-num">
                                    {formatCents(ch.unitAmountCents, ch.currency)}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
                                {formatCents(ch.amountCents, ch.currency)}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                  ch.status === 'unbilled'
                                    ? 'bg-amber-50 text-amber-800'
                                    : ch.status === 'invoiced'
                                      ? 'bg-blue-50 text-blue-800'
                                      : ch.status === 'covered_by_pack'
                                        ? 'bg-emerald-50 text-emerald-800'
                                        : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {ch.status === 'covered_by_pack' ? 'Pack used' : ch.status}
                              </span>

                              {ch.status === 'unbilled' && matchingPack && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(async () => {
                                      await redeemCreditPackSession(ledgerId, {
                                        packId: matchingPack.id,
                                        sessionsUsed: ch.qty,
                                        note: `Covered charge: ${ch.description}`,
                                        usageChargeId: ch.id,
                                      });
                                      onNotify(
                                        `Covered by ${matchingPack.packLabel} (${ch.qty} session used).`
                                      );
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[#0F5C4D] bg-white px-2 py-1 text-[11px] font-medium text-[#0F5C4D] hover:bg-[#EAF3F1]"
                                >
                                  <Ticket className="h-3 w-3" />
                                  Use pack
                                </button>
                              )}
                              {ch.status === 'unbilled' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(async () => {
                                      await waiveUsageCharge(ledgerId, ch.id);
                                      onNotify('Charge waived.');
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] px-2 py-1 text-[11px] text-[#475569] hover:bg-[#F8FAFC]"
                                >
                                  Waive
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PREPAID SESSION PACKS */}
          {activeSubTab === 'packs' && ledgerId && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Sell prepaid session pack
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Service-specific bundles (e.g. 10 salon visits or 5 cleaning sessions) with
                  optional expiry.
                </p>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const priceCents = parseCents(packPrice);
                    const totalSessions = Math.max(1, Number.parseInt(packSessions, 10) || 1);
                    if (!packContactId) {
                      setErrorMsg('Select or add a customer first.');
                      return;
                    }
                    if (priceCents === null) {
                      setErrorMsg('Enter a valid bundle price.');
                      return;
                    }
                    void runAction(async () => {
                      await createCreditPack(ledgerId, {
                        contactId: packContactId,
                        serviceName: packService,
                        packLabel: packLabel || `${totalSessions} ${packService} Pack`,
                        totalSessions,
                        priceCents,
                        currency: defaultCurrency,
                        expiresAt: packExpiry,
                      });
                      setPackPrice('');
                      setPackExpiry('');
                      onNotify('Prepaid session pack created.');
                    });
                  }}
                >
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Customer</label>
                    <select
                      required
                      value={packContactId}
                      onChange={(e) => setPackContactId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-2 text-sm"
                    >
                      <option value="">Select customer…</option>
                      {snapshot.contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Service matched</label>
                    <input
                      required
                      value={packService}
                      onChange={(e) => setPackService(e.target.value)}
                      placeholder="Salon Visit / Cleaning Session"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Bundle label</label>
                    <input
                      required
                      value={packLabel}
                      onChange={(e) => setPackLabel(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Sessions</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={packSessions}
                        onChange={(e) => setPackSessions(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#475569]">
                        Price ({defaultCurrency})
                      </label>
                      <input
                        required
                        inputMode="decimal"
                        value={packPrice}
                        onChange={(e) => setPackPrice(e.target.value)}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono-num text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">
                      Expiry date (optional)
                    </label>
                    <input
                      type="date"
                      value={packExpiry}
                      onChange={(e) => setPackExpiry(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || snapshot.contacts.length === 0}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                  >
                    <Ticket className="h-4 w-4" />
                    Issue session pack
                  </button>
                </form>
              </div>

              <div className="space-y-4 lg:col-span-2">
                <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    Active &amp; past bundles ({visiblePacks.length})
                  </h2>
                  <div className="mt-3 space-y-3">
                    {visiblePacks.length === 0 ? (
                      <p className="py-6 text-center text-sm text-[#64748B]">
                        {quickFilter === 'active_packs'
                          ? 'No active prepaid session packs match this view. '
                          : 'No prepaid session packs issued yet.'}
                        {quickFilter === 'active_packs' && (
                          <button
                            type="button"
                            onClick={() => setQuickFilter('all')}
                            className="font-medium text-[#0F5C4D] underline cursor-pointer"
                          >
                            Show all
                          </button>
                        )}
                      </p>
                    ) : (
                      visiblePacks.map((pack) => {
                        const contact = contactMap.get(pack.contactId);
                        const status = getEffectivePackStatus(pack, todayStr);
                        const alert = getPackAlert(pack, todayStr);
                        const pct = Math.round((pack.remainingSessions / Math.max(1, pack.totalSessions)) * 100);
                        const isRedeeming = redeemPackId === pack.id;

                        return (
                          <div
                            key={pack.id}
                            className={`rounded-lg border p-4 ${
                              alert.kind === 'expired'
                                ? 'border-rose-200 bg-rose-50/30'
                                : alert.kind === 'expiring_soon' || alert.kind === 'low_sessions'
                                  ? 'border-amber-200 bg-amber-50/20'
                                  : 'border-[#E4E7EC]'
                            }`}
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-semibold text-[#0F172A]">
                                    {pack.packLabel}
                                  </p>
                                  <span
                                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                      status === 'active'
                                        ? 'bg-emerald-50 text-emerald-800'
                                        : status === 'exhausted'
                                          ? 'bg-slate-100 text-slate-600'
                                          : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {status}
                                  </span>
                                  {alert.kind !== 'none' && alert.kind !== 'expired' && (
                                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                      <AlertTriangle className="h-3 w-3" />
                                      {alert.label}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-[#64748B]">
                                  {contact?.name ?? 'Unknown'} · Service: {pack.serviceName} ·{' '}
                                  <span className="font-mono-num">
                                    {formatCents(pack.priceCents, pack.currency)}
                                  </span>
                                  {pack.expiresAt ? ` · Expires ${pack.expiresAt}` : ' · No expiry'}
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
                                  {pack.remainingSessions} / {pack.totalSessions} left
                                </span>
                                {status === 'active' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRedeemPackId(isRedeeming ? null : pack.id);
                                      setRedeemSessions('1');
                                      setRedeemNote('');
                                    }}
                                    className="rounded-lg border border-[#0F5C4D] px-2.5 py-1 text-xs font-medium text-[#0F5C4D] hover:bg-[#EAF3F1]"
                                  >
                                    Redeem
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                              <div
                                className="h-full rounded-full bg-[#0F5C4D] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>

                            {isRedeeming && (
                              <form
                                className="mt-3 flex flex-col gap-2 rounded-lg bg-[#F8FAFC] p-3 sm:flex-row sm:items-end"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const used = Math.max(1, Number.parseInt(redeemSessions, 10) || 1);
                                  void runAction(async () => {
                                    const res = await redeemCreditPackSession(ledgerId, {
                                      packId: pack.id,
                                      sessionsUsed: used,
                                      note: redeemNote || `Redeemed ${used} session(s)`,
                                    });
                                    setRedeemPackId(null);
                                    onNotify(
                                      `Redeemed ${used} session(s). ${res.remainingSessions} left.`
                                    );
                                  });
                                }}
                              >
                                <div className="w-24">
                                  <label className="text-[11px] font-medium text-[#475569]">
                                    Sessions
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={pack.remainingSessions}
                                    value={redeemSessions}
                                    onChange={(e) => setRedeemSessions(e.target.value)}
                                    className="mt-0.5 w-full rounded border border-[#D0D5DD] bg-white px-2 py-1.5 text-xs"
                                  />
                                </div>
                                <div className="flex-1">
                                  <label className="text-[11px] font-medium text-[#475569]">
                                    Note
                                  </label>
                                  <input
                                    value={redeemNote}
                                    onChange={(e) => setRedeemNote(e.target.value)}
                                    placeholder="e.g. Tuesday 10:00 visit"
                                    className="mt-0.5 w-full rounded border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="rounded-lg bg-[#0F5C4D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B4A3E]"
                                >
                                  Confirm
                                </button>
                              </form>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Redemption audit log */}
                <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                  <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                    Redemption history ({snapshot.packRedemptions.length})
                  </h3>
                  <div className="mt-2 divide-y divide-[#F1F5F9] text-xs">
                    {snapshot.packRedemptions.length === 0 ? (
                      <p className="py-3 text-[#64748B]">No sessions redeemed yet.</p>
                    ) : (
                      [...snapshot.packRedemptions]
                        .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt))
                        .slice(0, 12)
                        .map((rdm) => (
                          <div key={rdm.id} className="flex items-center justify-between py-2">
                            <div>
                              <span className="font-medium text-[#0F172A]">
                                {contactMap.get(rdm.contactId)?.name ?? 'Customer'}
                              </span>{' '}
                              · {rdm.serviceName} ({rdm.note})
                            </div>
                            <div className="font-mono-num text-[#475569]">
                              -{rdm.sessionsUsed} · {rdm.redeemedAt}
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ITEMIZED INVOICES & CREDIT NOTES */}
          {activeSubTab === 'invoices' && ledgerId && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Create manual itemized invoice */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  New itemized invoice
                </h2>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!invContactId) {
                      setErrorMsg('Select a customer first.');
                      return;
                    }
                    const parsedLines: Array<{
                      description: string;
                      qty: number;
                      unitAmountCents: number;
                    }> = [];
                    for (const row of invLines) {
                      if (!row.description.trim()) continue;
                      const cents = parseCents(row.unitPrice);
                      if (cents === null) {
                        setErrorMsg('Every line needs a valid unit price.');
                        return;
                      }
                      parsedLines.push({
                        description: row.description,
                        qty: Math.max(1, Number.parseInt(row.qty, 10) || 1),
                        unitAmountCents: cents,
                      });
                    }
                    if (parsedLines.length === 0) {
                      setErrorMsg('Add at least one invoice line.');
                      return;
                    }
                    void runAction(async () => {
                      const res = await createManualInvoice(ledgerId, {
                        contactId: invContactId,
                        externalKey: invExternalKey,
                        invoiceNumber: nextInvoiceNumber,
                        currency: defaultCurrency,
                        dueDate: invDueDate,
                        notes: invNotes,
                        lines: parsedLines,
                      });
                      setInvExternalKey(randomIdempotencyKey('INV'));
                      setInvNotes('');
                      setInvLines([{ description: '', qty: '1', unitPrice: '' }]);
                      onNotify(
                        res.duplicate
                          ? 'Duplicate external key skipped (idempotent).'
                          : `Invoice ${nextInvoiceNumber} created (${formatCents(res.totalCents, defaultCurrency)}).`
                      );
                    });
                  }}
                >
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Customer</label>
                    <select
                      required
                      value={invContactId}
                      onChange={(e) => setInvContactId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-2 text-sm"
                    >
                      <option value="">Select customer…</option>
                      {snapshot.contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">External key</label>
                      <input
                        required
                        value={invExternalKey}
                        onChange={(e) => setInvExternalKey(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 font-mono-num text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Due date</label>
                      <input
                        type="date"
                        required
                        value={invDueDate}
                        onChange={(e) => setInvDueDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-[#475569]">Line items</label>
                    {invLines.map((row, idx) => (
                      <div key={idx} className="flex gap-1.5">
                        <input
                          value={row.description}
                          onChange={(e) =>
                            setInvLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l))
                            )
                          }
                          placeholder="What was used"
                          className="min-w-0 flex-1 rounded-lg border border-[#D0D5DD] px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={row.qty}
                          onChange={(e) =>
                            setInvLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l))
                            )
                          }
                          className="w-12 rounded-lg border border-[#D0D5DD] px-1.5 py-1.5 text-center text-xs"
                        />
                        <input
                          inputMode="decimal"
                          value={row.unitPrice}
                          onChange={(e) =>
                            setInvLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                            )
                          }
                          placeholder="0.00"
                          className="w-20 rounded-lg border border-[#D0D5DD] px-2 py-1.5 font-mono-num text-xs"
                        />
                        {invLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setInvLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setInvLines((prev) => [...prev, { description: '', qty: '1', unitPrice: '' }])
                      }
                      className="text-xs font-medium text-[#0F5C4D] hover:underline"
                    >
                      + Add line item
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs">
                    <span className="text-[#475569]">Invoice total</span>
                    <span className="font-mono-num font-semibold text-[#0F172A]">
                      {formatCents(
                        invLines.reduce((sum, l) => {
                          const c = parseCents(l.unitPrice) ?? 0;
                          const q = Math.max(1, Number.parseInt(l.qty, 10) || 1);
                          return sum + multiplyCents(c, q);
                        }, 0),
                        defaultCurrency
                      )}
                    </span>
                  </div>
                  <input
                    value={invNotes}
                    onChange={(e) => setInvNotes(e.target.value)}
                    placeholder="Optional invoice note"
                    className="w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy || snapshot.contacts.length === 0}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    Issue invoice {nextInvoiceNumber}
                  </button>
                </form>
              </div>

              {/* Invoice list with expandable line items, allocations & credit notes */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    Ledger invoices ({visibleInvoices.length})
                  </h2>
                  {kpis.unallocatedCents > 0 && visibleInvoices.some((b) => b.balanceDueCents > 0 && b.derivedStatus !== 'void') && (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('payments')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F5C4D] bg-[#EAF3F1] px-2.5 py-1 text-xs font-medium text-[#0F5C4D] hover:bg-[#DCECE8] cursor-pointer"
                    >
                      Batch reconcile credits
                    </button>
                  )}
                </div>
                <div className="mt-3 space-y-3">
                  {visibleInvoices.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#64748B]">
                      {quickFilter === 'overdue'
                        ? 'No overdue invoices match this view. '
                        : 'No invoices yet. Roll up unbilled charges or create one on the left.'}
                      {quickFilter === 'overdue' && (
                        <button
                          type="button"
                          onClick={() => setQuickFilter('all')}
                          className="font-medium text-[#0F5C4D] underline cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </p>
                  ) : (
                    visibleInvoices.map((bal) => {
                      const inv = bal.invoice;
                      const contact = contactMap.get(inv.contactId);
                      const isExpanded = expandedInvoiceId === inv.id;
                      const isCrediting = creditInvoiceId === inv.id;
                      const invAllocs = snapshot.allocations.filter((a) => a.invoiceId === inv.id);
                      const invCredits = snapshot.creditNotes.filter((cn) => cn.invoiceId === inv.id);

                      return (
                        <div key={inv.id} className="rounded-lg border border-[#E4E7EC] p-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedInvoiceId(isExpanded ? null : inv.id)}
                                  className="font-mono-num text-sm font-semibold text-[#0F172A] hover:text-[#0F5C4D]"
                                >
                                  {inv.invoiceNumber}
                                </button>
                                <span
                                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                    bal.derivedStatus === 'paid'
                                      ? 'bg-emerald-50 text-emerald-800'
                                      : bal.derivedStatus === 'partial'
                                        ? 'bg-blue-50 text-blue-800'
                                        : bal.derivedStatus === 'credited'
                                          ? 'bg-purple-50 text-purple-800'
                                          : bal.derivedStatus === 'void'
                                            ? 'bg-slate-100 text-slate-500'
                                            : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {bal.derivedStatus}
                                </span>
                                <span className="font-mono-num text-[11px] text-[#64748B]">
                                  key: {inv.externalKey}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#64748B]">
                                {contact?.name ?? 'Unknown'} · Due {inv.dueDate} ·{' '}
                                {bal.lines.length} line(s)
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <div className="text-right">
                                <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                                  Due: {formatCents(bal.balanceDueCents, inv.currency)}
                                </p>
                                <p className="font-mono-num text-[11px] text-[#64748B]">
                                  Total {formatCents(inv.totalCents, inv.currency)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="Print itemized invoice"
                                  onClick={() => setPrintTarget({ kind: 'invoice', balance: bal })}
                                  className="rounded-md border border-[#D0D5DD] p-1.5 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                <a
                                  href={buildWhatsAppInvoiceUrl(
                                    data.settings.businessName || 'OmniGrow',
                                    contact,
                                    bal,
                                    dialCode
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Share itemized invoice on WhatsApp"
                                  className="rounded-md border border-[#D0D5DD] p-1.5 text-[#0F5C4D] hover:bg-[#EAF3F1]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setExpandedInvoiceId(isExpanded ? null : inv.id)}
                                  className="rounded-md border border-[#D0D5DD] px-2 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                                >
                                  {isExpanded ? 'Hide' : 'Details'}
                                </button>
                              </div>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 space-y-3 border-t border-[#F1F5F9] pt-3 text-xs">
                              <div>
                                <p className="font-semibold text-[#0F172A]">Itemized usage lines</p>
                                <div className="mt-1 divide-y divide-[#F1F5F9] rounded-md border border-[#E4E7EC] bg-[#F8FAFC] px-3">
                                  {bal.lines.map((line) => (
                                    <div key={line.id} className="flex justify-between py-1.5">
                                      <span className="text-[#334155]">
                                        {line.description} (×{line.qty})
                                      </span>
                                      <span className="font-mono-num font-medium text-[#0F172A]">
                                        {formatCents(line.amountCents, inv.currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              {(invAllocs.length > 0 || invCredits.length > 0) && (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <div className="rounded-md border border-[#E4E7EC] p-2.5">
                                    <p className="font-semibold text-[#0F172A]">
                                      Allocated payments ({formatCents(bal.allocatedCents, inv.currency)})
                                    </p>
                                    {invAllocs.map((a) => (
                                      <div key={a.id} className="mt-1 flex justify-between text-[#475569]">
                                        <span>Mode: {a.mode.toUpperCase()}</span>
                                        <span className="font-mono-num">
                                          -{formatCents(a.amountCents, inv.currency)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="rounded-md border border-[#E4E7EC] p-2.5">
                                    <p className="font-semibold text-[#0F172A]">
                                      Credit notes ({formatCents(bal.creditedCents, inv.currency)})
                                    </p>
                                    {invCredits.map((cn) => (
                                      <div key={cn.id} className="mt-1 flex justify-between text-[#475569]">
                                        <span>
                                          {cn.creditNumber}: {cn.reason}
                                        </span>
                                        <span className="font-mono-num">
                                          -{formatCents(cn.amountCents, inv.currency)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {bal.derivedStatus !== 'void' && (
                                <div className="flex flex-wrap gap-2">
                                  {bal.balanceDueCents > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCreditInvoiceId(isCrediting ? null : inv.id);
                                        setCreditAmount('');
                                        setCreditReason('');
                                      }}
                                      className="rounded-md border border-[#0F5C4D] px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] hover:bg-[#EAF3F1]"
                                    >
                                      Issue credit note
                                    </button>
                                  )}
                                  {bal.allocatedCents === 0 && bal.creditedCents === 0 && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void runAction(async () => {
                                          await voidLedgerInvoice(ledgerId, inv.id);
                                          onNotify(`Invoice ${inv.invoiceNumber} voided.`);
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                                    >
                                      <Ban className="h-3 w-3" />
                                      Void invoice
                                    </button>
                                  )}
                                </div>
                              )}

                              {isCrediting && (
                                <form
                                  className="flex flex-col gap-2 rounded-md bg-[#F8FAFC] p-3 sm:flex-row sm:items-end"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const cents = parseCents(creditAmount);
                                    if (!cents || cents <= 0) {
                                      setErrorMsg('Enter a positive credit amount.');
                                      return;
                                    }
                                    void runAction(async () => {
                                      await issueInvoiceCreditNote(ledgerId, snapshot, {
                                        invoiceId: inv.id,
                                        creditNumber: nextCreditNumber,
                                        amountCents: cents,
                                        reason: creditReason || 'Adjustment',
                                      });
                                      setCreditInvoiceId(null);
                                      onNotify(
                                        `Credit note ${nextCreditNumber} applied to ${inv.invoiceNumber}.`
                                      );
                                    });
                                  }}
                                >
                                  <div className="w-32">
                                    <label className="text-[11px] font-medium text-[#475569]">
                                      Amount ({inv.currency})
                                    </label>
                                    <input
                                      required
                                      inputMode="decimal"
                                      value={creditAmount}
                                      onChange={(e) => setCreditAmount(e.target.value)}
                                      placeholder="0.00"
                                      className="mt-0.5 w-full rounded border border-[#D0D5DD] bg-white px-2 py-1.5 font-mono-num text-xs"
                                    />
                                  </div>
                                  <div className="flex-1">
                                    <label className="text-[11px] font-medium text-[#475569]">
                                      Reason
                                    </label>
                                    <input
                                      required
                                      value={creditReason}
                                      onChange={(e) => setCreditReason(e.target.value)}
                                      placeholder="Service adjustment / goodwill credit"
                                      className="mt-0.5 w-full rounded border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                  <button
                                    type="submit"
                                    disabled={busy}
                                    className="rounded-md bg-[#0F5C4D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B4A3E]"
                                  >
                                    Apply credit
                                  </button>
                                </form>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PAYMENTS & FIFO / MANUAL ALLOCATIONS */}
          {activeSubTab === 'payments' && ledgerId && (
            <div className="space-y-5">
              <BatchAllocationPanel
                ledgerId={ledgerId}
                snapshot={snapshot}
                invoiceBalances={invoiceBalances}
                currency={defaultCurrency}
                selectedContactId={selectedContactId}
                todayYmd={todayStr}
                busy={busy}
                onRunAction={runAction}
                onNotify={onNotify}
              />
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Record idempotent payment */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Record payment
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Auto-allocates oldest invoices first (FIFO) or switch to manual split. Leftover
                  cents stay as customer credit.
                </p>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cents = parseCents(payAmount);
                    if (!payContactId) {
                      setErrorMsg('Select a customer first.');
                      return;
                    }
                    if (!cents || cents <= 0) {
                      setErrorMsg('Enter a payment amount greater than zero.');
                      return;
                    }
                    const manualRows = Object.entries(manualAllocInputs)
                      .map(([invoiceId, raw]) => ({
                        invoiceId,
                        amountCents: parseCents(raw) ?? 0,
                      }))
                      .filter((r) => r.amountCents > 0);

                    void runAction(async () => {
                      const res = await recordPaymentWithAllocations(ledgerId, snapshot, {
                        contactId: payContactId,
                        idempotencyKey: payIdemKey,
                        method: payMethod,
                        currency: defaultCurrency,
                        amountCents: cents,
                        reference: payRef,
                        receivedDate: payDate,
                        mode: allocMode,
                        manualAllocations: allocMode === 'manual' ? manualRows : undefined,
                      });
                      setPayAmount('');
                      setPayRef('');
                      setManualAllocInputs({});
                      setPayIdemKey(randomIdempotencyKey('PAY'));
                      onNotify(
                        res.duplicate
                          ? 'Duplicate idempotency key detected — payment was not double-posted.'
                          : `Payment saved: ${formatCents(res.allocatedCents, defaultCurrency)} allocated, ${formatCents(res.leftoverCents, defaultCurrency)} kept as credit.`
                      );
                    });
                  }}
                >
                  <div>
                    <label className="text-xs font-medium text-[#475569]">Customer</label>
                    <select
                      required
                      value={payContactId}
                      onChange={(e) => {
                        setPayContactId(e.target.value);
                        setManualAllocInputs({});
                      }}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-2 text-sm"
                    >
                      <option value="">Select customer…</option>
                      {snapshot.contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">
                        Amount ({defaultCurrency})
                      </label>
                      <input
                        required
                        inputMode="decimal"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono-num text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Method</label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as LedgerPaymentMethod)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2 py-2 text-sm"
                      >
                        {Object.entries(LEDGER_METHOD_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Received date</label>
                      <input
                        type="date"
                        required
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#475569]">Reference</label>
                      <input
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="EFT / Receipt ref"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#475569]">
                      Idempotency key (unique)
                    </label>
                    <input
                      required
                      value={payIdemKey}
                      onChange={(e) => setPayIdemKey(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-2.5 py-2 font-mono-num text-xs"
                    />
                  </div>

                  {/* Allocation Mode */}
                  <div className="rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] p-3">
                    <div className="flex items-center gap-3 text-xs font-medium">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          checked={allocMode === 'fifo'}
                          onChange={() => setAllocMode('fifo')}
                          className="accent-[#0F5C4D]"
                        />
                        Auto FIFO (oldest first)
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          checked={allocMode === 'manual'}
                          onChange={() => setAllocMode('manual')}
                          className="accent-[#0F5C4D]"
                        />
                        Manual override
                      </label>
                    </div>

                    {allocMode === 'fifo' && payAmountCents > 0 && (
                      <div className="mt-2 space-y-1 text-xs">
                        {fifoPreview.allocations.length === 0 ? (
                          <p className="text-[#475569]">
                            No open invoices — entire{' '}
                            <span className="font-mono-num font-semibold text-[#0F5C4D]">
                              {formatCents(fifoPreview.leftoverCents, defaultCurrency)}
                            </span>{' '}
                            kept as credit.
                          </p>
                        ) : (
                          <>
                            {fifoPreview.allocations.map((a) => (
                              <div key={a.invoiceId} className="flex justify-between text-[#334155]">
                                <span>{a.invoiceNumber}</span>
                                <span className="font-mono-num">
                                  {formatCents(a.amountCents, defaultCurrency)}
                                </span>
                              </div>
                            ))}
                            {fifoPreview.leftoverCents > 0 && (
                              <div className="flex justify-between border-t border-[#E4E7EC] pt-1 font-semibold text-[#0F5C4D]">
                                <span>Leftover credit</span>
                                <span className="font-mono-num">
                                  {formatCents(fifoPreview.leftoverCents, defaultCurrency)}
                                </span>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {allocMode === 'manual' && (
                      <div className="mt-2 space-y-1.5 text-xs">
                        {payOpenInvoices.length === 0 ? (
                          <p className="text-[#64748B]">No open invoices for this customer.</p>
                        ) : (
                          payOpenInvoices.map((invBal) => (
                            <div
                              key={invBal.invoice.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-mono-num font-medium">
                                  {invBal.invoice.invoiceNumber}
                                </span>{' '}
                                <span className="text-[#64748B]">
                                  (due {formatCents(invBal.balanceDueCents, defaultCurrency)})
                                </span>
                              </div>
                              <input
                                inputMode="decimal"
                                value={manualAllocInputs[invBal.invoice.id] ?? ''}
                                onChange={(e) =>
                                  setManualAllocInputs((prev) => ({
                                    ...prev,
                                    [invBal.invoice.id]: e.target.value,
                                  }))
                                }
                                placeholder="0.00"
                                className="w-24 rounded border border-[#D0D5DD] bg-white px-2 py-1 text-right font-mono-num"
                              />
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy || snapshot.contacts.length === 0}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50"
                  >
                    <Wallet className="h-4 w-4" />
                    Post payment
                  </button>
                </form>
              </div>

              {/* Payments & unallocated credits */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-2">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Recorded payments &amp; leftover credits ({paymentBalances.length})
                </h2>
                <div className="mt-3 space-y-2.5">
                  {paymentBalances.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#64748B]">
                      No payments posted yet.
                    </p>
                  ) : (
                    paymentBalances.map(({ payment, allocatedCents, unallocatedCents }) => {
                      const contact = contactMap.get(payment.contactId);
                      return (
                        <div
                          key={payment.id}
                          className="flex flex-col gap-2 rounded-lg border border-[#E4E7EC] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#0F172A]">
                                {contact?.name ?? 'Customer'}
                              </span>
                              <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#334155]">
                                {LEDGER_METHOD_LABELS[payment.method]}
                              </span>
                              <span className="font-mono-num text-[11px] text-[#64748B]">
                                {payment.idempotencyKey}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {payment.receivedDate}
                              {payment.reference ? ` · Ref: ${payment.reference}` : ''} · Allocated{' '}
                              <span className="font-mono-num">
                                {formatCents(allocatedCents, payment.currency)}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="text-right">
                              <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                                {formatCents(payment.amountCents, payment.currency)}
                              </p>
                              {unallocatedCents > 0 && (
                                <p className="font-mono-num text-[11px] font-medium text-[#0F5C4D]">
                                  Credit left: {formatCents(unallocatedCents, payment.currency)}
                                </p>
                              )}
                            </div>
                            {unallocatedCents > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(async () => {
                                    const res = await allocateExistingUnallocatedCredit(
                                      ledgerId,
                                      snapshot,
                                      {
                                        paymentId: payment.id,
                                        availableCents: unallocatedCents,
                                        contactId: payment.contactId,
                                        currency: payment.currency,
                                      }
                                    );
                                    onNotify(
                                      `Applied ${formatCents(res.allocatedCents, payment.currency)} FIFO to open invoices.`
                                    );
                                  })
                                }
                                className="rounded-md border border-[#0F5C4D] px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] hover:bg-[#EAF3F1]"
                              >
                                Apply FIFO
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              </div>
            </div>
          )}
      </>

      {printTarget && (
        <LedgerPrintModal
          target={printTarget}
          businessName={data.settings.businessName || 'OmniGrow'}
          currency={defaultCurrency}
          snapshot={snapshot}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
};
