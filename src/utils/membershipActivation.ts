import { formatMoney } from '../data/countryConfig';
import { todayIso, uid } from '../store/storage';
import { resolveFulfillmentKind } from './bookingFulfillment';
import type {
  CivicrmMembershipStatus,
  CouponRecord,
  LoyaltyAccount,
  MemberProfile,
  OmniGrowData,
  PaymentMethod,
  PaymentRecord,
  RewardsState,
  SalonBooking,
  SalonClient,
  SalonService,
} from '../types/omnigrow';

export const DEFAULT_MEMBER_DISCOUNT_PERCENT = 10;
export const WELCOME_BONUS_POINTS = 100;
export const DEFAULT_GRACE_DAYS = 30;
export const NEW_MEMBER_WINDOW_DAYS = 30;

export interface MembershipCategoryOption {
  id: string;
  name: string;
  fee: number;
  months: number; // 0 = lifetime
  colour?: string;
  checkoutUrl?: string;
  promoCode?: string;
  source: 'form' | 'service';
  sourceFormId?: string;
  sourceServiceId?: string;
}

export const CIVICRM_STATUS_META: Record<
  CivicrmMembershipStatus,
  { label: string; bg: string; text: string; border: string; hint: string }
> = {
  pending: {
    label: 'Pending',
    bg: 'bg-[#FEF3C7]',
    text: 'text-[#B45309]',
    border: 'border-[#FDE68A]',
    hint: 'Awaiting payment verification before activation.',
  },
  new: {
    label: 'New',
    bg: 'bg-[#EAF3F1]',
    text: 'text-[#0F5C4D]',
    border: 'border-[#C6DDD7]',
    hint: 'Recently joined and active in good standing.',
  },
  current: {
    label: 'Current',
    bg: 'bg-[#EAF3F1]',
    text: 'text-[#0F5C4D]',
    border: 'border-[#C6DDD7]',
    hint: 'Active membership in good standing.',
  },
  grace: {
    label: 'Grace',
    bg: 'bg-[#FEF3C7]',
    text: 'text-[#92400E]',
    border: 'border-[#FCD34D]',
    hint: 'Term ended — renew soon to keep member benefits.',
  },
  expired: {
    label: 'Expired',
    bg: 'bg-[#FEF2F2]',
    text: 'text-[#B91C1C]',
    border: 'border-[#FECACA]',
    hint: 'Membership has expired. Renew to reactivate.',
  },
  cancelled: {
    label: 'Cancelled',
    bg: 'bg-[#F1F5F9]',
    text: 'text-[#475569]',
    border: 'border-[#CBD5E1]',
    hint: 'Membership was cancelled.',
  },
};

export function formatMembershipTerm(months?: number): string {
  if (months === 0) return 'Lifetime';
  const m = months && months > 0 ? months : 12;
  if (m === 12) return '1 year';
  if (m % 12 === 0) return `${m / 12} years`;
  if (m === 1) return '1 month';
  return `${m} months`;
}

/** Matches CiviCRM & server activateMember(): 0 months = Lifetime (undefined endDate). */
export function computePeriodEndDate(startDate: string, months?: number): string | undefined {
  if (months === 0) return undefined;
  const duration = months && months > 0 ? months : 12;
  const base = startDate ? new Date(`${startDate.slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return undefined;
  base.setUTCMonth(base.getUTCMonth() + duration);
  base.setUTCDate(base.getUTCDate() - 1);
  return base.toISOString().slice(0, 10);
}

function addDaysIso(dateStr: string, days: number): string {
  const base = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return todayIso(days);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** Computes live CiviCRM membership status dynamically from dates & payment state. */
export function computeCivicrmStatus(
  membership: MemberProfile | undefined,
  today = todayIso(0)
): CivicrmMembershipStatus {
  if (!membership) return 'pending';
  if (membership.civicrmStatus === 'cancelled') return 'cancelled';
  if (membership.status !== 'active') return 'pending';

  const endDate = membership.expiresAt;
  if (endDate) {
    if (today > endDate) {
      const graceEnd = addDaysIso(endDate, membership.graceDays ?? DEFAULT_GRACE_DAYS);
      return today <= graceEnd ? 'grace' : 'expired';
    }
  }

  const start = membership.startDate || membership.activatedAt;
  if (start) {
    const newUntil = addDaysIso(start, NEW_MEMBER_WINDOW_DAYS);
    if (today <= newUntil && !membership.renewals) return 'new';
  }
  return 'current';
}

export interface BookingPaymentSummary {
  paid: number;
  balanceDue: number;
  paidInFull: boolean;
  verified: boolean;
}

/** Deterministic uppercase alphanumeric hash suffix for reproducible member & cert IDs. */
function shortHash(input: string, length = 6): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return unsigned.toString(36).toUpperCase().padStart(length, '0').slice(0, length);
}

function orgPrefix(slug: string, businessName?: string): string {
  const source = (businessName || slug || 'MEM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return (source.slice(0, 4) || 'MEM').padEnd(3, 'X');
}

export function generateMemberNumber(
  slug: string,
  clientId: string,
  year: number,
  businessName?: string
): string {
  const prefix = orgPrefix(slug, businessName);
  return `${prefix}-${year}-${shortHash(`${slug}:${clientId}:member`, 6)}`;
}

export function generateCertificateNumber(
  slug: string,
  clientId: string,
  year: number,
  businessName?: string
): string {
  const prefix = orgPrefix(slug, businessName);
  return `CERT-${prefix}-${year}-${shortHash(`${slug}:${clientId}:cert`, 6)}`;
}

export function generateMemberDiscountCode(
  slug: string,
  clientId: string,
  businessName?: string
): string {
  const prefix = orgPrefix(slug, businessName);
  return `${prefix}MEM${shortHash(`${slug}:${clientId}:coupon`, 4)}`;
}

export function evaluateBookingPayment(booking: SalonBooking | undefined): BookingPaymentSummary {
  if (!booking) {
    return { paid: 0, balanceDue: 0, paidInFull: false, verified: false };
  }
  const paid = (booking.payments ?? []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const price = Math.max(0, Number(booking.price) || 0);
  const balanceDue = Math.max(0, price - paid);
  const paidInFull = price > 0 ? balanceDue <= 0 : booking.depositStatus === 'paid';
  const verified = paidInFull || booking.depositStatus === 'paid';
  return { paid, balanceDue, paidInFull, verified };
}

export function findMemberQualifyingBooking(
  bookings: SalonBooking[],
  clientId: string,
  services: SalonService[] = []
): SalonBooking | undefined {
  const clientBookings = bookings
    .filter((b) => {
      if (b.clientId !== clientId) return false;
      const svc = services.find((s) => s.id === b.serviceId);
      return resolveFulfillmentKind({ booking: b, service: svc }) === 'membership';
    })
    .sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date));
  const paid = clientBookings.find((b) => evaluateBookingPayment(b).paidInFull);
  return paid ?? clientBookings[0];
}

export function addOneYearIso(dateStr: string): string {
  const base = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return todayIso(365);
  base.setUTCFullYear(base.getUTCFullYear() + 1);
  return base.toISOString().slice(0, 10);
}

export function computeWelcomePoints(
  amountPaid: number,
  rewards?: RewardsState
): number {
  const rate = rewards?.pointsPerHundred && rewards.pointsPerHundred > 0
    ? rewards.pointsPerHundred
    : 5;
  const spendPoints = Math.max(0, Math.round((Math.max(0, amountPaid) / 100) * rate));
  return WELCOME_BONUS_POINTS + spendPoints;
}

export function buildWelcomeEmail(
  client: SalonClient,
  membership: MemberProfile,
  data: OmniGrowData
): { to: string; subject: string; body: string } {
  const business = data.settings.businessName;
  const to = client.email || client.phone || 'member-portal';
  const subject = `Welcome to ${business} — Membership ${membership.memberNumber} Activated`;
  const paidFormatted = formatMoney(membership.paidAmount, data.settings.country);
  const body = [
    `Hello ${client.fullName},`,
    '',
    `Welcome to ${business}! Your payment (${paidFormatted}) has been verified and your membership is now active.`,
    '',
    `Membership Details:`,
    `• Membership Number: ${membership.memberNumber}`,
    `• Category: ${membership.category}`,
    `• Certificate Number: ${membership.certificateNumber}`,
    `• Valid Through: ${membership.expiresAt ?? addOneYearIso(todayIso(0))}`,
    `• Loyalty Points Awarded: +${membership.pointsAwarded} pts`,
    `• Member Discount Code: ${membership.discountCode} (${membership.discountPercent}% off eligible bookings)`,
    '',
    `Open your Member Dashboard at any time to download or print your Digital Membership ID and official Membership Certificate.`,
    '',
    `Warm regards,`,
    `${business} Team`,
  ].join('\n');
  return { to, subject, body };
}

export function buildMembershipQrPayload(
  businessName: string,
  client: SalonClient,
  membership: MemberProfile
): string {
  return [
    `ORG:${businessName}`,
    `MEMBER:${membership.memberNumber}`,
    `NAME:${client.fullName}`,
    `CAT:${membership.category}`,
    `STATUS:${membership.status.toUpperCase()}`,
    `CERT:${membership.certificateNumber}`,
    `EXP:${membership.expiresAt ?? ''}`,
  ].join('|');
}

function createEmptyRewardsState(): RewardsState {
  return {
    pointsPerHundred: 5,
    currencyPerPoint: 0.5,
    promotions: [],
    coupons: [],
    vouchers: [],
    accounts: [],
    ledger: [],
    agentCatalogEnabled: false,
  };
}

export interface ActivationResult {
  nextData: OmniGrowData;
  membership: MemberProfile | null;
  activatedNow: boolean;
  pointsJustAwarded: number;
}

/**
 * Idempotently activates membership for a client when payment is verified.
 * Executes all 7 flowchart steps atomically:
 * 1. Activate membership
 * 2. Generate unique membership number
 * 3. Prepare digital membership ID metadata
 * 4. Generate certificate number
 * 5. Award loyalty points (once — never double-awarded)
 * 6. Create/attach member discount coupon
 * 7. Queue/record welcome email draft
 */
export function activateMembershipForClient(
  data: OmniGrowData,
  clientId: string,
  preferredBooking?: SalonBooking
): ActivationResult {
  const client = data.clients.find((c) => c.id === clientId);
  if (!client) {
    return { nextData: data, membership: null, activatedNow: false, pointsJustAwarded: 0 };
  }

  const booking =
    preferredBooking ?? findMemberQualifyingBooking(data.bookings, clientId);
  const paySummary = evaluateBookingPayment(booking);
  const existing = client.membership;

  // If payment isn't verified yet, keep or set pending state without awarding benefits.
  if (!paySummary.verified && existing?.status !== 'active') {
    const year = new Date().getFullYear();
    const pending: MemberProfile = {
      status: 'pending_payment',
      memberNumber:
        existing?.memberNumber ||
        generateMemberNumber(data.settings.slug, client.id, year, data.settings.businessName),
      certificateNumber:
        existing?.certificateNumber ||
        generateCertificateNumber(data.settings.slug, client.id, year, data.settings.businessName),
      category: booking?.serviceName || existing?.category || 'Standard Membership',
      sourceBookingId: booking?.id ?? existing?.sourceBookingId,
      paidAmount: paySummary.paid,
      pointsAwarded: 0,
      discountPercent: existing?.discountPercent || DEFAULT_MEMBER_DISCOUNT_PERCENT,
      discountCode:
        existing?.discountCode ||
        generateMemberDiscountCode(data.settings.slug, client.id, data.settings.businessName),
    };
    const nextData: OmniGrowData = {
      ...data,
      clients: data.clients.map((c) =>
        c.id === clientId ? { ...c, membership: pending } : c
      ),
    };
    return { nextData, membership: pending, activatedNow: false, pointsJustAwarded: 0 };
  }

  const nowDate = todayIso(0);
  const nowIso = new Date().toISOString();
  const year = new Date().getFullYear();
  const wasActive = existing?.status === 'active';
  const rewardsBase = data.rewards ?? createEmptyRewardsState();

  const memberNumber =
    existing?.memberNumber ||
    generateMemberNumber(data.settings.slug, client.id, year, data.settings.businessName);
  const certificateNumber =
    existing?.certificateNumber ||
    generateCertificateNumber(data.settings.slug, client.id, year, data.settings.businessName);
  const discountCode =
    existing?.discountCode ||
    generateMemberDiscountCode(data.settings.slug, client.id, data.settings.businessName);
  const discountPercent = existing?.discountPercent || DEFAULT_MEMBER_DISCOUNT_PERCENT;
  const rawCategory = booking?.serviceName || existing?.category || 'Active Member';
  const category = rawCategory.replace(/^Renewal\s+[—-]\s*/, '').trim() || rawCategory;
  const paidAmount = Math.max(
    existing?.paidAmount ?? 0,
    paySummary.paid || booking?.price || 0
  );
  const durationMonths =
    existing?.durationMonths !== undefined
      ? existing.durationMonths
      : 12;
  const joinDate = existing?.joinDate || existing?.activatedAt || nowDate;
  const startDate = existing?.startDate || existing?.activatedAt || nowDate;
  const expiresAt =
    existing?.expiresAt !== undefined
      ? existing.expiresAt
      : computePeriodEndDate(startDate, durationMonths);
  const activatedAt = existing?.activatedAt || nowDate;
  const graceDays = existing?.graceDays ?? DEFAULT_GRACE_DAYS;

  // Step 5: Idempotent loyalty points award (only once per membership activation)
  const shouldAwardPoints = !existing?.pointsAwarded || existing.pointsAwarded <= 0;
  const pointsToAward = shouldAwardPoints
    ? computeWelcomePoints(paidAmount, rewardsBase)
    : existing.pointsAwarded;
  const pointsJustAwarded = shouldAwardPoints ? pointsToAward : 0;

  let nextAccounts = [...rewardsBase.accounts];
  let nextLedger = [...rewardsBase.ledger];

  if (shouldAwardPoints && pointsToAward > 0) {
    const nameL = client.fullName.toLowerCase();
    const phoneTail = (client.phone ?? '').replace(/\D/g, '').slice(-8);
    const matchIdx = nextAccounts.findIndex((a) => {
      if (a.customerId === client.id) return true;
      if (a.customerName.toLowerCase() === nameL) return true;
      const aTail = (a.customerPhone ?? '').replace(/\D/g, '').slice(-8);
      return phoneTail.length >= 7 && aTail === phoneTail;
    });

    if (matchIdx >= 0) {
      const acct = nextAccounts[matchIdx];
      const nextLifetime = acct.lifetimePoints + pointsToAward;
      const nextTier: LoyaltyAccount['tier'] =
        nextLifetime >= 500 ? 'Gold' : nextLifetime >= 200 ? 'Silver' : acct.tier;
      nextAccounts[matchIdx] = {
        ...acct,
        customerId: acct.customerId || client.id,
        pointsBalance: acct.pointsBalance + pointsToAward,
        lifetimePoints: nextLifetime,
        tier: nextTier,
        updatedAt: nowIso,
      };
    } else {
      const tier: LoyaltyAccount['tier'] =
        pointsToAward >= 500 ? 'Gold' : pointsToAward >= 200 ? 'Silver' : 'Bronze';
      nextAccounts = [
        {
          id: uid('loy'),
          customerId: client.id,
          customerName: client.fullName,
          customerPhone: client.phone,
          pointsBalance: pointsToAward,
          lifetimePoints: pointsToAward,
          ewalletBalance: 0,
          tier,
          updatedAt: nowIso,
        },
        ...nextAccounts,
      ];
    }

    nextLedger = [
      {
        id: uid('rwd'),
        type: 'points_earn',
        customerName: client.fullName,
        label: `Membership activation welcome bonus (${memberNumber})`,
        amount: pointsToAward,
        unit: 'points',
        reference: memberNumber,
        createdAt: nowIso,
      },
      ...nextLedger,
    ];
  }

  // Step 6: Idempotent member discount coupon
  let nextCoupons = [...rewardsBase.coupons];
  const hasCoupon = nextCoupons.some(
    (c) => c.code.toUpperCase() === discountCode.toUpperCase()
  );
  if (!hasCoupon) {
    const memberCoupon: CouponRecord = {
      id: uid('cpn'),
      code: discountCode,
      label: `Member Discount (${client.fullName})`,
      discountType: 'percent',
      value: discountPercent,
      minSpend: 0,
      maxUses: 12,
      usedCount: 0,
      expiresAt: expiresAt ?? addOneYearIso(nowDate),
      active: true,
      applicableTo: `${category} & future bookings`,
    };
    nextCoupons = [memberCoupon, ...nextCoupons];
  }

  const membershipBase: MemberProfile = {
    status: 'active',
    civicrmStatus: computeCivicrmStatus(
      {
        status: 'active',
        memberNumber,
        certificateNumber,
        category,
        paidAmount,
        joinDate,
        startDate,
        activatedAt,
        expiresAt,
        durationMonths,
        graceDays,
        renewals: existing?.renewals ?? 0,
        pointsAwarded: pointsToAward,
        discountPercent,
        discountCode,
      },
      nowDate
    ),
    memberNumber,
    certificateNumber,
    category,
    tierId: existing?.tierId,
    planId: existing?.planId,
    durationMonths,
    graceDays,
    joinDate,
    startDate,
    renewals: existing?.renewals ?? 0,
    sourceFormId: existing?.sourceFormId,
    sourceSubmissionId: existing?.sourceSubmissionId,
    sourceBookingId: booking?.id ?? existing?.sourceBookingId,
    linkedInvoiceId: existing?.linkedInvoiceId,
    linkedInvoiceNumber: existing?.linkedInvoiceNumber,
    paidAmount,
    activatedAt,
    expiresAt,
    pointsAwarded: pointsToAward,
    discountPercent,
    discountCode,
    welcomeEmailTo: existing?.welcomeEmailTo,
    welcomeEmailQueuedAt: existing?.welcomeEmailQueuedAt,
    welcomeEmailSubject: existing?.welcomeEmailSubject,
    welcomeEmailBody: existing?.welcomeEmailBody,
  };

  // Step 7: Build & record welcome email draft (only if missing)
  const emailDraft =
    membershipBase.welcomeEmailQueuedAt && membershipBase.welcomeEmailBody
      ? {
          to: membershipBase.welcomeEmailTo || client.email || client.phone,
          subject: membershipBase.welcomeEmailSubject || '',
          body: membershipBase.welcomeEmailBody,
        }
      : buildWelcomeEmail(client, membershipBase, data);

  const membership: MemberProfile = {
    ...membershipBase,
    welcomeEmailTo: emailDraft.to,
    welcomeEmailQueuedAt: membershipBase.welcomeEmailQueuedAt || nowIso,
    welcomeEmailSubject: emailDraft.subject,
    welcomeEmailBody: emailDraft.body,
  };

  // Check if anything actually changed to prevent redundant writes
  const unchanged =
    wasActive &&
    !shouldAwardPoints &&
    hasCoupon &&
    existing?.welcomeEmailQueuedAt === membership.welcomeEmailQueuedAt &&
    existing?.memberNumber === membership.memberNumber &&
    existing?.certificateNumber === membership.certificateNumber;

  if (unchanged) {
    return { nextData: data, membership: existing, activatedNow: false, pointsJustAwarded: 0 };
  }

  const nextData: OmniGrowData = {
    ...data,
    clients: data.clients.map((c) =>
      c.id === clientId ? { ...c, membership } : c
    ),
    rewards: {
      ...rewardsBase,
      accounts: nextAccounts,
      coupons: nextCoupons,
      ledger: nextLedger,
    },
  };

  return {
    nextData,
    membership,
    activatedNow: !wasActive,
    pointsJustAwarded,
  };
}

/**
 * Records a verified payment against a booking and immediately executes the
 * full membership activation pipeline.
 */
export function verifyBookingPaymentAndActivate(
  data: OmniGrowData,
  clientId: string,
  bookingId: string,
  method: PaymentMethod,
  reference: string
): ActivationResult {
  const booking = data.bookings.find((b) => b.id === bookingId && b.clientId === clientId);
  if (!booking) {
    return activateMembershipForClient(data, clientId);
  }
  const { balanceDue } = evaluateBookingPayment(booking);
  let updatedBooking = booking;

  if (balanceDue > 0) {
    const newPayment: PaymentRecord = {
      id: uid('pay'),
      date: todayIso(0),
      amount: balanceDue,
      method,
      reference: reference.trim() || `VER-${shortHash(`${bookingId}:${Date.now()}`, 6)}`,
      recordedAt: new Date().toISOString(),
    };
    updatedBooking = {
      ...booking,
      depositStatus: 'paid',
      payments: [...(booking.payments ?? []), newPayment],
    };
  } else {
    updatedBooking = { ...booking, depositStatus: 'paid' };
  }

  const client = data.clients.find((c) => c.id === clientId);
  const existing = client?.membership;
  const isRenewalBooking =
    Boolean(existing?.status === 'active') &&
    booking.serviceName.startsWith('Renewal —') &&
    balanceDue > 0;
  const nextClients = isRenewalBooking && existing
    ? data.clients.map((c) => {
        if (c.id !== clientId) return c;
        const today = todayIso(0);
        const renewStart =
          existing.expiresAt && existing.expiresAt >= today
            ? addDaysIso(existing.expiresAt, 1)
            : today;
        const nextEnd = computePeriodEndDate(renewStart, existing.durationMonths);
        return {
          ...c,
          membership: {
            ...existing,
            startDate: renewStart,
            expiresAt: nextEnd,
            renewals: (existing.renewals ?? 0) + 1,
            civicrmStatus: 'current' as CivicrmMembershipStatus,
          },
        };
      })
    : data.clients;

  const dataWithPayment: OmniGrowData = {
    ...data,
    clients: nextClients,
    bookings: data.bookings.map((b) => (b.id === bookingId ? updatedBooking : b)),
  };

  return activateMembershipForClient(dataWithPayment, clientId, updatedBooking);
}

/**
 * Simple CiviCRM-aligned membership application / renewal creator used directly
 * inside the Member Dashboard when selecting a category from the linked Membership Form.
 */
export function createMembershipApplication(
  data: OmniGrowData,
  clientId: string,
  plan: MembershipCategoryOption,
  isRenewal = false
): OmniGrowData {
  const client = data.clients.find((c) => c.id === clientId);
  if (!client) return data;

  const today = todayIso(0);
  const year = new Date().getFullYear();
  const existing = client.membership;
  const bookingId = uid('bk');
  const label = isRenewal ? `Renewal — ${plan.name}` : plan.name;

  const booking: SalonBooking = {
    id: bookingId,
    clientId,
    serviceId: plan.sourceServiceId ?? '',
    serviceName: label,
    fulfillmentKind: 'membership',
    staffId: '',
    staffName: '',
    date: today,
    time: '',
    price: Math.max(0, Number(plan.fee) || 0),
    depositRequired: 0,
    depositStatus: plan.fee <= 0 ? 'paid' : 'requested',
    stage: 'booked',
    payments: [],
    notes: `${isRenewal ? 'Membership renewal' : 'Membership application'} (${formatMembershipTerm(plan.months)})`,
    createdAt: today,
    source: 'form',
  };

  const nextMembership: MemberProfile = isRenewal && existing
    ? {
        ...existing,
        category: plan.name,
        planId: plan.id,
        durationMonths: plan.months,
        graceDays: existing.graceDays ?? DEFAULT_GRACE_DAYS,
        sourceFormId: plan.sourceFormId ?? existing.sourceFormId,
        sourceBookingId: bookingId,
      }
    : {
        status: 'pending_payment',
        civicrmStatus: 'pending',
        memberNumber:
          existing?.memberNumber ||
          generateMemberNumber(data.settings.slug, client.id, year, data.settings.businessName),
        certificateNumber:
          existing?.certificateNumber ||
          generateCertificateNumber(data.settings.slug, client.id, year, data.settings.businessName),
        category: plan.name,
        planId: plan.id,
        durationMonths: plan.months,
        graceDays: DEFAULT_GRACE_DAYS,
        joinDate: existing?.joinDate || today,
        startDate: today,
        renewals: existing?.renewals ?? 0,
        sourceFormId: plan.sourceFormId,
        sourceBookingId: bookingId,
        paidAmount: 0,
        pointsAwarded: 0,
        discountPercent: existing?.discountPercent || DEFAULT_MEMBER_DISCOUNT_PERCENT,
        discountCode:
          existing?.discountCode ||
          generateMemberDiscountCode(data.settings.slug, client.id, data.settings.businessName),
      };

  return {
    ...data,
    bookings: [booking, ...data.bookings],
    clients: data.clients.map((c) =>
      c.id === clientId ? { ...c, membership: nextMembership } : c
    ),
    tasks: [
      {
        id: uid('tsk'),
        text: `${isRenewal ? 'Membership renewal' : 'New membership application'} from ${client.fullName}: ${plan.name} (${formatMoney(plan.fee, data.settings.country)}, ${formatMembershipTerm(plan.months)})`,
        done: false,
      },
      ...(data.tasks ?? []),
    ],
  };
}

