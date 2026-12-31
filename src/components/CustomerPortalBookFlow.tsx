import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  ExternalLink,
  Plus,
  Receipt,
  ShoppingCart,
  Tag,
  Ticket,
  Trash2,
  Users,
  Minus,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import { dateRangesOverlap, diffDaysInclusive, getBookingModeLabels, type SectorCopy } from '../data/sectorCopy';
import { todayIso, uid } from '../store/storage';
import { addDaysIso, computeAvailabilityStrip } from '../utils/availability';
import {
  BOARD_BASIS_LABELS,
  FULFILLMENT_META,
  buildEventTicketInfo,
  buildTravelItinerary,
  createEmptyGroupMember,
  generateEventTicketCode,
  resolveFulfillmentKind,
} from '../utils/bookingFulfillment';
import { formatDurationLabel } from '../utils/portalAccess';
import {
  formatPackageMoney,
} from '../data/packageTemplates';
import { formatMembershipTerm } from '../utils/membershipActivation';
import type {
  BookingGroupMember,
  CouponRecord,
  MembershipBillingInterval,
  OmniGrowData,
  SalonBooking,
  SalonClient,
  TravelBoardBasis,
} from '../types/omnigrow';

type CartCatalogTab = 'booking' | 'memberships' | 'events' | 'packages' | 'catalog';

interface UnifiedCartItem {
  id: string;
  kind: 'booking' | 'membership' | 'event' | 'package' | 'catalog';
  kindLabel: string;
  title: string;
  subtitle: string;
  unitPrice: number;
  qty: number;
  depositRequired: number;
  // Optional payloads for fulfillment
  bookingPayload?: SalonBooking;
  membershipMeta?: {
    tierId: string;
    tierName: string;
    interval: MembershipBillingInterval;
    months: number;
    linkedServiceId?: string;
    discountPercent: number;
  };
  eventServiceId?: string;
  packageMeta?: {
    packageId: string;
    packageSlug: string;
    packageTitle: string;
    promoCode?: string;
  };
}

interface CustomerPortalBookFlowProps {
  data: OmniGrowData;
  client: SalonClient;
  copy: SectorCopy;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onViewBookings: () => void;
}

const PORTAL_TIME_SLOTS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
];

export const CustomerPortalBookFlow: React.FC<CustomerPortalBookFlowProps> = ({
  data,
  client,
  copy,
  onUpdateData,
  onNotify,
  onViewBookings,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const services = data.services ?? [];
  const staffList = data.staff ?? [];

  const [bookingMode, setBookingMode] = useState<'single' | 'multi_day' | 'group'>(
    copy.isMultiDayDefault ? 'multi_day' : 'single'
  );
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [staffId, setStaffId] = useState(staffList[0]?.id ?? '');
  const [startDate, setStartDate] = useState(todayIso(1));
  const [endDate, setEndDate] = useState(todayIso(copy.isMultiDayDefault ? 3 : 2));
  const [time, setTime] = useState('10:00');
  const [partySize, setPartySize] = useState(copy.isMultiDayDefault ? 2 : 1);
  const [groupName, setGroupName] = useState('');
  const [guestNamesText, setGuestNamesText] = useState('');
  const [groupInputMode, setGroupInputMode] = useState<'structured' | 'quick'>('structured');
  const [groupMembers, setGroupMembers] = useState<BookingGroupMember[]>([]);
  const [boardBasis, setBoardBasis] = useState<TravelBoardBasis>('breakfast');
  const [travelPrefs, setTravelPrefs] = useState('');
  const [pricingBasis, setPricingBasis] = useState<
    'per_booking' | 'per_day' | 'per_person' | 'per_person_per_day'
  >(copy.isMultiDayDefault ? 'per_day' : 'per_booking');
  const [notes, setNotes] = useState('');

  // Coupon / promo code
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRecord | null>(null);
  const [appliedPackagePromo, setAppliedPackagePromo] = useState<{ code: string; percent: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState('');

  // Unified Cart state
  const [catalogTab, setCatalogTab] = useState<CartCatalogTab>('booking');
  const [cartItems, setCartItems] = useState<UnifiedCartItem[]>([]);
  const [membershipBillingChoice, setMembershipBillingChoice] = useState<Record<string, MembershipBillingInterval>>({});
  const [eventQtyChoice, setEventQtyChoice] = useState<Record<string, number>>({});
  const [confirmedOrders, setConfirmedOrders] = useState<{
    items: UnifiedCartItem[];
    discount: number;
    total: number;
    promoLabel?: string;
  } | null>(null);

  // Confirmation (single direct booking compatibility)
  const [confirmedBooking, setConfirmedBooking] = useState<SalonBooking | null>(null);

  const activeTiers = useMemo(
    () => (data.membershipTiers ?? []).filter((t) => t.active),
    [data.membershipTiers]
  );
  const eventServices = useMemo(
    () => services.filter((s) => resolveFulfillmentKind({ service: s }) === 'event'),
    [services]
  );
  const availablePackages = useMemo(() => {
    return (data.reservationEngine?.packages ?? []).filter((p) => p.active);
  }, [data.reservationEngine?.packages]);
  const catalogItems = useMemo(
    () => data.billingEngine?.config.catalog ?? [],
    [data.billingEngine?.config.catalog]
  );

  const selectedService = services.find((s) => s.id === serviceId) ?? services[0];
  const selectedStaff = staffList.find((s) => s.id === staffId) ?? staffList[0];
  const selectedFulfillment = resolveFulfillmentKind({ service: selectedService });
  const selectedFulfillmentMeta = FULFILLMENT_META[selectedFulfillment];

  const isMultiDay = bookingMode === 'multi_day' || (bookingMode === 'group' && endDate > startDate);
  const durationDays = useMemo(() => {
    if (!isMultiDay) return 1;
    const safeEnd = endDate >= startDate ? endDate : startDate;
    return diffDaysInclusive(startDate, safeEnd);
  }, [isMultiDay, startDate, endDate]);

  const effectivePartySize = Math.max(1, bookingMode === 'single' ? 1 : partySize);
  const unitPrice = selectedService?.price ?? 0;

  const subtotal = useMemo(() => {
    switch (pricingBasis) {
      case 'per_day':
        return unitPrice * durationDays;
      case 'per_person':
        return unitPrice * effectivePartySize;
      case 'per_person_per_day':
        return unitPrice * effectivePartySize * durationDays;
      default:
        return unitPrice;
    }
  }, [unitPrice, pricingBasis, durationDays, effectivePartySize]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (subtotal < appliedCoupon.minSpend) return 0;
    if (appliedCoupon.discountType === 'percent') {
      return Math.round((subtotal * appliedCoupon.value) / 100);
    }
    return Math.min(subtotal, appliedCoupon.value);
  }, [appliedCoupon, subtotal]);

  const totalPrice = Math.max(0, subtotal - discountAmount);
  const depositPercent = settings.requireDeposit ? settings.defaultDepositPercent || 30 : 0;
  const depositRequired =
    selectedService?.depositAmount && selectedService.depositAmount > 0
      ? Math.min(
          totalPrice,
          Math.round(selectedService.depositAmount * (isMultiDay ? durationDays : 1))
        )
      : depositPercent > 0
      ? Math.round((totalPrice * depositPercent) / 100)
      : 0;

  // Detect conflicting bookings for selected resource/staff
  const conflicts = useMemo(() => {
    if (!selectedStaff) return [];
    const reqEnd = isMultiDay && endDate >= startDate ? endDate : startDate;
    return data.bookings.filter((b) => {
      if (b.staffId !== selectedStaff.id) return false;
      if (b.stage === 'rebook') return false;
      const overlapsDate = dateRangesOverlap(startDate, reqEnd, b.date, b.endDate);
      if (!overlapsDate) return false;
      if (!isMultiDay && !b.endDate) return b.time === time;
      return true;
    });
  }, [data.bookings, selectedStaff, startDate, endDate, isMultiDay, time]);

  const availabilityStrip = useMemo(
    () =>
      computeAvailabilityStrip(
        data,
        todayIso(0),
        14,
        selectedStaff?.id,
        selectedStaff?.name
      ),
    [data, selectedStaff?.id, selectedStaff?.name]
  );

  const openDaysCount = availabilityStrip.filter((d) => !d.isBooked).length;

  const cartSubtotal = useMemo(
    () =>
      cartItems.length > 0
        ? cartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0)
        : subtotal,
    [cartItems, subtotal]
  );

  const cartDiscount = useMemo(() => {
    if (appliedCoupon && cartSubtotal >= appliedCoupon.minSpend) {
      return appliedCoupon.discountType === 'percent'
        ? Math.round((cartSubtotal * appliedCoupon.value) / 100)
        : Math.min(cartSubtotal, appliedCoupon.value);
    }
    if (appliedPackagePromo) {
      return Math.round((cartSubtotal * appliedPackagePromo.percent) / 100);
    }
    return 0;
  }, [appliedCoupon, appliedPackagePromo, cartSubtotal]);

  const cartTotal = Math.max(0, cartSubtotal - cartDiscount);
  const cartDepositTotal = useMemo(() => {
    if (cartItems.length === 0) return depositRequired;
    return cartItems.reduce((sum, item) => sum + item.depositRequired * item.qty, 0);
  }, [cartItems, depositRequired]);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = (data.rewards?.coupons ?? []).find(
      (c) => c.active && c.code.toUpperCase() === code && c.usedCount < c.maxUses
    );
    if (found) {
      if (found.expiresAt && found.expiresAt < todayIso(0)) {
        setAppliedCoupon(null);
        setAppliedPackagePromo(null);
        setCouponMessage('This promo code has expired.');
        return;
      }
      if (cartSubtotal < found.minSpend) {
        setAppliedCoupon(null);
        setAppliedPackagePromo(null);
        setCouponMessage(
          `Minimum spend of ${formatMoney(found.minSpend, settings.country)} required.`
        );
        return;
      }
      setAppliedCoupon(found);
      setAppliedPackagePromo(null);
      setCouponMessage(`Applied ${found.code} (${found.label}).`);
      return;
    }

    const pkgPromo = availablePackages.find(
      (p) => p.discountCode && p.discountCode.toUpperCase() === code
    );
    if (pkgPromo) {
      setAppliedCoupon(null);
      setAppliedPackagePromo({
        code: pkgPromo.discountCode.toUpperCase(),
        percent: pkgPromo.discountPercent,
      });
      setCouponMessage(`Applied ${pkgPromo.discountCode} (${pkgPromo.discountPercent}% off).`);
      return;
    }

    setAppliedCoupon(null);
    setAppliedPackagePromo(null);
    setCouponMessage('Promo code not found or no longer active.');
  };

  const buildCurrentBookingPayload = (): SalonBooking | null => {
    if (!selectedService || !selectedStaff) return null;
    const bookingId = uid('bkg');
    const cleanStructuredMembers = groupMembers
      .map((m, idx) => ({
        ...m,
        fullName: m.fullName.trim(),
        email: m.email?.trim() || undefined,
        phone: m.phone?.trim() || undefined,
        idOrPassport: m.idOrPassport?.trim() || undefined,
        dietaryOrNotes: m.dietaryOrNotes?.trim() || undefined,
        ticketCode:
          selectedFulfillment === 'event'
            ? generateEventTicketCode(settings.slug, bookingId, idx + 1)
            : undefined,
      }))
      .filter((m) => m.fullName.length > 0);

    const parsedQuickGuests = guestNamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const finalMembers: BookingGroupMember[] =
      groupInputMode === 'structured' && cleanStructuredMembers.length > 0
        ? cleanStructuredMembers
        : parsedQuickGuests.map((name, idx) => ({
            id: uid('gm'),
            fullName: name,
            role: 'guest' as const,
            ticketCode:
              selectedFulfillment === 'event'
                ? generateEventTicketCode(settings.slug, bookingId, idx + 1)
                : undefined,
          }));

    const parsedGuests =
      finalMembers.length > 0 ? finalMembers.map((m) => m.fullName) : parsedQuickGuests;

    const draftBooking: SalonBooking = {
      id: bookingId,
      clientId: client.id,
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      staffId: selectedStaff.id,
      staffName: selectedStaff.name,
      date: startDate,
      endDate: isMultiDay ? (endDate >= startDate ? endDate : startDate) : undefined,
      durationDays: isMultiDay ? durationDays : 1,
      bookingMode,
      partySize: effectivePartySize,
      groupName: bookingMode === 'group' && groupName.trim() ? groupName.trim() : undefined,
      guestNames: parsedGuests.length > 0 ? parsedGuests : undefined,
      groupMembers: finalMembers.length > 0 ? finalMembers : undefined,
      fulfillmentKind: selectedFulfillment,
      unitPrice,
      pricingBasis,
      time,
      price: subtotal,
      depositRequired,
      depositStatus: depositRequired > 0 ? 'requested' : 'none',
      stage: 'booked',
      payments: [],
      notes: [
        notes.trim(),
        travelPrefs.trim() ? `Travel / Room preference: ${travelPrefs.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
      createdAt: new Date().toISOString(),
    };

    return {
      ...draftBooking,
      eventTicket:
        selectedFulfillment === 'event'
          ? buildEventTicketInfo(draftBooking, settings.slug, selectedService)
          : undefined,
      itinerary:
        selectedFulfillment === 'travel_package'
          ? {
              ...buildTravelItinerary(draftBooking, settings.slug, selectedService),
              boardBasis,
            }
          : undefined,
    };
  };

  const addCurrentBookingToCart = () => {
    if (!selectedService || !selectedStaff) {
      onNotify(`No ${copy.offeringLabel.toLowerCase()} or ${copy.resourceLabel.toLowerCase()} is configured yet.`);
      return;
    }
    if (conflicts.length > 0) {
      onNotify('This date/slot overlaps an existing booking. Pick another date or resource.');
      return;
    }
    const payload = buildCurrentBookingPayload();
    if (!payload) return;
    const item: UnifiedCartItem = {
      id: uid('cart'),
      kind: selectedFulfillment === 'event' ? 'event' : 'booking',
      kindLabel:
        selectedFulfillment === 'travel_package'
          ? 'Travel'
          : selectedFulfillment === 'event'
            ? 'Event'
            : selectedFulfillment === 'membership'
              ? 'Membership'
              : copy.offeringLabel,
      title: payload.serviceName,
      subtitle: `${payload.endDate ? `${payload.date} → ${payload.endDate}` : `${payload.date} · ${payload.time}`} · ${payload.staffName}`,
      unitPrice: subtotal,
      qty: 1,
      depositRequired,
      bookingPayload: payload,
    };
    setCartItems((prev) => [...prev, item]);
    onNotify(`Added "${item.title}" to your cart.`);
  };

  const addMembershipTierToCart = (tier: NonNullable<OmniGrowData['membershipTiers']>[number]) => {
    const interval = membershipBillingChoice[tier.id] ?? tier.billingInterval;
    const price =
      interval === 'monthly'
        ? Math.max(0, Number(tier.monthlyFee) || 0)
        : interval === 'annual'
          ? Math.max(0, Number(tier.annualFee) || 0)
          : Math.max(0, Number(tier.annualFee || tier.monthlyFee) || 0);
    const months = interval === 'monthly' ? 1 : interval === 'annual' ? 12 : 0;
    const item: UnifiedCartItem = {
      id: uid('cart'),
      kind: 'membership',
      kindLabel: 'Membership',
      title: `${tier.name} (${formatMembershipTerm(months)})`,
      subtitle: tier.autoIssueCertificate
        ? 'Includes Membership ID & Certificate on payment'
        : 'Subscription membership',
      unitPrice: price,
      qty: 1,
      depositRequired: price,
      membershipMeta: {
        tierId: tier.id,
        tierName: tier.name,
        interval,
        months,
        linkedServiceId: tier.linkedServiceId,
        discountPercent: tier.discountPercent,
      },
    };
    setCartItems((prev) => [...prev, item]);
    onNotify(`Added ${item.title} to your cart.`);
  };

  const addEventServiceToCart = (svc: OmniGrowData['services'][number]) => {
    const qty = Math.max(1, eventQtyChoice[svc.id] ?? 1);
    const item: UnifiedCartItem = {
      id: uid('cart'),
      kind: 'event',
      kindLabel: 'Event ticket',
      title: svc.name,
      subtitle: `${formatDurationLabel(svc.durationMinutes) || 'Event pass'} · Ticket issued on confirmation`,
      unitPrice: Math.max(0, Number(svc.price) || 0),
      qty,
      depositRequired: svc.depositAmount > 0 ? svc.depositAmount : Math.max(0, Number(svc.price) || 0),
      eventServiceId: svc.id,
    };
    setCartItems((prev) => [...prev, item]);
    onNotify(`Added ${qty} × ${svc.name} to your cart.`);
  };

  const addPackageToCart = (pkg: NonNullable<NonNullable<OmniGrowData['reservationEngine']>['packages']>[number]) => {
    const estUsd = pkg.services.reduce(
      (s, it) => s + (it.defaultQty && !it.quoteOnly ? it.priceUsd * it.defaultQty : 0),
      0
    );
    const item: UnifiedCartItem = {
      id: uid('cart'),
      kind: 'package',
      kindLabel: 'Package',
      title: pkg.title,
      subtitle: `${pkg.location} · ${pkg.dateLabel}${pkg.discountCode ? ` · Code ${pkg.discountCode}` : ''}`,
      unitPrice: Math.round(estUsd),
      qty: 1,
      depositRequired: 0,
      packageMeta: {
        packageId: pkg.id,
        packageSlug: pkg.slug,
        packageTitle: pkg.title,
        promoCode: pkg.discountCode,
      },
    };
    setCartItems((prev) => [...prev, item]);
    if (pkg.discountCode && !appliedPackagePromo && !appliedCoupon) {
      setCouponInput(pkg.discountCode);
    }
    onNotify(`Added "${pkg.title}" package to your cart.`);
  };

  const addCatalogItemToCart = (cat: NonNullable<OmniGrowData['billingEngine']>['config']['catalog'][number]) => {
    const item: UnifiedCartItem = {
      id: uid('cart'),
      kind: 'catalog',
      kindLabel: 'Catalog',
      title: cat.name,
      subtitle: cat.description || cat.category,
      unitPrice: Math.max(0, Number(cat.unitPrice) || 0),
      qty: 1,
      depositRequired: 0,
    };
    setCartItems((prev) => [...prev, item]);
    onNotify(`Added "${cat.name}" to your cart.`);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const removeCartItem = (id: string) => {
    setCartItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();

    // If cart has items, check out the entire unified cart!
    if (cartItems.length > 0) {
      const nowIso = new Date().toISOString();
      const nowDate = todayIso(0);
      const createdBookings: SalonBooking[] = [];
      let pendingMembershipPatch: SalonClient['membership'] | undefined;
      const promoNote = appliedCoupon
        ? `Promo ${appliedCoupon.code} (-${formatMoney(cartDiscount, settings.country)})`
        : appliedPackagePromo
          ? `Promo ${appliedPackagePromo.code} (${appliedPackagePromo.percent}% off)`
          : '';

      for (const item of cartItems) {
        if (item.bookingPayload) {
          createdBookings.push({
            ...item.bookingPayload,
            notes: [item.bookingPayload.notes, promoNote].filter(Boolean).join(' · ') || undefined,
          });
        } else if (item.kind === 'membership' && item.membershipMeta) {
          const bkId = uid('bkg');
          const m = item.membershipMeta;
          createdBookings.push({
            id: bkId,
            clientId: client.id,
            serviceId: m.linkedServiceId ?? '',
            serviceName: item.title,
            fulfillmentKind: 'membership',
            staffId: '',
            staffName: 'Membership desk',
            date: nowDate,
            time: '',
            price: item.unitPrice * item.qty,
            depositRequired: item.unitPrice * item.qty,
            depositStatus: item.unitPrice > 0 ? 'requested' : 'paid',
            stage: 'booked',
            payments: [],
            notes: [notes.trim(), promoNote].filter(Boolean).join(' · ') || undefined,
            createdAt: nowIso,
          });
          pendingMembershipPatch = {
            status: 'pending_payment',
            civicrmStatus: 'pending',
            memberNumber: client.membership?.memberNumber ?? '',
            certificateNumber: client.membership?.certificateNumber ?? '',
            category: m.tierName,
            tierId: m.tierId,
            durationMonths: m.months,
            joinDate: client.membership?.joinDate ?? nowDate,
            startDate: nowDate,
            sourceBookingId: bkId,
            paidAmount: 0,
            pointsAwarded: 0,
            discountPercent: m.discountPercent,
            discountCode: client.membership?.discountCode ?? '',
          };
        } else if (item.kind === 'event') {
          const bkId = uid('bkg');
          const svc = services.find((s) => s.id === item.eventServiceId);
          const draft: SalonBooking = {
            id: bkId,
            clientId: client.id,
            serviceId: svc?.id ?? '',
            serviceName: item.title,
            fulfillmentKind: 'event',
            staffId: '',
            staffName: 'Events desk',
            date: startDate,
            partySize: item.qty,
            time,
            price: item.unitPrice * item.qty,
            depositRequired: item.depositRequired * item.qty,
            depositStatus: item.depositRequired > 0 ? 'requested' : 'none',
            stage: 'booked',
            payments: [],
            notes: [notes.trim(), promoNote].filter(Boolean).join(' · ') || undefined,
            createdAt: nowIso,
          };
          createdBookings.push({
            ...draft,
            eventTicket: buildEventTicketInfo(draft, settings.slug, svc),
          });
        } else {
          createdBookings.push({
            id: uid('bkg'),
            clientId: client.id,
            serviceId: '',
            serviceName: item.title,
            fulfillmentKind: item.kind === 'package' ? 'travel_package' : 'product',
            staffId: '',
            staffName: item.kind === 'package' ? 'Concierge desk' : 'Sales desk',
            date: startDate,
            partySize: item.qty,
            time,
            price: item.unitPrice * item.qty,
            depositRequired: item.depositRequired * item.qty,
            depositStatus: item.depositRequired > 0 ? 'requested' : 'none',
            stage: 'booked',
            payments: [],
            notes: [
              item.packageMeta ? `Package: ${item.packageMeta.packageTitle} (#/package/${item.packageMeta.packageSlug})` : '',
              notes.trim(),
              promoNote,
            ]
              .filter(Boolean)
              .join(' · ') || undefined,
            createdAt: nowIso,
          });
        }
      }

      onUpdateData((prev) => ({
        ...prev,
        bookings: [...createdBookings, ...prev.bookings],
        clients: pendingMembershipPatch
          ? prev.clients.map((c) =>
              c.id === client.id
                ? { ...c, membership: { ...c.membership, ...pendingMembershipPatch } }
                : c
            )
          : prev.clients,
        tasks: [
          {
            id: uid('tsk'),
            text: `Unified cart order from ${client.fullName}: ${cartItems.length} item(s), total ${formatMoney(cartTotal, settings.country)}`,
            done: false,
          },
          ...prev.tasks,
        ],
        rewards:
          appliedCoupon && prev.rewards
            ? {
                ...prev.rewards,
                coupons: prev.rewards.coupons.map((c) =>
                  c.id === appliedCoupon.id ? { ...c, usedCount: c.usedCount + 1 } : c
                ),
                ledger: [
                  {
                    id: uid('rwd'),
                    type: 'coupon_redeem',
                    customerName: client.fullName,
                    label: `Redeemed ${appliedCoupon.code} via unified cart`,
                    amount: cartDiscount,
                    unit: 'currency',
                    createdAt: nowIso,
                  },
                  ...prev.rewards.ledger,
                ],
              }
            : prev.rewards,
      }));

      setConfirmedOrders({
        items: [...cartItems],
        discount: cartDiscount,
        total: cartTotal,
        promoLabel: appliedCoupon?.code ?? appliedPackagePromo?.code,
      });
      setCartItems([]);
      onNotify(`Confirmed unified order with ${createdBookings.length} item(s).`);
      return;
    }

    // Fallback: direct single-item booking when cart is empty
    if (!selectedService || !selectedStaff) {
      onNotify(`Add an item to your cart or select a ${copy.offeringLabel.toLowerCase()}.`);
      return;
    }
    if (conflicts.length > 0) {
      onNotify('This date/slot overlaps an existing booking. Pick another date or resource.');
      return;
    }

    const bookingId = uid('bkg');
    const cleanStructuredMembers = groupMembers
      .map((m, idx) => ({
        ...m,
        fullName: m.fullName.trim(),
        email: m.email?.trim() || undefined,
        phone: m.phone?.trim() || undefined,
        idOrPassport: m.idOrPassport?.trim() || undefined,
        dietaryOrNotes: m.dietaryOrNotes?.trim() || undefined,
        ticketCode:
          selectedFulfillment === 'event'
            ? generateEventTicketCode(settings.slug, bookingId, idx + 1)
            : undefined,
      }))
      .filter((m) => m.fullName.length > 0);

    const parsedQuickGuests = guestNamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const finalMembers: BookingGroupMember[] =
      groupInputMode === 'structured' && cleanStructuredMembers.length > 0
        ? cleanStructuredMembers
        : parsedQuickGuests.map((name, idx) => ({
            id: uid('gm'),
            fullName: name,
            role: 'guest' as const,
            ticketCode:
              selectedFulfillment === 'event'
                ? generateEventTicketCode(settings.slug, bookingId, idx + 1)
                : undefined,
          }));

    const parsedGuests =
      finalMembers.length > 0 ? finalMembers.map((m) => m.fullName) : parsedQuickGuests;

    const draftBooking: SalonBooking = {
      id: bookingId,
      clientId: client.id,
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      staffId: selectedStaff.id,
      staffName: selectedStaff.name,
      date: startDate,
      endDate: isMultiDay ? (endDate >= startDate ? endDate : startDate) : undefined,
      durationDays: isMultiDay ? durationDays : 1,
      bookingMode,
      partySize: effectivePartySize,
      groupName: bookingMode === 'group' && groupName.trim() ? groupName.trim() : undefined,
      guestNames: parsedGuests.length > 0 ? parsedGuests : undefined,
      groupMembers: finalMembers.length > 0 ? finalMembers : undefined,
      fulfillmentKind: selectedFulfillment,
      unitPrice,
      pricingBasis,
      time,
      price: totalPrice,
      depositRequired,
      depositStatus: depositRequired > 0 ? 'requested' : 'none',
      stage: 'booked',
      payments: [],
      notes: [
        notes.trim(),
        travelPrefs.trim() ? `Travel / Room preference: ${travelPrefs.trim()}` : '',
        appliedCoupon ? `Promo code applied: ${appliedCoupon.code} (-${formatMoney(discountAmount, settings.country)})` : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
      createdAt: new Date().toISOString(),
    };

    const newBooking: SalonBooking = {
      ...draftBooking,
      eventTicket:
        selectedFulfillment === 'event'
          ? buildEventTicketInfo(draftBooking, settings.slug, selectedService)
          : undefined,
      itinerary:
        selectedFulfillment === 'travel_package'
          ? {
              ...buildTravelItinerary(draftBooking, settings.slug, selectedService),
              boardBasis,
            }
          : undefined,
    };

    onUpdateData((prev) => ({
      ...prev,
      bookings: [newBooking, ...prev.bookings],
      rewards:
        appliedCoupon && prev.rewards
          ? {
              ...prev.rewards,
              coupons: prev.rewards.coupons.map((c) =>
                c.id === appliedCoupon.id ? { ...c, usedCount: c.usedCount + 1 } : c
              ),
              ledger: [
                {
                  id: uid('rwd'),
                  type: 'coupon_redeem',
                  customerName: client.fullName,
                  label: `Redeemed ${appliedCoupon.code} via ${copy.portalName}`,
                  amount: discountAmount,
                  unit: 'currency',
                  createdAt: new Date().toISOString(),
                },
                ...prev.rewards.ledger,
              ],
            }
          : prev.rewards,
    }));

    setConfirmedBooking(newBooking);
    onNotify(`${copy.recordLabel} submitted for ${startDate}.`);
  };

  if (confirmedOrders) {
    const orderTotal = confirmedOrders.total;
    const waUrl = buildWhatsAppUrl(
      settings.whatsappNumber,
      `Hi ${settings.businessName}, this is ${client.fullName}. I just placed a unified order: ${confirmedOrders.items
        .map((i) => `${i.qty}× ${i.title}`)
        .join(', ')}. Total: ${formatMoney(orderTotal, settings.country)}.`,
      profile.phoneCountryCode
    );
    return (
      <div className="max-w-2xl bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">
              Order confirmed for {client.fullName}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {confirmedOrders.items.length} item(s) saved across your bookings, memberships, and concierge requests.
            </p>
          </div>
        </div>
        <div className="divide-y divide-[#E4E7EC] border-y border-[#E4E7EC] text-xs">
          {confirmedOrders.items.map((item) => (
            <div key={item.id} className="py-3 flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-[#0F172A]">
                  {item.qty}× {item.title}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {item.kindLabel} · {item.subtitle}
                </p>
              </div>
              <span className="font-mono-num font-semibold text-[#0F172A] shrink-0">
                {formatMoney(item.unitPrice * item.qty, settings.country)}
              </span>
            </div>
          ))}
        </div>
        <div className="space-y-1.5 text-xs">
          {confirmedOrders.discount > 0 && (
            <div className="flex items-center justify-between text-[#0F5C4D]">
              <span>
                Promo savings{confirmedOrders.promoLabel ? ` (${confirmedOrders.promoLabel})` : ''}
              </span>
              <span className="font-mono-num">-{formatMoney(confirmedOrders.discount, settings.country)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm font-semibold text-[#0F172A]">
            <span>Order total</span>
            <span className="font-mono-num">{formatMoney(orderTotal, settings.country)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onViewBookings}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            View my bookings
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] border border-[#C6DDD7] bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5"
          >
            Share via WhatsApp
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrders(null);
              setAppliedCoupon(null);
              setAppliedPackagePromo(null);
              setCouponInput('');
              setCouponMessage('');
            }}
            className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
          >
            Start another order
          </button>
        </div>
      </div>
    );
  }

  if (confirmedBooking) {
    const waUrl = buildWhatsAppUrl(
      settings.whatsappNumber,
      `Hi ${settings.businessName}, this is ${client.fullName}. I just booked ${confirmedBooking.serviceName} (${
        confirmedBooking.endDate
          ? `${confirmedBooking.date} to ${confirmedBooking.endDate}`
          : `${confirmedBooking.date} at ${confirmedBooking.time}`
      })${confirmedBooking.partySize && confirmedBooking.partySize > 1 ? ` for ${confirmedBooking.partySize} people` : ''}. Total: ${formatMoney(confirmedBooking.price, settings.country)}.`,
      profile.phoneCountryCode
    );

    return (
      <div className="max-w-2xl bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">
              {copy.confirmHeadingPrefix} {client.fullName}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Your {copy.recordLabel.toLowerCase()} is now saved to your portal and visible to {settings.businessName}.
            </p>
          </div>
        </div>

        <dl className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC] text-xs">
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-[#64748B]">{copy.receiptOfferingResourceLabel}</dt>
            <dd className="font-semibold text-[#0F172A] text-right">
              {confirmedBooking.serviceName} · {confirmedBooking.staffName}
            </dd>
          </div>
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-[#64748B]">Schedule</dt>
            <dd className="font-mono-num font-medium text-[#0F172A] text-right">
              {confirmedBooking.endDate
                ? `${confirmedBooking.date} → ${confirmedBooking.endDate} (${confirmedBooking.durationDays} ${
                    confirmedBooking.durationDays === 1
                      ? copy.durationUnitSingular
                      : copy.durationUnitPlural
                  })`
                : `${confirmedBooking.date} at ${confirmedBooking.time}`}
            </dd>
          </div>
          {(confirmedBooking.partySize ?? 1) > 1 && (
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#64748B]">Group</dt>
              <dd className="font-medium text-[#0F172A] text-right">
                {confirmedBooking.groupName ? `${confirmedBooking.groupName} · ` : ''}
                {confirmedBooking.partySize} {copy.customerLabelPlural.toLowerCase()}
              </dd>
            </div>
          )}
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-[#64748B]">Total amount</dt>
            <dd className="font-mono-num font-semibold text-[#0F172A]">
              {formatMoney(confirmedBooking.price, settings.country)}
            </dd>
          </div>
          {confirmedBooking.depositRequired > 0 && (
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#64748B]">Deposit requested</dt>
              <dd className="font-mono-num font-semibold text-[#B45309]">
                {formatMoney(confirmedBooking.depositRequired, settings.country)}
              </dd>
            </div>
          )}
          {confirmedBooking.fulfillmentKind && (
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#64748B]">Document / Pass issued</dt>
              <dd className="font-medium text-[#0F172A] text-right">
                {FULFILLMENT_META[confirmedBooking.fulfillmentKind].outcomeLabel}
                {confirmedBooking.eventTicket?.ticketCode && (
                  <span className="block font-mono-num text-[11px] text-[#1D4ED8]">
                    Ticket Ref: {confirmedBooking.eventTicket.ticketCode}
                  </span>
                )}
                {confirmedBooking.itinerary?.voucherRef && (
                  <span className="block font-mono-num text-[11px] text-[#92400E]">
                    Voucher Ref: {confirmedBooking.itinerary.voucherRef}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onViewBookings}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            View in my {copy.scheduleHeading.toLowerCase()}
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmedBooking(null);
              setNotes('');
              setGroupName('');
              setGuestNamesText('');
              setGroupMembers([]);
              setTravelPrefs('');
              setAppliedCoupon(null);
              setCouponInput('');
              setCouponMessage('');
            }}
            className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            {copy.anotherBookingLabel}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5"
          >
            Confirm on WhatsApp
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleConfirmBooking}
      className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
    >
      <div className="xl:col-span-8 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Build your order &amp; bookings
          </h2>
          <p className="text-xs text-[#64748B]">
            Mix tours, services, membership subscriptions, event tickets, and concierge packages in one unified cart.
          </p>
        </div>

        {/* Unified Catalog Switcher */}
        <div className="flex flex-wrap gap-1 border-b border-[#E4E7EC] pb-2">
          {(
            [
              { id: 'booking', label: copy.offeringLabel + 's & Tours' },
              { id: 'memberships', label: `Memberships (${activeTiers.length})` },
              { id: 'events', label: `Events (${eventServices.length})` },
              { id: 'packages', label: `Packages (${availablePackages.length})` },
              { id: 'catalog', label: `Add-ons (${catalogItems.length})` },
            ] as { id: CartCatalogTab; label: string }[]
          ).map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setCatalogTab(tabItem.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                catalogTab === tabItem.id
                  ? 'bg-[#0F5C4D] text-white'
                  : 'text-[#475569] hover:bg-[#F2F4F7]'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

        {catalogTab === 'memberships' && (
          <div className="space-y-3">
            {activeTiers.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                No membership tiers configured yet. Add them in <strong>Membership tiers</strong>.
              </p>
            ) : (
              activeTiers.map((tier) => {
                const chosen = membershipBillingChoice[tier.id] ?? tier.billingInterval;
                const price =
                  chosen === 'monthly'
                    ? tier.monthlyFee
                    : chosen === 'annual'
                      ? tier.annualFee
                      : tier.annualFee || tier.monthlyFee;
                return (
                  <div
                    key={tier.id}
                    className="p-4 border border-[#E4E7EC] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">{tier.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {tier.description || 'Member perks, discounts & credentials'}
                        {tier.autoIssueCertificate ? ' · Auto-certificate on join' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={chosen}
                        onChange={(e) =>
                          setMembershipBillingChoice((prev) => ({
                            ...prev,
                            [tier.id]: e.target.value as MembershipBillingInterval,
                          }))
                        }
                        className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white"
                      >
                        <option value="monthly">Monthly ({formatMoney(tier.monthlyFee, settings.country)})</option>
                        <option value="annual">Annual ({formatMoney(tier.annualFee, settings.country)})</option>
                        <option value="lifetime">Lifetime ({formatMoney(tier.annualFee || tier.monthlyFee, settings.country)})</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => addMembershipTierToCart(tier)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add ({formatMoney(price, settings.country)})
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {catalogTab === 'events' && (
          <div className="space-y-3">
            {eventServices.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                No event tickets configured yet. Mark any offering as an Event to sell tickets here.
              </p>
            ) : (
              eventServices.map((svc) => {
                const qty = Math.max(1, eventQtyChoice[svc.id] ?? 1);
                return (
                  <div
                    key={svc.id}
                    className="p-4 border border-[#E4E7EC] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{svc.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {formatMoney(svc.price, settings.country)} per ticket · QR ticket generated on booking
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={qty}
                        onChange={(e) =>
                          setEventQtyChoice((prev) => ({
                            ...prev,
                            [svc.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-16 px-2 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => addEventServiceToCart(svc)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to cart
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {catalogTab === 'packages' && (
          <div className="space-y-3">
            {availablePackages.map((pkg) => {
              const estUsd = pkg.services.reduce(
                (s, it) => s + (it.defaultQty && !it.quoteOnly ? it.priceUsd * it.defaultQty : 0),
                0
              );
              return (
                <div
                  key={pkg.id}
                  className="p-4 border border-[#E4E7EC] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#0F172A]">{pkg.title}</p>
                    <p className="text-xs text-[#64748B]">
                      {pkg.location} · {pkg.dateLabel} · {pkg.services.length} services
                      {pkg.discountCode ? ` · Code ${pkg.discountCode}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`#/package/${encodeURIComponent(pkg.slug)}`}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] border border-[#C6DDD7] bg-[#EAF3F1] rounded-lg"
                    >
                      Customize
                    </a>
                    <button
                      type="button"
                      onClick={() => addPackageToCart(pkg)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add ({formatPackageMoney(estUsd, 'USD')})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {catalogTab === 'catalog' && (
          <div className="space-y-3">
            {catalogItems.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                No catalog items configured yet. Add items under <strong>Global billing → Catalog</strong>.
              </p>
            ) : (
              catalogItems.map((cat) => (
                <div
                  key={cat.id}
                  className="p-4 border border-[#E4E7EC] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{cat.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {cat.category} · {formatMoney(cat.unitPrice, settings.country)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addCatalogItemToCart(cat)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add to cart
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {catalogTab === 'booking' && (
        <>
        {/* Booking mode segmented selector */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#334155]">Booking type</label>
          <div className="inline-flex flex-wrap p-1 bg-[#F2F4F7] rounded-lg gap-1">
            {(() => {
              const modeLabels = getBookingModeLabels(copy);
              return (
                [
                  { id: 'single', label: modeLabels.single },
                  { id: 'multi_day', label: modeLabels.multi_day },
                  { id: 'group', label: modeLabels.group },
                ] as { id: 'single' | 'multi_day' | 'group'; label: string }[]
              );
            })().map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setBookingMode(opt.id);
                  if (opt.id === 'multi_day') {
                    if (pricingBasis === 'per_booking') setPricingBasis('per_day');
                    if (endDate <= startDate) {
                      setEndDate(addDaysIso(startDate, 2));
                    }
                  } else if (opt.id === 'group') {
                    if (partySize < 2) setPartySize(2);
                    if (pricingBasis === 'per_booking') setPricingBasis('per_person');
                  } else {
                    setPricingBasis('per_booking');
                  }
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  bookingMode === opt.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Offering & Resource */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              {copy.offeringLabel}
            </label>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            >
              {services.map((s) => {
                const dur = formatDurationLabel(s.durationMinutes);
                return (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatMoney(s.price, settings.country)}
                    {copy.isMultiDayDefault
                      ? ` / ${copy.durationUnitSingular}`
                      : dur
                      ? ` (${dur})`
                      : ''}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              {copy.resourceLabel}
            </label>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            >
              {staffList.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                  {st.chairLabel ? ` (${st.chairLabel})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Clear post-payment outcome indicator */}
        <div className={`px-3.5 py-2.5 rounded-xl border flex items-start gap-2.5 text-xs ${selectedFulfillmentMeta.badgeClass}`}>
          {selectedFulfillment === 'membership' ? (
            <Award className="w-4 h-4 shrink-0 mt-0.5" />
          ) : selectedFulfillment === 'event' ? (
            <Ticket className="w-4 h-4 shrink-0 mt-0.5" />
          ) : selectedFulfillment === 'travel_package' ? (
            <Compass className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <Receipt className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold">
              {selectedFulfillmentMeta.label} · Gives you: {selectedFulfillmentMeta.outcomeLabel}
            </p>
            <p className="opacity-85 mt-0.5">{selectedFulfillmentMeta.description}</p>
          </div>
        </div>

        {/* Travel-specific RateHawk-style options */}
        {selectedFulfillment === 'travel_package' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#FFFBEB]/60 border border-[#FDE68A]">
            <div>
              <label className="block text-xs font-medium text-[#78350F] mb-1.5">
                Meal / Board basis
              </label>
              <select
                value={boardBasis}
                onChange={(e) => setBoardBasis(e.target.value as TravelBoardBasis)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#FCD34D] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              >
                {(Object.keys(BOARD_BASIS_LABELS) as TravelBoardBasis[]).map((k) => (
                  <option key={k} value={k}>
                    {BOARD_BASIS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78350F] mb-1.5">
                Room / Flight / Transfer preference (optional)
              </label>
              <input
                type="text"
                value={travelPrefs}
                onChange={(e) => setTravelPrefs(e.target.value)}
                placeholder="e.g. Twin beds, airport pickup at 14:30"
                className="w-full px-3 py-2 text-xs bg-white border border-[#FCD34D] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
          </div>
        )}

        {/* Dates & Time */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              {copy.startDateLabel}
            </label>
            <input
              type="date"
              required
              min={todayIso(0)}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>

          {bookingMode !== 'single' && (
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {copy.endDateLabel}
              </label>
              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              {copy.timeFieldLabel || (isMultiDay ? 'Arrival time' : 'Preferred time')}
            </label>
            <select
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            >
              {PORTAL_TIME_SLOTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live 14-day availability strip */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#334155]">
              Live availability for{' '}
              <strong className="text-[#0F5C4D]">{selectedStaff?.name ?? 'All resources'}</strong>{' '}
              (next 14 days)
            </span>
            <span className="font-mono-num text-[#64748B]">
              {openDaysCount} of {availabilityStrip.length} days open · Click an open date
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {availabilityStrip.map((day) => {
              const effectiveEnd = isMultiDay && endDate >= startDate ? endDate : startDate;
              const isSelected = day.date >= startDate && day.date <= effectiveEnd;
              const isDisabled = day.isBooked;
              return (
                <button
                  key={day.date}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    const prevDuration = Math.max(
                      0,
                      Math.round(
                        (new Date(`${endDate}T00:00:00`).getTime() -
                          new Date(`${startDate}T00:00:00`).getTime()) /
                          86400000
                      )
                    );
                    setStartDate(day.date);
                    if (isMultiDay) {
                      setEndDate(addDaysIso(day.date, Math.max(1, prevDuration)));
                    } else if (endDate < day.date) {
                      setEndDate(day.date);
                    }
                  }}
                  title={
                    day.isBooked
                      ? `${day.date} — Booked${day.summary ? ` (${day.summary})` : ''}`
                      : `${day.date} — Available`
                  }
                  className={`rounded-lg border px-1.5 py-2 text-center transition-colors flex flex-col items-center justify-center gap-0.5 ${
                    isSelected
                      ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white cursor-pointer'
                      : isDisabled
                      ? 'bg-[#F2F4F7] border-[#E4E7EC] text-[#94A3B8] cursor-not-allowed'
                      : 'bg-white border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D] cursor-pointer'
                  }`}
                >
                  <span
                    className={`text-[10px] leading-none ${
                      isSelected ? 'text-white/80' : 'text-[#64748B]'
                    }`}
                  >
                    {day.dayShort}
                  </span>
                  <span className="font-mono-num text-xs font-semibold leading-tight">
                    {day.dayNum}
                  </span>
                  <span
                    className={`text-[9px] font-medium leading-none ${
                      isSelected
                        ? 'text-white'
                        : isDisabled
                        ? 'text-[#94A3B8]'
                        : 'text-[#0F5C4D]'
                    }`}
                  >
                    {isSelected ? 'Selected' : isDisabled ? 'Booked' : day.monthShort}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Party / Group details */}
        {bookingMode !== 'single' && (
          <div className="pt-4 border-t border-[#E4E7EC] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#0F5C4D]" />
                {copy.customerLabelPlural} &amp; rate basis
              </p>
              {isMultiDay && (
                <span className="text-xs font-mono-num text-[#64748B]">
                  {durationDays}{' '}
                  {durationDays === 1 ? copy.durationUnitSingular : copy.durationUnitPlural}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Number of {copy.customerLabelPlural.toLowerCase()}
                </label>
                <div className="flex items-center border border-[#E4E7EC] rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    −
                  </button>
                  <span className="flex-1 text-center text-sm font-mono-num font-semibold text-[#0F172A]">
                    {partySize}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPartySize((p) => Math.min(50, p + 1))}
                    className="px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Pricing basis
                </label>
                <select
                  value={pricingBasis}
                  onChange={(e) =>
                    setPricingBasis(
                      e.target.value as
                        | 'per_booking'
                        | 'per_day'
                        | 'per_person'
                        | 'per_person_per_day'
                    )
                  }
                  className="w-full px-3 py-2.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                >
                  <option value="per_booking">Flat rate per booking</option>
                  <option value="per_day">Per {copy.durationUnitSingular}</option>
                  <option value="per_person">Per {copy.customerLabel.toLowerCase()}</option>
                  <option value="per_person_per_day">
                    Per {copy.customerLabel.toLowerCase()} / {copy.durationUnitSingular}
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Group name (optional)
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Moyo Family"
                  className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
            </div>

            {partySize > 1 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#334155]">
                    Additional {selectedFulfillment === 'travel_package' ? 'traveler' : selectedFulfillment === 'event' ? 'attendee' : copy.customerLabel.toLowerCase()} details
                  </label>
                  <div className="inline-flex rounded-md border border-[#E4E7EC] p-0.5 bg-[#F7F8FA] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setGroupInputMode('structured')}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        groupInputMode === 'structured'
                          ? 'bg-white text-[#0F172A] font-semibold shadow-2xs'
                          : 'text-[#64748B]'
                      }`}
                    >
                      Detailed rows
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupInputMode('quick')}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        groupInputMode === 'quick'
                          ? 'bg-white text-[#0F172A] font-semibold shadow-2xs'
                          : 'text-[#64748B]'
                      }`}
                    >
                      Quick list
                    </button>
                  </div>
                </div>

                {groupInputMode === 'quick' ? (
                  <input
                    type="text"
                    value={guestNamesText}
                    onChange={(e) => setGuestNamesText(e.target.value)}
                    placeholder="e.g. Thabo Moyo, Zanele Moyo"
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                ) : (
                  <div className="space-y-2.5">
                    {groupMembers.map((member, idx) => (
                      <div
                        key={member.id}
                        className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#475569]">
                            {selectedFulfillment === 'travel_package'
                              ? `Traveler #${idx + 2}`
                              : selectedFulfillment === 'event'
                              ? `Attendee #${idx + 2}`
                              : `Group member #${idx + 2}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setGroupMembers((prev) => prev.filter((x) => x.id !== member.id))
                            }
                            className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                            aria-label="Remove group member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={member.fullName}
                            onChange={(e) =>
                              setGroupMembers((prev) =>
                                prev.map((x) =>
                                  x.id === member.id ? { ...x, fullName: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Full name"
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                          <select
                            value={member.role || 'adult'}
                            onChange={(e) =>
                              setGroupMembers((prev) =>
                                prev.map((x) =>
                                  x.id === member.id
                                    ? { ...x, role: e.target.value as BookingGroupMember['role'] }
                                    : x
                                )
                              )
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="adult">Adult</option>
                            <option value="child">Child</option>
                            <option value="infant">Infant</option>
                            <option value="delegate">Delegate</option>
                            <option value="guest">Guest</option>
                          </select>
                          <input
                            type="text"
                            value={member.idOrPassport || ''}
                            onChange={(e) =>
                              setGroupMembers((prev) =>
                                prev.map((x) =>
                                  x.id === member.id ? { ...x, idOrPassport: e.target.value } : x
                                )
                              )
                            }
                            placeholder={
                              selectedFulfillment === 'travel_package'
                                ? 'ID / Passport No.'
                                : 'ID / Ref (optional)'
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={member.phone || ''}
                            onChange={(e) =>
                              setGroupMembers((prev) =>
                                prev.map((x) =>
                                  x.id === member.id ? { ...x, phone: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Phone or email (optional)"
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                          <input
                            type="text"
                            value={member.dietaryOrNotes || ''}
                            onChange={(e) =>
                              setGroupMembers((prev) =>
                                prev.map((x) =>
                                  x.id === member.id
                                    ? { ...x, dietaryOrNotes: e.target.value }
                                    : x
                                )
                              )
                            }
                            placeholder="Dietary, allergies or notes (optional)"
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setGroupMembers((prev) => [
                          ...prev,
                          createEmptyGroupMember(selectedFulfillment === 'event' ? 'delegate' : 'adult'),
                        ])
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add{' '}
                      {selectedFulfillment === 'travel_package'
                        ? 'traveler'
                        : selectedFulfillment === 'event'
                        ? 'attendee'
                        : 'group member'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Conflict alert */}
        {conflicts.length > 0 && (
          <div className="px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {selectedStaff?.name} already has a booking overlapping {startDate}
              {isMultiDay ? ` to ${endDate}` : ` at ${time}`}. Please choose another date, time, or {copy.resourceLabel.toLowerCase()}.
            </span>
          </div>
        )}

        {/* Special notes */}
        <div>
          <label className="block text-xs font-medium text-[#334155] mb-1.5">
            Notes &amp; special requests (optional)
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={copy.notesPlaceholder}
            className="w-full p-3 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
          />
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E7EC]">
          <p className="text-xs text-[#64748B]">
            Current configuration: <span className="font-mono-num font-semibold text-[#0F172A]">{formatMoney(subtotal, settings.country)}</span>
          </p>
          <button
            type="button"
            disabled={conflicts.length > 0 || !selectedService || !selectedStaff}
            onClick={addCurrentBookingToCart}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] border border-[#C6DDD7] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            Add {selectedFulfillment === 'travel_package' ? 'departure' : selectedFulfillment === 'event' ? 'event' : 'booking'} to cart
          </button>
        </div>
        </>
        )}
      </div>

      {/* Right summary panel — Unified Cart */}
      <aside className="xl:col-span-4 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5 xl:sticky xl:top-20">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <ShoppingCart className="w-4 h-4 text-[#0F5C4D]" />
            Unified cart {cartItems.length > 0 ? `(${cartItems.reduce((s, i) => s + i.qty, 0)})` : ''}
          </div>
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={() => setCartItems([])}
              className="text-[11px] font-medium text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {cartItems.length > 0 ? (
          <div className="divide-y divide-[#E4E7EC] text-xs max-h-64 overflow-y-auto">
            {cartItems.map((item) => (
              <div key={item.id} className="py-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F172A] truncate">{item.title}</p>
                    <p className="text-[10px] text-[#64748B]">
                      {item.kindLabel} · {item.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCartItem(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, -1)}
                      className="w-6 h-6 rounded border border-[#E4E7EC] flex items-center justify-center hover:border-[#0F5C4D] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num font-semibold w-5 text-center">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 1)}
                      className="w-6 h-6 rounded border border-[#E4E7EC] flex items-center justify-center hover:border-[#0F5C4D] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="font-mono-num font-semibold text-[#0F172A]">
                    {formatMoney(item.unitPrice * item.qty, settings.country)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <dl className="divide-y divide-[#E4E7EC] text-xs">
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#64748B]">{copy.offeringLabel}</dt>
              <dd className="font-medium text-[#0F172A] text-right">
                {selectedService?.name ?? '—'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#64748B]">{copy.resourceLabel}</dt>
              <dd className="font-medium text-[#0F172A] text-right">
                {selectedStaff?.name ?? '—'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#64748B]">Dates</dt>
              <dd className="font-mono-num text-[#0F172A] text-right">
                {isMultiDay ? `${startDate} → ${endDate}` : `${startDate} · ${time}`}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#64748B]">Rate</dt>
              <dd className="font-mono-num text-[#475569] text-right">
                {formatMoney(unitPrice, settings.country)}
                {pricingBasis === 'per_day' ? ` × ${durationDays}` : ''}
                {pricingBasis === 'per_person' ? ` × ${effectivePartySize}` : ''}
                {pricingBasis === 'per_person_per_day'
                  ? ` × ${effectivePartySize} × ${durationDays}`
                  : ''}
              </dd>
            </div>
          </dl>
        )}

        <dl className="divide-y divide-[#E4E7EC] text-xs border-t border-[#E4E7EC]">
          <div className="py-2 flex justify-between gap-3">
            <dt className="text-[#64748B]">Subtotal</dt>
            <dd className="font-mono-num text-[#0F172A]">{formatMoney(cartSubtotal, settings.country)}</dd>
          </div>
          {cartDiscount > 0 && (
            <div className="py-2 flex justify-between gap-3 text-[#0F5C4D]">
              <dt>Promo ({appliedCoupon?.code ?? appliedPackagePromo?.code})</dt>
              <dd className="font-mono-num font-medium">
                −{formatMoney(cartDiscount, settings.country)}
              </dd>
            </div>
          )}
          <div className="py-2.5 flex justify-between gap-3 text-sm font-semibold text-[#0F172A]">
            <dt>Total</dt>
            <dd className="font-mono-num">{formatMoney(cartTotal, settings.country)}</dd>
          </div>
          {cartDepositTotal > 0 && (
            <div className="py-2 flex justify-between gap-3 text-xs">
              <dt className="text-[#B45309] font-medium">Deposit due</dt>
              <dd className="font-mono-num font-semibold text-[#B45309]">
                {formatMoney(cartDepositTotal, settings.country)}
              </dd>
            </div>
          )}
        </dl>

        {/* Promo code input (workspace coupons + package promo codes) */}
        <div className="space-y-1.5 pt-2 border-t border-[#E4E7EC]">
          <label className="text-xs font-medium text-[#334155] flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Promo / discount code (optional)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="e.g. BUNMI50"
              className="flex-1 px-3 py-2 text-xs uppercase font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
            <button
              type="button"
              onClick={handleApplyCoupon}
              className="px-3 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              Apply
            </button>
          </div>
          {couponMessage && (
            <p className={`text-[11px] ${appliedCoupon || appliedPackagePromo ? 'text-[#0F5C4D]' : 'text-[#B91C1B]'}`}>
              {couponMessage}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={cartItems.length === 0 && (conflicts.length > 0 || !selectedService || !selectedStaff)}
          className="w-full min-h-[42px] px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer transition-colors"
        >
          {cartItems.length > 0
            ? `Checkout ${cartItems.reduce((s, i) => s + i.qty, 0)} item(s) · ${formatMoney(cartTotal, settings.country)}`
            : copy.submitLabel}
        </button>

        {copy.depositNoticeLabel && (
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            {copy.depositNoticeLabel}
          </p>
        )}
      </aside>
    </form>
  );
};
