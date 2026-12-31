import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Gift,
  Globe,
  Home,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Printer,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
  normalizePhone,
} from '../data/countryConfig';
import { createDefaultContracts } from '../data/contractsConfig';
import { formatGlobalMoney } from '../data/enginesConfig';
import { diffDaysInclusive, getSectorCopy } from '../data/sectorCopy';
import { createDefaultDocs, todayIso, uid } from '../store/storage';
import type {
  ContractRecord,
  DigitisedDocRecord,
  OmniGrowData,
  PaymentMethod,
  SalonBooking,
  SalonClient,
} from '../types/omnigrow';
import { FULFILLMENT_META, normalizeGroupMembers, resolveFulfillmentKind } from '../utils/bookingFulfillment';
import { matchContractsForRecord } from '../utils/contractLinks';
import {
  activateMembershipForClient,
  CIVICRM_STATUS_META,
  computeCivicrmStatus,
  createMembershipApplication,
  evaluateBookingPayment,
  findMemberQualifyingBooking,
  formatMembershipTerm,
  type MembershipCategoryOption,
} from '../utils/membershipActivation';
import { ContractSignDrawer } from './ContractSignDrawer';
import { CustomerPortalAuth } from './CustomerPortalAuth';
import { CustomerPortalBookFlow } from './CustomerPortalBookFlow';
import { EventTicketModal } from './EventTicketModal';
import {
  MemberCredentialsModal,
  type CredentialModalTab,
} from './MemberCredentialsModal';
import { TravelItineraryModal } from './TravelItineraryModal';

interface CustomerPortalViewProps {
  data: OmniGrowData;
  selectedClient: SalonClient | undefined;
  onSelectClientId: (clientId: string) => void;
  initialContractId?: string | null;
  hasExplicitClientParam?: boolean;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onExit?: () => void;
  onOpenBookingForm?: () => void;
  staffPreviewAuthenticated?: boolean;
}

type PortalSection =
  | 'overview'
  | 'membership'
  | 'bookings'
  | 'book'
  | 'invoices'
  | 'docs'
  | 'contracts'
  | 'rewards'
  | 'messages'
  | 'profile';

interface PrintableReceipt {
  title: string;
  reference: string;
  date: string;
  lines: { label: string; value: string }[];
  total: string;
  balanceLabel: string;
  status: string;
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  data,
  selectedClient,
  onSelectClientId,
  initialContractId,
  hasExplicitClientParam = false,
  onUpdateData,
  onNotify,
  onExit,
  onOpenBookingForm,
  staffPreviewAuthenticated = false,
}) => {
  const { settings } = data;
  const copy = useMemo(() => getSectorCopy(settings), [settings]);
  const profile = COUNTRY_PROFILES[settings.country];
  const sessionKey = `omnigrow_customer_session_${settings.slug}`;

  // Persistent self-service session handling (never auto-login from URL ?client= alone)
  const [sessionClientId, setSessionClientId] = useState<string | null>(() => {
    if (staffPreviewAuthenticated && hasExplicitClientParam && selectedClient?.id) {
      return selectedClient.id;
    }
    try {
      const saved = window.localStorage.getItem(sessionKey);
      if (saved && data.clients.some((c) => c.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return null;
  });

  useEffect(() => {
    // Only allow direct client preview when backed by an authenticated & audited staff session.
    if (staffPreviewAuthenticated && selectedClient?.id) {
      setSessionClientId(selectedClient.id);
    }
  }, [staffPreviewAuthenticated, selectedClient?.id]);

  const activeClient = useMemo(
    () =>
      sessionClientId
        ? data.clients.find((c) => c.id === sessionClientId)
        : undefined,
    [sessionClientId, data.clients]
  );

  const [section, setSection] = useState<PortalSection>(
    initialContractId ? 'contracts' : 'overview'
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'past'>('all');
  const [signingContractId, setSigningContractId] = useState<string | null>(
    initialContractId ?? null
  );
  const [receiptModal, setReceiptModal] = useState<PrintableReceipt | null>(null);
  const [credentialModalTab, setCredentialModalTab] = useState<CredentialModalTab | null>(null);
  const [eventTicketBookingId, setEventTicketBookingId] = useState<string | null>(null);
  const [itineraryBookingId, setItineraryBookingId] = useState<string | null>(null);
  const [verifyBookingId, setVerifyBookingId] = useState<string | null>(null);
  const [verifyMethod, setVerifyMethod] = useState<PaymentMethod>(
    profile.paymentMethods[0] ?? 'Card'
  );
  const [verifyRef, setVerifyRef] = useState('');
  const [showWelcomeEmail, setShowWelcomeEmail] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [linkedMembershipForm, setLinkedMembershipForm] = useState<{
    id: string;
    title: string;
    prefix: string;
    directoryEnabled?: boolean;
    plans: {
      id: string;
      name: string;
      fee: number;
      months: number;
      colour?: string;
      checkoutUrl?: string;
      promoCode?: string;
    }[];
    fieldCount: number;
    hasRequiredCustomFields: boolean;
    paymentLink?: string;
  } | null>(null);
  const autoActivatedKeyRef = React.useRef<string>('');

  // Reschedule & cancel inline states
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [reschedStart, setReschedStart] = useState('');
  const [reschedEnd, setReschedEnd] = useState('');
  const [reschedTime, setReschedTime] = useState('');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Payment proof form
  const [proofRef, setProofRef] = useState('');
  const [proofNote, setProofNote] = useState('');

  // Document upload form
  const [docCategory, setDocCategory] = useState(
    copy.docCategories[0] ?? 'Supporting Document'
  );
  const [docLabel, setDocLabel] = useState('');

  // Messages / Requests form
  const [reqSubject, setReqSubject] = useState('Booking change / date update');
  const [reqMessage, setReqMessage] = useState('');
  const [reqSent, setReqSent] = useState(false);

  // Profile editor form
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profEmail, setProfEmail] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profEmergency, setProfEmergency] = useState('');
  const [profNotes, setProfNotes] = useState('');

  useEffect(() => {
    if (activeClient) {
      setProfName(activeClient.fullName ?? '');
      setProfPhone(activeClient.phone ?? '');
      setProfEmail(activeClient.email ?? '');
      setProfAddress(activeClient.address ?? '');
      setProfEmergency(activeClient.emergencyContact ?? '');
      setProfNotes(activeClient.notes ?? '');
    }
  }, [activeClient]);

  const handleAuthenticate = (clientId: string) => {
    setSessionClientId(clientId);
    onSelectClientId(clientId);
    try {
      window.localStorage.setItem(sessionKey, clientId);
    } catch {
      // ignore storage errors
    }
    setSection(initialContractId ? 'contracts' : 'overview');
  };

  const handleRegisterClient = (client: SalonClient) => {
    onUpdateData((prev) => ({
      ...prev,
      clients: [client, ...prev.clients],
    }));
  };

  const handleSignOut = () => {
    setSessionClientId(null);
    try {
      window.localStorage.removeItem(sessionKey);
    } catch {
      // ignore storage errors
    }
    setMobileNavOpen(false);
  };

  const docs = useMemo(
    () => data.docs ?? createDefaultDocs(settings.sector, settings.country),
    [data.docs, settings.sector, settings.country]
  );

  const contracts = useMemo(
    () =>
      data.contracts ??
      createDefaultContracts(settings.sector, settings.country, settings.businessName),
    [data.contracts, settings.sector, settings.country, settings.businessName]
  );

  // Match customer data across all modules
  const coreBookings = useMemo(
    () =>
      activeClient
        ? [...data.bookings]
            .filter((b) => b.clientId === activeClient.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [activeClient, data.bookings]
  );

  const engineReservations = useMemo(() => {
    if (!activeClient || !data.reservationEngine?.reservations) return [];
    const nameL = activeClient.fullName.toLowerCase();
    const phoneTail = (activeClient.phone ?? '').replace(/\D/g, '').slice(-8);
    return data.reservationEngine.reservations.filter((r) => {
      if (r.customerName.toLowerCase() === nameL) return true;
      const rTail = (r.customerPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && rTail === phoneTail;
    });
  }, [activeClient, data.reservationEngine]);

  const matchedInvoices = useMemo(() => {
    if (!activeClient || !data.billingEngine?.invoices) return [];
    const nameL = activeClient.fullName.toLowerCase();
    const phoneTail = (activeClient.phone ?? '').replace(/\D/g, '').slice(-8);
    return data.billingEngine.invoices.filter((inv) => {
      if (inv.customerName.toLowerCase().includes(nameL)) return true;
      const iTail = (inv.customerPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && iTail === phoneTail;
    });
  }, [activeClient, data.billingEngine]);

  const clientDocs = useMemo(() => {
    if (!activeClient) return [];
    const nameL = activeClient.fullName.toLowerCase();
    const phoneTail = (activeClient.phone ?? '').replace(/\D/g, '').slice(-8);
    return docs.filter((d) => {
      if (d.linkedName.toLowerCase().includes(nameL)) return true;
      const dTail = (d.linkedPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && dTail === phoneTail;
    });
  }, [activeClient, docs]);

  const clientContracts = useMemo(() => {
    if (!activeClient) return [];
    const matched = matchContractsForRecord(
      contracts,
      activeClient.fullName,
      undefined,
      activeClient.phone
    );
    if (initialContractId && !matched.some((c) => c.id === initialContractId)) {
      const target = contracts.find((c) => c.id === initialContractId);
      if (target) return [target, ...matched];
    }
    return matched;
  }, [contracts, activeClient, initialContractId]);

  const matchedLoyalty = useMemo(() => {
    if (!activeClient || !data.rewards?.accounts) return undefined;
    const nameL = activeClient.fullName.toLowerCase();
    const phoneTail = (activeClient.phone ?? '').replace(/\D/g, '').slice(-8);
    return data.rewards.accounts.find((a) => {
      if (a.customerId === activeClient.id) return true;
      if (a.customerName.toLowerCase() === nameL) return true;
      const aTail = (a.customerPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && aTail === phoneTail;
    });
  }, [activeClient, data.rewards]);

  const matchedVouchers = useMemo(() => {
    if (!activeClient || !data.rewards?.vouchers) return [];
    const nameL = activeClient.fullName.toLowerCase();
    const phoneTail = (activeClient.phone ?? '').replace(/\D/g, '').slice(-8);
    return data.rewards.vouchers.filter((v) => {
      if (v.issuedToName.toLowerCase().includes(nameL)) return true;
      const vTail = (v.issuedToPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && vTail === phoneTail;
    });
  }, [activeClient, data.rewards]);

  const activeCoupons = useMemo(
    () =>
      (data.rewards?.coupons ?? []).filter(
        (c) => c.active && c.usedCount < c.maxUses && (!c.expiresAt || c.expiresAt >= todayIso(0))
      ),
    [data.rewards]
  );

  // Track requests & payment proofs submitted by this client from data.tasks
  const customerTasks = useMemo(() => {
    if (!activeClient) return [];
    const nameL = activeClient.fullName.toLowerCase();
    return (data.tasks ?? []).filter((t) => t.text.toLowerCase().includes(nameL));
  }, [activeClient, data.tasks]);

  const paymentProofTasks = useMemo(
    () => customerTasks.filter((t) => t.text.toLowerCase().startsWith('payment proof from')),
    [customerTasks]
  );

  const supportTasks = useMemo(
    () => customerTasks.filter((t) => !t.text.toLowerCase().startsWith('payment proof from')),
    [customerTasks]
  );

  const bookingBalanceDue = useMemo(
    () =>
      coreBookings.reduce((sum, b) => {
        const paid = (b.payments ?? []).reduce((ps, p) => ps + p.amount, 0);
        return sum + Math.max(0, b.price - paid);
      }, 0),
    [coreBookings]
  );

  const invoiceBalanceDue = useMemo(
    () => matchedInvoices.reduce((s, inv) => s + Math.max(0, inv.balanceDue), 0),
    [matchedInvoices]
  );

  const awaitingContractsCount = clientContracts.filter(
    (c) => c.status === 'awaiting_signature'
  ).length;

  const today = todayIso(0);
  const upcomingBookings = useMemo(
    () =>
      coreBookings
        .filter((b) => (b.endDate ?? b.date) >= today)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [coreBookings, today]
  );

  const filteredBookings = useMemo(() => {
    if (bookingFilter === 'upcoming') return upcomingBookings;
    if (bookingFilter === 'past')
      return coreBookings.filter((b) => (b.endDate ?? b.date) < today);
    return coreBookings;
  }, [bookingFilter, upcomingBookings, coreBookings, today]);

  const signingContract: ContractRecord | null = useMemo(
    () =>
      signingContractId
        ? contracts.find((c) => c.id === signingContractId) ?? null
        : null,
    [contracts, signingContractId]
  );

  // Load linked Membership Form plans from server (with localStorage fallback for preview mode)
  useEffect(() => {
    let cancelled = false;
    const slug = settings.slug?.trim();
    if (!slug) return;

    const loadLocalFallback = () => {
      try {
        const candidates = [
          `omnigrow_local_forms_${slug}`,
          `omnigrow_local_forms_demo`,
        ];
        for (const key of candidates) {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as { forms?: Array<Record<string, any>> };
          const hit = (parsed.forms ?? []).find(
            (f) => f?.membership && Array.isArray(f.membership.plans) && f.membership.plans.length > 0
          );
          if (hit && !cancelled) {
            setLinkedMembershipForm({
              id: String(hit.id ?? ''),
              title: String(hit.title ?? 'Membership registration'),
              prefix: String(hit.membership.prefix ?? 'MEM'),
              plans: hit.membership.plans.map((p: any) => ({
                id: String(p.id ?? ''),
                name: String(p.name ?? 'Member'),
                fee: Number(p.fee) || 0,
                months: Number(p.months) || 0,
                colour: typeof p.colour === 'string' ? p.colour : undefined,
                checkoutUrl: typeof p.checkoutUrl === 'string' && /^https:\/\//i.test(p.checkoutUrl) ? p.checkoutUrl : undefined,
                promoCode: typeof p.promoCode === 'string' && p.promoCode.trim() ? p.promoCode.trim().toUpperCase() : undefined,
              })),
              fieldCount: Array.isArray(hit.fields) ? hit.fields.length : 0,
              hasRequiredCustomFields: Array.isArray(hit.fields) && hit.fields.some((f: any) => f?.required),
              paymentLink: typeof hit.payment?.link === 'string' ? hit.payment.link : '',
            });
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }
    };

    fetch(`/api/public/membership-form/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (cancelled) return;
        if (payload?.form && Array.isArray(payload.form.plans) && payload.form.plans.length > 0) {
          setLinkedMembershipForm(payload.form);
        } else {
          loadLocalFallback();
        }
      })
      .catch(() => {
        if (!cancelled) loadLocalFallback();
      });

    return () => {
      cancelled = true;
    };
  }, [settings.slug]);

  const membershipCategories: MembershipCategoryOption[] = useMemo(() => {
    const out: MembershipCategoryOption[] = [];
    for (const tier of data.membershipTiers ?? []) {
      if (!tier.active) continue;
      if (tier.billingInterval === 'lifetime') {
        out.push({
          id: `${tier.id}:lifetime`,
          name: `${tier.name} (Lifetime)`,
          fee: Math.max(0, Number(tier.annualFee || tier.monthlyFee) || 0),
          months: 0,
          checkoutUrl: tier.checkoutUrl,
          promoCode: tier.promoCode,
          source: 'service',
          sourceServiceId: tier.linkedServiceId,
        });
      } else {
        if (tier.monthlyFee > 0 || (tier.monthlyFee === 0 && tier.annualFee === 0 && tier.billingInterval === 'monthly')) {
          out.push({
            id: `${tier.id}:monthly`,
            name: `${tier.name} (Monthly)`,
            fee: Math.max(0, Number(tier.monthlyFee) || 0),
            months: 1,
            checkoutUrl: tier.checkoutUrl,
            promoCode: tier.promoCode,
            source: 'service',
            sourceServiceId: tier.linkedServiceId,
          });
        }
        if (tier.annualFee > 0) {
          out.push({
            id: `${tier.id}:annual`,
            name: `${tier.name} (Annual)`,
            fee: Math.max(0, Number(tier.annualFee) || 0),
            months: 12,
            checkoutUrl: tier.checkoutUrl,
            promoCode: tier.promoCode,
            source: 'service',
            sourceServiceId: tier.linkedServiceId,
          });
        }
      }
    }
    if (out.length === 0 && linkedMembershipForm) {
      for (const p of linkedMembershipForm.plans) {
        if (!p.name.trim()) continue;
        out.push({
          id: p.id,
          name: p.name.trim(),
          fee: Math.max(0, Number(p.fee) || 0),
          months: Number.isFinite(p.months) ? Math.max(0, Math.floor(p.months)) : 12,
          colour: p.colour,
          checkoutUrl: p.checkoutUrl,
          promoCode: p.promoCode,
          source: 'form',
          sourceFormId: linkedMembershipForm.id,
        });
      }
    }
    if (out.length === 0) {
      for (const s of data.services) {
        if (resolveFulfillmentKind({ service: s }) !== 'membership') continue;
        if (out.some((o) => o.sourceServiceId === s.id || o.name.trim().toLowerCase() === s.name.trim().toLowerCase())) continue;
        out.push({
          id: s.id,
          name: s.name,
          fee: Math.max(0, Number(s.price) || 0),
          months: s.membershipDurationMonths ?? 12,
          source: 'service',
          sourceServiceId: s.id,
        });
      }
    }
    return out;
  }, [data.membershipTiers, linkedMembershipForm, data.services]);

  const linkedFormUrl = linkedMembershipForm
    ? `${window.location.origin}/#/form/${settings.slug}/${linkedMembershipForm.id}`
    : '';

  // Qualifying booking & membership activation state (strictly membership offerings only)
  const qualifyingBooking = useMemo(
    () =>
      activeClient
        ? findMemberQualifyingBooking(data.bookings, activeClient.id, data.services)
        : undefined,
    [activeClient, data.bookings, data.services]
  );
  const qualifyingPayment = useMemo(
    () => evaluateBookingPayment(qualifyingBooking),
    [qualifyingBooking]
  );
  const activeMembership = activeClient?.membership;
  const civicrmStatus = useMemo(
    () => computeCivicrmStatus(activeMembership, today),
    [activeMembership, today]
  );
  const civicrmMeta = CIVICRM_STATUS_META[civicrmStatus];
  const isMembershipActive =
    activeMembership?.status === 'active' &&
    civicrmStatus !== 'cancelled' &&
    civicrmStatus !== 'pending';
  const hasPendingMembershipPayment =
    !isMembershipActive && Boolean(qualifyingBooking) && !qualifyingPayment.verified;

  // Safe one-time idempotent auto-activation when a member has a verified paid booking
  useEffect(() => {
    if (!activeClient || !qualifyingBooking || !qualifyingPayment.verified) return;
    if (activeClient.membership?.status === 'active' && activeClient.membership?.pointsAwarded > 0) {
      return;
    }
    const guardKey = `${activeClient.id}:${qualifyingBooking.id}:${qualifyingPayment.paid}`;
    if (autoActivatedKeyRef.current === guardKey) return;
    autoActivatedKeyRef.current = guardKey;

    onUpdateData((prev) => {
      const result = activateMembershipForClient(prev, activeClient.id, qualifyingBooking);
      return result.nextData;
    });
  }, [activeClient, qualifyingBooking, qualifyingPayment.verified, qualifyingPayment.paid, onUpdateData]);

  const handleSelectMembershipCategory = (plan: MembershipCategoryOption, isRenewal = false) => {
    if (!activeClient) return;
    onUpdateData((prev) => createMembershipApplication(prev, activeClient.id, plan, isRenewal));
    setShowCategoryPicker(false);
    onNotify(
      plan.fee <= 0
        ? `${plan.name} selected — activating your membership.`
        : isRenewal
        ? `Renewal request created for ${plan.name}. Submit your payment reference to confirm.`
        : `Applied for ${plan.name}. Complete payment verification to unlock your ID & certificate.`
    );
  };

  // If no customer is authenticated yet, render full-page sign-in / registration
  if (!activeClient) {
    return (
      <CustomerPortalAuth
        data={data}
        copy={copy}
        onAuthenticated={handleAuthenticate}
        onRegisterClient={handleRegisterClient}
        onOpenBookingForm={onOpenBookingForm}
        onExitToWorkspace={onExit}
        onNotify={onNotify}
      />
    );
  }

  const initials = activeClient.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const whatsappContactUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hi ${settings.businessName}, this is ${activeClient.fullName} messaging from my ${copy.portalName.toLowerCase()}.`,
    profile.phoneCountryCode
  );

  const handleCopyText = (val: string, label: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const openReschedule = (b: SalonBooking) => {
    setRescheduleId(b.id);
    setReschedStart(b.date);
    setReschedEnd(b.endDate ?? b.date);
    setReschedTime(b.time);
    setCancelId(null);
  };

  const handleSaveReschedule = (booking: SalonBooking) => {
    if (!reschedStart) return;
    const isMulti = Boolean(booking.endDate) || reschedEnd > reschedStart;
    const safeEnd = isMulti && reschedEnd >= reschedStart ? reschedEnd : undefined;
    const newDays = safeEnd ? diffDaysInclusive(reschedStart, safeEnd) : 1;

    let nextPrice = booking.price;
    if (booking.unitPrice && booking.unitPrice > 0) {
      const pax = Math.max(1, booking.partySize ?? 1);
      if (booking.pricingBasis === 'per_day') nextPrice = booking.unitPrice * newDays;
      else if (booking.pricingBasis === 'per_person_per_day')
        nextPrice = booking.unitPrice * pax * newDays;
    }

    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id !== booking.id
          ? b
          : {
              ...b,
              date: reschedStart,
              endDate: safeEnd,
              durationDays: newDays,
              time: reschedTime || b.time,
              price: nextPrice,
              notes: [
                b.notes,
                `Rescheduled by ${activeClient.fullName} on ${todayIso(0)}`,
              ]
                .filter(Boolean)
                .join(' · '),
            }
      ),
      tasks: [
        {
          id: uid('tsk'),
          text: `Rescheduled booking (${activeClient.fullName}): ${booking.serviceName} moved to ${reschedStart}${
            safeEnd ? ` → ${safeEnd}` : ` at ${reschedTime || booking.time}`
          }`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));

    setRescheduleId(null);
    onNotify(`Updated ${booking.serviceName} to ${reschedStart}.`);
  };

  const handleConfirmCancelRequest = (booking: SalonBooking) => {
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id !== booking.id
          ? b
          : {
              ...b,
              notes: [
                b.notes,
                `Cancellation requested (${todayIso(0)})${
                  cancelReason.trim() ? `: ${cancelReason.trim()}` : ''
                }`,
              ]
                .filter(Boolean)
                .join(' · '),
            }
      ),
      tasks: [
        {
          id: uid('tsk'),
          text: `Cancellation request (${activeClient.fullName}): ${booking.serviceName} on ${booking.date}${
            cancelReason.trim() ? ` — Reason: ${cancelReason.trim()}` : ''
          }`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    setCancelId(null);
    setCancelReason('');
    onNotify(`Cancellation request sent for ${booking.serviceName}.`);
  };

  const handleSubmitPaymentProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofRef.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('tsk'),
          text: `Payment proof from ${activeClient.fullName}: Ref ${proofRef.trim()}${
            proofNote.trim() ? ` (${proofNote.trim()})` : ''
          }`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    onNotify(`Payment reference "${proofRef.trim()}" submitted for review.`);
    setProofRef('');
    setProofNote('');
  };

  const handleUploadDoc = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('File exceeds the 10 MB upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const canPreview = file.type.startsWith('image/') && dataUrl.length <= 280_000;
      onUpdateData((prev) => {
        const existingDocs =
          prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
        const newDoc: DigitisedDocRecord = {
          id: uid('doc'),
          referenceCode: `DOC-${100 + existingDocs.length + 1}`,
          title: `${docLabel.trim() || docCategory} — ${activeClient.fullName}`,
          category: docCategory,
          linkedName: activeClient.fullName,
          linkedPhone: activeClient.phone,
          sourceFormat: file.type.startsWith('image/') ? 'Phone photo' : 'PDF upload',
          recommendedTool: docCategory.toLowerCase().includes('waiver')
            ? 'DocuSeal'
            : 'Papermerge',
          status: 'to_scan',
          retentionNote: `Uploaded via ${copy.portalName} (${profile.privacyLaw}).`,
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          previewDataUrl: canPreview ? dataUrl : undefined,
          createdAt: todayIso(0),
        };
        return { ...prev, docs: [newDoc, ...existingDocs] };
      });
      setDocLabel('');
      onNotify(`Uploaded "${file.name}" to your account.`);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqMessage.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('tsk'),
          text: `${reqSubject} (${activeClient.fullName}): ${reqMessage.trim()}`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    setReqMessage('');
    setReqSent(true);
    onNotify(`Message sent to ${settings.businessName}.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profName.trim() || !profPhone.trim()) {
      onNotify('Full name and mobile number are required.');
      return;
    }
    const norm = normalizePhone(profPhone.trim(), profile.phoneCountryCode);
    onUpdateData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.id !== activeClient.id
          ? c
          : {
              ...c,
              fullName: profName.trim(),
              phone: profPhone.trim(),
              normalizedPhone: norm,
              email: profEmail.trim() || undefined,
              address: profAddress.trim() || undefined,
              emergencyContact: profEmergency.trim() || undefined,
              notes: profNotes.trim() || undefined,
            }
      ),
    }));
    onNotify('Profile details saved.');
  };

  const handleCompleteSignature = (
    contract: ContractRecord,
    payload: { signerName: string; signatureDataUrl: string; fileName: string }
  ) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => {
      const currentContracts =
        prev.contracts ??
        createDefaultContracts(
          prev.settings.sector,
          prev.settings.country,
          prev.settings.businessName
        );
      const nextContracts = currentContracts.map((c) =>
        c.id !== contract.id
          ? c
          : {
              ...c,
              status: 'active' as const,
              signedAt: todayIso(0),
              signedByName: payload.signerName,
              signedFileName: payload.fileName,
              signedFileMime: payload.fileName.endsWith('.png')
                ? 'image/png'
                : 'image/svg+xml',
              signedFileDataUrl: payload.signatureDataUrl,
              updatedAt: nowIso,
              auditTrail: [
                {
                  id: uid('aud'),
                  timestamp: nowIso,
                  actor: payload.signerName,
                  action: `E-signed via ${copy.portalName}`,
                  note: `${payload.fileName} (${profile.privacyLaw} consent confirmed)`,
                },
                ...c.auditTrail,
              ],
            }
      );
      return { ...prev, contracts: nextContracts };
    });
    setSigningContractId(null);
    onNotify(`Agreement signed by ${payload.signerName}. Copy saved to Contracts.`);
  };

  const hasRewardsSection =
    Boolean(data.rewards) &&
    (Boolean(matchedLoyalty) || activeCoupons.length > 0 || matchedVouchers.length > 0);

  const handleVerifyPaymentAndActivate = (bookingId: string) => {
    if (!activeClient) return;
    const ref = verifyRef.trim();
    if (!ref) {
      onNotify('Enter your EFT, card, or cash payment reference so staff can verify it.');
      return;
    }
    const booking = data.bookings.find((b) => b.id === bookingId);
    const bSvc = booking ? data.services.find((s) => s.id === booking.serviceId) : undefined;
    const bKind = resolveFulfillmentKind({ booking, service: bSvc });
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('tsk'),
          text: `Verify payment for ${activeClient.fullName} (${booking?.serviceName || FULFILLMENT_META[bKind].label}): ${verifyMethod} · Ref ${ref}`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    setVerifyBookingId(null);
    setVerifyRef('');
    onNotify(
      bKind === 'membership'
        ? `Payment reference "${ref}" submitted for staff verification. Your membership certificate & ID unlock once confirmed.`
        : bKind === 'event'
        ? `Payment reference "${ref}" submitted for staff verification. Your event ticket QR pass unlocks once confirmed.`
        : bKind === 'travel_package'
        ? `Payment reference "${ref}" submitted for staff verification. Your travel voucher & itinerary confirm once verified.`
        : `Payment reference "${ref}" submitted for staff verification.`
    );
  };

  const navItems: {
    id: PortalSection;
    label: string;
    icon: React.ElementType;
    count?: number;
    highlight?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: Home },
    {
      id: 'membership',
      label: 'Membership',
      icon: Award,
      count: hasPendingMembershipPayment ? 1 : undefined,
      highlight: hasPendingMembershipPayment,
    },
    {
      id: 'bookings',
      label: copy.scheduleHeading,
      icon: Calendar,
      count: coreBookings.length + engineReservations.length,
    },
    { id: 'book', label: copy.newBookingButtonLabel, icon: CalendarPlus },
    {
      id: 'invoices',
      label: 'Invoices & pay',
      icon: Receipt,
      count: matchedInvoices.length + coreBookings.length || undefined,
    },
    {
      id: 'docs',
      label: 'Documents',
      icon: FileText,
      count: clientDocs.length || undefined,
    },
    {
      id: 'contracts',
      label: 'Contracts',
      icon: FileSignature,
      count: awaitingContractsCount || clientContracts.length || undefined,
      highlight: awaitingContractsCount > 0,
    },
    ...(hasRewardsSection
      ? [{ id: 'rewards' as PortalSection, label: 'Rewards & promos', icon: Gift }]
      : []),
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      count: supportTasks.length || undefined,
    },
    { id: 'profile', label: 'My profile', icon: User },
  ];

  const activeNavLabel =
    navItems.find((n) => n.id === section)?.label ?? 'Overview';

  const navigateTo = (next: PortalSection) => {
    setSection(next);
    setReqSent(false);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nextUpcoming = upcomingBookings[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E4E7EC]">
      {/* Brand header */}
      <div className="h-16 px-5 border-b border-[#E4E7EC] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="font-display text-base font-semibold tracking-tight text-[#0F172A] truncate">
            {settings.businessName}
          </p>
          <p className="text-[11px] text-[#64748B] truncate">{copy.portalName}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Signed-in customer identity */}
      <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-[#EAF3F1] text-[#0F5C4D] font-display text-xs font-semibold flex items-center justify-center shrink-0">
          {initials || <User className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0F172A] truncate">
            {activeClient.fullName}
          </p>
          <p className="text-[11px] text-[#64748B] font-mono-num truncate">
            {activeClient.phone || activeClient.email || copy.customerLabel}
          </p>
        </div>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#475569] hover:bg-[#F7F8FA] hover:text-[#0F172A]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono-num text-[11px] ${
                    item.highlight
                      ? 'text-[#B45309] font-semibold'
                      : isActive
                      ? 'text-[#0F5C4D]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom utilities */}
      <div className="p-3 border-t border-[#E4E7EC] space-y-1 shrink-0">
        <div className="px-2 pb-1.5 mb-1 border-b border-[#E4E7EC]/70 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
          <a
            href={`#/members/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <Users className="w-3 h-3" />
            Directory
          </a>
          <a
            href={`#/checkout/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <ShoppingBag className="w-3 h-3" />
            Checkout
          </a>
          <a
            href={`#/site/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <Globe className="w-3 h-3" />
            Website
          </a>
        </div>
        <a
          href={whatsappContactUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#F7F8FA] hover:text-[#0F172A] flex items-center justify-between gap-2"
        >
          <span>WhatsApp support</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
        </a>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#F7F8FA] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Switch account / Sign out
        </button>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:bg-[#F7F8FA] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to workspace
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#0F172A]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main viewport column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean single-row top bar */}
        <header className="h-16 bg-white border-b border-[#E4E7EC] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0 truncate">
              <span className="hidden sm:inline truncate">{settings.businessName}</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="text-[#0F172A] font-semibold truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {section !== 'book' && (
              <button
                type="button"
                onClick={() => navigateTo('book')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                {copy.newBookingButtonLabel}
              </button>
            )}
          </div>
        </header>

        {/* Active section content */}
        <main
          className={`flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6 ${
            credentialModalTab || receiptModal ? 'no-print' : ''
          }`}
        >
          {/* 1. OVERVIEW DASHBOARD */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
                  Welcome back, {activeClient.fullName.split(' ')[0]}
                </h1>
                <p className="text-sm text-[#475569]">
                  Here is everything active on your {settings.businessName} account.
                </p>
              </div>

              {/* Membership status summary banner */}
              {isMembershipActive && activeMembership ? (
                <div className="bg-gradient-to-br from-[#0F5C4D] to-[#0B3B31] text-white rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#C7E4DD]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Membership active
                      </span>
                      <span className="text-white/40">·</span>
                      <span className="font-mono-num text-white/90">
                        {activeMembership.memberNumber}
                      </span>
                    </div>
                    <h2 className="font-display text-xl font-semibold truncate">
                      {activeMembership.category}
                    </h2>
                    <p className="text-xs text-[#C7E4DD] font-mono-num">
                      {matchedLoyalty?.pointsBalance ?? activeMembership.pointsAwarded} loyalty pts
                      {' · '}
                      {activeMembership.discountPercent}% off code:{' '}
                      <strong className="text-white">{activeMembership.discountCode}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCredentialModalTab('id_card')}
                      className="px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Membership ID
                    </button>
                    <button
                      type="button"
                      onClick={() => setCredentialModalTab('certificate')}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      Certificate
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('membership')}
                      className="px-3.5 py-2 text-xs font-medium text-[#C7E4DD] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      Member hub
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : hasPendingMembershipPayment ? (
                <div className="bg-white border border-[#FDE68A] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#B45309]" />
                      Pending payment — membership activation on hold
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Complete or verify payment for {qualifyingBooking?.serviceName} to unlock your Membership ID, Certificate, loyalty points, and discount code.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('membership')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    Submit payment ref
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (data.membershipTiers ?? []).some((t) => t.active) ? (
                <div className="bg-white border border-[#C6DDD7] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#0F5C4D]" />
                      {(data.membershipTiers ?? []).filter((t) => t.active).length} membership{' '}
                      {(data.membershipTiers ?? []).filter((t) => t.active).length === 1 ? 'plan' : 'plans'} available
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Join to unlock member discounts, digital ID cards, certificates, and loyalty points.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateTo('membership')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      View plans
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                      className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
                    >
                      Express checkout
                    </a>
                  </div>
                </div>
              ) : null}

              {(data.reservationEngine?.packages ?? []).some((p) => p.active) && (
                <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F172A] inline-flex items-center gap-2">
                      <Package className="w-4 h-4 text-[#0F5C4D]" />
                      Featured packages &amp; events
                    </p>
                    <span className="text-[11px] text-[#64748B]">Open public booking page</span>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(data.reservationEngine?.packages ?? [])
                      .filter((p) => p.active)
                      .slice(0, 3)
                      .map((pkg) => (
                        <a
                          key={pkg.id}
                          href={`#/package/${encodeURIComponent(pkg.slug)}`}
                          className="border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-xl p-3.5 flex flex-col justify-between gap-2 transition-colors"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#0F172A] truncate">{pkg.title}</p>
                            {(pkg.dateLabel || pkg.location) && (
                              <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                                {[pkg.dateLabel, pkg.location].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-[#0F5C4D] inline-flex items-center gap-1">
                            View package
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </a>
                      ))}
                  </div>
                </div>
              )}

              {/* 4-column tabular KPI strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => navigateTo('bookings')}
                  className="p-5 text-left hover:bg-[#F7F8FA]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Upcoming {copy.scheduleHeading.toLowerCase()}</p>
                  <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-1">
                    {upcomingBookings.length}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
                    {coreBookings.length + engineReservations.length} total on file
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('invoices')}
                  className="p-5 text-left hover:bg-[#F7F8FA]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Balance due</p>
                  <p
                    className={`font-mono-num text-2xl font-semibold mt-1 ${
                      bookingBalanceDue + invoiceBalanceDue > 0
                        ? 'text-[#B45309]'
                        : 'text-[#15803D]'
                    }`}
                  >
                    {formatMoney(bookingBalanceDue, settings.country)}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {invoiceBalanceDue > 0
                      ? `+ ${invoiceBalanceDue.toLocaleString()} billed`
                      : bookingBalanceDue > 0
                      ? 'Tap to pay or send ref'
                      : 'All caught up'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('contracts')}
                  className="p-5 text-left hover:bg-[#F7F8FA]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Agreements to sign</p>
                  <p
                    className={`font-mono-num text-2xl font-semibold mt-1 ${
                      awaitingContractsCount > 0 ? 'text-[#B45309]' : 'text-[#0F5C4D]'
                    }`}
                  >
                    {awaitingContractsCount}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
                    {clientContracts.length} total contracts
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('docs')}
                  className="p-5 text-left hover:bg-[#F7F8FA]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Documents on file</p>
                  <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-1">
                    {clientDocs.length}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Upload IDs or vouchers
                  </p>
                </button>
              </div>

              {/* Action alerts when pending signatures or balances exist */}
              {awaitingContractsCount > 0 && (
                <div className="bg-white border border-[#FDE68A] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {awaitingContractsCount} agreement{awaitingContractsCount === 1 ? '' : 's'} waiting for your signature
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Review and e-sign online in under a minute.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('contracts')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Review &amp; sign
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Split: Next upcoming booking + Quick actions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-2xl p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#0F5C4D]">
                      Next upcoming {copy.recordLabel.toLowerCase()}
                    </p>
                    {nextUpcoming ? (
                      <>
                        <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                          {nextUpcoming.serviceName}
                        </h2>
                        <p className="text-xs text-[#475569] font-mono-num">
                          {nextUpcoming.endDate
                            ? `${nextUpcoming.date} → ${nextUpcoming.endDate} (${
                                nextUpcoming.durationDays ?? 1
                              } ${
                                (nextUpcoming.durationDays ?? 1) === 1
                                  ? copy.durationUnitSingular
                                  : copy.durationUnitPlural
                              })`
                            : `${nextUpcoming.date} at ${nextUpcoming.time}`}
                          {' · '}
                          {nextUpcoming.staffName}
                        </p>
                        {((nextUpcoming.partySize ?? 1) > 1 || nextUpcoming.groupName) && (
                          <p className="text-xs text-[#0F5C4D] inline-flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            {nextUpcoming.groupName ? `${nextUpcoming.groupName} · ` : ''}
                            {nextUpcoming.partySize ?? 1} {copy.customerLabelPlural.toLowerCase()}
                          </p>
                        )}
                        <p className="text-xs text-[#64748B] font-mono-num pt-1">
                          Total {formatMoney(nextUpcoming.price, settings.country)} · Stage:{' '}
                          <span className="capitalize text-[#0F172A]">{nextUpcoming.stage}</span>
                        </p>
                      </>
                    ) : (
                      <div className="space-y-1.5 py-2">
                        <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                          No upcoming {copy.scheduleHeading.toLowerCase()} yet
                        </h2>
                        <p className="text-xs text-[#64748B]">
                          Reserve a single slot, multi-{copy.durationUnitSingular} stay, or group booking directly from your portal.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#E4E7EC]">
                    {nextUpcoming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            openReschedule(nextUpcoming);
                            navigateTo('bookings');
                          }}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                        >
                          Manage or reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo('invoices')}
                          className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                        >
                          View payment details
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigateTo('book')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        {copy.newBookingButtonLabel}
                      </button>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-[#0F172A]">Quick actions</h2>
                  <div className="divide-y divide-[#E4E7EC] text-xs">
                    {[
                      {
                        label: copy.newBookingButtonLabel,
                        desc: `Single, multi-${copy.durationUnitSingular}, or group`,
                        action: () => navigateTo('book'),
                      },
                      {
                        label: 'Submit payment reference',
                        desc: 'Share EFT or Mobile Money proof',
                        action: () => navigateTo('invoices'),
                      },
                      {
                        label: 'Upload ID or voucher',
                        desc: 'PDF, JPG, or PNG up to 10 MB',
                        action: () => navigateTo('docs'),
                      },
                      {
                        label: 'Message our team',
                        desc: 'Request changes or special help',
                        action: () => navigateTo('messages'),
                      },
                    ].map((qa) => (
                      <button
                        key={qa.label}
                        type="button"
                        onClick={qa.action}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left hover:text-[#0F5C4D] transition-colors cursor-pointer"
                      >
                        <div>
                          <p className="font-semibold text-[#0F172A]">{qa.label}</p>
                          <p className="text-[#64748B] mt-0.5">{qa.desc}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent requests / activity */}
              {customerTasks.length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#0F172A]">Recent activity</h2>
                    <button
                      type="button"
                      onClick={() => navigateTo('messages')}
                      className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="divide-y divide-[#E4E7EC]">
                    {customerTasks.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="px-6 py-3 flex items-center justify-between gap-4 text-xs"
                      >
                        <p className="text-[#0F172A] truncate">{t.text}</p>
                        <span
                          className={`shrink-0 font-medium ${
                            t.done ? 'text-[#15803D]' : 'text-[#B45309]'
                          }`}
                        >
                          {t.done ? 'Resolved' : 'Pending review'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 1B. SIMPLE CIVICRM-INSPIRED MEMBERSHIP DASHBOARD */}
          {section === 'membership' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                    Member dashboard
                  </h1>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Your membership status, dates, ID card, certificate, and renewal in one simple view.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {linkedFormUrl && (
                    <a
                      href={linkedFormUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
                    >
                      Membership form
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {(isMembershipActive || activeMembership) && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${civicrmMeta.bg} ${civicrmMeta.text} ${civicrmMeta.border}`}
                      title={civicrmMeta.hint}
                    >
                      {isMembershipActive ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {civicrmMeta.label}
                    </span>
                  )}
                </div>
              </div>

              {/* Linked Form Inline Category Picker (Join / Change / Renew) */}
              {showCategoryPicker && (
                <div className="bg-white border border-[#C6DDD7] rounded-2xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                        {isMembershipActive ? 'Change or renew membership' : 'Select membership category'}
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {linkedMembershipForm
                          ? `Synced from "${linkedMembershipForm.title}". Pick a category below or open the full registration form.`
                          : 'Pick a membership category to apply. Once payment is verified, your ID and certificate activate.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCategoryPicker(false)}
                      className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
                      aria-label="Close category picker"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {membershipCategories.length === 0 ? (
                    <div className="rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] p-5 text-center space-y-2">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        No membership categories configured yet
                      </p>
                      <p className="text-[11px] text-[#64748B] max-w-md mx-auto">
                        Create a Membership Form in <strong>Bookings &amp; Forms → Custom forms</strong> (tick &ldquo;This is a membership form&rdquo;) or mark an offering as <strong>Membership</strong> in Setup. Categories will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {membershipCategories.map((plan) => {
                        const isCurrentPlan =
                          activeMembership?.planId === plan.id ||
                          activeMembership?.category.toLowerCase() === plan.name.toLowerCase();
                        return (
                          <div
                            key={plan.id}
                            className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                              isCurrentPlan
                                ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                                : 'border-[#E4E7EC] bg-white hover:border-[#0F5C4D]'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-[#0F172A]">
                                  {plan.name}
                                </span>
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#F2F4F7] text-[#475569]">
                                  {plan.source === 'form' ? 'Form' : 'Service'}
                                </span>
                              </div>
                              <p className="font-mono-num text-lg font-bold text-[#0F5C4D]">
                                {plan.fee > 0 ? formatMoney(plan.fee, settings.country) : 'Free'}
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                Term: {formatMembershipTerm(plan.months)}
                              </p>
                              {plan.promoCode && (
                                <p className="text-[11px] text-[#0F5C4D] font-mono">
                                  Promo code: <strong>{plan.promoCode}</strong>
                                </p>
                              )}
                            </div>
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectMembershipCategory(plan, isMembershipActive && isCurrentPlan)
                                }
                                className="w-full py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                              >
                                {isMembershipActive
                                  ? isCurrentPlan
                                    ? 'Renew this category'
                                    : 'Switch to this category'
                                  : 'Choose & apply'}
                              </button>
                              {plan.checkoutUrl && /^https:\/\//i.test(plan.checkoutUrl) && (
                                <a
                                  href={plan.checkoutUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center justify-center gap-1"
                                >
                                  Pay on store
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {linkedFormUrl && (
                    <div className="pt-3 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span>
                        {linkedMembershipForm?.hasRequiredCustomFields
                          ? 'This membership form has extra questions — you can also complete it directly.'
                          : 'Want to share or complete the full registration form?'}
                      </span>
                      <a
                        href={linkedFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0F5C4D] hover:underline"
                      >
                        Open full registration form
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Active / Grace / Expired CiviCRM Membership Summary Card */}
              {isMembershipActive && activeMembership ? (
                <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
                  <div className="bg-gradient-to-br from-[#0F5C4D] to-[#0B3B31] p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#C7E4DD]">
                        {settings.businessName} · Membership #{activeMembership.memberNumber}
                      </p>
                      <h2 className="font-display text-2xl font-semibold">
                        {activeClient.fullName}
                      </h2>
                      <p className="text-sm text-[#EAF3F1]">
                        {activeMembership.category} · {formatMembershipTerm(activeMembership.durationMonths)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCredentialModalTab('id_card')}
                        className="px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        ID Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setCredentialModalTab('certificate')}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Award className="w-4 h-4" />
                        Certificate
                      </button>
                      {activeMembership.durationMonths !== 0 && (
                        <button
                          type="button"
                          onClick={() => setShowCategoryPicker(true)}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {civicrmStatus === 'grace' || civicrmStatus === 'expired'
                            ? 'Renew now'
                            : 'Renew / Change'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Grace / Expired gentle banner */}
                  {(civicrmStatus === 'grace' || civicrmStatus === 'expired') && (
                    <div
                      className={`px-6 py-3 text-xs flex flex-wrap items-center justify-between gap-2 border-b ${
                        civicrmStatus === 'expired'
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                          : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      <span>{civicrmMeta.hint}</span>
                      <button
                        type="button"
                        onClick={() => setShowCategoryPicker(true)}
                        className="font-semibold underline cursor-pointer"
                      >
                        Renew membership
                      </button>
                    </div>
                  )}

                  {/* Simple CiviCRM Dates + Perks Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] text-xs">
                    <div className="p-4">
                      <p className="text-[#64748B]">Join date</p>
                      <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-1">
                        {activeMembership.joinDate || activeMembership.activatedAt || '—'}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[#64748B]">Start date</p>
                      <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-1">
                        {activeMembership.startDate || activeMembership.activatedAt || '—'}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[#64748B]">End date</p>
                      <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-1">
                        {activeMembership.expiresAt ?? 'Lifetime'}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[#64748B]">Loyalty points</p>
                      <p className="font-mono-num text-sm font-bold text-[#0F5C4D] mt-1">
                        {matchedLoyalty?.pointsBalance ?? activeMembership.pointsAwarded} pts
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[#64748B]">Member discount</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <p className="font-mono-num text-sm font-bold text-[#0F172A]">
                          {activeMembership.discountCode || '—'}
                        </p>
                        {activeMembership.discountCode && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                activeMembership.discountCode,
                                `discount code ${activeMembership.discountCode}`
                              )
                            }
                            className="text-[#0F5C4D] hover:underline cursor-pointer"
                            aria-label="Copy member discount code"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#15803D] font-medium mt-0.5">
                        {activeMembership.discountPercent}% off
                      </p>
                    </div>
                  </div>
                </div>
              ) : qualifyingBooking ? (
                /* Pending Payment / Verification branch */
                <div className="bg-white border border-[#FDE68A] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#B45309] uppercase tracking-wider">
                        Pending payment verification
                      </p>
                      <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                        {qualifyingBooking.serviceName}
                      </h2>
                      <p className="text-xs text-[#64748B] font-mono-num">
                        Amount due: {formatMoney(qualifyingPayment.balanceDue, settings.country)} of{' '}
                        {formatMoney(qualifyingBooking.price, settings.country)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCategoryPicker(true)}
                        className="px-3 py-2 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                      >
                        Change category
                      </button>
                      {(() => {
                        const matchedPlan = membershipCategories.find(
                          (c) =>
                            c.id === activeMembership?.planId ||
                            c.name.toLowerCase() === qualifyingBooking.serviceName.replace(/^Renewal\s+[—-]\s*/, '').trim().toLowerCase()
                        );
                        const payHref = matchedPlan?.checkoutUrl || linkedMembershipForm?.paymentLink || '';
                        if (!payHref || !/^https:\/\//i.test(payHref)) return null;
                        return (
                          <a
                            href={payHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1"
                          >
                            Pay now
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#E4E7EC] text-xs items-end">
                    <div>
                      <label className="block font-medium text-[#475569] mb-1">
                        Payment method
                      </label>
                      <select
                        value={verifyMethod}
                        onChange={(e) => setVerifyMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg bg-white"
                      >
                        {profile.paymentMethods.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#475569] mb-1">
                        Payment reference
                      </label>
                      <input
                        type="text"
                        required
                        value={verifyRef}
                        onChange={(e) => setVerifyRef(e.target.value)}
                        placeholder="e.g. EFT-9021 / receipt #"
                        className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentAndActivate(qualifyingBooking.id)}
                      className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Submit reference
                    </button>
                  </div>
                </div>
              ) : !showCategoryPicker ? (
                /* Clean single-CTA empty state (no duplicate buttons) */
                <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-3">
                  <p className="font-display text-lg font-semibold text-[#0F172A]">
                    Ready to activate your membership?
                  </p>
                  <p className="text-xs text-[#64748B] max-w-md mx-auto">
                    {membershipCategories.length > 0
                      ? 'Choose a membership category to get started. Once payment is verified, your Membership ID, Certificate, and perks unlock automatically.'
                      : 'Add categories in your Membership Form to let members sign up and track status here.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCategoryPicker(true)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      Select membership category
                    </button>
                    {linkedFormUrl && (
                      <a
                        href={linkedFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5"
                      >
                        Open registration form
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Simple 3-step Membership Progress */}
              <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
                  {[
                    {
                      step: '1. Applied',
                      detail: qualifyingBooking
                        ? qualifyingBooking.serviceName
                        : isMembershipActive
                        ? activeMembership?.category ?? 'Category selected'
                        : 'Select a category or submit form',
                      done: Boolean(qualifyingBooking) || isMembershipActive,
                    },
                    {
                      step: '2. Payment verified',
                      detail: isMembershipActive || qualifyingPayment.verified
                        ? `Confirmed (${formatMoney(
                            qualifyingPayment.paid || activeMembership?.paidAmount || 0,
                            settings.country
                          )})`
                        : qualifyingBooking
                        ? `Balance due ${formatMoney(qualifyingPayment.balanceDue, settings.country)}`
                        : 'Waiting for payment',
                      done: isMembershipActive || qualifyingPayment.verified,
                      pending: Boolean(qualifyingBooking) && !qualifyingPayment.verified && !isMembershipActive,
                    },
                    {
                      step: '3. Active member',
                      detail: isMembershipActive
                        ? `ID ${activeMembership?.memberNumber} · Certificate & perks ready`
                        : 'Unlocks ID, Certificate & perks',
                      done: isMembershipActive,
                    },
                  ].map((item) => (
                    <div key={item.step} className="p-4 flex items-start gap-3 text-xs">
                      {item.done ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                      ) : item.pending ? (
                        <Clock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-[#CBD5E1] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A]">{item.step}</p>
                        <p className="text-[#64748B] mt-0.5 truncate">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {isMembershipActive && activeMembership && (
                  <div className="px-5 py-3 border-t border-[#E4E7EC] bg-[#F7F8FA] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#64748B]">
                      Certificate: <span className="font-mono text-[#0F172A]">{activeMembership.certificateNumber}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWelcomeEmail((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {showWelcomeEmail ? 'Hide welcome email' : 'Preview welcome email'}
                    </button>
                  </div>
                )}
              </div>

              {/* Welcome Email Preview */}
              {isMembershipActive && activeMembership && showWelcomeEmail && (
                <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#0F5C4D]" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          Welcome email preview
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          Prepared in portal — connect an email provider to send automatically.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `Subject: ${activeMembership.welcomeEmailSubject}\n\n${activeMembership.welcomeEmailBody}`,
                          'welcome email'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy text
                    </button>
                  </div>
                  <div className="p-6 space-y-3 text-xs">
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-[#475569] pb-3 border-b border-[#E4E7EC]">
                      <span>
                        <strong className="text-[#0F172A]">To:</strong>{' '}
                        {activeMembership.welcomeEmailTo || activeClient.email || activeClient.phone}
                      </span>
                      <span>
                        <strong className="text-[#0F172A]">Subject:</strong>{' '}
                        {activeMembership.welcomeEmailSubject}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[#334155] leading-relaxed">
                      {activeMembership.welcomeEmailBody}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. BOOKINGS & STAYS */}
          {section === 'bookings' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                    Your {copy.scheduleHeading.toLowerCase()}
                  </h1>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    View details, download receipts, reschedule dates, or send cancellation requests.
                  </p>
                </div>
                <div className="flex p-1 bg-[#E4E7EC]/60 rounded-lg text-xs">
                  {(['all', 'upcoming', 'past'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setBookingFilter(f)}
                      className={`px-3 py-1.5 font-medium rounded-md capitalize cursor-pointer whitespace-nowrap ${
                        bookingFilter === f
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBookings.length === 0 && engineReservations.length === 0 ? (
                <div className="bg-white border border-[#E4E7EC] rounded-2xl p-10 text-center space-y-3">
                  <p className="text-sm text-[#475569]">
                    No {bookingFilter === 'all' ? '' : `${bookingFilter} `}
                    {copy.scheduleHeading.toLowerCase()} found.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo('book')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                  >
                    {copy.newBookingButtonLabel}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredBookings.map((b) => {
                    const paid = (b.payments ?? []).reduce((s, p) => s + p.amount, 0);
                    const bal = Math.max(0, b.price - paid);
                    const isRescheduling = rescheduleId === b.id;
                    const isCancelling = cancelId === b.id;
                    const cancelPending = b.notes?.toLowerCase().includes('cancellation requested');

                    return (
                      <div
                        key={b.id}
                        className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden"
                      >
                        <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-1.5 min-w-0">
                            <p className="text-base font-semibold text-[#0F172A]">
                              {b.serviceName}
                            </p>
                            <p className="text-xs text-[#475569] font-mono-num">
                              {b.endDate
                                ? `${b.date} → ${b.endDate} (${b.durationDays ?? 1} ${
                                    (b.durationDays ?? 1) === 1
                                      ? copy.durationUnitSingular
                                      : copy.durationUnitPlural
                                  })`
                                : `${b.date} at ${b.time}`}
                              {' · '}
                              {b.staffName}
                            </p>
                            <p className="text-xs text-[#64748B] capitalize">
                              Stage: <span className="text-[#0F172A] font-medium">{b.stage}</span>
                              {((b.partySize ?? 1) > 1 || b.groupName) && (
                                <>
                                  {' · '}
                                  <span className="text-[#0F5C4D]">
                                    {b.groupName ? `${b.groupName} (${b.partySize ?? 1} pax)` : `${b.partySize} pax`}
                                  </span>
                                </>
                              )}
                              {cancelPending && (
                                <span className="text-[#B91C1B] font-medium">
                                  {' · '}Cancellation requested
                                </span>
                              )}
                            </p>
                            {b.guestNames && b.guestNames.length > 0 && (
                              <p className="text-[11px] text-[#64748B]">
                                Guests: {b.guestNames.join(', ')}
                              </p>
                            )}
                            {b.notes && (
                              <p className="text-[11px] text-[#64748B]">{b.notes}</p>
                            )}
                          </div>

                          <div className="sm:text-right font-mono-num shrink-0 space-y-0.5">
                            <p className="text-base font-semibold text-[#0F172A]">
                              {formatMoney(b.price, settings.country)}
                            </p>
                            <p
                              className={`text-xs font-medium ${
                                bal <= 0 ? 'text-[#15803D]' : 'text-[#B45309]'
                              }`}
                            >
                              {bal <= 0
                                ? 'Paid in full'
                                : `Balance due ${formatMoney(bal, settings.country)}`}
                            </p>
                            {paid > 0 && (
                              <p className="text-[11px] text-[#64748B]">
                                Paid {formatMoney(paid, settings.country)}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions footer */}
                        <div className="px-5 py-3 bg-[#F7F8FA]/60 border-t border-[#E4E7EC] flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptModal({
                                title: `${copy.recordLabel} Summary`,
                                reference: b.id.toUpperCase(),
                                date: b.date,
                                lines: [
                                  { label: copy.customerLabel, value: activeClient.fullName },
                                  { label: copy.offeringLabel, value: b.serviceName },
                                  { label: copy.resourceLabel, value: b.staffName },
                                  {
                                    label: 'Schedule',
                                    value: b.endDate
                                      ? `${b.date} → ${b.endDate} (${b.durationDays ?? 1} ${copy.durationUnitPlural})`
                                      : `${b.date} at ${b.time}`,
                                  },
                                  { label: 'Party size', value: `${b.partySize ?? 1}` },
                                  {
                                    label: 'Amount paid',
                                    value: formatMoney(paid, settings.country),
                                  },
                                ],
                                total: formatMoney(b.price, settings.country),
                                balanceLabel:
                                  bal <= 0
                                    ? 'Paid in full'
                                    : `Balance due: ${formatMoney(bal, settings.country)}`,
                                status: b.stage,
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            Receipt
                          </button>
                          {(() => {
                            const bSvc = data.services.find((s) => s.id === b.serviceId);
                            const bKind = resolveFulfillmentKind({ booking: b, service: bSvc });
                            const bMembers = normalizeGroupMembers(b);
                            return (
                              <>
                                {bKind === 'membership' && bal <= 0 && isMembershipActive && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setCredentialModalTab('id_card')}
                                      className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <CreditCard className="w-3 h-3" />
                                      Membership ID
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setCredentialModalTab('certificate')}
                                      className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Award className="w-3 h-3" />
                                      Certificate
                                    </button>
                                  </>
                                )}
                                {bKind === 'event' && (
                                  <button
                                    type="button"
                                    onClick={() => setEventTicketBookingId(b.id)}
                                    className="px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Ticket className="w-3 h-3" />
                                    {bMembers.length > 1
                                      ? `Event Tickets (${bMembers.length})`
                                      : 'Event Ticket & QR'}
                                  </button>
                                )}
                                {(bKind === 'travel_package' || Boolean(b.itinerary)) && (
                                  <button
                                    type="button"
                                    onClick={() => setItineraryBookingId(b.id)}
                                    className="px-3 py-1.5 text-xs font-medium text-[#92400E] bg-[#FFFBEB] hover:bg-[#FEF3C7] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Compass className="w-3 h-3" />
                                    Voucher &amp; Itinerary
                                  </button>
                                )}
                              </>
                            );
                          })()}
                          {bal > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyBookingId(verifyBookingId === b.id ? null : b.id);
                                setRescheduleId(null);
                                setCancelId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              {verifyBookingId === b.id ? 'Close payment' : 'Verify / Retry payment'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              isRescheduling ? setRescheduleId(null) : openReschedule(b)
                            }
                            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                          >
                            {isRescheduling ? 'Close reschedule' : 'Reschedule'}
                          </button>
                          {!cancelPending && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelId(isCancelling ? null : b.id);
                                setRescheduleId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-[#B91C1B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                            >
                              Request cancel
                            </button>
                          )}
                        </div>

                        {/* Inline verify payment drawer for pending bookings */}
                        {verifyBookingId === b.id && bal > 0 && (
                          <div className="px-5 py-4 border-t border-[#FDE68A] bg-[#FFFBEB] space-y-3 text-xs">
                            <p className="font-semibold text-[#92400E]">
                              Submit your payment reference for {formatMoney(bal, settings.country)} — staff verifies before activation
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                              <select
                                value={verifyMethod}
                                onChange={(e) => setVerifyMethod(e.target.value as PaymentMethod)}
                                className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                              >
                                {profile.paymentMethods.map((m) => (
                                  <option key={m} value={m}>
                                    {m}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                required
                                value={verifyRef}
                                onChange={(e) => setVerifyRef(e.target.value)}
                                placeholder="Reference (required)"
                                className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => handleVerifyPaymentAndActivate(b.id)}
                                className="px-4 py-2 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                              >
                                Submit for verification
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Inline reschedule drawer */}
                        {isRescheduling && (
                          <div className="px-5 py-4 border-t border-[#E4E7EC] bg-[#F7F8FA] space-y-3 text-xs">
                            <p className="font-semibold text-[#0F172A]">
                              Pick new dates for {b.serviceName}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-[#475569] mb-1">
                                  {copy.startDateLabel}
                                </label>
                                <input
                                  type="date"
                                  value={reschedStart}
                                  min={today}
                                  onChange={(e) => {
                                    setReschedStart(e.target.value);
                                    if (reschedEnd < e.target.value) setReschedEnd(e.target.value);
                                  }}
                                  className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block text-[#475569] mb-1">
                                  {copy.endDateLabel} (optional)
                                </label>
                                <input
                                  type="date"
                                  value={reschedEnd}
                                  min={reschedStart}
                                  onChange={(e) => setReschedEnd(e.target.value)}
                                  className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block text-[#475569] mb-1">Time</label>
                                <input
                                  type="time"
                                  value={reschedTime}
                                  onChange={(e) => setReschedTime(e.target.value)}
                                  className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveReschedule(b)}
                                className="px-4 py-2 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                              >
                                Save new dates
                              </button>
                              <button
                                type="button"
                                onClick={() => setRescheduleId(null)}
                                className="px-3 py-2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Inline cancel request confirmation */}
                        {isCancelling && (
                          <div className="px-5 py-4 border-t border-[#FECACA] bg-[#FEF2F2]/60 space-y-3 text-xs">
                            <p className="font-semibold text-[#991B1B]">
                              Send a cancellation request for {b.serviceName} ({b.date})?
                            </p>
                            <input
                              type="text"
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              placeholder="Optional reason (e.g. change of travel plans)"
                              className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleConfirmCancelRequest(b)}
                                className="px-4 py-2 font-semibold text-white bg-[#B91C1B] hover:bg-[#991B1B] rounded-lg cursor-pointer"
                              >
                                Confirm request
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelId(null);
                                  setCancelReason('');
                                }}
                                className="px-3 py-2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                              >
                                Keep booking
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {bookingFilter !== 'past' &&
                    engineReservations.map((r) => (
                      <div
                        key={r.id}
                        className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <p className="text-base font-semibold text-[#0F172A]">
                            <span className="font-mono-num text-xs text-[#64748B] mr-2">
                              {r.reference}
                            </span>
                            {r.offeringName}
                          </p>
                          <p className="text-xs text-[#475569] font-mono-num">
                            {r.endDate
                              ? `${r.date} → ${r.endDate} (${r.durationDays ?? 1} ${
                                  (r.durationDays ?? 1) === 1
                                    ? copy.durationUnitSingular
                                    : copy.durationUnitPlural
                                })`
                              : `${r.date} · ${r.startTime}–${r.endTime}`}
                            {' · '}
                            {r.resourceName} · {r.partySize} pax
                            {r.groupName ? ` (${r.groupName})` : ''}
                          </p>
                        </div>
                        <div className="text-right font-mono-num text-xs">
                          <p className="text-base font-semibold text-[#0F172A]">
                            {formatGlobalMoney(r.totalAmount, r.currency)}
                          </p>
                          <p className="text-[#64748B] capitalize">
                            {r.status.replace('_', ' ')}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* 3. INLINE BOOK NOW FLOW */}
          {section === 'book' && (
            <CustomerPortalBookFlow
              data={data}
              client={activeClient}
              copy={copy}
              onUpdateData={onUpdateData}
              onNotify={onNotify}
              onViewBookings={() => navigateTo('bookings')}
            />
          )}

          {/* 4. INVOICES & PAY */}
          {section === 'invoices' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  Invoices &amp; payments
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Review statements, print receipts, copy direct payment details, and submit payment proofs.
                </p>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">Statements &amp; balances</h2>
                  <span className="font-mono-num text-xs text-[#64748B]">
                    Total due: {formatMoney(bookingBalanceDue, settings.country)}
                  </span>
                </div>
                {matchedInvoices.length === 0 && coreBookings.length === 0 ? (
                  <p className="p-6 text-xs text-[#64748B]">No invoices issued for your profile yet.</p>
                ) : (
                  <div className="divide-y divide-[#E4E7EC]">
                    {matchedInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#0F172A]">
                            <span className="font-mono-num text-xs text-[#64748B] mr-2">
                              {inv.invoiceNumber}
                            </span>
                            {inv.lines[0]?.description || 'Invoice'}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono-num mt-0.5">
                            Issued {inv.issueDate} · Due {inv.dueDate}
                          </p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right font-mono-num text-xs">
                            <p
                              className={
                                inv.balanceDue > 0
                                  ? 'font-semibold text-[#B45309]'
                                  : 'font-semibold text-[#15803D]'
                              }
                            >
                              {inv.balanceDue > 0
                                ? `Due ${formatGlobalMoney(inv.balanceDue, inv.currency)}`
                                : 'Paid in full'}
                            </p>
                            <p className="text-[#64748B]">
                              Total {formatGlobalMoney(inv.total, inv.currency)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptModal({
                                title: 'Invoice Statement',
                                reference: inv.invoiceNumber,
                                date: inv.issueDate,
                                lines: inv.lines.map((l) => ({
                                  label: `${l.description} (×${l.qty})`,
                                  value: formatGlobalMoney(l.qty * l.unitPrice, inv.currency),
                                })),
                                total: formatGlobalMoney(inv.total, inv.currency),
                                balanceLabel:
                                  inv.balanceDue > 0
                                    ? `Balance due: ${formatGlobalMoney(inv.balanceDue, inv.currency)}`
                                    : 'Paid in full',
                                status: inv.status,
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            Print
                          </button>
                        </div>
                      </div>
                    ))}
                    {coreBookings.map((b) => {
                      const paid = (b.payments ?? []).reduce((s, p) => s + p.amount, 0);
                      const bal = Math.max(0, b.price - paid);
                      return (
                        <div
                          key={`bk-${b.id}`}
                          className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                        >
                          <div>
                            <p className="font-medium text-[#0F172A]">{b.serviceName}</p>
                            <p className="text-xs text-[#64748B] font-mono-num">
                              {b.endDate ? `${b.date} → ${b.endDate}` : b.date}
                              {b.depositRequired > 0
                                ? ` · Deposit ${formatMoney(b.depositRequired, settings.country)}`
                                : ''}
                            </p>
                          </div>
                          <div className="text-right font-mono-num text-xs">
                            <p
                              className={
                                bal > 0
                                  ? 'font-semibold text-[#B45309]'
                                  : 'font-semibold text-[#15803D]'
                              }
                            >
                              {bal > 0
                                ? `Due ${formatMoney(bal, settings.country)}`
                                : 'Paid in full'}
                            </p>
                            <p className="text-[#64748B]">
                              Total {formatMoney(b.price, settings.country)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3 text-xs">
                  <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#0F5C4D]" />
                    Direct payment details
                  </p>
                  <div className="divide-y divide-[#E4E7EC] text-[#475569]">
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <span>Bank</span>
                      <strong className="text-[#0F172A]">
                        {settings.payments.bankName || 'Ask reception'}
                      </strong>
                    </div>
                    {settings.payments.accountNumber && (
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span>Account number</span>
                        <span className="inline-flex items-center gap-2 font-mono-num">
                          <strong className="text-[#0F172A]">
                            {settings.payments.accountNumber}
                          </strong>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(settings.payments.accountNumber, 'account number')
                            }
                            className="text-[#0F5C4D] hover:underline cursor-pointer"
                            aria-label="Copy account number"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                    )}
                    {settings.payments.mobileMoneyNumber && (
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span>{settings.payments.mobileMoneyProvider || 'Mobile Money'}</span>
                        <span className="inline-flex items-center gap-2 font-mono-num">
                          <strong className="text-[#0F172A]">
                            {settings.payments.mobileMoneyNumber}
                          </strong>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                settings.payments.mobileMoneyNumber,
                                'mobile money number'
                              )
                            }
                            className="text-[#0F5C4D] hover:underline cursor-pointer"
                            aria-label="Copy mobile money number"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                    )}
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <span>Reference to use</span>
                      <span className="inline-flex items-center gap-2">
                        <strong className="text-[#0F172A]">{activeClient.fullName}</strong>
                        <button
                          type="button"
                          onClick={() => handleCopyText(activeClient.fullName, 'reference')}
                          className="text-[#0F5C4D] hover:underline cursor-pointer"
                          aria-label="Copy payment reference"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleSubmitPaymentProof}
                  className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3 text-xs"
                >
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Submit payment reference
                  </p>
                  <p className="text-[#64748B]">
                    Already paid via EFT or Mobile Money? Share your reference so accounts can reconcile it fast.
                  </p>
                  <input
                    type="text"
                    required
                    value={proofRef}
                    onChange={(e) => setProofRef(e.target.value)}
                    placeholder="EFT / MoMo transaction reference *"
                    className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                  <input
                    type="text"
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    placeholder="Amount paid & date (optional)"
                    className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                  >
                    Notify accounts team
                  </button>
                </form>
              </div>

              {paymentProofTasks.length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC]">
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      Submitted payment references
                    </h2>
                  </div>
                  <div className="divide-y divide-[#E4E7EC]">
                    {paymentProofTasks.map((t) => (
                      <div
                        key={t.id}
                        className="px-6 py-3 flex items-center justify-between gap-4 text-xs"
                      >
                        <span className="text-[#0F172A]">{t.text}</span>
                        <span
                          className={`shrink-0 font-medium ${
                            t.done ? 'text-[#15803D]' : 'text-[#B45309]'
                          }`}
                        >
                          {t.done ? 'Verified' : 'Awaiting review'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. DOCUMENTS */}
          {section === 'docs' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  Documents
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Upload IDs, booking vouchers, or supporting files securely under {profile.privacyLaw}.
                </p>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs">
                <p className="text-sm font-semibold text-[#0F172A]">Upload a document</p>
                <div className="grid sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">Category</label>
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value)}
                      className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg bg-white"
                    >
                      {copy.docCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">
                      Label (optional)
                    </label>
                    <input
                      type="text"
                      value={docLabel}
                      onChange={(e) => setDocLabel(e.target.value)}
                      placeholder="e.g. Passport copy"
                      className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <label className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Choose file
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadDoc(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E4E7EC]">
                  <h2 className="text-sm font-semibold text-[#0F172A]">Your files on record</h2>
                </div>
                {clientDocs.length === 0 ? (
                  <p className="p-6 text-xs text-[#64748B]">No documents uploaded yet.</p>
                ) : (
                  <div className="divide-y divide-[#E4E7EC]">
                    {clientDocs.map((d) => (
                      <div
                        key={d.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {d.previewDataUrl ? (
                            <img
                              src={d.previewDataUrl}
                              alt={d.title}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-lg object-cover border border-[#E4E7EC] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-[#F2F4F7] text-[#64748B] flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] truncate">
                              <span className="font-mono-num text-[#64748B] mr-2">
                                {d.referenceCode}
                              </span>
                              {d.title}
                            </p>
                            <p className="text-[#64748B] mt-0.5">
                              {d.category} · {d.createdAt}
                              {d.fileName ? ` · ${d.fileName}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="capitalize text-[#0F5C4D] font-medium">
                            {d.status.replace('_', ' ')}
                          </span>
                          {d.previewDataUrl && (
                            <a
                              href={d.previewDataUrl}
                              download={d.fileName || `${d.referenceCode}.png`}
                              className="p-1.5 text-[#475569] hover:text-[#0F5C4D]"
                              title="Download file"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. CONTRACTS */}
          {section === 'contracts' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  Contracts &amp; agreements
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Review terms and complete electronic signing protected by {profile.privacyLaw}.
                </p>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">Assigned agreements</h2>
                  <span className="text-xs font-mono-num text-[#64748B]">
                    {awaitingContractsCount} awaiting signature
                  </span>
                </div>
                {clientContracts.length === 0 ? (
                  <p className="p-6 text-xs text-[#64748B]">
                    No agreements assigned to {activeClient.fullName} right now.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4E7EC]">
                    {clientContracts.map((c) => {
                      const isSigned = Boolean(c.signedAt) || c.status === 'active';
                      return (
                        <div
                          key={c.id}
                          className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-[#0F172A]">
                              <span className="font-mono-num text-xs text-[#64748B] mr-2">
                                {c.referenceCode}
                              </span>
                              {c.title}
                            </p>
                            <p className="text-xs text-[#64748B] font-mono-num">
                              {c.startDate} to {c.endDate} ·{' '}
                              {formatMoney(c.value, settings.country)} (
                              {c.billingCycle.replace('_', ' ')})
                            </p>
                            {isSigned && c.signedByName && (
                              <p className="text-xs text-[#0F5C4D] inline-flex items-center gap-1 pt-0.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Signed by {c.signedByName} on {c.signedAt}
                              </p>
                            )}
                          </div>
                          {isSigned ? (
                            <span className="text-xs font-semibold text-[#0F5C4D]">Signed</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSigningContractId(c.id)}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Review &amp; sign
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. REWARDS & PROMOS */}
          {section === 'rewards' && hasRewardsSection && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  Rewards &amp; offers
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Check your loyalty points, store credit, vouchers, and active promo codes.
                </p>
              </div>

              {matchedLoyalty && (
                <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
                  <div className="p-5">
                    <p className="text-xs text-[#64748B]">Loyalty tier</p>
                    <p className="font-display text-xl font-semibold text-[#0F172A] mt-1">
                      {matchedLoyalty.tier}
                    </p>
                    <p className="text-[11px] text-[#64748B] font-mono-num mt-0.5">
                      {matchedLoyalty.lifetimePoints} lifetime pts
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#64748B]">Points balance</p>
                    <p className="font-mono-num text-xl font-semibold text-[#0F5C4D] mt-1">
                      {matchedLoyalty.pointsBalance} pts
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#64748B]">E-wallet credit</p>
                    <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
                      {formatMoney(matchedLoyalty.ewalletBalance, settings.country)}
                    </p>
                  </div>
                </div>
              )}

              {activeCoupons.length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC]">
                    <h2 className="text-sm font-semibold text-[#0F172A]">Available promo codes</h2>
                  </div>
                  <div className="divide-y divide-[#E4E7EC]">
                    {activeCoupons.map((c) => (
                      <div
                        key={c.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#0F172A]">{c.label}</p>
                          <p className="text-[#64748B] mt-0.5 font-mono-num">
                            {c.discountType === 'percent'
                              ? `${c.value}% off`
                              : `${formatMoney(c.value, settings.country)} off`}
                            {c.minSpend > 0
                              ? ` · Min spend ${formatMoney(c.minSpend, settings.country)}`
                              : ''}
                            {c.expiresAt ? ` · Expires ${c.expiresAt}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-semibold text-[#0F5C4D]">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(c.code, `promo code ${c.code}`)}
                            className="px-3 py-1.5 font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Copy
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {matchedVouchers.length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC]">
                    <h2 className="text-sm font-semibold text-[#0F172A]">Your gift vouchers</h2>
                  </div>
                  <div className="divide-y divide-[#E4E7EC]">
                    {matchedVouchers.map((v) => (
                      <div
                        key={v.id}
                        className="px-6 py-4 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-mono-num font-semibold text-[#0F172A]">{v.code}</p>
                          <p className="text-[#64748B]">Expires {v.expiresAt}</p>
                        </div>
                        <p className="font-mono-num font-semibold text-[#0F5C4D]">
                          Balance {formatMoney(v.balance, settings.country)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 8. MESSAGES & REQUESTS */}
          {section === 'messages' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  Messages &amp; requests
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Send a question or change request to {settings.businessName} and track its status here.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSubmitRequest}
                  className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs"
                >
                  <h2 className="text-sm font-semibold text-[#0F172A]">New message</h2>
                  {reqSent && (
                    <div className="p-3 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Message received. You can track its status alongside your requests.
                    </div>
                  )}
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">Topic</label>
                    <select
                      value={reqSubject}
                      onChange={(e) => setReqSubject(e.target.value)}
                      className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg bg-white"
                    >
                      <option value="Booking change / date update">
                        Booking change / date update
                      </option>
                      <option value="Group size update">Group size / attendee update</option>
                      <option value="Invoice / receipt query">Invoice / receipt query</option>
                      <option value="Special request">Special request</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">Message</label>
                    <textarea
                      required
                      rows={4}
                      value={reqMessage}
                      onChange={(e) => setReqMessage(e.target.value)}
                      placeholder="Share your dates, guest count, or question…"
                      className="w-full p-3 border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      Send message
                    </button>
                    <a
                      href={whatsappContactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2.5 font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5"
                    >
                      WhatsApp chat
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </form>

                <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E4E7EC]">
                    <h2 className="text-sm font-semibold text-[#0F172A]">Your submitted requests</h2>
                  </div>
                  {supportTasks.length === 0 ? (
                    <p className="p-6 text-xs text-[#64748B]">
                      No requests submitted yet. Messages you send will appear here with live status.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E4E7EC]">
                      {supportTasks.map((t) => (
                        <div
                          key={t.id}
                          className="px-6 py-4 flex items-start justify-between gap-4 text-xs"
                        >
                          <p className="text-[#0F172A] leading-relaxed">{t.text}</p>
                          <span
                            className={`shrink-0 font-medium ${
                              t.done ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {t.done ? 'Resolved' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 9. MY PROFILE */}
          {section === 'profile' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  My profile
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Keep your contact details accurate for booking confirmations and receipts.
                </p>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">Full name *</label>
                    <input
                      type="text"
                      required
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      Mobile / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={profPhone}
                      onChange={(e) => setProfPhone(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">Email address</label>
                    <input
                      type="email"
                      value={profEmail}
                      onChange={(e) => setProfEmail(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      Emergency contact
                    </label>
                    <input
                      type="text"
                      value={profEmergency}
                      onChange={(e) => setProfEmergency(e.target.value)}
                      placeholder="Name & phone"
                      className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    Address / City
                  </label>
                  <input
                    type="text"
                    value={profAddress}
                    onChange={(e) => setProfAddress(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    Preferences &amp; notes
                  </label>
                  <textarea
                    rows={3}
                    value={profNotes}
                    onChange={(e) => setProfNotes(e.target.value)}
                    placeholder="Dietary needs, allergies, preferred arrival time, or accessibility notes"
                    className="w-full p-3 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E7EC]">
                  <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Protected under {profile.privacyLaw}
                  </p>
                  <button
                    type="submit"
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save changes
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Printable receipt view */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#0F5C4D]">{settings.businessName}</p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  {receiptModal.title}
                </h2>
                <p className="text-xs font-mono-num text-[#64748B]">
                  Ref {receiptModal.reference} · {receiptModal.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer no-print"
                aria-label="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC] text-xs">
              {receiptModal.lines.map((line) => (
                <div key={line.label} className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#64748B]">{line.label}</dt>
                  <dd className="text-[#0F172A] font-medium text-right font-mono-num">
                    {line.value}
                  </dd>
                </div>
              ))}
              <div className="py-3 flex justify-between gap-4 text-sm font-semibold text-[#0F172A]">
                <dt>Total</dt>
                <dd className="font-mono-num">{receiptModal.total}</dd>
              </div>
            </dl>

            <p className="text-xs font-medium text-[#475569]">{receiptModal.balanceLabel}</p>

            <div className="flex items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contract e-sign drawer */}
      {signingContract && (
        <ContractSignDrawer
          contract={signingContract}
          defaultSignerName={activeClient.fullName || signingContract.counterpartyName}
          privacyLaw={profile.privacyLaw}
          businessName={settings.businessName}
          onClose={() => setSigningContractId(null)}
          onSubmitSignature={(payload) => handleCompleteSignature(signingContract, payload)}
        />
      )}

      {/* Printable & downloadable Digital Membership ID and Certificate modal */}
      {credentialModalTab && activeMembership && (
        <MemberCredentialsModal
          businessName={settings.businessName}
          client={activeClient}
          membership={activeMembership}
          loyaltyPoints={matchedLoyalty?.pointsBalance ?? activeMembership.pointsAwarded}
          initialTab={credentialModalTab}
          onClose={() => setCredentialModalTab(null)}
          onNotify={onNotify}
        />
      )}

      {/* Printable Event Ticket & QR Pass modal */}
      {eventTicketBookingId && (() => {
        const b = data.bookings.find((x) => x.id === eventTicketBookingId);
        if (!b) return null;
        return (
          <EventTicketModal
            data={data}
            booking={b}
            client={activeClient}
            onClose={() => setEventTicketBookingId(null)}
          />
        );
      })()}

      {/* Printable RateHawk-style Travel Voucher & Itinerary modal */}
      {itineraryBookingId && (() => {
        const b = data.bookings.find((x) => x.id === itineraryBookingId);
        if (!b) return null;
        return (
          <TravelItineraryModal
            data={data}
            booking={b}
            client={activeClient}
            onClose={() => setItineraryBookingId(null)}
          />
        );
      })()}
    </div>
  );
};
