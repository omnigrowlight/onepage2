import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  Award,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Landmark,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Scissors,
  ShieldCheck,
  Smartphone,
  Store,
  Users,
} from 'lucide-react';
import {
  SELLING_SALON_IMAGES,
  pickSalonServiceImage,
} from '../data/sellingPageConfig';
import {
  type SplitBreakdown,
  calculateSplitBreakdown,
  formatSplitFeeBearerLabel,
} from '../utils/paystackSplit';
import {
  DEFAULT_RETURNS_POLICY_TEXT,
  DEFAULT_SPOILED_GOODS_POLICY_TEXT,
  PRODUCT_CATEGORY_META,
  formatCommissionRefundPolicy,
  formatEventPayoutSchedule,
  isFarmProduceCategory,
} from '../utils/productCategories';
import {
  type FlutterwaveSplitBreakdown,
  calculateFlutterwaveSplitBreakdown,
  formatFlutterwaveFeeBearerLabel,
} from '../utils/flutterwaveSplit';
import type {
  FashionProductDetails,
  HairProductDetails,
  HoneyProductDetails,
  MushroomProductDetails,
  OrangeProductDetails,
  ProductCategory,
  VitaminProductDetails,
} from '../types/omnigrow';

interface PublicItemCommerce {
  priceMode?: 'fixed' | 'from' | 'quote';
  cancellationTerms?: string;
  whatsappMessageTemplate?: string;
  businessTypeProfile?: 'salons' | 'caterers' | 'tradespeople' | 'coaches' | 'events' | 'sellers' | 'farmers';
  salonExtras?: {
    hairLengthOrSize?: string;
    addOns?: string;
    bufferMinutes?: number;
  };
  allowDeposit?: boolean;
  depositPercent?: number;
  allowLayBy?: boolean;
  layByDepositPercent?: number;
  layByTermDays?: number;
  allowMobileMoney?: boolean;
  allowCashOnDelivery?: boolean;
  enablePickup?: boolean;
  pickupFee?: number;
  pickupInstructions?: string;
  enablePinDelivery?: boolean;
  pinDeliveryFee?: number;
  deliveryNoteHint?: string;
  enableDistrictBusDelivery?: boolean;
  districtBusFee?: number;
  districtBusRouteHint?: string;
  allowBulkQuote?: boolean;
  category?: ProductCategory;
  hairDetails?: HairProductDetails;
  fashionDetails?: FashionProductDetails;
  vitaminDetails?: VitaminProductDetails;
  orangeDetails?: OrangeProductDetails;
  honeyDetails?: HoneyProductDetails;
  mushroomDetails?: MushroomProductDetails;
}

interface PickupLocationPublic {
  id: string;
  label: string;
  landmark?: string;
  fee: number;
}

interface CheckoutItem {
  id: string;
  kind: 'service' | 'fee_plan' | 'membership_tier' | 'event_ticket';
  name: string;
  description?: string;
  durationMinutes?: number;
  price: number;
  depositAmount?: number;
  badge?: string;
  linkedPackageSlug?: string;
  commerce?: PublicItemCommerce;
}

interface CheckoutSitePayload {
  settings: {
    businessName: string;
    slug: string;
    sector: 'school' | 'salon';
    country: 'ZA' | 'UG';
    whatsappNumber?: string;
    requireDeposit?: boolean;
    defaultDepositPercent?: number;
    payments?: {
      bankName?: string;
      mobileMoneyProvider?: string;
      mobileMoneyNumber?: string;
      collectionMode?: 'direct' | 'omnigrow_split' | 'flutterwave_split';
      splitActive?: boolean;
      flutterwaveSplitActive?: boolean;
      splitCommissionPercent?: number;
      splitGatewayFeePercent?: number;
      splitGatewayFeeFixed?: number;
      splitFeeBearer?: 'salon' | 'customer' | 'omnigrow';
      splitDepositsOnly?: boolean;
      splitVerified?: boolean;
      flutterwaveCommissionPercent?: number;
      flutterwaveGatewayFeePercent?: number;
      flutterwaveFeeBearer?: 'seller' | 'customer' | 'omnigrow';
      flutterwavePayoutChannel?: 'bank_account' | 'mobile_money';
      flutterwaveEventPayoutSchedule?: 'after_event' | 'staged';
      categoryCommissionRates?: Partial<Record<'hair_products' | 'fashion' | 'vitamins', number>>;
      commissionRefundPolicy?: 'refund_with_order' | 'keep_commission' | 'case_by_case';
      returnsPolicy?: string;
    };
    delivery?: {
      pickupLocations?: PickupLocationPublic[];
      defaultPinDeliveryFee?: number;
      districtBusEnabled?: boolean;
      defaultDistrictBusFee?: number;
      districtBusNotes?: string;
      spoiledGoodsPolicy?: string;
      mobileMoneyInstructions?: string;
    };
  };
  services?: Array<{
    id: string;
    name: string;
    price: number;
    durationMinutes?: number;
    depositAmount?: number;
    commerce?: PublicItemCommerce;
  }>;
  feePlans?: Array<{
    id: string;
    name: string;
    description?: string;
    amount: number;
    commerce?: PublicItemCommerce;
  }>;
  membershipTiers?: Array<{
    id: string;
    name: string;
    description?: string;
    billingInterval?: 'monthly' | 'annual' | 'lifetime';
    monthlyFee?: number;
    annualFee?: number;
    discountPercent?: number;
    welcomePoints?: number;
    autoIssueCertificate?: boolean;
    active?: boolean;
  }>;
  events?: Array<{
    id: string;
    title: string;
    date?: string;
    time?: string;
    venue?: string;
    capacity?: number;
    transferRule?: string;
    cancellationRule?: string;
    postponementRule?: string;
    payoutSchedule?: 'after_event' | 'staged';
    linkedPackageSlug?: string;
    types: Array<{ id: string; name: string; price: number; capacity?: number; salesStart?: string; salesEnd?: string }>;
  }>;
  reservationEngine?: {
    packages?: Array<{
      id: string;
      slug: string;
      title: string;
      subtitle?: string;
      location?: string;
      dateLabel?: string;
      active?: boolean;
    }>;
  };
}

interface CheckoutResult {
  reference: string;
  businessName: string;
  currency: string;
  originalSubtotal?: number;
  discountCode?: string;
  discountPercent?: number;
  discountAmount?: number;
  deliveryFee?: number;
  deliveryMode?: 'none' | 'pickup' | 'pin';
  pickupPointLabel?: string;
  mapPinUrl?: string;
  landmark?: string;
  subtotal: number;
  depositDue: number;
  balanceLater: number;
  paymentPlan?: 'full' | 'deposit' | 'lay_by';
  layByDueDate?: string;
  paymentMethod: string;
  momoPhone?: string;
  collectionMode?: 'direct' | 'omnigrow_split' | 'flutterwave_split';
  paystackConfigured?: boolean;
  flutterwaveConfigured?: boolean;
  sellerReturnsPolicy?: string;
  spoiledGoodsPolicy?: string;
  commissionRefundPolicy?: 'refund_with_order' | 'keep_commission' | 'case_by_case';
  splitBreakdown?: SplitBreakdown;
  flutterwaveSplitBreakdown?: FlutterwaveSplitBreakdown;
  membershipPendingApproval?: boolean;
  eventTicketsPendingApproval?: boolean;
  pendingTicketExpiresAt?: string;
  bankDetails?: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    branchOrSwift: string;
  };
  mobileMoneyDetails?: {
    provider?: string;
    number?: string;
    instructions?: string;
  };
  whatsappNumber?: string;
  portalAccessCode?: string;
  portalSlug?: string;
}

function money(amount: number, currency: string) {
  return `${currency === 'UGX' ? 'UGX ' : 'R'}${Math.round(amount).toLocaleString('en-ZA')}`;
}

function buildWaLink(rawPhone: string | undefined, country: 'ZA' | 'UG', text: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '').replace(/^0/, country === 'UG' ? '256' : '27');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

const SafePhoto: React.FC<{
  src: string;
  alt: string;
  fallbackLabel: string;
  className?: string;
}> = ({ src, alt, fallbackLabel, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#EAF3F1] via-[#F4F6F5] to-[#E4E7EC] flex flex-col items-center justify-center p-4 text-center">
        <Scissors className="w-6 h-6 text-[#0F5C4D]/70 mb-1.5" />
        <span className="text-xs font-medium text-[#334155]">{fallbackLabel}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const OnePageCheckoutView: React.FC<{
  slug: string;
  onExit?: () => void;
  onOpenPortal?: (slug: string, code?: string) => void;
}> = ({ slug, onExit, onOpenPortal }) => {
  const cleanSlug = decodeURIComponent(slug || '').trim();
  const [site, setSite] = useState<CheckoutSitePayload | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'eft' | 'momo'>('card');
  const [momoPhone, setMomoPhone] = useState('');
  const [paymentPlan, setPaymentPlan] = useState<'full' | 'deposit' | 'lay_by'>('full');
  const [deliveryMode, setDeliveryMode] = useState<'none' | 'pickup' | 'pin' | 'district_bus'>('none');
  const [pickupPointId, setPickupPointId] = useState('');
  const [mapPinUrl, setMapPinUrl] = useState('');
  const [landmark, setLandmark] = useState('');
  const [districtRoute, setDistrictRoute] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkOrg, setBulkOrg] = useState('');
  const [bulkProduct, setBulkProduct] = useState('');
  const [bulkQty, setBulkQty] = useState('');
  const [bulkRoute, setBulkRoute] = useState('');
  const [bulkSentRef, setBulkSentRef] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountPercent: number; label: string } | null>(null);
  const [promoMsg, setPromoMsg] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckoutResult | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    if (!cleanSlug) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    fetch(`/api/public/site/${encodeURIComponent(cleanSlug)}`)
      .then((r) => {
        if (r.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((d: CheckoutSitePayload | null) => {
        if (!active || !d) return;
        setSite(d);
        const firstId =
          d.services?.[0]?.id ||
          d.feePlans?.[0]?.id ||
          d.membershipTiers?.find((t) => t.active !== false)?.id;
        if (firstId) setQuantities({ [firstId]: 1 });
        if (d.settings.country === 'UG') setPaymentMethod('momo');
        if (d.settings.requireDeposit) setPaymentPlan('deposit');
      })
      .catch(() => {
        if (active) setError('Could not load store catalog. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cleanSlug]);

  const catalog: CheckoutItem[] = useMemo(() => {
    if (!site) return [];
    const svcs: CheckoutItem[] = (site.services ?? []).map((s) => ({
      id: s.id,
      kind: 'service',
      name: s.name,
      durationMinutes: Number(s.durationMinutes) || undefined,
      price: Number(s.price) || 0,
      depositAmount: Number(s.depositAmount) || 0,
      commerce: s.commerce,
    }));
    const plans: CheckoutItem[] = (site.feePlans ?? []).map((p) => ({
      id: p.id,
      kind: 'fee_plan',
      name: p.name,
      description: p.description,
      price: Number(p.amount) || 0,
      commerce: p.commerce,
    }));
    const tiers: CheckoutItem[] = (site.membershipTiers ?? [])
      .filter((t) => t.active !== false)
      .map((t) => {
        const interval = t.billingInterval || 'monthly';
        const price =
          interval === 'annual' && (t.annualFee ?? 0) > 0
            ? Number(t.annualFee)
            : Number(t.monthlyFee || t.annualFee || 0);
        const perks = [
          t.discountPercent ? `${t.discountPercent}% off` : '',
          t.welcomePoints ? `${t.welcomePoints} pts` : '',
          t.autoIssueCertificate ? 'Certificate' : '',
        ].filter(Boolean);
        return {
          id: t.id,
          kind: 'membership_tier',
          name: `${t.name} (${interval})`,
          description: t.description || (perks.length ? perks.join(' · ') : undefined),
          price,
          badge: 'Membership',
        };
      });
    const events: CheckoutItem[] = (site.events ?? []).flatMap((ev) =>
      (ev.types ?? []).map((t) => {
        const salesWindow =
          t.salesStart || t.salesEnd
            ? `Sales: ${t.salesStart || 'now'} → ${t.salesEnd || 'event day'}`
            : '';
        const rules = [
          ev.transferRule ? `Transfers: ${ev.transferRule}` : '',
          ev.cancellationRule ? `Cancellation: ${ev.cancellationRule}` : '',
          ev.postponementRule ? `Postponement: ${ev.postponementRule}` : '',
          ev.payoutSchedule ? formatEventPayoutSchedule(ev.payoutSchedule) : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return {
          id: `evt:${ev.id}:${t.id}`,
          kind: 'event_ticket' as const,
          name: `${ev.title} — ${t.name}`,
          description:
            [
              [ev.date, ev.time, ev.venue].filter(Boolean).join(' · ') || 'Event ticket',
              ev.capacity && ev.capacity > 0 ? `Event cap: ${ev.capacity}` : '',
              salesWindow,
              rules,
            ]
              .filter(Boolean)
              .join(' | '),
          price: Number(t.price) || 0,
          badge: 'Event',
          linkedPackageSlug: ev.linkedPackageSlug || undefined,
        };
      })
    );
    return [...svcs, ...plans, ...tiers, ...events];
  }, [site]);

  const activePackages = useMemo(
    () => (site?.reservationEngine?.packages ?? []).filter((p) => p.active !== false),
    [site]
  );

  const isSalon = site?.settings.sector === 'salon';
  const country = site?.settings.country === 'UG' ? 'UG' : 'ZA';
  const currency = country === 'UG' ? 'UGX' : 'ZAR';
  const countryLabel = country === 'UG' ? 'Uganda' : 'South Africa';

  const selectedItems = useMemo(
    () =>
      catalog
        .map((item) => ({ ...item, qty: quantities[item.id] ?? 0 }))
        .filter((i) => i.qty > 0),
    [catalog, quantities]
  );

  const lowestPrice = useMemo(() => {
    const positive = catalog.map((c) => c.price).filter((p) => p > 0);
    return positive.length > 0 ? Math.min(...positive) : 0;
  }, [catalog]);

  const hasAnyDeposit = useMemo(
    () =>
      Boolean(site?.settings.requireDeposit) ||
      catalog.some((i) => (i.depositAmount ?? 0) > 0 || i.commerce?.allowDeposit),
    [site, catalog]
  );

  const mainCtaLabel = hasAnyDeposit
    ? isSalon
      ? 'Book & pay deposit'
      : 'Pay deposit'
    : isSalon
    ? 'Book appointment'
    : 'Order now';

  const validatePromo = async (codeRaw: string) => {
    const clean = codeRaw.trim().toUpperCase();
    if (!clean) {
      setAppliedPromo(null);
      setPromoMsg('');
      return;
    }
    setPromoLoading(true);
    setPromoMsg('');
    try {
      const res = await fetch('/api/public/checkout/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant: cleanSlug, promoCode: clean }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d?.valid) {
        setAppliedPromo(null);
        setPromoMsg(d?.error || 'Promo code not found or inactive.');
        return;
      }
      setAppliedPromo({
        code: String(d.code),
        discountPercent: Number(d.discountPercent) || 0,
        label: String(d.label || 'Promo discount'),
      });
      setPromoInput(String(d.code));
      setPromoMsg('');
    } catch {
      setPromoMsg('Could not validate promo code.');
    } finally {
      setPromoLoading(false);
    }
  };

  useEffect(() => {
    const qs = window.location.hash.split('?')[1] || '';
    const preset = new URLSearchParams(qs).get('promo');
    if (preset && cleanSlug) {
      setPromoInput(preset.toUpperCase());
      void validatePromo(preset);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanSlug]);

  const rawSubtotal = useMemo(
    () => Math.round(selectedItems.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100,
    [selectedItems]
  );

  const discountAmount = useMemo(
    () => (appliedPromo ? Math.round(((rawSubtotal * appliedPromo.discountPercent) / 100) * 100) / 100 : 0),
    [rawSubtotal, appliedPromo]
  );

  const pickupLocations = site?.settings.delivery?.pickupLocations ?? [];
  const defaultPinFee = Number(site?.settings.delivery?.defaultPinDeliveryFee) || 0;
  const anyItemOffersPickup = useMemo(
    () => catalog.some((i) => i.commerce?.enablePickup) || pickupLocations.length > 0,
    [catalog, pickupLocations.length]
  );
  const anyItemOffersPinDelivery = useMemo(
    () => catalog.some((i) => i.commerce?.enablePinDelivery),
    [catalog]
  );
  const anyItemOffersDistrictBus = useMemo(
    () =>
      Boolean(site?.settings.delivery?.districtBusEnabled) ||
      catalog.some((i) => i.commerce?.enableDistrictBusDelivery),
    [catalog, site?.settings.delivery?.districtBusEnabled]
  );
  const anyItemOffersBulkQuote = useMemo(
    () => catalog.some((i) => i.commerce?.allowBulkQuote || isFarmProduceCategory(i.commerce?.category)),
    [catalog]
  );
  const hasFarmProduce = useMemo(
    () => catalog.some((i) => isFarmProduceCategory(i.commerce?.category)),
    [catalog]
  );
  const defaultDistrictBusFee = Number(site?.settings.delivery?.defaultDistrictBusFee) || 0;
  const offersPickup = useMemo(
    () => selectedItems.some((i) => i.commerce?.enablePickup) || pickupLocations.length > 0,
    [selectedItems, pickupLocations.length]
  );
  const offersPinDelivery = useMemo(
    () => selectedItems.some((i) => i.commerce?.enablePinDelivery),
    [selectedItems]
  );
  const offersDeposit = useMemo(
    () =>
      Boolean(site?.settings.requireDeposit) ||
      selectedItems.some((i) => (i.depositAmount ?? 0) > 0 || i.commerce?.allowDeposit),
    [site, selectedItems]
  );
  const offersLayBy = useMemo(
    () => selectedItems.some((i) => i.commerce?.allowLayBy),
    [selectedItems]
  );
  const layByMeta = useMemo(() => {
    const layItems = selectedItems.filter((i) => i.commerce?.allowLayBy);
    if (layItems.length === 0) return { pct: 25, days: 60 };
    const pcts = layItems.map((i) => Number(i.commerce?.layByDepositPercent)).filter((n) => n >= 10 && n <= 90);
    const days = layItems.map((i) => Number(i.commerce?.layByTermDays)).filter((n) => n >= 7 && n <= 365);
    return {
      pct: pcts.length > 0 ? Math.max(...pcts) : 25,
      days: days.length > 0 ? Math.max(...days) : 60,
    };
  }, [selectedItems]);
  const mobileMoneyAllowed = useMemo(
    () => selectedItems.length === 0 || selectedItems.some((i) => i.commerce?.allowMobileMoney !== false),
    [selectedItems]
  );

  const deliveryFee = useMemo(() => {
    if (deliveryMode === 'pickup') {
      const matched = pickupLocations.find((p) => p.id === pickupPointId);
      if (matched) return Math.max(0, Number(matched.fee) || 0);
      const itemFees = selectedItems
        .map((i) => Number(i.commerce?.pickupFee))
        .filter((n) => Number.isFinite(n) && n >= 0);
      return itemFees.length > 0 ? Math.max(...itemFees) : 0;
    }
    if (deliveryMode === 'pin') {
      const itemFees = selectedItems
        .map((i) => Number(i.commerce?.pinDeliveryFee))
        .filter((n) => Number.isFinite(n) && n >= 0);
      return itemFees.length > 0 ? Math.max(...itemFees) : defaultPinFee;
    }
    if (deliveryMode === 'district_bus') {
      const itemFees = selectedItems
        .map((i) => Number(i.commerce?.districtBusFee))
        .filter((n) => Number.isFinite(n) && n >= 0);
      return itemFees.length > 0 ? Math.max(...itemFees) : defaultDistrictBusFee;
    }
    return 0;
  }, [deliveryMode, pickupLocations, pickupPointId, selectedItems, defaultPinFee, defaultDistrictBusFee]);

  const itemsAfterDiscount = Math.max(0, Math.round((rawSubtotal - discountAmount) * 100) / 100);
  const subtotal = Math.round((itemsAfterDiscount + deliveryFee) * 100) / 100;

  const effectivePlan: 'full' | 'deposit' | 'lay_by' =
    paymentPlan === 'lay_by' && offersLayBy
      ? 'lay_by'
      : paymentPlan === 'deposit' && offersDeposit
      ? 'deposit'
      : site?.settings.requireDeposit && offersDeposit && paymentPlan !== 'full'
      ? 'deposit'
      : 'full';

  const depositDue = useMemo(() => {
    if (effectivePlan === 'lay_by') {
      return Math.round(((subtotal * layByMeta.pct) / 100) * 100) / 100;
    }
    if (effectivePlan === 'deposit') {
      const itemDeposits = selectedItems.reduce((sum, i) => {
        if ((i.depositAmount ?? 0) > 0) return sum + (i.depositAmount ?? 0) * i.qty;
        const pct = Number(i.commerce?.depositPercent);
        if (i.commerce?.allowDeposit && Number.isFinite(pct) && pct >= 5 && pct <= 95) {
          return sum + Math.round(((i.price * i.qty * pct) / 100) * 100) / 100;
        }
        return sum;
      }, 0);
      if (itemDeposits > 0 && itemDeposits <= subtotal) return itemDeposits;
      const pct = Number(site?.settings.defaultDepositPercent) || 0;
      if (pct > 0 && pct < 100) return Math.round((subtotal * pct) / 100);
    }
    return subtotal;
  }, [effectivePlan, layByMeta, site, selectedItems, subtotal]);

  const balanceLater = Math.max(0, Math.round((subtotal - depositDue) * 100) / 100);

  const setQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(50, (prev[id] ?? 0) + delta));
      return { ...prev, [id]: next };
    });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (selectedItems.length === 0) {
      setError('Select at least one service or package to check out.');
      return;
    }
    if (deliveryMode === 'pin' && !mapPinUrl.trim() && !landmark.trim()) {
      setError('Add a map pin link or describe a nearby landmark for delivery.');
      return;
    }
    if (deliveryMode === 'district_bus' && !districtRoute.trim()) {
      setError('Enter the destination district or bus park for parcel delivery.');
      return;
    }
    if (!consent) {
      setError('Please confirm consent to continue.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: cleanSlug,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          preferredDate,
          notes: notes.trim(),
          paymentMethod,
          paymentPlan: effectivePlan,
          momoPhone: paymentMethod === 'momo' ? momoPhone.trim() : undefined,
          deliveryOption:
            deliveryMode === 'none'
              ? { mode: 'none' }
              : deliveryMode === 'pickup'
              ? {
                  mode: 'pickup',
                  pickupPointId: pickupPointId || undefined,
                  recipientName: recipientName.trim() || undefined,
                  recipientPhone: recipientPhone.trim() || undefined,
                }
              : deliveryMode === 'district_bus'
              ? {
                  mode: 'district_bus',
                  districtRoute: districtRoute.trim() || undefined,
                  landmark: landmark.trim() || undefined,
                  recipientName: recipientName.trim() || undefined,
                  recipientPhone: recipientPhone.trim() || undefined,
                }
              : {
                  mode: 'pin',
                  mapPinUrl: mapPinUrl.trim() || undefined,
                  landmark: landmark.trim() || undefined,
                  recipientName: recipientName.trim() || undefined,
                  recipientPhone: recipientPhone.trim() || undefined,
                },
          paymentRef: paymentRef.trim(),
          promoCode: appliedPromo?.code || '',
          consent: true,
          items: selectedItems.map((i) => ({ id: i.id, qty: i.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not complete checkout. Please try again.');
        return;
      }
      setResult(data as CheckoutResult);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const serviceAreaSummary = useMemo(() => {
    if (pickupLocations.length > 0) {
      return pickupLocations
        .slice(0, 2)
        .map((l) => l.label)
        .join(' · ');
    }
    if (anyItemOffersPinDelivery) return `${countryLabel} · Pin delivery & studio`;
    return `${countryLabel}`;
  }, [pickupLocations, anyItemOffersPinDelivery, countryLabel]);

  const directWaHref = buildWaLink(
    site?.settings.whatsappNumber,
    country,
    `Hi ${site?.settings.businessName || ''}, I viewed your booking page and have a question before ordering.`
  );

  const featuredItems = catalog.slice(0, 6);

  const isSplitDeposits =
    country === 'ZA' && Boolean(site?.settings.payments?.splitActive);
  const showSplitForOrder =
    isSplitDeposits &&
    depositDue > 0 &&
    (effectivePlan === 'deposit' || effectivePlan === 'lay_by' || balanceLater > 0);
  const liveSplitBreakdown = useMemo(() => {
    if (!showSplitForOrder) return null;
    const p = site?.settings.payments;
    const primaryCat = selectedItems[0]?.commerce?.category;
    const categoryRate =
      primaryCat === 'hair_products' || primaryCat === 'fashion' || primaryCat === 'vitamins'
        ? p?.categoryCommissionRates?.[primaryCat]
        : undefined;
    return calculateSplitBreakdown({
      depositAmount: depositDue,
      commissionPercent: categoryRate ?? p?.splitCommissionPercent ?? 5,
      gatewayFeePercent: p?.splitGatewayFeePercent ?? 2.9,
      gatewayFeeFixed: p?.splitGatewayFeeFixed ?? 1,
      feeBearer: p?.splitFeeBearer ?? 'salon',
    });
  }, [showSplitForOrder, depositDue, site?.settings.payments, selectedItems]);
  const sellerReturnsText =
    site?.settings.payments?.returnsPolicy?.trim() || DEFAULT_RETURNS_POLICY_TEXT;
  const spoiledGoodsText =
    site?.settings.delivery?.spoiledGoodsPolicy?.trim() || DEFAULT_SPOILED_GOODS_POLICY_TEXT;
  const isFlutterwaveSplit =
    country === 'UG' && Boolean(site?.settings.payments?.flutterwaveSplitActive);
  const liveFlutterwaveBreakdown = useMemo(() => {
    if (!isFlutterwaveSplit || depositDue <= 0) return null;
    const p = site?.settings.payments;
    return calculateFlutterwaveSplitBreakdown({
      amountUgx: depositDue,
      commissionPercent: p?.flutterwaveCommissionPercent ?? 5,
      gatewayFeePercent: p?.flutterwaveGatewayFeePercent ?? 3,
      feeBearer: p?.flutterwaveFeeBearer ?? 'seller',
    });
  }, [isFlutterwaveSplit, depositDue, site?.settings.payments]);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href={`#/checkout/${encodeURIComponent(cleanSlug)}`}
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 truncate max-w-[220px]"
          >
            {site?.settings.businessName || 'Selling Page'}
          </a>

          {!result && !notFound && !loading && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
              <button
                type="button"
                onClick={() => scrollToSection('services')}
                className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSalon ? 'Services' : 'Offerings'}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('proof')}
                className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Proof
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('delivery-pay')}
                className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Delivery &amp; pay
              </button>
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Exit
                </button>
              )}
            </nav>
          )}

          <div className="flex items-center gap-3 shrink-0">
            {!result && !notFound && !loading ? (
              <button
                type="button"
                onClick={() => scrollToSection('order-form')}
                className="min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {mainCtaLabel}
              </button>
            ) : onExit ? (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {loading ? (
          <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading selling page…
          </div>
        ) : notFound ? (
          <div className="max-w-md mx-auto bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#0F172A]">Selling page not found</h1>
            <p className="text-sm text-[#64748B]">
              No active workspace matches <strong className="font-mono">{cleanSlug || '(empty)'}</strong>.
            </p>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Back to OmniGrow
              </button>
            )}
          </div>
        ) : result ? (
          <div className="max-w-xl mx-auto bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0 mt-0.5" />
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">Order confirmed</h1>
                <p className="text-sm text-[#64748B] mt-1">
                  Reference <strong className="font-mono text-[#0F172A]">{result.reference}</strong> · Saved directly to {result.businessName} CRM.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Order total</span>
                <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{money(result.subtotal, result.currency)}</span>
              </div>
              {result.discountAmount && result.discountAmount > 0 ? (
                <div className="flex justify-between text-[#15803D]">
                  <span>Promo {result.discountCode} (-{result.discountPercent}%)</span>
                  <span className="font-mono tabular-nums">-{money(result.discountAmount, result.currency)}</span>
                </div>
              ) : null}
              {result.deliveryFee && result.deliveryFee > 0 ? (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">
                    {result.deliveryMode === 'pickup' ? 'Pickup fee' : 'Pin delivery fee'}
                  </span>
                  <span className="font-mono tabular-nums text-[#0F172A]">{money(result.deliveryFee, result.currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-2 border-t border-[#E4E7EC]">
                <span className="text-[#0F172A] font-medium">
                  {result.paymentPlan === 'lay_by'
                    ? 'Lay-by deposit due now'
                    : result.paymentPlan === 'deposit' && result.balanceLater > 0
                    ? 'Deposit due now'
                    : 'Due now'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#0F5C4D]">{money(result.depositDue, result.currency)}</span>
              </div>
              {result.balanceLater > 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-[#64748B]">
                    Balance later{result.layByDueDate ? ` (by ${result.layByDueDate})` : ''}
                  </span>
                  <span className="font-mono tabular-nums text-[#0F172A]">{money(result.balanceLater, result.currency)}</span>
                </div>
              )}
              {result.deliveryMode === 'pickup' && result.pickupPointLabel && (
                <div className="pt-2 border-t border-[#E4E7EC] flex justify-between gap-3 text-xs">
                  <span className="text-[#64748B]">Pickup point</span>
                  <span className="font-medium text-[#0F172A] text-right">{result.pickupPointLabel}</span>
                </div>
              )}
              {result.deliveryMode === 'pin' && (result.landmark || result.mapPinUrl) && (
                <div className="pt-2 border-t border-[#E4E7EC] space-y-1 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-[#64748B]">Delivery</span>
                    <span className="font-medium text-[#0F172A] text-right">
                      {result.landmark || 'Map pin shared'}
                    </span>
                  </div>
                  {result.mapPinUrl && (
                    <a
                      href={result.mapPinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1"
                    >
                      Open map pin
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
              {result.portalSlug && (
                <div className="pt-2 border-t border-[#E4E7EC] text-xs text-[#475569]">
                  To view your booking or receipt later, open the customer portal and tap <strong>Send me a code</strong> for a one-time 6-digit code.
                </div>
              )}
            </div>

            {(result.membershipPendingApproval || result.eventTicketsPendingApproval) && (
              <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#FCD34D] p-4 space-y-1 text-xs text-[#92400E]">
                {result.membershipPendingApproval && (
                  <p>
                    <strong>Membership awaiting approval:</strong> Your member card and certificate will activate as soon as staff verify your payment.
                  </p>
                )}
                {result.eventTicketsPendingApproval && (
                  <p>
                    <strong>Event ticket awaiting payment confirmation:</strong> QR tickets are issued only after payment is confirmed. Uploading proof of payment does not release a ticket until staff verify funds arrived, and unpaid pending holds expire automatically{result.pendingTicketExpiresAt ? ` (${new Date(result.pendingTicketExpiresAt).toLocaleString()})` : ''} so they do not block capacity.
                  </p>
                )}
              </div>
            )}

            {result.paymentMethod === 'momo' && result.mobileMoneyDetails?.number && (
              <div className="rounded-xl bg-[#EAF3F1]/60 border border-[#C6DDD7] p-4 space-y-1 text-xs text-[#0F172A]">
                <p className="font-semibold">
                  Mobile Money payment instructions
                  {result.mobileMoneyDetails.provider ? ` (${result.mobileMoneyDetails.provider})` : ''}
                </p>
                <p className="font-mono tabular-nums">Send to: {result.mobileMoneyDetails.number}</p>
                <p className="text-[#475569]">
                  Reference: <strong className="font-mono">{result.reference}</strong>
                </p>
                {result.mobileMoneyDetails.instructions && (
                  <p className="text-[#475569]">{result.mobileMoneyDetails.instructions}</p>
                )}
              </div>
            )}

            {result.collectionMode === 'flutterwave_split' && result.flutterwaveSplitBreakdown ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] p-4 space-y-2.5 text-xs text-[#0F172A]">
                <p className="font-semibold text-[#0F5C4D]">
                  UGX split payment via Flutterwave ({result.businessName})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div>
                    <p className="text-[#64748B]">Customer pays</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.flutterwaveSplitBreakdown.customerPayment, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">OmniGrow ({result.flutterwaveSplitBreakdown.commissionPercent}%)</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.flutterwaveSplitBreakdown.commissionAmount, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Est. Flutterwave fee</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.flutterwaveSplitBreakdown.gatewayFeeAmount, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Seller receives (est.)</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0F5C4D]">
                      {money(result.flutterwaveSplitBreakdown.sellerNetShare, result.currency)}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B] pt-1 border-t border-[#E4E7EC]">
                  {formatFlutterwaveFeeBearerLabel(result.flutterwaveSplitBreakdown.feeBearer)}
                  {!result.flutterwaveConfigured
                    ? ' · Live online split checkout opens once Flutterwave approval and server keys are active.'
                    : ''}
                </p>
                {result.spoiledGoodsPolicy && (
                  <p className="text-[11px] text-[#475569] pt-1 border-t border-[#E4E7EC]">
                    <strong>Spoiled goods:</strong> {result.spoiledGoodsPolicy}
                  </p>
                )}
              </div>
            ) : result.collectionMode === 'omnigrow_split' && result.splitBreakdown ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] p-4 space-y-2.5 text-xs text-[#0F172A]">
                <p className="font-semibold text-[#0F5C4D]">
                  Split deposit via Paystack ({result.businessName})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div>
                    <p className="text-[#64748B]">Customer pays</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.splitBreakdown.customerPayment, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">OmniGrow ({result.splitBreakdown.commissionPercent}%)</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.splitBreakdown.commissionAmount, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Est. Paystack fee</p>
                    <p className="font-mono tabular-nums font-semibold">
                      {money(result.splitBreakdown.gatewayFeeAmount, result.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Business receives (est.)</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0F5C4D]">
                      {money(result.splitBreakdown.salonNetShare, result.currency)}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B] pt-1 border-t border-[#E4E7EC]">
                  {formatSplitFeeBearerLabel(result.splitBreakdown.feeBearer)} · Deposits are split through Paystack instead of being paid into OmniGrow&apos;s bank account.
                  {result.commissionRefundPolicy
                    ? ` ${formatCommissionRefundPolicy(result.commissionRefundPolicy)}`
                    : ''}
                  {!result.paystackConfigured
                    ? ' Live online checkout opens once Paystack approval and server keys are active.'
                    : ''}
                </p>
                <p className="text-[11px] text-[#475569] pt-1 border-t border-[#E4E7EC]">
                  <strong>Seller:</strong> {result.businessName} · <strong>Returns:</strong>{' '}
                  {result.sellerReturnsPolicy || DEFAULT_RETURNS_POLICY_TEXT}
                </p>
              </div>
            ) : (
              result.bankDetails?.accountNumber &&
              result.paymentMethod !== 'momo' && (
                <div className="rounded-xl bg-[#EAF3F1]/50 border border-[#C6DDD7] p-4 space-y-1 text-xs text-[#0F172A]">
                  <p className="font-semibold">Bank / EFT payment instructions (direct to {result.businessName})</p>
                  <p>{result.bankDetails.bankName} · {result.bankDetails.accountName}</p>
                  <p className="font-mono tabular-nums">Acc: {result.bankDetails.accountNumber} · Branch/SWIFT: {result.bankDetails.branchOrSwift}</p>
                  <p className="text-[#475569]">Use reference: <strong className="font-mono">{result.reference}</strong></p>
                  <p className="text-[11px] text-[#475569] pt-1.5 mt-1 border-t border-[#C6DDD7]">
                    <strong>Seller:</strong> {result.businessName} · <strong>Returns:</strong>{' '}
                    {result.sellerReturnsPolicy || DEFAULT_RETURNS_POLICY_TEXT}
                  </p>
                </div>
              )
            )}

            <div className="flex flex-wrap gap-3">
              {onOpenPortal && result.portalSlug && (
                <button
                  type="button"
                  onClick={() => onOpenPortal(result.portalSlug!)}
                  className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Open my customer portal
                </button>
              )}
              {result.whatsappNumber && (
                <a
                  href={
                    buildWaLink(
                      result.whatsappNumber,
                      country,
                      `Hi ${result.businessName}, I placed order ${result.reference} (${result.paymentPlan === 'lay_by' ? 'Lay-by' : result.paymentPlan === 'deposit' ? 'Deposit' : 'Full'}) for ${money(result.depositDue, result.currency)}${result.deliveryMode === 'pickup' && result.pickupPointLabel ? ` · Pickup: ${result.pickupPointLabel}` : result.deliveryMode === 'pin' && result.landmark ? ` · Delivery: ${result.landmark}` : ''}.`
                    ) || '#'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
                >
                  Send proof on WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-16 sm:space-y-20">
            {/* 1. What you sell, where you serve, "from" price + 2. One main button */}
            <section className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <div className="space-y-3">
                  <p className="text-sm text-[#475569]">
                    {isSalon ? 'Salon & beauty booking page' : 'Direct selling page'}
                    <span aria-hidden="true"> · </span>
                    {serviceAreaSummary}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.08] text-balance">
                    {site?.settings.businessName}
                  </h1>
                  <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl">
                    {isSalon
                      ? 'Book your service online, lock in your chair with a deposit, and confirm payment straight over WhatsApp.'
                      : 'Choose what you need below, pick collection or delivery, and send your order straight into our booking desk.'}
                  </p>
                </div>

                {lowestPrice > 0 && (
                  <div className="flex items-baseline gap-3 pt-1">
                    <span className="text-sm text-[#64748B]">Starting from</span>
                    <span className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0F172A]">
                      {money(lowestPrice, currency)}
                    </span>
                    {hasAnyDeposit && (
                      <span className="text-sm text-[#0F5C4D] font-medium">
                        · Deposit option available
                      </span>
                    )}
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('order-form')}
                    className="min-h-[48px] px-7 py-3 text-sm sm:text-base font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    {mainCtaLabel}
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>

                <div className="pt-2 border-t border-[#E4E7EC] flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748B]">
                  <span>Saved straight to CRM</span>
                  <span aria-hidden="true">·</span>
                  <span>{country === 'UG' ? 'Mobile Money, EFT or Card' : 'EFT, Card link or Mobile Money'}</span>
                  <span aria-hidden="true">·</span>
                  <span>WhatsApp confirmation</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                {isSalon ? (
                  <div className="rounded-2xl overflow-hidden border border-[#E4E7EC] bg-white aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[380px]">
                    <SafePhoto
                      src={SELLING_SALON_IMAGES.hero}
                      alt={`${site?.settings.businessName || 'Salon'} studio interior`}
                      fallbackLabel={site?.settings.businessName || 'Salon Studio'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#E4E7EC] bg-white p-7 sm:p-10 h-full flex flex-col justify-between space-y-6">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#64748B]">Direct order summary</p>
                      <h2 className="font-display text-2xl font-semibold text-[#0F172A]">
                        {catalog.length} published {catalog.length === 1 ? 'option' : 'options'} ready to order
                      </h2>
                      <p className="text-sm text-[#475569] leading-relaxed">
                        Every submission creates a tracked order reference, saves your details with consent, and displays payment instructions immediately.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-6 pt-5 border-t border-[#E4E7EC]">
                      <div>
                        <p className="text-xs text-[#64748B]">From price</p>
                        <p className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-1">
                          {lowestPrice > 0 ? money(lowestPrice, currency) : 'Custom quote'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Serving</p>
                        <p className="text-base font-medium text-[#0F172A] mt-1">{countryLabel}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 3. A few products or services with photos */}
            <section id="services" className="scroll-mt-24 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E4E7EC]">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                    {isSalon ? 'Popular services' : 'Available options'}
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    Tap + to add directly to your order below.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#64748B]">
                  {selectedItems.reduce((sum, i) => sum + i.qty, 0)} selected · {money(rawSubtotal, currency)}
                </span>
              </div>

              {featuredItems.length === 0 ? (
                <p className="text-sm text-[#64748B] py-8">
                  No priced services or packages are published for this business yet.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {featuredItems.map((item, idx) => {
                    const qty = quantities[item.id] ?? 0;
                    const meta = [
                      item.durationMinutes ? `${item.durationMinutes} min` : '',
                      item.commerce?.allowDeposit || (item.depositAmount ?? 0) > 0 ? 'Deposit available' : '',
                      item.commerce?.allowLayBy ? `Lay-by ${item.commerce.layByDepositPercent ?? 25}%` : '',
                      item.badge || '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <article
                        key={item.id}
                        className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden flex flex-col"
                      >
                        {isSalon && (
                          <div className="aspect-[4/3] bg-[#F2F4F7] overflow-hidden">
                            <SafePhoto
                              src={pickSalonServiceImage(item.name, idx)}
                              alt={item.name}
                              fallbackLabel={item.name}
                            />
                          </div>
                        )}
                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="font-display text-lg font-semibold text-[#0F172A] leading-snug">
                                {item.name}
                              </h3>
                              <span className="font-mono tabular-nums text-base font-semibold text-[#0F5C4D] shrink-0">
                                {item.commerce?.priceMode === 'quote'
                                  ? 'Quote'
                                  : item.commerce?.priceMode === 'from'
                                  ? `From ${money(item.price, currency)}`
                                  : money(item.price, currency)}
                              </span>
                            </div>
                            {item.description && (
                              <p className="text-xs text-[#475569] leading-relaxed">{item.description}</p>
                            )}
                            {meta && <p className="text-xs text-[#64748B]">{meta}</p>}
                            {item.commerce?.salonExtras &&
                              (item.commerce.salonExtras.hairLengthOrSize ||
                                item.commerce.salonExtras.addOns ||
                                item.commerce.salonExtras.bufferMinutes) && (
                                <p className="text-[11px] text-[#475569] pt-0.5">
                                  {[
                                    item.commerce.salonExtras.hairLengthOrSize
                                      ? `Length/size: ${item.commerce.salonExtras.hairLengthOrSize}`
                                      : '',
                                    item.commerce.salonExtras.addOns
                                      ? `Add-ons: ${item.commerce.salonExtras.addOns}`
                                      : '',
                                    item.commerce.salonExtras.bufferMinutes
                                      ? `+${item.commerce.salonExtras.bufferMinutes} min buffer`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            {item.commerce?.cancellationTerms && (
                              <p className="text-[11px] text-[#64748B]">
                                Terms: {item.commerce.cancellationTerms}
                              </p>
                            )}
                            {item.commerce?.category === 'hair_products' && item.commerce.hairDetails && (
                              <p className="text-[11px] text-[#475569] pt-1">
                                {[
                                  PRODUCT_CATEGORY_META.hair_products.label,
                                  item.commerce.hairDetails.hairType,
                                  item.commerce.hairDetails.size,
                                  item.commerce.hairDetails.shade ? `Shade: ${item.commerce.hairDetails.shade}` : '',
                                  item.commerce.hairDetails.batchNumber ? `Batch: ${item.commerce.hairDetails.batchNumber}` : '',
                                  item.commerce.hairDetails.expiryDate ? `Exp: ${item.commerce.hairDetails.expiryDate}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                            {item.commerce?.category === 'fashion' && item.commerce.fashionDetails && (
                              <div className="text-[11px] text-[#475569] pt-1 space-y-0.5">
                                <p>
                                  {[
                                    PRODUCT_CATEGORY_META.fashion.label,
                                    item.commerce.fashionDetails.colour,
                                    item.commerce.fashionDetails.variants?.length
                                      ? `${item.commerce.fashionDetails.variants.reduce((s, v) => s + (v.stock || 0), 0)} in stock`
                                      : '',
                                    item.commerce.fashionDetails.madeToOrderDepositPercent
                                      ? `Made-to-order ${item.commerce.fashionDetails.madeToOrderDepositPercent}% deposit`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                                {item.commerce.fashionDetails.sizeChart && (
                                  <p className="text-[#64748B]">Sizes: {item.commerce.fashionDetails.sizeChart}</p>
                                )}
                                {item.commerce.fashionDetails.exchangePolicy && (
                                  <p className="text-[#64748B]">Exchanges: {item.commerce.fashionDetails.exchangePolicy}</p>
                                )}
                              </div>
                            )}
                            {item.commerce?.category === 'vitamins' && item.commerce.vitaminDetails && (
                              <div className="text-[11px] text-[#475569] pt-1 space-y-0.5">
                                <p>
                                  {[
                                    PRODUCT_CATEGORY_META.vitamins.label,
                                    item.commerce.vitaminDetails.expiryDate ? `Exp: ${item.commerce.vitaminDetails.expiryDate}` : '',
                                    item.commerce.vitaminDetails.supplierDetails ? `Supplier: ${item.commerce.vitaminDetails.supplierDetails}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                                {item.commerce.vitaminDetails.ingredients && (
                                  <p className="text-[#64748B]">Ingredients: {item.commerce.vitaminDetails.ingredients}</p>
                                )}
                                {item.commerce.vitaminDetails.dosageLabel && (
                                  <p className="text-[#64748B]">Dosage: {item.commerce.vitaminDetails.dosageLabel}</p>
                                )}
                                {item.commerce.vitaminDetails.warnings && (
                                  <p className="text-[#92400E]">Warnings: {item.commerce.vitaminDetails.warnings}</p>
                                )}
                                {item.commerce.vitaminDetails.disclaimerText && (
                                  <p className="text-[#64748B] italic">{item.commerce.vitaminDetails.disclaimerText}</p>
                                )}
                              </div>
                            )}
                            {item.commerce?.category === 'oranges' && item.commerce.orangeDetails && (
                              <p className="text-[11px] text-[#475569] pt-1">
                                {[
                                  PRODUCT_CATEGORY_META.oranges.label,
                                  `Per ${item.commerce.orangeDetails.sellingUnit || 'bag'}`,
                                  item.commerce.orangeDetails.grade ? `Grade: ${item.commerce.orangeDetails.grade}` : '',
                                  item.commerce.orangeDetails.harvestSeason ? `Season: ${item.commerce.orangeDetails.harvestSeason}` : '',
                                  item.commerce.orangeDetails.minWholesaleQty
                                    ? `Min wholesale: ${item.commerce.orangeDetails.minWholesaleQty}`
                                    : '',
                                  item.commerce.orangeDetails.allowPreOrder
                                    ? `Pre-order${item.commerce.orangeDetails.expectedHarvestDate ? ` (${item.commerce.orangeDetails.expectedHarvestDate})` : ''}`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                            {item.commerce?.category === 'honey' && item.commerce.honeyDetails && (
                              <div className="text-[11px] text-[#475569] pt-1 space-y-0.5">
                                <p>
                                  {[
                                    PRODUCT_CATEGORY_META.honey.label,
                                    item.commerce.honeyDetails.bottleSize,
                                    item.commerce.honeyDetails.batchNumber ? `Batch: ${item.commerce.honeyDetails.batchNumber}` : '',
                                    item.commerce.honeyDetails.bottlingDate ? `Bottled: ${item.commerce.honeyDetails.bottlingDate}` : '',
                                    item.commerce.honeyDetails.variants?.length
                                      ? `${item.commerce.honeyDetails.variants.reduce((s, v) => s + (v.stock || 0), 0)} jars in stock`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                                {item.commerce.honeyDetails.certificationStatus === 'unbs_certified' ? (
                                  <p className="text-[#0F5C4D]">
                                    UNBS certified{item.commerce.honeyDetails.certificationNote ? ` · ${item.commerce.honeyDetails.certificationNote}` : ''}
                                  </p>
                                ) : (
                                  <p className="text-[#92400E]">Check UNBS certification before retail sale in Uganda.</p>
                                )}
                              </div>
                            )}
                            {item.commerce?.category === 'mushrooms' && item.commerce.mushroomDetails && (
                              <p className="text-[11px] text-[#475569] pt-1">
                                {[
                                  item.commerce.mushroomDetails.form === 'dried' ? 'Dried mushrooms' : 'Fresh mushrooms',
                                  item.commerce.mushroomDetails.harvestDay ? `Harvest: ${item.commerce.mushroomDetails.harvestDay}` : '',
                                  item.commerce.mushroomDetails.orderCutoff ? `Order by ${item.commerce.mushroomDetails.orderCutoff}` : '',
                                  item.commerce.mushroomDetails.sameDayDelivery ? 'Same-day delivery' : '',
                                  item.commerce.mushroomDetails.sameDayPickup ? 'Same-day pickup' : '',
                                  item.commerce.mushroomDetails.shelfLifeNote,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E4E7EC]">
                            <button
                              type="button"
                              onClick={() => {
                                if (qty === 0) setQty(item.id, 1);
                                scrollToSection('order-form');
                              }}
                              className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                            >
                              {qty > 0 ? 'Go to checkout →' : 'Select & continue'}
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setQty(item.id, -1)}
                                aria-label={`Remove ${item.name}`}
                                className="w-8 h-8 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#475569] hover:border-[#0F5C4D] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-5 text-center text-sm font-mono tabular-nums font-semibold text-[#0F172A]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => setQty(item.id, 1)}
                                aria-label={`Add ${item.name}`}
                                className="w-8 h-8 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#0F5C4D] hover:bg-[#EAF3F1] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. Proof — Real work & buyer assurance */}
            <section id="proof" className="scroll-mt-24 space-y-6">
              <div className="pb-4 border-b border-[#E4E7EC]">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                  {isSalon ? 'Work preview & why clients book direct' : 'Why buyers order directly here'}
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Transparent pricing, instant order references, and direct communication with the business.
                </p>
              </div>

              {isSalon && (
                <div className="grid sm:grid-cols-3 gap-4">
                  {[
                    {
                      img: SELLING_SALON_IMAGES.braids,
                      title: 'Protective styling',
                      note: 'Sample salon gallery slot',
                    },
                    {
                      img: SELLING_SALON_IMAGES.silkPress,
                      title: 'Smooth blowout finishes',
                      note: 'Sample salon gallery slot',
                    },
                    {
                      img: SELLING_SALON_IMAGES.treatment,
                      title: 'Deep treatments & home care',
                      note: 'Sample salon gallery slot',
                    },
                  ].map((work) => (
                    <figure key={work.title} className="space-y-2">
                      <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#F2F4F7]">
                        <SafePhoto src={work.img} alt={work.title} fallbackLabel={work.title} />
                      </div>
                      <figcaption className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#0F172A]">{work.title}</span>
                        <span className="text-[#64748B]">{work.note}</span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-6 pt-2">
                {[
                  {
                    index: '01',
                    title: 'Clear deposit & total before paying',
                    detail: 'Prices, discounts, delivery fees, and deposit balances are calculated clearly before you submit.',
                  },
                  {
                    index: '02',
                    title: 'Instant reference & portal code',
                    detail: 'Every confirmed request generates a unique order reference and portal access code right away.',
                  },
                  {
                    index: '03',
                    title: `Privacy consent (${country === 'UG' ? 'Uganda DPPA' : 'POPIA'})`,
                    detail: 'Your contact details are stored only with your consent and linked directly to your booking.',
                  },
                ].map((item) => (
                  <div key={item.index} className="pt-4 border-t border-[#E4E7EC] space-y-1.5">
                    <p className="text-xs font-mono tabular-nums text-[#0F5C4D]">{item.index}</p>
                    <h3 className="text-base font-semibold text-[#0F172A]">{item.title}</h3>
                    <p className="text-sm text-[#475569] leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 5. Delivery areas, payment options & WhatsApp contact */}
            <section id="delivery-pay" className="scroll-mt-24 bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8">
              <div className="grid md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-[#E4E7EC]">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[#0F172A]">
                    <MapPin className="w-4 h-4 text-[#0F5C4D]" />
                    <h3 className="text-base font-semibold">Areas &amp; collection</h3>
                  </div>
                  {pickupLocations.length > 0 ? (
                    <ul className="space-y-2 text-sm text-[#475569]">
                      {pickupLocations.map((loc) => (
                        <li key={loc.id} className="flex justify-between gap-2">
                          <span>{loc.label}{loc.landmark ? ` — ${loc.landmark}` : ''}</span>
                          <span className="font-mono tabular-nums text-[#0F172A] shrink-0">
                            {loc.fee > 0 ? money(loc.fee, currency) : 'Free'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Serving {countryLabel}.{' '}
                      {anyItemOffersPinDelivery
                        ? `Pin/landmark delivery available${defaultPinFee > 0 ? ` from ${money(defaultPinFee, currency)}` : ''}.`
                        : anyItemOffersPickup
                        ? 'Pickup point collection available at checkout.'
                        : 'In-studio appointments and direct orders confirmed after booking.'}
                    </p>
                  )}
                </div>

                <div className="pt-6 md:pt-0 md:pl-8 space-y-3">
                  <div className="flex items-center gap-2 text-[#0F172A]">
                    <CreditCard className="w-4 h-4 text-[#0F5C4D]" />
                    <h3 className="text-base font-semibold">Payment options</h3>
                  </div>
                  <ul className="space-y-1.5 text-sm text-[#475569]">
                    {isSplitDeposits ? (
                      <>
                        <li className="text-[#0F5C4D] font-medium">
                          Online deposit split via Paystack (South Africa)
                        </li>
                        <li className="text-xs text-[#64748B]">
                          Your deposit is split automatically between {site?.settings.businessName} and OmniGrow ({site?.settings.payments?.splitCommissionPercent ?? 5}% commission).
                        </li>
                      </>
                    ) : (
                      <>
                        <li>
                          Bank / EFT
                          {site?.settings.payments?.bankName ? ` (${site.settings.payments.bankName})` : ''}
                        </li>
                        <li>
                          Mobile Money
                          {site?.settings.payments?.mobileMoneyProvider ? ` (${site.settings.payments.mobileMoneyProvider})` : ''}
                        </li>
                        <li>Card / payment link</li>
                      </>
                    )}
                    {hasAnyDeposit && (
                      <li className="text-[#0F5C4D] font-medium">
                        Deposit &amp; balance payment supported
                      </li>
                    )}
                  </ul>
                  <div className="pt-3 border-t border-[#E4E7EC] space-y-1 text-xs text-[#475569]">
                    <p>
                      <span className="font-semibold text-[#0F172A]">Seller:</span>{' '}
                      {site?.settings.businessName}
                    </p>
                    <p className="leading-relaxed">
                      <span className="font-semibold text-[#0F172A]">Returns &amp; exchanges:</span>{' '}
                      {sellerReturnsText}
                    </p>
                  </div>
                </div>

                <div className="pt-6 md:pt-0 md:pl-8 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-[#0F172A]">
                      <MessageCircle className="w-4 h-4 text-[#0F5C4D]" />
                      <h3 className="text-base font-semibold">WhatsApp contact</h3>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Have a quick question about timing, shades, allergies, or delivery before paying? Message the business directly.
                    </p>
                  </div>
                  {directWaHref ? (
                    <a
                      href={directWaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg"
                    >
                      Chat on WhatsApp
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <p className="text-xs text-[#64748B]">WhatsApp number not added yet.</p>
                  )}
                </div>
              </div>
            </section>

            {/* Working Checkout Form (synced straight to OmniGrow CRM) */}
            <section id="order-form" className="scroll-mt-24 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                    {mainCtaLabel}
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    Confirm your selection, details, and payment method. Your order lands directly in OmniGrow.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-5">
                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 sm:p-6 space-y-3.5">
                    <h3 className="text-sm font-semibold text-[#0F172A]">1. Review your selection</h3>
                    {catalog.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No priced services or fee plans are published for this business yet.</p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {catalog.map((item) => {
                          const qty = quantities[item.id] ?? 0;
                          return (
                            <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium text-[#0F172A] truncate">{item.name}</p>
                                  {item.badge && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F5C4D]">
                                      <Award className="w-3 h-3" />
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                {item.description && <p className="text-xs text-[#64748B] truncate">{item.description}</p>}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                                  <p className="text-xs font-mono tabular-nums text-[#0F5C4D]">
                                    {item.commerce?.priceMode === 'quote'
                                      ? 'Quote'
                                      : item.commerce?.priceMode === 'from'
                                      ? `From ${money(item.price, currency)}`
                                      : money(item.price, currency)}
                                  </p>
                                  {item.commerce && (
                                    <span className="text-[11px] text-[#64748B]">
                                      {[
                                        item.commerce.allowLayBy ? `Lay-by ${item.commerce.layByDepositPercent ?? 25}%` : '',
                                        item.commerce.allowDeposit || (item.depositAmount ?? 0) > 0 ? 'Deposit ok' : '',
                                        item.commerce.enablePickup ? 'Pickup' : '',
                                        item.commerce.enablePinDelivery ? 'Pin delivery' : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  )}
                                  {item.linkedPackageSlug && (
                                    <a
                                      href={`#/package/${encodeURIComponent(item.linkedPackageSlug)}`}
                                      className="text-[11px] font-medium text-[#0F5C4D] hover:underline"
                                    >
                                      View package →
                                    </a>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setQty(item.id, -1)}
                                  aria-label={`Remove ${item.name}`}
                                  className="w-8 h-8 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#475569] hover:border-[#0F5C4D] cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-6 text-center text-sm font-mono tabular-nums font-semibold text-[#0F172A]">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => setQty(item.id, 1)}
                                  aria-label={`Add ${item.name}`}
                                  className="w-8 h-8 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#0F5C4D] hover:bg-[#EAF3F1] cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {activePackages.length > 0 && (
                      <div className="pt-3 border-t border-[#E4E7EC] space-y-2">
                        <p className="text-xs font-medium text-[#475569] inline-flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#0F5C4D]" />
                          Booking an event or concierge package?
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {activePackages.map((pkg) => (
                            <a
                              key={pkg.id}
                              href={`#/package/${encodeURIComponent(pkg.slug)}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] hover:border-[#0F5C4D] text-xs font-medium text-[#0F172A]"
                            >
                              {pkg.title}
                              <ExternalLink className="w-3 h-3 text-[#0F5C4D]" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 sm:p-6 space-y-3.5">
                    <h3 className="text-sm font-semibold text-[#0F172A]">2. Your contact details</h3>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <label className="block">
                        <span className="font-medium text-[#334155]">Full name *</span>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-[#334155]">WhatsApp / Phone *</span>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={country === 'UG' ? '+256 772 000 000' : '+27 82 000 0000'}
                          className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-[#334155]">Email (for receipt)</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-[#334155]">Preferred date (optional)</span>
                        <input
                          type="date"
                          value={preferredDate}
                          onChange={(e) => setPreferredDate(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="font-medium text-[#334155]">Order notes (optional)</span>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </label>
                    </div>
                  </section>

                  {(offersPickup || offersPinDelivery || anyItemOffersDistrictBus) && (
                    <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 sm:p-6 space-y-3.5">
                      <h3 className="text-sm font-semibold text-[#0F172A]">3. Collection or delivery</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setDeliveryMode('none')}
                          className={`p-3 rounded-xl border text-xs font-medium cursor-pointer text-left ${
                            deliveryMode === 'none'
                              ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                          }`}
                        >
                          In-person / digital
                          <span className="block text-[11px] font-normal text-[#64748B] mt-0.5">No delivery fee</span>
                        </button>
                        {offersPickup && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeliveryMode('pickup');
                              if (!pickupPointId && pickupLocations[0]) setPickupPointId(pickupLocations[0].id);
                            }}
                            className={`p-3 rounded-xl border text-xs font-medium cursor-pointer text-left ${
                              deliveryMode === 'pickup'
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Store className="w-3.5 h-3.5" />
                              Pickup point
                            </span>
                            <span className="block text-[11px] font-normal text-[#64748B] mt-0.5">Shop / desk collection</span>
                          </button>
                        )}
                        {offersPinDelivery && (
                          <button
                            type="button"
                            onClick={() => setDeliveryMode('pin')}
                            className={`p-3 rounded-xl border text-xs font-medium cursor-pointer text-left ${
                              deliveryMode === 'pin'
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              Pin / landmark
                            </span>
                            <span className="block text-[11px] font-normal text-[#64748B] mt-0.5 font-mono tabular-nums">
                              {defaultPinFee > 0 ? `+${money(defaultPinFee, currency)}` : 'Zone fee applies'}
                            </span>
                          </button>
                        )}
                        {anyItemOffersDistrictBus && (
                          <button
                            type="button"
                            onClick={() => setDeliveryMode('district_bus')}
                            className={`p-3 rounded-xl border text-xs font-medium cursor-pointer text-left ${
                              deliveryMode === 'district_bus'
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                            }`}
                          >
                            District / bus parcel
                            <span className="block text-[11px] font-normal text-[#64748B] mt-0.5 font-mono tabular-nums">
                              {defaultDistrictBusFee > 0 ? `+${money(defaultDistrictBusFee, currency)}` : 'By route'}
                            </span>
                          </button>
                        )}
                      </div>

                      {deliveryMode === 'district_bus' && (
                        <div className="grid sm:grid-cols-2 gap-3 text-xs">
                          <label className="block sm:col-span-2">
                            <span className="font-medium text-[#334155]">Destination district or bus park *</span>
                            <input
                              type="text"
                              value={districtRoute}
                              onChange={(e) => setDistrictRoute(e.target.value)}
                              placeholder="e.g. Jinja main stage / Kampala Namayiba bus park"
                              className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        </div>
                      )}

                      {deliveryMode === 'pickup' && pickupLocations.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="block text-xs font-medium text-[#334155]">Choose pickup point</span>
                          <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg">
                            {pickupLocations.map((loc) => (
                              <label key={loc.id} className="p-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer">
                                <span className="flex items-start gap-2 min-w-0">
                                  <input
                                    type="radio"
                                    name="pickup-location"
                                    checked={pickupPointId === loc.id}
                                    onChange={() => setPickupPointId(loc.id)}
                                    className="mt-0.5 accent-[#0F5C4D]"
                                  />
                                  <span className="min-w-0">
                                    <span className="block font-medium text-[#0F172A]">{loc.label}</span>
                                    {loc.landmark && <span className="block text-[11px] text-[#64748B]">{loc.landmark}</span>}
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums text-[#0F5C4D] shrink-0">
                                  {loc.fee > 0 ? money(loc.fee, currency) : 'Free'}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      {deliveryMode === 'pin' && (
                        <div className="grid sm:grid-cols-2 gap-3 text-xs">
                          <label className="block sm:col-span-2">
                            <span className="font-medium text-[#334155]">Google Maps pin link (optional)</span>
                            <input
                              type="url"
                              value={mapPinUrl}
                              onChange={(e) => setMapPinUrl(e.target.value)}
                              placeholder="https://maps.google.com/?q=..."
                              className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                          <label className="block sm:col-span-2">
                            <span className="font-medium text-[#334155]">Nearby landmark / directions *</span>
                            <input
                              type="text"
                              value={landmark}
                              onChange={(e) => setLandmark(e.target.value)}
                              placeholder="e.g. Blue gate opposite Shell garage"
                              className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        </div>
                      )}

                      {deliveryMode !== 'none' && (
                        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4E7EC] text-xs">
                          <label className="block">
                            <span className="font-medium text-[#334155]">Collecting for someone else? Name (optional)</span>
                            <input
                              type="text"
                              value={recipientName}
                              onChange={(e) => setRecipientName(e.target.value)}
                              placeholder="Local recipient name"
                              className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                          <label className="block">
                            <span className="font-medium text-[#334155]">Recipient phone (optional)</span>
                            <input
                              type="tel"
                              value={recipientPhone}
                              onChange={(e) => setRecipientPhone(e.target.value)}
                              placeholder={country === 'UG' ? '+256 772 000 000' : '+27 82 000 0000'}
                              className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        </div>
                      )}
                    </section>
                  )}

                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 sm:p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {offersPickup || offersPinDelivery ? '4. Payment plan & method' : '3. Payment plan & method'}
                    </h3>

                    {(offersDeposit || offersLayBy) && (
                      <div className="space-y-1.5">
                        <span className="block text-xs font-medium text-[#334155]">How would you like to pay?</span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => setPaymentPlan('full')}
                            className={`p-2.5 rounded-xl border text-xs font-medium text-left cursor-pointer ${
                              effectivePlan === 'full'
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                            }`}
                          >
                            Pay in full
                            <span className="block text-[11px] font-mono tabular-nums font-normal mt-0.5">
                              {money(subtotal, currency)}
                            </span>
                          </button>
                          {offersDeposit && (
                            <button
                              type="button"
                              onClick={() => setPaymentPlan('deposit')}
                              className={`p-2.5 rounded-xl border text-xs font-medium text-left cursor-pointer ${
                                effectivePlan === 'deposit'
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                              }`}
                            >
                              Deposit + balance
                              <span className="block text-[11px] font-normal text-[#64748B] mt-0.5">Pay balance later</span>
                            </button>
                          )}
                          {offersLayBy && (
                            <button
                              type="button"
                              onClick={() => setPaymentPlan('lay_by')}
                              className={`p-2.5 rounded-xl border text-xs font-medium text-left cursor-pointer ${
                                effectivePlan === 'lay_by'
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                              }`}
                            >
                              Lay-by plan
                              <span className="block text-[11px] font-normal text-[#64748B] mt-0.5 tabular-nums">
                                {layByMeta.pct}% now · {layByMeta.days}d
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'card', label: 'Card / Link', icon: CreditCard, allowed: true },
                          { id: 'eft', label: 'Bank / EFT', icon: Landmark, allowed: true },
                          { id: 'momo', label: 'Mobile Money', icon: Smartphone, allowed: mobileMoneyAllowed },
                        ] as const
                      )
                        .filter((m) => m.allowed)
                        .map((m) => {
                          const Icon = m.icon;
                          const active = paymentMethod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setPaymentMethod(m.id)}
                              className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                                active
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]/40'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                              {m.label}
                            </button>
                          );
                        })}
                    </div>

                    {paymentMethod === 'momo' && (
                      <div className="p-3.5 rounded-xl bg-[#EAF3F1]/60 border border-[#C6DDD7] space-y-2 text-xs">
                        <p className="font-semibold text-[#0F5C4D]">
                          Mobile Money{site?.settings.payments?.mobileMoneyProvider ? ` · ${site.settings.payments.mobileMoneyProvider}` : ''}
                        </p>
                        {site?.settings.payments?.mobileMoneyNumber && (
                          <p className="text-[#0F172A] font-mono tabular-nums">
                            Merchant / number: {site.settings.payments.mobileMoneyNumber}
                          </p>
                        )}
                        {site?.settings.delivery?.mobileMoneyInstructions && (
                          <p className="text-[#475569]">{site.settings.delivery.mobileMoneyInstructions}</p>
                        )}
                        <label className="block">
                          <span className="font-medium text-[#334155]">Your Mobile Money number (for verification)</span>
                          <input
                            type="tel"
                            value={momoPhone}
                            onChange={(e) => setMomoPhone(e.target.value)}
                            placeholder={phone || (country === 'UG' ? '+256 772 000 000' : '+27 82 000 0000')}
                            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#C6DDD7] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                      </div>
                    )}

                    <label className="block text-xs">
                      <span className="font-medium text-[#334155]">Payment reference (if already paid)</span>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="Optional EFT / MoMo / Card ref"
                        className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                  </section>
                </div>

                {/* Sticky order summary */}
                <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E4E7EC] rounded-2xl p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Order summary</h3>
                  {selectedItems.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Select at least one item to calculate your total.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {selectedItems.map((i) => (
                        <div key={i.id} className="flex justify-between gap-2">
                          <span className="text-[#334155]">{i.name} × {i.qty}</span>
                          <span className="font-mono tabular-nums font-medium text-[#0F172A]">{money(i.price * i.qty, currency)}</span>
                        </div>
                      ))}
                      <div className="pt-3 border-t border-[#E4E7EC] space-y-2">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                            placeholder="Promo code"
                            aria-label="Promo code"
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono uppercase border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                          {appliedPromo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAppliedPromo(null);
                                setPromoInput('');
                                setPromoMsg('');
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#64748B] border border-[#E4E7EC] rounded-lg hover:text-[#0F172A] cursor-pointer"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={promoLoading || !promoInput.trim()}
                              onClick={() => validatePromo(promoInput)}
                              className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg disabled:opacity-60 cursor-pointer"
                            >
                              {promoLoading ? '…' : 'Apply'}
                            </button>
                          )}
                        </div>
                        {promoMsg && <p className="text-[11px] text-[#B91C1C]">{promoMsg}</p>}
                        {appliedPromo && (
                          <div className="flex justify-between text-[#15803D]">
                            <span>{appliedPromo.code} (-{appliedPromo.discountPercent}%)</span>
                            <span className="font-mono tabular-nums">-{money(discountAmount, currency)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Subtotal</span>
                          <span className="font-mono tabular-nums font-medium text-[#0F172A]">{money(rawSubtotal, currency)}</span>
                        </div>
                        {deliveryMode !== 'none' && (
                          <div className="flex justify-between">
                            <span className="text-[#64748B]">
                              {deliveryMode === 'pickup' ? 'Pickup point' : 'Pin / landmark delivery'}
                            </span>
                            <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                              {deliveryFee > 0 ? money(deliveryFee, currency) : 'Free'}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm font-semibold pt-2 border-t border-[#E4E7EC]">
                          <span className="text-[#0F172A]">
                            {effectivePlan === 'lay_by'
                              ? 'Lay-by deposit today'
                              : effectivePlan === 'deposit' && balanceLater > 0
                              ? 'Deposit today'
                              : 'Due today'}
                          </span>
                          <span className="font-mono tabular-nums text-[#0F5C4D]">{money(depositDue, currency)}</span>
                        </div>
                        {balanceLater > 0 && (
                          <div className="flex justify-between text-[11px] text-[#64748B]">
                            <span>
                              Remaining balance
                              {effectivePlan === 'lay_by' ? ` (${layByMeta.days}d lay-by)` : ''}
                            </span>
                            <span className="font-mono tabular-nums">{money(balanceLater, currency)}</span>
                          </div>
                        )}
                        {liveSplitBreakdown && (
                          <div className="mt-2 p-3 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] space-y-1.5 text-[11px]">
                            <p className="font-semibold text-[#0F172A]">
                              Split deposit breakdown (Paystack)
                            </p>
                            <div className="flex justify-between text-[#475569]">
                              <span>Customer payment</span>
                              <span className="font-mono tabular-nums text-[#0F172A]">
                                {money(liveSplitBreakdown.customerPayment, currency)}
                              </span>
                            </div>
                            <div className="flex justify-between text-[#475569]">
                              <span>OmniGrow ({liveSplitBreakdown.commissionPercent}%)</span>
                              <span className="font-mono tabular-nums text-[#0F172A]">
                                {money(liveSplitBreakdown.commissionAmount, currency)}
                              </span>
                            </div>
                            <div className="flex justify-between text-[#475569]">
                              <span>Est. Paystack fee</span>
                              <span className="font-mono tabular-nums text-[#0F172A]">
                                {money(liveSplitBreakdown.gatewayFeeAmount, currency)}
                              </span>
                            </div>
                            <div className="flex justify-between font-medium pt-1 border-t border-[#E4E7EC]">
                              <span className="text-[#0F172A]">Business receives (est.)</span>
                              <span className="font-mono tabular-nums text-[#0F5C4D]">
                                {money(liveSplitBreakdown.salonNetShare, currency)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {liveFlutterwaveBreakdown && (
                    <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] space-y-1.5 text-[11px]">
                      <p className="font-semibold text-[#0F172A]">
                        UGX split breakdown (Flutterwave)
                      </p>
                      <div className="flex justify-between text-[#475569]">
                        <span>Customer pays</span>
                        <span className="font-mono tabular-nums text-[#0F172A]">
                          {money(liveFlutterwaveBreakdown.customerPayment, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#475569]">
                        <span>OmniGrow ({liveFlutterwaveBreakdown.commissionPercent}%)</span>
                        <span className="font-mono tabular-nums text-[#0F172A]">
                          {money(liveFlutterwaveBreakdown.commissionAmount, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#475569]">
                        <span>Est. Flutterwave fee</span>
                        <span className="font-mono tabular-nums text-[#0F172A]">
                          {money(liveFlutterwaveBreakdown.gatewayFeeAmount, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between font-medium pt-1 border-t border-[#E4E7EC]">
                        <span className="text-[#0F172A]">Seller receives (est.)</span>
                        <span className="font-mono tabular-nums text-[#0F5C4D]">
                          {money(liveFlutterwaveBreakdown.sellerNetShare, currency)}
                        </span>
                      </div>
                      <p className="text-[#64748B]">
                        {formatFlutterwaveFeeBearerLabel(liveFlutterwaveBreakdown.feeBearer)}
                      </p>
                    </div>
                  )}

                  <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] space-y-1 text-[11px] text-[#475569]">
                    <p>
                      <span className="font-semibold text-[#0F172A]">Seller:</span>{' '}
                      {site?.settings.businessName}
                    </p>
                    <p className="leading-relaxed">
                      <span className="font-semibold text-[#0F172A]">Returns:</span>{' '}
                      {sellerReturnsText}
                    </p>
                    {hasFarmProduce && (
                      <p className="leading-relaxed text-[#475569] pt-1 border-t border-[#E4E7EC]">
                        <span className="font-semibold text-[#0F172A]">Spoiled goods:</span>{' '}
                        {spoiledGoodsText}
                      </p>
                    )}
                    {site?.settings.payments?.commissionRefundPolicy && isSplitDeposits && (
                      <p className="text-[#64748B]">
                        {formatCommissionRefundPolicy(site.settings.payments.commissionRefundPolicy)}
                      </p>
                    )}
                  </div>

                  {anyItemOffersBulkQuote && (
                    <div className="pt-1 space-y-2">
                      <button
                        type="button"
                        onClick={() => setBulkOpen((v) => !v)}
                        className="w-full py-2 text-xs font-semibold text-[#0F5C4D] border border-[#C6DDD7] bg-[#EAF3F1]/50 hover:bg-[#EAF3F1] rounded-lg cursor-pointer"
                      >
                        {bulkOpen ? 'Hide bulk quote form' : 'Request bulk quote (schools & shops)'}
                      </button>
                      {bulkOpen && (
                        <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2 text-xs">
                          {bulkSentRef ? (
                            <p className="text-[#0F5C4D] font-medium">
                              Quote request sent (ref: {bulkSentRef}). The seller will follow up on WhatsApp.
                            </p>
                          ) : (
                            <>
                              <input
                                type="text"
                                value={bulkOrg}
                                onChange={(e) => setBulkOrg(e.target.value)}
                                placeholder="School or shop name"
                                className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs"
                              />
                              <input
                                type="text"
                                value={bulkProduct}
                                onChange={(e) => setBulkProduct(e.target.value)}
                                placeholder="Product (e.g. Grade 1 oranges)"
                                className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs"
                              />
                              <input
                                type="text"
                                value={bulkQty}
                                onChange={(e) => setBulkQty(e.target.value)}
                                placeholder="Quantity (e.g. 20 bags / 30 crates)"
                                className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs"
                              />
                              <input
                                type="text"
                                value={bulkRoute}
                                onChange={(e) => setBulkRoute(e.target.value)}
                                placeholder="District / bus parcel route"
                                className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs"
                              />
                              {bulkError && <p className="text-[11px] text-[#B91C1C]">{bulkError}</p>}
                              <button
                                type="button"
                                disabled={bulkBusy}
                                onClick={async () => {
                                  setBulkError('');
                                  if (!fullName.trim() || !phone.trim() || !bulkProduct.trim() || !bulkQty.trim()) {
                                    setBulkError('Enter your name, phone above, product, and quantity.');
                                    return;
                                  }
                                  setBulkBusy(true);
                                  try {
                                    const r = await fetch('/api/public/bulk-quote', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        tenant: cleanSlug,
                                        buyerName: fullName.trim(),
                                        organisation: bulkOrg.trim(),
                                        phone: phone.trim(),
                                        product: bulkProduct.trim(),
                                        quantity: bulkQty.trim(),
                                        districtOrRoute: bulkRoute.trim(),
                                      }),
                                    });
                                    const j = await r.json().catch(() => ({}));
                                    if (!r.ok) {
                                      setBulkError(j.error || 'Could not send quote request.');
                                    } else {
                                      setBulkSentRef(String(j.reference || 'SAVED'));
                                    }
                                  } catch {
                                    setBulkError('Network error sending quote.');
                                  } finally {
                                    setBulkBusy(false);
                                  }
                                }}
                                className="w-full h-8 rounded bg-[#0F5C4D] text-white font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {bulkBusy ? 'Sending…' : 'Send bulk quote request'}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <label className="flex items-start gap-2 text-xs text-[#475569] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 accent-[#0F5C4D]"
                      required
                    />
                    <span>
                      I consent to my details being stored under {country === 'UG' ? 'Uganda DPPA' : 'POPIA'} for this order and my customer portal account.
                    </span>
                  </label>

                  {error && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || selectedItems.length === 0}
                    className="w-full min-h-[46px] py-3 rounded-xl bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting
                      ? 'Saving order…'
                      : `${effectivePlan === 'deposit' && balanceLater > 0 ? 'Confirm & pay deposit' : 'Complete order'} · ${money(depositDue, currency)}`}
                  </button>

                  <p className="text-[11px] text-[#64748B] flex items-center justify-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Order saved straight to OmniGrow CRM
                  </p>

                  <div className="pt-2 border-t border-[#E4E7EC] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                    <a href={`#/members/${encodeURIComponent(cleanSlug)}`} className="inline-flex items-center gap-1 hover:text-[#0F5C4D]">
                      <Users className="w-3 h-3" />
                      Member directory
                    </a>
                    {onOpenPortal ? (
                      <button type="button" onClick={() => onOpenPortal(cleanSlug)} className="hover:text-[#0F5C4D] cursor-pointer">
                        Customer portal
                      </button>
                    ) : (
                      <a href={`#/portal/customer?tenant=${encodeURIComponent(cleanSlug)}`} className="hover:text-[#0F5C4D]">
                        Customer portal
                      </a>
                    )}
                  </div>
                </aside>
              </form>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white py-5 px-4 sm:px-6 mt-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>{site?.settings.businessName || cleanSlug}</span>
          <span>Powered by OmniGrow · Your business in one link.</span>
        </div>
      </footer>
    </div>
  );
};
