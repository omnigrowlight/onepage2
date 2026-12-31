import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import { uid } from '../store/storage';
import type {
  OfferingFulfillmentKind,
  OmniGrowData,
  ProductCategory,
  SalonService,
  ServicePriceOption,
} from '../types/omnigrow';
import { resolveFulfillmentKind } from '../utils/bookingFulfillment';

export type AddItemWizardMode = 'create' | 'edit' | 'duplicate';

interface AddItemWizardModalProps {
  mode: AddItemWizardMode;
  initialItem?: SalonService;
  defaultType?: WizardItemType;
  data: OmniGrowData;
  onSave: (item: SalonService, isNew: boolean) => void;
  onClose: () => void;
}

type WizardItemType = 'service' | 'product' | 'event' | 'membership';

const TYPE_META: Record<
  WizardItemType,
  { label: string; hint: string; ctaLabel: string; readyTag?: string }
> = {
  service: {
    label: 'Service',
    hint: 'Appointments with duration & optional deposit',
    ctaLabel: 'Book now',
    readyTag: 'Ready',
  },
  product: {
    label: 'Product',
    hint: 'Retail items with stock, variants & pickup/delivery',
    ctaLabel: 'Order now',
    readyTag: 'Ready',
  },
  event: {
    label: 'Event ticket',
    hint: 'Date, venue, capacity & QR ticket after payment',
    ctaLabel: 'Reserve ticket',
  },
  membership: {
    label: 'Package / membership',
    hint: 'Session bundles or recurring plans with expiry',
    ctaLabel: 'Get started',
  },
};

interface QuickTemplate {
  id: string;
  label: string;
  type: WizardItemType;
  name: string;
  priceZar: number;
  priceUgx: number;
  depositZar?: number;
  depositUgx?: number;
  durationMinutes?: number;
  unit?: string;
  stock?: number;
  description?: string;
  category?: string;
  productCategory?: ProductCategory;
  capacity?: number;
  sessions?: number;
  options?: Array<{ label: string; deltaZar: number; deltaUgx: number }>;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: 'tpl_braids',
    label: 'Knotless Braids',
    type: 'service',
    name: 'Knotless Braids',
    priceZar: 950,
    priceUgx: 150000,
    depositZar: 250,
    depositUgx: 45000,
    durationMinutes: 240,
    description: 'Lightweight, scalp-friendly knotless braids. Wash & blow included.',
    category: 'Braiding',
    options: [
      { label: 'Mid-back length', deltaZar: 150, deltaUgx: 30000 },
      { label: 'Waist length', deltaZar: 300, deltaUgx: 60000 },
    ],
  },
  {
    id: 'tpl_silk',
    label: 'Silk Press & Trim',
    type: 'service',
    name: 'Silk Press & Trim',
    priceZar: 450,
    priceUgx: 85000,
    depositZar: 120,
    depositUgx: 25000,
    durationMinutes: 90,
    description: 'Deep cleanse, conditioning steam, smooth press and healthy ends trim.',
    category: 'Styling',
  },
  {
    id: 'tpl_honey',
    label: 'Honey 500 ml',
    type: 'product',
    name: 'Raw Honey 500 ml',
    priceZar: 120,
    priceUgx: 25000,
    unit: '500 ml jar',
    stock: 20,
    description: 'Unfiltered raw honey bottled locally in sealed glass jars.',
    category: 'Farm produce',
    productCategory: 'honey',
  },
  {
    id: 'tpl_ticket',
    label: 'Event ticket',
    type: 'event',
    name: 'Workshop General Admission',
    priceZar: 250,
    priceUgx: 50000,
    capacity: 60,
    description: 'Includes seat and QR pass issued once payment is confirmed.',
    category: 'Events',
  },
  {
    id: 'tpl_pkg',
    label: '4-session package',
    type: 'membership',
    name: '4-Session Style Pass',
    priceZar: 1600,
    priceUgx: 300000,
    sessions: 4,
    description: 'Pre-paid bundle valid for 90 days from purchase.',
    category: 'Packages',
  },
];

function mapFulfillmentToWizardType(kind?: OfferingFulfillmentKind): WizardItemType {
  if (kind === 'product') return 'product';
  if (kind === 'event') return 'event';
  if (kind === 'membership') return 'membership';
  return 'service';
}

export const AddItemWizardModal: React.FC<AddItemWizardModalProps> = ({
  mode,
  initialItem,
  defaultType,
  data,
  onSave,
  onClose,
}) => {
  const { settings } = data;
  const isUg = settings.country === 'UG';
  const profile = COUNTRY_PROFILES[settings.country];
  const sym = isUg ? 'UGX ' : profile.currencySymbol;
  const defaultDepPct = settings.defaultDepositPercent ?? 25;
  const defaultSplit =
    settings.country === 'ZA' && settings.payments.collectionMode === 'omnigrow_split';

  const startType: WizardItemType = initialItem
    ? mapFulfillmentToWizardType(resolveFulfillmentKind({ service: initialItem }))
    : defaultType ?? 'service';

  const [itemType, setItemType] = useState<WizardItemType>(startType);
  const [name, setName] = useState(
    mode === 'duplicate' && initialItem ? `${initialItem.name} (copy)` : initialItem?.name ?? ''
  );
  const [description, setDescription] = useState(initialItem?.description ?? '');
  const [photoUrl, setPhotoUrl] = useState(initialItem?.photoUrl ?? '');
  const [category, setCategory] = useState(initialItem?.category ?? '');
  const [price, setPrice] = useState(initialItem ? String(initialItem.price) : '');
  const [priceMode, setPriceMode] = useState<'fixed' | 'from' | 'quote'>(
    initialItem?.commerce?.priceMode ?? 'fixed'
  );
  const [deposit, setDeposit] = useState(
    initialItem ? String(initialItem.depositAmount ?? 0) : ''
  );
  const [duration, setDuration] = useState(
    initialItem ? String(initialItem.durationMinutes || 60) : '60'
  );
  const [bufferMinutes, setBufferMinutes] = useState(
    initialItem?.bufferMinutes != null
      ? String(initialItem.bufferMinutes)
      : initialItem?.commerce?.salonExtras?.bufferMinutes != null
      ? String(initialItem.commerce.salonExtras.bufferMinutes)
      : '0'
  );
  const [serviceLocation, setServiceLocation] = useState<'salon' | 'house_call' | 'both'>(
    initialItem?.serviceLocation ?? 'salon'
  );
  const [staffIds, setStaffIds] = useState<string[]>(initialItem?.staffIds ?? []);

  // Product fields
  const [productUnit, setProductUnit] = useState(initialItem?.productUnit ?? 'unit');
  const [productStock, setProductStock] = useState(
    initialItem?.productStock != null ? String(initialItem.productStock) : '10'
  );
  const [productVariants, setProductVariants] = useState(initialItem?.productVariants ?? '');
  const [productBatch, setProductBatch] = useState(initialItem?.productBatch ?? '');
  const [productExpiry, setProductExpiry] = useState(initialItem?.productExpiry ?? '');
  const [productCategory, setProductCategory] = useState<ProductCategory>(
    initialItem?.commerce?.category ?? (startType === 'product' ? 'hair_products' : 'service')
  );

  // Ticket fields
  const [eventDate, setEventDate] = useState(initialItem?.eventDate ?? '');
  const [eventVenue, setEventVenue] = useState(initialItem?.eventVenue ?? '');
  const [eventCapacity, setEventCapacity] = useState(
    initialItem?.eventCapacity != null ? String(initialItem.eventCapacity) : '50'
  );
  const [eventSalesStart, setEventSalesStart] = useState(initialItem?.eventSalesStart ?? '');
  const [eventSalesEnd, setEventSalesEnd] = useState(initialItem?.eventSalesEnd ?? '');

  // Package / membership fields
  const [packageSessions, setPackageSessions] = useState(
    initialItem?.packageSessions != null ? String(initialItem.packageSessions) : '4'
  );
  const [packageBillingCycle, setPackageBillingCycle] = useState<
    'once' | 'monthly' | 'quarterly' | 'annual'
  >(initialItem?.packageBillingCycle ?? 'once');
  const [packageExpiryDays, setPackageExpiryDays] = useState(
    initialItem?.packageExpiryDays != null ? String(initialItem.packageExpiryDays) : '90'
  );

  // Payment, fulfilment & policies (pre-filled from business defaults)
  const [paymentTiming, setPaymentTiming] = useState<'full' | 'deposit' | 'pay_later'>(
    initialItem?.paymentTiming ?? (settings.requireDeposit ? 'deposit' : 'full')
  );
  const [paymentRouting, setPaymentRouting] = useState<'direct' | 'split'>(
    initialItem?.paymentRouting ?? (defaultSplit ? 'split' : 'direct')
  );
  const [fulfillmentMode, setFulfillmentMode] = useState<
    'appointment' | 'pickup' | 'delivery' | 'qr_ticket'
  >(
    initialItem?.fulfillmentMode ??
      (startType === 'product'
        ? 'pickup'
        : startType === 'event'
        ? 'qr_ticket'
        : 'appointment')
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    initialItem?.cancellationPolicy ??
      initialItem?.commerce?.cancellationTerms ??
      'Free reschedule up to 24 hours before your slot.'
  );
  const [refundPolicy, setRefundPolicy] = useState(
    initialItem?.refundPolicy ??
      'Defective goods or cancelled appointments are refunded or exchanged in line with consumer rights.'
  );
  const [exchangePolicy, setExchangePolicy] = useState(
    initialItem?.exchangePolicy ?? initialItem?.commerce?.fashionDetails?.exchangePolicy ?? ''
  );

  // Options / add-ons
  const [priceOptions, setPriceOptions] = useState<ServicePriceOption[]>(
    initialItem?.priceOptions ?? []
  );
  const [newOptLabel, setNewOptLabel] = useState('');
  const [newOptDelta, setNewOptDelta] = useState('');
  const [newOptKind, setNewOptKind] = useState<'option' | 'add_on'>('option');

  const [showMore, setShowMore] = useState(mode === 'edit');
  const [errorMsg, setErrorMsg] = useState('');

  const numericPrice = Math.max(0, Number(price) || 0);
  const suggestedDeposit = useMemo(() => {
    if (deposit !== '') return Math.max(0, Number(deposit) || 0);
    if (paymentTiming === 'deposit' && numericPrice > 0) {
      return Math.round((numericPrice * defaultDepPct) / 100);
    }
    return 0;
  }, [deposit, paymentTiming, numericPrice, defaultDepPct]);

  const handleSelectType = (next: WizardItemType) => {
    setItemType(next);
    if (next === 'service') setFulfillmentMode('appointment');
    if (next === 'product') {
      setFulfillmentMode('pickup');
      if (productCategory === 'service') setProductCategory('hair_products');
    }
    if (next === 'event') setFulfillmentMode('qr_ticket');
    if (next === 'membership') setFulfillmentMode('appointment');
  };

  const applyTemplate = (tpl: QuickTemplate) => {
    handleSelectType(tpl.type);
    setName(tpl.name);
    setPrice(String(isUg ? tpl.priceUgx : tpl.priceZar));
    if (tpl.depositZar != null) {
      setDeposit(String(isUg ? tpl.depositUgx ?? 0 : tpl.depositZar));
      setPaymentTiming('deposit');
    } else {
      setDeposit('0');
    }
    if (tpl.durationMinutes) setDuration(String(tpl.durationMinutes));
    if (tpl.unit) setProductUnit(tpl.unit);
    if (tpl.stock != null) setProductStock(String(tpl.stock));
    if (tpl.description) setDescription(tpl.description);
    if (tpl.category) setCategory(tpl.category);
    if (tpl.productCategory) setProductCategory(tpl.productCategory);
    if (tpl.capacity != null) setEventCapacity(String(tpl.capacity));
    if (tpl.sessions != null) setPackageSessions(String(tpl.sessions));
    if (tpl.options) {
      setPriceOptions(
        tpl.options.map((o) => ({
          id: uid('opt'),
          label: o.label,
          priceDelta: isUg ? o.deltaUgx : o.deltaZar,
          kind: 'option',
        }))
      );
    } else {
      setPriceOptions([]);
    }
    setErrorMsg('');
  };

  const addOption = () => {
    const label = newOptLabel.trim();
    if (!label) return;
    setPriceOptions((prev) => [
      ...prev,
      {
        id: uid('opt'),
        label,
        priceDelta: Math.max(0, Number(newOptDelta) || 0),
        kind: newOptKind,
      },
    ]);
    setNewOptLabel('');
    setNewOptDelta('');
  };

  const toggleStaff = (id: string) => {
    setStaffIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCommit = (asDraft: boolean) => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter a name for this item.');
      return;
    }
    const parsedPrice = Number(price);
    if (priceMode !== 'quote' && (price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      setErrorMsg('Please enter a valid price (0 or more).');
      return;
    }
    const finalPrice = priceMode === 'quote' ? Math.max(0, Number(price) || 0) : Math.max(0, parsedPrice);
    const finalDeposit =
      paymentTiming === 'deposit'
        ? suggestedDeposit
        : paymentTiming === 'full'
        ? 0
        : 0;
    const finalDuration =
      itemType === 'service' ? Math.max(5, Math.floor(Number(duration) || 60)) : 0;

    const isNew = mode !== 'edit' || !initialItem;
    const nextItem: SalonService = {
      ...(mode === 'edit' && initialItem ? initialItem : {}),
      id: isNew ? uid('svc') : initialItem!.id,
      name: trimmedName,
      fulfillmentKind: itemType,
      price: finalPrice,
      depositAmount: finalDeposit,
      durationMinutes: finalDuration,
      description: description.trim() || undefined,
      photoUrl: photoUrl.trim() || undefined,
      category: category.trim() || undefined,
      isDraft: asDraft,
      archived: mode === 'edit' ? initialItem?.archived : false,
      bufferMinutes:
        itemType === 'service' ? Math.max(0, Math.floor(Number(bufferMinutes) || 0)) : undefined,
      serviceLocation: itemType === 'service' ? serviceLocation : undefined,
      staffIds: itemType === 'service' && staffIds.length > 0 ? staffIds : undefined,
      productUnit: itemType === 'product' ? productUnit.trim() || 'unit' : undefined,
      productStock:
        itemType === 'product' ? Math.max(0, Math.floor(Number(productStock) || 0)) : undefined,
      productVariants: itemType === 'product' ? productVariants.trim() || undefined : undefined,
      productBatch: itemType === 'product' ? productBatch.trim() || undefined : undefined,
      productExpiry: itemType === 'product' ? productExpiry || undefined : undefined,
      eventDate: itemType === 'event' ? eventDate || undefined : undefined,
      eventVenue: itemType === 'event' ? eventVenue.trim() || undefined : undefined,
      eventCapacity:
        itemType === 'event' ? Math.max(1, Math.floor(Number(eventCapacity) || 50)) : undefined,
      eventSalesStart: itemType === 'event' ? eventSalesStart || undefined : undefined,
      eventSalesEnd: itemType === 'event' ? eventSalesEnd || undefined : undefined,
      packageSessions:
        itemType === 'membership'
          ? Math.max(1, Math.floor(Number(packageSessions) || 1))
          : undefined,
      packageBillingCycle: itemType === 'membership' ? packageBillingCycle : undefined,
      packageExpiryDays:
        itemType === 'membership'
          ? Math.max(1, Math.floor(Number(packageExpiryDays) || 90))
          : undefined,
      paymentTiming,
      paymentRouting,
      fulfillmentMode,
      cancellationPolicy: cancellationPolicy.trim() || undefined,
      refundPolicy: refundPolicy.trim() || undefined,
      exchangePolicy: exchangePolicy.trim() || undefined,
      priceOptions: priceOptions.length > 0 ? priceOptions : undefined,
      commerce: {
        ...(initialItem?.commerce ?? {}),
        priceMode,
        cancellationTerms: cancellationPolicy.trim() || undefined,
        allowDeposit: paymentTiming === 'deposit',
        category: itemType === 'product' ? productCategory : 'service',
        enablePickup:
          fulfillmentMode === 'pickup' ||
          (itemType === 'service' && serviceLocation !== 'salon'
            ? Boolean(initialItem?.commerce?.enablePickup)
            : false),
        enablePinDelivery:
          fulfillmentMode === 'delivery' || Boolean(initialItem?.commerce?.enablePinDelivery),
        salonExtras:
          itemType === 'service'
            ? {
                ...(initialItem?.commerce?.salonExtras ?? {}),
                bufferMinutes: Math.max(0, Math.floor(Number(bufferMinutes) || 0)),
              }
            : initialItem?.commerce?.salonExtras,
      },
    };
    onSave(nextItem, isNew);
  };

  const titleText =
    mode === 'edit'
      ? `Edit ${initialItem?.name ?? 'item'}`
      : mode === 'duplicate'
      ? 'Duplicate item'
      : 'Add item';

  const priceDisplayLabel =
    priceMode === 'quote'
      ? 'Request a quote'
      : priceMode === 'from'
      ? `From ${formatMoney(numericPrice, settings.country)}`
      : formatMoney(numericPrice, settings.country);

  const safePhotoPreview =
    photoUrl.trim() && /^https?:\/\//i.test(photoUrl.trim()) ? photoUrl.trim() : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-wizard-title"
    >
      <div className="bg-white rounded-2xl border border-[#E4E7EC] shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="add-item-wizard-title"
              className="font-display text-lg font-semibold text-[#0F172A]"
            >
              {titleText}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Defaults for deposit, payments, and policies are pre-filled from your business settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wizard"
            className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F2F4F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-6">
          <div className="space-y-5 min-w-0">
            {/* Quick-start templates */}
            {mode === 'create' && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  Start from a template
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#EAF3F1] hover:text-[#0F5C4D] border border-[#E4E7EC] hover:border-[#C6DDD7] rounded-lg cursor-pointer transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 1: Type */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0F172A]">1. Item type</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['service', 'product', 'event', 'membership'] as WizardItemType[]).map((t) => {
                  const meta = TYPE_META[t];
                  const active = itemType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleSelectType(t)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F5C4D] bg-[#EAF3F1]'
                          : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold ${
                            active ? 'text-[#0F5C4D]' : 'text-[#0F172A]'
                          }`}
                        >
                          {meta.label}
                        </span>
                        {meta.readyTag && (
                          <span className="text-[10px] font-medium text-[#0F5C4D]">
                            {meta.readyTag}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-1 leading-snug">{meta.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Essential fields */}
            <div className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
              <p className="text-xs font-semibold text-[#0F172A]">2. Essential details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="block text-xs font-medium text-[#334155]">
                    {itemType === 'product'
                      ? 'Product name'
                      : itemType === 'event'
                      ? 'Event / ticket name'
                      : itemType === 'membership'
                      ? 'Package / membership name'
                      : 'Service name'}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={
                      itemType === 'product'
                        ? 'e.g. Raw Honey 500 ml'
                        : itemType === 'event'
                        ? 'e.g. Natural Hair Workshop — VIP'
                        : itemType === 'membership'
                        ? 'e.g. 4-Session Blowout Pass'
                        : 'e.g. Silk Press & Trim'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[#334155]">
                    Price ({profile.currencyCode})
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={priceMode === 'quote' ? 'Optional estimate' : 'e.g. 450'}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                  />
                </label>

                {itemType === 'service' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">
                      Duration (minutes)
                    </span>
                    <input
                      type="number"
                      min={5}
                      step={5}
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="e.g. 90"
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'product' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">
                      Unit (e.g. bottle, kg, bag)
                    </span>
                    <input
                      type="text"
                      value={productUnit}
                      onChange={(e) => setProductUnit(e.target.value)}
                      placeholder="e.g. 500 ml jar"
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                    />
                  </label>
                )}

                {itemType === 'event' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">Event date</span>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'membership' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">
                      Number of sessions
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={packageSessions}
                      onChange={(e) => setPackageSessions(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'service' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">
                      Deposit ({sym.trim()})
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={deposit}
                      onChange={(e) => setDeposit(e.target.value)}
                      placeholder={
                        paymentTiming === 'deposit'
                          ? `Auto ${defaultDepPct}% (${formatMoney(suggestedDeposit, settings.country)})`
                          : '0'
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'product' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">Stock quantity</span>
                    <input
                      type="number"
                      min={0}
                      value={productStock}
                      onChange={(e) => setProductStock(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'event' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">Capacity</span>
                    <input
                      type="number"
                      min={1}
                      value={eventCapacity}
                      onChange={(e) => setEventCapacity(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                    />
                  </label>
                )}

                {itemType === 'membership' && (
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-[#334155]">Billing cycle</span>
                    <select
                      value={packageBillingCycle}
                      onChange={(e) =>
                        setPackageBillingCycle(
                          e.target.value as 'once' | 'monthly' | 'quarterly' | 'annual'
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                    >
                      <option value="once">One-off bundle</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </label>
                )}
              </div>
            </div>

            {/* Collapsible More options */}
            <div className="border border-[#E4E7EC] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowMore((prev) => !prev)}
                className="w-full px-4 py-3 bg-white hover:bg-[#F7F8FA] flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <span className="text-xs font-semibold text-[#0F172A]">More options</span>
                  <span className="block text-[11px] text-[#64748B]">
                    Photos, description, add-ons, staff, fulfilment, payment routing &amp; policies
                  </span>
                </div>
                {showMore ? (
                  <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                )}
              </button>

              {showMore && (
                <div className="p-4 border-t border-[#E4E7EC] space-y-5 bg-white">
                  {/* Basics */}
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-[#0F172A]">Photo, description &amp; category</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Category</span>
                        <input
                          type="text"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          placeholder={
                            itemType === 'product' ? 'e.g. Hair care' : 'e.g. Braiding'
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Photo URL (optional)</span>
                        <input
                          type="url"
                          value={photoUrl}
                          onChange={(e) => setPhotoUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="block text-[11px] text-[#64748B]">Short description</span>
                        <textarea
                          rows={2}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Tell customers what is included..."
                          className="w-full p-2.5 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Price display & options/add-ons */}
                  <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F172A]">Price mode &amp; add-ons</p>
                      <select
                        value={priceMode}
                        onChange={(e) =>
                          setPriceMode(e.target.value as 'fixed' | 'from' | 'quote')
                        }
                        aria-label="Price mode"
                        className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                      >
                        <option value="fixed">Fixed price</option>
                        <option value="from">&ldquo;From&rdquo; starting price</option>
                        <option value="quote">Request a quote</option>
                      </select>
                    </div>

                    {priceOptions.length > 0 && (
                      <div className="divide-y divide-[#F1F5F9] border border-[#E4E7EC] rounded-lg">
                        {priceOptions.map((opt) => (
                          <div
                            key={opt.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span>
                              <span className="font-medium text-[#0F172A]">{opt.label}</span>
                              <span className="text-[#64748B] ml-1.5">
                                ({opt.kind === 'add_on' ? 'Add-on' : 'Option'})
                              </span>
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono tabular-nums text-[#0F5C4D]">
                                +{formatMoney(opt.priceDelta, settings.country)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPriceOptions((prev) => prev.filter((x) => x.id !== opt.id))
                                }
                                aria-label={`Remove option ${opt.label}`}
                                className="text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={newOptLabel}
                        onChange={(e) => setNewOptLabel(e.target.value)}
                        placeholder="e.g. Braid length (waist)"
                        className="col-span-5 h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newOptDelta}
                        onChange={(e) => setNewOptDelta(e.target.value)}
                        placeholder={`+${sym.trim()}`}
                        aria-label="Option extra price"
                        className="col-span-3 h-8 px-2 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                      />
                      <select
                        value={newOptKind}
                        onChange={(e) => setNewOptKind(e.target.value as 'option' | 'add_on')}
                        aria-label="Option type"
                        className="col-span-2 h-8 px-1.5 rounded-md border border-[#D0D5DD] bg-white text-xs"
                      >
                        <option value="option">Option</option>
                        <option value="add_on">Add-on</option>
                      </select>
                      <button
                        type="button"
                        onClick={addOption}
                        className="col-span-2 h-8 rounded-md bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#D8EAE6] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    </div>
                  </div>

                  {/* Type-specific settings */}
                  <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      {TYPE_META[itemType].label} settings
                    </p>

                    {itemType === 'service' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[#64748B]">
                              Buffer time after slot (minutes)
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={180}
                              value={bufferMinutes}
                              onChange={(e) => setBufferMinutes(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-xs"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[#64748B]">Where you serve</span>
                            <select
                              value={serviceLocation}
                              onChange={(e) =>
                                setServiceLocation(
                                  e.target.value as 'salon' | 'house_call' | 'both'
                                )
                              }
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                            >
                              <option value="salon">Salon / studio visit only</option>
                              <option value="house_call">House call (mobile)</option>
                              <option value="both">Salon visit or house call</option>
                            </select>
                          </label>
                        </div>

                        {data.staff.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] text-[#64748B]">
                              Staff who offer this service (leave blank for all)
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {data.staff.map((st) => {
                                const selected = staffIds.includes(st.id);
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => toggleStaff(st.id)}
                                    className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                                      selected
                                        ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D] font-medium'
                                        : 'border-[#D0D5DD] bg-white text-[#475569]'
                                    }`}
                                  >
                                    {st.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {itemType === 'product' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="block text-[11px] text-[#64748B]">Product category</span>
                          <select
                            value={productCategory}
                            onChange={(e) => setProductCategory(e.target.value as ProductCategory)}
                            className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                          >
                            <option value="hair_products">Hair products (Rollout 1)</option>
                            <option value="fashion">Fashion (Rollout 2)</option>
                            <option value="vitamins">Vitamins &amp; supplements (review required)</option>
                            <option value="oranges">Farm produce — Oranges</option>
                            <option value="honey">Farm produce — Honey (check UNBS)</option>
                            <option value="mushrooms">Farm produce — Mushrooms</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] text-[#64748B]">
                            Variants (e.g. Small / Medium / 1B)
                          </span>
                          <input
                            type="text"
                            value={productVariants}
                            onChange={(e) => setProductVariants(e.target.value)}
                            placeholder="Comma-separated"
                            className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] text-[#64748B]">Batch number (optional)</span>
                          <input
                            type="text"
                            value={productBatch}
                            onChange={(e) => setProductBatch(e.target.value)}
                            placeholder="e.g. BATCH-2026-04"
                            className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono text-xs"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] text-[#64748B]">Expiry date (optional)</span>
                          <input
                            type="date"
                            value={productExpiry}
                            onChange={(e) => setProductExpiry(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-xs"
                          />
                        </label>
                      </div>
                    )}

                    {itemType === 'event' && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[#64748B]">Venue</span>
                            <input
                              type="text"
                              value={eventVenue}
                              onChange={(e) => setEventVenue(e.target.value)}
                              placeholder="Hall or address"
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[#64748B]">Sales open</span>
                            <input
                              type="date"
                              value={eventSalesStart}
                              onChange={(e) => setEventSalesStart(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono text-xs"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[#64748B]">Sales close</span>
                            <input
                              type="date"
                              value={eventSalesEnd}
                              onChange={(e) => setEventSalesEnd(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono text-xs"
                            />
                          </label>
                        </div>
                        <p className="text-[11px] text-[#64748B]">
                          QR tickets are issued only after payment is confirmed. Pending proof-of-payment holds expire automatically so unpaid requests do not block capacity.
                        </p>
                      </div>
                    )}

                    {itemType === 'membership' && (
                      <label className="block space-y-1 max-w-xs">
                        <span className="block text-[11px] text-[#64748B]">Expiry (days)</span>
                        <input
                          type="number"
                          min={1}
                          value={packageExpiryDays}
                          onChange={(e) => setPackageExpiryDays(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-xs"
                        />
                      </label>
                    )}
                  </div>

                  {/* Payment & fulfilment */}
                  <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                    <p className="text-xs font-semibold text-[#0F172A]">Payment &amp; fulfilment</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">When customers pay</span>
                        <select
                          value={paymentTiming}
                          onChange={(e) =>
                            setPaymentTiming(e.target.value as 'full' | 'deposit' | 'pay_later')
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                        >
                          <option value="deposit">Deposit now, balance later</option>
                          <option value="full">Full payment upfront</option>
                          <option value="pay_later">Pay later / at appointment</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Payment routing</span>
                        <select
                          value={paymentRouting}
                          onChange={(e) =>
                            setPaymentRouting(e.target.value as 'direct' | 'split')
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                        >
                          <option value="direct">Direct to your bank / MoMo</option>
                          <option value="split">Split via Paystack (ZA pilot)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Fulfilment</span>
                        <select
                          value={fulfillmentMode}
                          onChange={(e) =>
                            setFulfillmentMode(
                              e.target.value as 'appointment' | 'pickup' | 'delivery' | 'qr_ticket'
                            )
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                        >
                          <option value="appointment">Appointment</option>
                          <option value="pickup">Pickup</option>
                          <option value="delivery">Delivery</option>
                          <option value="qr_ticket">QR ticket</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Policies */}
                  <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                    <p className="text-xs font-semibold text-[#0F172A]">Policies shown to buyers</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 sm:col-span-2">
                        <span className="block text-[11px] text-[#64748B]">Cancellation terms</span>
                        <input
                          type="text"
                          value={cancellationPolicy}
                          onChange={(e) => setCancellationPolicy(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Refund policy</span>
                        <input
                          type="text"
                          value={refundPolicy}
                          onChange={(e) => setRefundPolicy(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[#64748B]">Exchange policy (optional)</span>
                        <input
                          type="text"
                          value={exchangePolicy}
                          onChange={(e) => setExchangePolicy(e.target.value)}
                          placeholder="e.g. Size exchange within 7 days"
                          className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Right Live Customer Preview */}
          <aside className="space-y-2.5 lg:sticky lg:top-0 self-start">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Customer preview
            </p>
            <div className="rounded-xl border border-[#E4E7EC] bg-white overflow-hidden shadow-xs">
              <div className="h-32 bg-[#F2F4F7] flex items-center justify-center overflow-hidden">
                {safePhotoPreview ? (
                  <img
                    src={safePhotoPreview}
                    alt={name || 'Item preview'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center text-[#94A3B8] space-y-1">
                    <ImageIcon className="w-6 h-6 mx-auto" />
                    <p className="text-[11px]">Optional photo</p>
                  </div>
                )}
              </div>
              <div className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {name.trim() || 'Item name'}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {TYPE_META[itemType].label}
                      {itemType === 'service' && ` · ${Math.max(5, Number(duration) || 60)} min`}
                      {itemType === 'product' && ` · ${productStock || 0} in stock`}
                      {itemType === 'event' && eventDate ? ` · ${eventDate}` : ''}
                      {itemType === 'membership' ? ` · ${packageSessions || 1} sessions` : ''}
                    </p>
                  </div>
                </div>

                {description.trim() && (
                  <p className="text-xs text-[#475569] line-clamp-2">{description.trim()}</p>
                )}

                <div className="pt-2 border-t border-[#F1F5F9] flex items-baseline justify-between gap-2">
                  <span className="font-mono tabular-nums text-base font-semibold text-[#0F172A]">
                    {priceDisplayLabel}
                  </span>
                  {paymentTiming === 'deposit' && suggestedDeposit > 0 && (
                    <span className="text-[11px] font-medium text-[#0F5C4D]">
                      Deposit {formatMoney(suggestedDeposit, settings.country)}
                    </span>
                  )}
                </div>

                {priceOptions.length > 0 && (
                  <p className="text-[11px] text-[#64748B]">
                    Options: {priceOptions.map((o) => o.label).join(', ')}
                  </p>
                )}

                <div className="pt-1">
                  <span className="block w-full text-center py-2 rounded-lg bg-[#0F5C4D] text-white text-xs font-semibold">
                    {TYPE_META[itemType].ctaLabel}
                  </span>
                </div>

                <p className="text-[10px] text-[#64748B] leading-snug">
                  {cancellationPolicy || refundPolicy}
                </p>
              </div>
            </div>
          </aside>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E4E7EC] bg-[#F7F8FA] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCommit(true)}
              className="min-h-[40px] px-4 text-xs font-semibold text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Save as draft
            </button>
            <button
              type="button"
              onClick={() => handleCommit(false)}
              className="min-h-[40px] px-5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              {mode === 'edit' && !initialItem?.isDraft ? 'Save changes' : 'Publish item'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
