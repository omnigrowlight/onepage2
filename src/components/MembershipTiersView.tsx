import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import { computeBillingTotals, createDefaultBillingEngine } from '../data/enginesConfig';
import { todayIso, uid } from '../store/storage';
import type { BillingEngineInvoice } from '../types/engines';
import type {
  MembershipBillingInterval,
  MembershipTier,
  OmniGrowData,
  PaymentMethod,
  SalonBooking,
  SalonClient,
  SalonService,
} from '../types/omnigrow';
import {
  activateMembershipForClient,
  CIVICRM_STATUS_META,
  computeCivicrmStatus,
  computePeriodEndDate,
  DEFAULT_GRACE_DAYS,
  DEFAULT_MEMBER_DISCOUNT_PERCENT,
  formatMembershipTerm,
  generateCertificateNumber,
  generateMemberDiscountCode,
  generateMemberNumber,
  verifyBookingPaymentAndActivate,
  WELCOME_BONUS_POINTS,
} from '../utils/membershipActivation';
import { MemberCredentialsModal, type CredentialModalTab } from './MemberCredentialsModal';

interface MembershipTiersViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenBillingEngine: () => void;
  onOpenPortal: () => void;
  onNotify: (msg: string) => void;
}

function getFeeForInterval(tier: MembershipTier, interval: MembershipBillingInterval): number {
  if (interval === 'annual') return Math.max(0, Number(tier.annualFee) || 0);
  if (interval === 'monthly') return Math.max(0, Number(tier.monthlyFee) || 0);
  return Math.max(0, Number(tier.annualFee || tier.monthlyFee) || 0);
}

function getMonthsForInterval(interval: MembershipBillingInterval): number {
  if (interval === 'monthly') return 1;
  if (interval === 'annual') return 12;
  return 0;
}

export const MembershipTiersView: React.FC<MembershipTiersViewProps> = ({
  data,
  onUpdateData,
  onOpenBillingEngine,
  onOpenPortal,
  onNotify,
}) => {
  const tiers = data.membershipTiers ?? [];
  const today = todayIso(0);
  const country = data.settings.country;

  // Tier editor state
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tInterval, setTInterval] = useState<MembershipBillingInterval>('monthly');
  const [tMonthly, setTMonthly] = useState('250');
  const [tAnnual, setTAnnual] = useState('2500');
  const [tAutoCert, setTAutoCert] = useState(true);
  const [tCertPrefix, setTCertPrefix] = useState('CERT');
  const [tGraceDays, setTGraceDays] = useState('30');
  const [tDiscount, setTDiscount] = useState(String(DEFAULT_MEMBER_DISCOUNT_PERCENT));
  const [tPoints, setTPoints] = useState(String(WELCOME_BONUS_POINTS));
  const [tSyncBookings, setTSyncBookings] = useState(true);
  const [tCheckoutUrl, setTCheckoutUrl] = useState('');
  const [tPromoCode, setTPromoCode] = useState('');
  const [confirmDeleteTierId, setConfirmDeleteTierId] = useState<string | null>(null);
  const [editorError, setEditorError] = useState('');

  // Quick enroll modal / drawer state
  const [enrollTierId, setEnrollTierId] = useState<string | null>(null);
  const [enrollMode, setEnrollMode] = useState<'existing' | 'new'>('existing');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [enrollInterval, setEnrollInterval] = useState<MembershipBillingInterval>('annual');
  const [markPaidNow, setMarkPaidNow] = useState(true);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('card_pos');
  const [payRef, setPayRef] = useState('');

  // Certificate modal state
  const [credentialTarget, setCredentialTarget] = useState<{
    clientId: string;
    tab: CredentialModalTab;
  } | null>(null);
  const [copiedDirKey, setCopiedDirKey] = useState<string | null>(null);

  const directoryEnabled = Boolean(data.settings.memberDirectoryEnabled);
  const directoryHash = `#/members/${encodeURIComponent(data.settings.slug)}`;
  const gateHash = `#/members/${encodeURIComponent(data.settings.slug)}?mode=gate`;

  const toggleDirectory = () => {
    const next = !directoryEnabled;
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        memberDirectoryEnabled: next,
      },
    }));
    onNotify(
      next
        ? 'Public Member Directory enabled (shows name, category & status only).'
        : 'Public Member Directory hidden.'
    );
  };

  const copyLink = (key: string, hash: string, label: string) => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedDirKey(key);
    window.setTimeout(() => setCopiedDirKey((prev) => (prev === key ? null : prev)), 1500);
    onNotify(`Copied ${label} link.`);
  };

  const members = useMemo(
    () =>
      data.clients
        .filter((c) => Boolean(c.membership))
        .map((c) => ({
          client: c,
          membership: c.membership!,
          civicrmStatus: computeCivicrmStatus(c.membership, today),
        }))
        .sort((a, b) =>
          (b.membership.joinDate || b.membership.activatedAt || '').localeCompare(
            a.membership.joinDate || a.membership.activatedAt || ''
          )
        ),
    [data.clients, today]
  );

  const activeMembersCount = members.filter(
    (m) => m.civicrmStatus === 'new' || m.civicrmStatus === 'current'
  ).length;
  const pendingMembersCount = members.filter((m) => m.civicrmStatus === 'pending').length;
  const autoCertTiersCount = tiers.filter((t) => t.active && t.autoIssueCertificate).length;

  const openNewTier = () => {
    setEditingTierId(null);
    setTName('');
    setTDesc('');
    setTInterval('monthly');
    setTMonthly('250');
    setTAnnual('2500');
    setTAutoCert(true);
    setTCertPrefix('CERT');
    setTGraceDays('30');
    setTDiscount(String(DEFAULT_MEMBER_DISCOUNT_PERCENT));
    setTPoints(String(WELCOME_BONUS_POINTS));
    setTSyncBookings(true);
    setTCheckoutUrl('');
    setTPromoCode('');
    setEditorError('');
    setShowEditor(true);
  };

  const openEditTier = (tier: MembershipTier) => {
    setEditingTierId(tier.id);
    setTName(tier.name);
    setTDesc(tier.description ?? '');
    setTInterval(tier.billingInterval);
    setTMonthly(String(tier.monthlyFee));
    setTAnnual(String(tier.annualFee));
    setTAutoCert(tier.autoIssueCertificate);
    setTCertPrefix(tier.certificatePrefix || 'CERT');
    setTGraceDays(String(tier.graceDays));
    setTDiscount(String(tier.discountPercent));
    setTPoints(String(tier.welcomePoints));
    setTSyncBookings(tier.syncToBookings);
    setTCheckoutUrl(tier.checkoutUrl ?? '');
    setTPromoCode(tier.promoCode ?? '');
    setEditorError('');
    setShowEditor(true);
  };

  const handleSaveTier = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tName.trim();
    if (!cleanName) {
      setEditorError('Enter a name for this membership tier.');
      return;
    }
    const cleanUrl = tCheckoutUrl.trim();
    if (cleanUrl && !/^https:\/\//i.test(cleanUrl)) {
      setEditorError('Checkout URL must start with https://');
      return;
    }
    const monthlyFee = Math.max(0, Number(tMonthly) || 0);
    const annualFee = Math.max(0, Number(tAnnual) || 0);
    const graceDays = Math.max(0, Math.min(365, Math.floor(Number(tGraceDays) || DEFAULT_GRACE_DAYS)));
    const discountPercent = Math.max(0, Math.min(100, Number(tDiscount) || 0));
    const welcomePoints = Math.max(0, Math.floor(Number(tPoints) || 0));
    const certPrefix = tCertPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'CERT';
    const promoCode = tPromoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) || undefined;
    const nowIso = new Date().toISOString();
    const durationMonths = getMonthsForInterval(tInterval);
    const primaryPrice = tInterval === 'monthly' ? monthlyFee : annualFee || monthlyFee;

    onUpdateData((prev) => {
      const existingTier = editingTierId
        ? (prev.membershipTiers ?? []).find((t) => t.id === editingTierId)
        : undefined;
      const tierId = existingTier?.id ?? uid('tier');
      let linkedServiceId = existingTier?.linkedServiceId;
      let nextServices = [...prev.services];

      if (tSyncBookings) {
        const svcId = linkedServiceId ?? uid('svc');
        linkedServiceId = svcId;
        const servicePatch: SalonService = {
          id: svcId,
          name: `${cleanName} Membership`,
          durationMinutes: 30,
          price: primaryPrice,
          depositAmount: 0,
          fulfillmentKind: 'membership',
          membershipDurationMonths: durationMonths,
        };
        const idx = nextServices.findIndex((s) => s.id === svcId);
        if (idx >= 0) nextServices[idx] = { ...nextServices[idx], ...servicePatch };
        else nextServices = [servicePatch, ...nextServices];
      }

      const savedTier: MembershipTier = {
        id: tierId,
        name: cleanName,
        description: tDesc.trim() || undefined,
        billingInterval: tInterval,
        monthlyFee,
        annualFee,
        durationMonths,
        autoIssueCertificate: tAutoCert,
        certificatePrefix: certPrefix,
        graceDays,
        discountPercent,
        welcomePoints,
        checkoutUrl: cleanUrl || undefined,
        promoCode,
        syncToBookings: tSyncBookings,
        linkedServiceId,
        active: existingTier?.active ?? true,
        createdAt: existingTier?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      const nextTiers = existingTier
        ? (prev.membershipTiers ?? []).map((t) => (t.id === tierId ? savedTier : t))
        : [savedTier, ...(prev.membershipTiers ?? [])];

      return { ...prev, membershipTiers: nextTiers, services: nextServices };
    });

    setShowEditor(false);
    setEditingTierId(null);
    onNotify(
      tSyncBookings
        ? `Saved "${cleanName}" and synced it to your Booking Engine offerings.`
        : `Saved membership tier "${cleanName}".`
    );
  };

  const handleToggleTier = (tier: MembershipTier) => {
    onUpdateData((prev) => ({
      ...prev,
      membershipTiers: (prev.membershipTiers ?? []).map((t) =>
        t.id === tier.id ? { ...t, active: !t.active, updatedAt: new Date().toISOString() } : t
      ),
    }));
    onNotify(`${tier.name} ${tier.active ? 'paused' : 'activated'}.`);
  };

  const handleDeleteTier = (tier: MembershipTier) => {
    onUpdateData((prev) => ({
      ...prev,
      membershipTiers: (prev.membershipTiers ?? []).filter((t) => t.id !== tier.id),
    }));
    setConfirmDeleteTierId(null);
    onNotify(`Removed "${tier.name}" tier.`);
  };

  const openEnroll = (tier: MembershipTier) => {
    setEnrollTierId(tier.id);
    setEnrollInterval(tier.billingInterval);
    setEnrollMode(data.clients.length > 0 ? 'existing' : 'new');
    setSelectedClientId(data.clients[0]?.id ?? '');
    setNewFullName('');
    setNewPhone('');
    setNewEmail('');
    setMarkPaidNow(true);
    setPayRef('');
  };

  const handleEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tier = tiers.find((t) => t.id === enrollTierId);
    if (!tier) return;
    if (enrollMode === 'existing' && !selectedClientId) {
      onNotify('Choose a client or switch to New member.');
      return;
    }
    if (enrollMode === 'new' && (!newFullName.trim() || newPhone.replace(/\D+/g, '').length < 7)) {
      onNotify('Enter the member full name and a valid phone number.');
      return;
    }

    const fee = getFeeForInterval(tier, enrollInterval);
    const months = getMonthsForInterval(enrollInterval);
    const shouldActivateNow = markPaidNow || fee <= 0;
    const reference = payRef.trim() || `MEM-${Date.now().toString().slice(-6)}`;
    const targetClientId = enrollMode === 'existing' ? selectedClientId : uid('cli');

    onUpdateData((prev) => {
      const year = new Date().getFullYear();
      const nowDate = todayIso(0);
      const nowIso = new Date().toISOString();

      let nextClients = [...prev.clients];
      let client: SalonClient | undefined;
      if (enrollMode === 'existing') {
        client = nextClients.find((c) => c.id === targetClientId);
      } else {
        const normalizedPhone = newPhone.replace(/\D+/g, '');
        client = {
          id: targetClientId,
          fullName: newFullName.trim(),
          phone: newPhone.trim(),
          normalizedPhone,
          email: newEmail.trim() || undefined,
          createdAt: nowDate,
        };
        nextClients = [client, ...nextClients];
      }
      if (!client) return prev;

      // 1. Create linked Booking (fulfillmentKind: 'membership')
      const bookingId = uid('bk');
      const booking: SalonBooking = {
        id: bookingId,
        clientId: client.id,
        serviceId: tier.linkedServiceId ?? '',
        serviceName: `${tier.name} (${formatMembershipTerm(months)})`,
        fulfillmentKind: 'membership',
        staffId: '',
        staffName: '',
        date: nowDate,
        time: '',
        price: fee,
        depositRequired: 0,
        depositStatus: shouldActivateNow ? 'paid' : 'requested',
        stage: shouldActivateNow ? 'confirmed' : 'booked',
        payments: shouldActivateNow && fee > 0
          ? [{
              id: uid('pay'),
              date: nowDate,
              amount: fee,
              method: payMethod,
              reference,
              recordedAt: nowIso,
            }]
          : [],
        notes: `Enrolled via Membership Tiers (${enrollInterval})`,
        createdAt: nowDate,
        source: 'staff',
      };

      // 2. Create linked Invoice in Global Billing & Invoices
      const billing =
        prev.billingEngine ??
        createDefaultBillingEngine(
          prev.settings.businessName,
          prev.settings.sector,
          prev.settings.country
        );
      const regime =
        billing.config.taxRegimes.find((r) => r.id === billing.config.activeTaxRegimeId) ??
        billing.config.taxRegimes[0] ?? {
          id: 'default-zero',
          label: 'No Tax',
          ratePercent: 0,
          mode: 'exclusive' as const,
        };
      const line = {
        id: uid('ln'),
        description: `${tier.name} membership (${formatMembershipTerm(months)})`,
        qty: 1,
        unitPrice: fee,
        taxExempt: regime.ratePercent === 0,
      };
      const totals = computeBillingTotals({
        lines: [line],
        taxRatePercent: regime.ratePercent,
        taxMode: regime.mode,
      });
      const invoiceId = uid('ginv');
      const invoiceNumber = `${billing.config.invoicePrefix}${billing.config.nextInvoiceSeq}`;
      const newInvoice: BillingEngineInvoice = {
        id: invoiceId,
        invoiceNumber,
        customerName: client.fullName,
        customerEmail: client.email,
        customerPhone: client.phone,
        currency: billing.config.defaultCurrency,
        billingCycle: enrollInterval === 'monthly' ? 'monthly' : enrollInterval === 'annual' ? 'annual' : 'one_time',
        status: shouldActivateNow ? 'paid' : 'issued',
        issueDate: nowDate,
        dueDate: shouldActivateNow ? nowDate : todayIso(billing.config.paymentTermsDays || 7),
        taxRegimeLabel: regime.label,
        taxRatePercent: regime.ratePercent,
        taxMode: regime.mode,
        lines: [line],
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        amountPaid: shouldActivateNow ? totals.total : 0,
        balanceDue: shouldActivateNow ? 0 : totals.total,
        instalments: [],
        payments: shouldActivateNow && totals.total > 0
          ? [{
              id: uid('bpay'),
              amount: totals.total,
              method:
                payMethod === 'card_pos'
                  ? 'card'
                  : payMethod === 'cash'
                    ? 'cash'
                    : payMethod === 'mobile_money'
                      ? 'mobile_money'
                      : 'bank_transfer',
              reference,
              paidAt: nowIso,
              note: 'Membership enrollment',
            }]
          : [],
        notes: `Linked to ${tier.name} membership booking (${bookingId}).`,
        createdAt: nowIso,
      };

      // 3. Seed client membership profile (CiviCRM fields + invoice link)
      const memberNumber =
        client.membership?.memberNumber ||
        generateMemberNumber(prev.settings.slug, client.id, year, prev.settings.businessName);
      const rawCertNum =
        client.membership?.certificateNumber ||
        generateCertificateNumber(prev.settings.slug, client.id, year, prev.settings.businessName);
      const certificateNumber = tier.certificatePrefix
        ? rawCertNum.replace(/^CERT-/, `${tier.certificatePrefix}-`)
        : rawCertNum;
      const discountCode =
        client.membership?.discountCode ||
        generateMemberDiscountCode(prev.settings.slug, client.id, prev.settings.businessName);

      nextClients = nextClients.map((c) =>
        c.id !== client!.id
          ? c
          : {
              ...c,
              membership: {
                status: shouldActivateNow && tier.autoIssueCertificate ? 'active' : 'pending_payment',
                civicrmStatus: shouldActivateNow && tier.autoIssueCertificate ? 'new' : 'pending',
                memberNumber,
                certificateNumber,
                category: tier.name,
                tierId: tier.id,
                durationMonths: months,
                graceDays: tier.graceDays,
                joinDate: c.membership?.joinDate || nowDate,
                startDate: nowDate,
                activatedAt: shouldActivateNow ? nowDate : undefined,
                expiresAt: computePeriodEndDate(nowDate, months),
                sourceBookingId: bookingId,
                linkedInvoiceId: invoiceId,
                linkedInvoiceNumber: invoiceNumber,
                paidAmount: shouldActivateNow ? fee : 0,
                pointsAwarded: 0,
                discountPercent: tier.discountPercent || DEFAULT_MEMBER_DISCOUNT_PERCENT,
                discountCode,
                renewals: c.membership?.renewals ?? 0,
              },
            }
      );

      const baseState: OmniGrowData = {
        ...prev,
        clients: nextClients,
        bookings: [booking, ...prev.bookings],
        billingEngine: {
          ...billing,
          config: { ...billing.config, nextInvoiceSeq: billing.config.nextInvoiceSeq + 1 },
          invoices: [newInvoice, ...billing.invoices],
        },
      };

      // 4. Automatically activate membership, generate certificate, award points & coupon if paid!
      if (shouldActivateNow && tier.autoIssueCertificate) {
        return activateMembershipForClient(baseState, client.id, booking).nextData;
      }
      return baseState;
    });

    setEnrollTierId(null);
    if (shouldActivateNow && tier.autoIssueCertificate && targetClientId) {
      setCredentialTarget({ clientId: targetClientId, tab: 'certificate' });
      onNotify(`Member enrolled, invoice marked paid, and certificate generated automatically.`);
    } else {
      onNotify(`Member enrolled and linked invoice created. Mark paid to activate & issue certificate.`);
    }
  };

  const handleMarkPaidAndIssue = (client: SalonClient) => {
    const m = client.membership;
    if (!m) return;
    const reference = `VER-${Date.now().toString().slice(-6)}`;

    onUpdateData((prev) => {
      const nowIso = new Date().toISOString();
      const updatedBilling = prev.billingEngine && m.linkedInvoiceId
        ? {
            ...prev.billingEngine,
            invoices: prev.billingEngine.invoices.map((inv) => {
              if (inv.id !== m.linkedInvoiceId || inv.status === 'paid') return inv;
              return {
                ...inv,
                status: 'paid' as const,
                amountPaid: inv.total,
                balanceDue: 0,
                payments: [
                  ...inv.payments,
                  {
                    id: uid('bpay'),
                    amount: inv.balanceDue,
                    method: 'bank_transfer' as const,
                    reference,
                    paidAt: nowIso,
                    note: 'Membership payment verified',
                  },
                ],
              };
            }),
          }
        : prev.billingEngine;

      const withInvoicePaid: OmniGrowData = { ...prev, billingEngine: updatedBilling };
      if (m.sourceBookingId) {
        return verifyBookingPaymentAndActivate(withInvoicePaid, client.id, m.sourceBookingId, 'eft', reference).nextData;
      }
      return activateMembershipForClient(withInvoicePaid, client.id).nextData;
    });

    setCredentialTarget({ clientId: client.id, tab: 'certificate' });
    onNotify(`Payment confirmed for ${client.fullName}. Certificate & Membership ID generated.`);
  };

  const activeEnrollTier = enrollTierId ? tiers.find((t) => t.id === enrollTierId) : undefined;
  const activeCredClient = credentialTarget
    ? data.clients.find((c) => c.id === credentialTarget.clientId)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
            Membership tiers
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5 max-w-2xl">
            Configure monthly or annual subscription fees, auto-generate certificates on join, and sync directly with your booking engine and invoices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenBillingEngine}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            Open invoices
          </button>
          <button
            type="button"
            onClick={onOpenPortal}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] border border-[#C6DDD7] rounded-lg cursor-pointer"
          >
            Member portal
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={openNewTier}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add tier
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Active tiers', value: tiers.filter((t) => t.active).length },
          { label: 'Active members', value: activeMembersCount },
          { label: 'Pending payment', value: pendingMembersCount },
          { label: 'Auto-certificate tiers', value: autoCertTiersCount },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E4E7EC] rounded-xl px-4 py-3.5">
            <p className="text-[11px] font-medium text-[#64748B]">{kpi.label}</p>
            <p className="font-mono-num text-xl font-bold text-[#0F172A] mt-0.5">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Single source of truth + Public Member Directory workspace toggle */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F172A] flex flex-wrap items-center gap-2">
              Public Member Directory &amp; Access Gate
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  directoryEnabled
                    ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                {directoryEnabled ? 'Enabled' : 'Hidden'}
              </span>
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Applies to both Membership Tiers (single source of truth for forms, portals &amp; checkout) and custom Membership Forms. Shows name, category &amp; status only.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleDirectory}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
              directoryEnabled
                ? 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                : 'bg-[#0F5C4D] text-white hover:bg-[#0B4A3E]'
            }`}
          >
            {directoryEnabled ? 'Turn off' : 'Enable directory'}
          </button>
          <a
            href={directoryHash}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
          >
            <Globe className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Directory
          </a>
          <button
            type="button"
            onClick={() => copyLink('dir', directoryHash, 'Member Directory')}
            className="p-1.5 text-[#64748B] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg cursor-pointer"
            aria-label="Copy Member Directory link"
          >
            {copiedDirKey === 'dir' ? <Check className="w-3.5 h-3.5 text-[#0F5C4D]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <a
            href={gateHash}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
          >
            Access gate
            <ExternalLink className="w-3 h-3 text-[#64748B]" />
          </a>
          <button
            type="button"
            onClick={() => copyLink('gate', gateHash, 'Member Access Gate')}
            className="p-1.5 text-[#64748B] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg cursor-pointer"
            aria-label="Copy Member Access Gate link"
          >
            {copiedDirKey === 'gate' ? <Check className="w-3.5 h-3.5 text-[#0F5C4D]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Tier Editor Form */}
      {showEditor && (
        <form
          onSubmit={handleSaveTier}
          className="bg-white border border-[#C6DDD7] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              {editingTierId ? 'Edit membership tier' : 'Create membership tier'}
            </h2>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
              aria-label="Close tier editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="md:col-span-2 space-y-1">
              <span className="font-medium text-[#334155]">Tier name</span>
              <input
                type="text"
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="e.g. Gold Member"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Default billing cycle</span>
              <select
                value={tInterval}
                onChange={(e) => setTInterval(e.target.value as MembershipBillingInterval)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
                <option value="lifetime">Lifetime (once-off)</option>
              </select>
            </label>
            <label className="md:col-span-3 space-y-1">
              <span className="font-medium text-[#334155]">Short description (optional)</span>
              <input
                type="text"
                value={tDesc}
                onChange={(e) => setTDesc(e.target.value)}
                placeholder="e.g. Priority bookings, member-only events, and 10% discount"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Monthly subscription fee</span>
              <input
                type="number"
                min={0}
                step="any"
                value={tMonthly}
                onChange={(e) => setTMonthly(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Annual subscription fee</span>
              <input
                type="number"
                min={0}
                step="any"
                value={tAnnual}
                onChange={(e) => setTAnnual(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Certificate prefix</span>
              <input
                type="text"
                maxLength={8}
                value={tCertPrefix}
                onChange={(e) => setTCertPrefix(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Member discount (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={tDiscount}
                onChange={(e) => setTDiscount(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Welcome loyalty points</span>
              <input
                type="number"
                min={0}
                value={tPoints}
                onChange={(e) => setTPoints(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Grace period (days)</span>
              <input
                type="number"
                min={0}
                max={365}
                value={tGraceDays}
                onChange={(e) => setTGraceDays(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="md:col-span-2 space-y-1">
              <span className="font-medium text-[#334155]">Optional store checkout URL (Shopify / Wix / Woo)</span>
              <input
                type="url"
                value={tCheckoutUrl}
                onChange={(e) => setTCheckoutUrl(e.target.value)}
                placeholder="https://your-store.com/products/gold-membership"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Promo code (optional)</span>
              <input
                type="text"
                maxLength={24}
                value={tPromoCode}
                onChange={(e) => setTPromoCode(e.target.value.toUpperCase())}
                placeholder="e.g. EARLY20"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono uppercase"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#334155]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tAutoCert}
                onChange={(e) => setTAutoCert(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Auto-generate Membership ID &amp; Certificate on join
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tSyncBookings}
                onChange={(e) => setTSyncBookings(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Sync tier as a bookable offering in the Booking Engine
            </label>
          </div>

          {editorError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {editorError}
            </p>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              {editingTierId ? 'Save tier changes' : 'Create tier'}
            </button>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Tier Cards */}
      {tiers.length === 0 ? (
        <div className="bg-white border border-dashed border-[#CBD5E1] rounded-2xl p-10 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#EAF3F1] border border-[#C6DDD7] flex items-center justify-center mx-auto">
            <Award className="w-5 h-5 text-[#0F5C4D]" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            No membership tiers yet
          </h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Create your first tier (for example, Monthly Member or Annual Patron) to enable automatic certificate generation, booking engine sync, and linked invoicing.
          </p>
          <button
            type="button"
            onClick={openNewTier}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            Create first tier
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tiers.map((tier) => {
            const count = members.filter(
              (m) =>
                m.membership.tierId === tier.id ||
                m.membership.category.toLowerCase() === tier.name.toLowerCase()
            ).length;
            const annualSavingsPct =
              tier.monthlyFee > 0 && tier.annualFee > 0 && tier.annualFee < tier.monthlyFee * 12
                ? Math.round(((tier.monthlyFee * 12 - tier.annualFee) / (tier.monthlyFee * 12)) * 100)
                : 0;
            return (
              <div
                key={tier.id}
                className="bg-white border border-[#E4E7EC] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-[#0F172A] truncate">
                        {tier.name}
                      </h3>
                      {tier.description && (
                        <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-2">
                          {tier.description}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        tier.active
                          ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                          : 'bg-slate-100 text-[#64748B]'
                      }`}
                    >
                      {tier.active ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] p-2.5">
                      <p className="text-[10px] text-[#64748B] uppercase">Monthly</p>
                      <p className="font-mono-num text-sm font-bold text-[#0F172A] mt-0.5">
                        {tier.monthlyFee > 0 ? formatMoney(tier.monthlyFee, country) : 'Free'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] p-2.5">
                      <p className="text-[10px] text-[#64748B] uppercase">Annual</p>
                      <p className="font-mono-num text-sm font-bold text-[#0F5C4D] mt-0.5">
                        {tier.annualFee > 0 ? formatMoney(tier.annualFee, country) : 'Free'}
                      </p>
                      {annualSavingsPct > 0 && (
                        <p className="text-[10px] text-[#15803D] font-medium">Save {annualSavingsPct}%</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] text-[#475569]">
                    <span className="px-2 py-0.5 rounded bg-[#F2F4F7]">{count} member(s)</span>
                    {tier.autoIssueCertificate && (
                      <span className="px-2 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D] font-medium">
                        Auto-certificate
                      </span>
                    )}
                    {tier.syncToBookings && (
                      <span className="px-2 py-0.5 rounded bg-[#F2F4F7]">Booking synced</span>
                    )}
                    {tier.discountPercent > 0 && (
                      <span className="px-2 py-0.5 rounded bg-[#F2F4F7]">{tier.discountPercent}% perk</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E4E7EC]">
                  <button
                    type="button"
                    onClick={() => openEnroll(tier)}
                    disabled={!tier.active}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Enroll member
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditTier(tier)}
                    title="Edit tier"
                    className="p-1.5 text-[#475569] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleTier(tier)}
                    className="px-2 py-1.5 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                  >
                    {tier.active ? 'Pause' : 'Enable'}
                  </button>
                  {confirmDeleteTierId === tier.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteTier(tier)}
                        className="px-2 py-1.5 text-[11px] font-semibold text-white bg-rose-600 rounded-lg cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTierId(null)}
                        className="px-1.5 py-1.5 text-[11px] text-[#64748B] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTierId(tier.id)}
                      title="Delete tier"
                      className="p-1.5 text-[#64748B] hover:text-rose-600 border border-[#E4E7EC] rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Enroll Member Drawer / Inline Panel */}
      {activeEnrollTier && (
        <form
          onSubmit={handleEnrollSubmit}
          className="bg-white border border-[#C6DDD7] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Enroll member — {activeEnrollTier.name}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Creates the linked booking, generates an invoice in Global Billing, and {activeEnrollTier.autoIssueCertificate ? 'issues the certificate automatically once paid.' : 'records the membership profile.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnrollTierId(null)}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit text-xs">
            <button
              type="button"
              onClick={() => setEnrollMode('existing')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                enrollMode === 'existing' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Existing client
            </button>
            <button
              type="button"
              onClick={() => setEnrollMode('new')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                enrollMode === 'new' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              New member
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {enrollMode === 'existing' ? (
              <label className="md:col-span-2 space-y-1">
                <span className="font-medium text-[#334155]">Select client</span>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">Choose client…</option>
                  {data.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.phone})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label className="space-y-1">
                  <span className="font-medium text-[#334155]">Full name</span>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. Thandi Mokoena"
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#334155]">Phone</span>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+27 82 555 0100"
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#334155]">Email (optional)</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="thandi@example.com"
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                </label>
              </>
            )}

            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Billing cycle</span>
              <select
                value={enrollInterval}
                onChange={(e) => setEnrollInterval(e.target.value as MembershipBillingInterval)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="monthly">
                  Monthly ({formatMoney(activeEnrollTier.monthlyFee, country)})
                </option>
                <option value="annual">
                  Annual ({formatMoney(activeEnrollTier.annualFee, country)})
                </option>
                <option value="lifetime">
                  Lifetime ({formatMoney(getFeeForInterval(activeEnrollTier, 'lifetime'), country)})
                </option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#0F172A] font-medium">
              <input
                type="checkbox"
                checked={markPaidNow}
                onChange={(e) => setMarkPaidNow(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Mark invoice paid now &amp; issue certificate immediately
            </label>
            {markPaidNow && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="card_pos">Card</option>
                  <option value="eft">EFT</option>
                  <option value="cash">Cash</option>
                  <option value="mobile_money">Mobile Money</option>
                </select>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Payment ref (optional)"
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              {markPaidNow ? 'Enroll, invoice & issue certificate' : 'Enroll & send invoice'}
            </button>
            <button
              type="button"
              onClick={() => setEnrollTierId(null)}
              className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Enrolled Members & Invoice Sync Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Members &amp; linked invoices ({members.length})
          </h2>
          <span className="text-[11px] text-[#64748B]">
            Synced with Member Dashboard, Booking Engine &amp; Global Billing
          </span>
        </div>

        {members.length === 0 ? (
          <p className="p-6 text-xs text-[#64748B] text-center">
            No members enrolled yet. Click <strong>Enroll member</strong> on any tier above to generate a booking, invoice, and certificate.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Tier</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Join / End</th>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Certificate</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {members.map(({ client, membership, civicrmStatus }) => {
                  const meta = CIVICRM_STATUS_META[civicrmStatus];
                  const isActive = civicrmStatus === 'new' || civicrmStatus === 'current' || civicrmStatus === 'grace' || civicrmStatus === 'expired';
                  return (
                    <tr key={client.id} className="hover:bg-[#F7F8FA]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0F172A]">{client.fullName}</p>
                        <p className="text-[11px] font-mono text-[#64748B]">{membership.memberNumber || client.phone}</p>
                      </td>
                      <td className="py-3 px-4 text-[#334155]">
                        {membership.category}
                        <p className="text-[10px] text-[#64748B]">
                          {formatMembershipTerm(membership.durationMonths)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.bg} ${meta.text} ${meta.border}`}>
                          {isActive ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[11px] text-[#475569]">
                        <div>{membership.joinDate || membership.activatedAt || '—'}</div>
                        <div className="text-[#64748B]">{membership.expiresAt ?? 'Lifetime'}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#334155]">
                        {membership.linkedInvoiceNumber ? (
                          <button
                            type="button"
                            onClick={onOpenBillingEngine}
                            className="text-[#0F5C4D] hover:underline cursor-pointer"
                          >
                            {membership.linkedInvoiceNumber}
                          </button>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#475569]">
                        {membership.certificateNumber || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {membership.status === 'active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setCredentialTarget({ clientId: client.id, tab: 'certificate' })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                              >
                                <Award className="w-3 h-3" />
                                Certificate
                              </button>
                              <button
                                type="button"
                                onClick={() => setCredentialTarget({ clientId: client.id, tab: 'id_card' })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#334155] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                              >
                                <CreditCard className="w-3 h-3" />
                                ID
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMarkPaidAndIssue(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Mark paid &amp; issue
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeCredClient && activeCredClient.membership && credentialTarget && (
        <MemberCredentialsModal
          businessName={data.settings.businessName}
          client={activeCredClient}
          membership={activeCredClient.membership}
          loyaltyPoints={activeCredClient.membership.pointsAwarded}
          initialTab={credentialTarget.tab}
          onClose={() => setCredentialTarget(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
