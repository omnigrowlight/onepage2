import React, { useState } from 'react';
import { AlertTriangle, MapPin, Plus, ShieldAlert, Smartphone, Store, Trash2, Wallet } from 'lucide-react';
import type {
  CountryCode,
  FashionVariantStock,
  HoneyBottleVariant,
  ItemCommerceConfig,
  OfferingFulfillmentKind,
  ProductCategory,
} from '../types/omnigrow';
import { uid } from '../store/storage';
import {
  DEFAULT_SPOILED_GOODS_POLICY_TEXT,
  PRODUCT_CATEGORY_META,
  findProhibitedHealthClaims,
  getVitaminReadinessIssues,
  isFarmProduceCategory,
} from '../utils/productCategories';
import {
  BUSINESS_TYPE_ORDER,
  BUSINESS_TYPE_PROFILES,
  SHARED_SETTINGS_LIST,
  type BusinessTypeKey,
} from '../utils/businessProfiles';

interface ItemCommerceEditorProps {
  itemName: string;
  country: CountryCode;
  value?: ItemCommerceConfig;
  defaultDepositAmount?: number;
  hasMobileMoneyConfigured?: boolean;
  fulfillmentKind?: OfferingFulfillmentKind;
  serviceLocation?: 'salon' | 'house_call' | 'both';
  onChange: (next: ItemCommerceConfig) => void;
  onOpenPayments?: () => void;
}

export const ItemCommerceEditor: React.FC<ItemCommerceEditorProps> = ({
  itemName,
  country,
  value,
  defaultDepositAmount = 0,
  hasMobileMoneyConfigured = false,
  fulfillmentKind,
  serviceLocation,
  onChange,
  onOpenPayments,
}) => {
  const isServiceItem = (fulfillmentKind ?? 'service') === 'service';
  const showDeliveryControls =
    !isServiceItem || serviceLocation === 'house_call' || serviceLocation === 'both';
  const cfg = value ?? {};
  const currency = country === 'UG' ? 'UGX' : 'ZAR';
  const patch = (partial: Partial<ItemCommerceConfig>) => onChange({ ...cfg, ...partial });
  const category: ProductCategory = cfg.category ?? 'service';
  const meta = PRODUCT_CATEGORY_META[category];

  const [newVariantSize, setNewVariantSize] = useState('');
  const [newVariantColour, setNewVariantColour] = useState('');
  const [newVariantStock, setNewVariantStock] = useState('1');
  const [newHoneySize, setNewHoneySize] = useState('');
  const [newHoneyStock, setNewHoneyStock] = useState('10');

  const hair = cfg.hairDetails ?? {};
  const fashion = cfg.fashionDetails ?? {};
  const vitamin = cfg.vitaminDetails ?? {};
  const oranges = cfg.orangeDetails ?? {};
  const honey = cfg.honeyDetails ?? {};
  const mushrooms = cfg.mushroomDetails ?? {};
  const variantList: FashionVariantStock[] = Array.isArray(fashion.variants) ? fashion.variants : [];
  const honeyVariants: HoneyBottleVariant[] = Array.isArray(honey.variants) ? honey.variants : [];
  const vitaminClaims =
    category === 'vitamins'
      ? findProhibitedHealthClaims([
          itemName,
          vitamin.ingredients,
          vitamin.dosageLabel,
          vitamin.warnings,
          vitamin.supplierDetails,
        ])
      : [];
  const vitaminIssues =
    category === 'vitamins' ? getVitaminReadinessIssues(itemName, vitamin) : [];

  return (
    <div className="mt-2 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-[#0F172A]">
          {showDeliveryControls ? 'Payment & delivery options' : 'Payment options'} for{' '}
          <span className="text-[#0F5C4D]">{itemName}</span>
        </p>
        <span className="text-[11px] text-[#64748B]">
          Live at One-Page Checkout
        </span>
      </div>

      {/* Shared settings across all business types */}
      <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-[#0F172A]">Shared settings</p>
          <span className="text-[11px] text-[#64748B]">
            Included for all: {SHARED_SETTINGS_LIST.join(' · ')}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <label className="space-y-1">
            <span className="block text-[11px] text-[#64748B]">Price display</span>
            <select
              aria-label={`Price mode for ${itemName}`}
              value={cfg.priceMode ?? 'fixed'}
              onChange={(e) => patch({ priceMode: e.target.value as 'fixed' | 'from' | 'quote' })}
              className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs text-[#0F172A]"
            >
              <option value="fixed">Fixed price</option>
              <option value="from">&ldquo;From&rdquo; starting price</option>
              <option value="quote">Request a quote</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-[#64748B]">Cancellation &amp; refund terms</span>
            <input
              type="text"
              value={cfg.cancellationTerms ?? ''}
              onChange={(e) => patch({ cancellationTerms: e.target.value })}
              placeholder="e.g. Free reschedule up to 24h before"
              className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-[#64748B]">WhatsApp follow-up message</span>
            <input
              type="text"
              value={cfg.whatsappMessageTemplate ?? ''}
              onChange={(e) => patch({ whatsappMessageTemplate: e.target.value })}
              placeholder="e.g. Hi, your booking is confirmed!"
              className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
            />
          </label>
        </div>
      </div>

      {/* Business-type extras switcher */}
      <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-[#0F172A]">Business-type extras</p>
            <p className="text-[11px] text-[#64748B]">
              Salons &amp; stylists is active now. Other business types are marked Coming soon until their full settings ship.
            </p>
          </div>
          <select
            aria-label={`Business type extras for ${itemName}`}
            value={cfg.businessTypeProfile ?? 'salons'}
            onChange={(e) => patch({ businessTypeProfile: e.target.value as BusinessTypeKey })}
            className="h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs font-medium text-[#0F172A]"
          >
            {BUSINESS_TYPE_ORDER.map((key) => {
              const prof = BUSINESS_TYPE_PROFILES[key];
              return (
                <option key={key} value={key}>
                  {prof.label} ({prof.status})
                </option>
              );
            })}
          </select>
        </div>

        {(cfg.businessTypeProfile ?? 'salons') === 'salons' ? (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] text-[#475569]">
              <strong className="text-[#0F5C4D]">Ready-made template:</strong> Duration and stylist are set on the service and staff record. Add salon-specific extras below.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Hair length or size</span>
                <input
                  type="text"
                  value={cfg.salonExtras?.hairLengthOrSize ?? ''}
                  onChange={(e) =>
                    patch({ salonExtras: { ...cfg.salonExtras, hairLengthOrSize: e.target.value } })
                  }
                  placeholder="e.g. Short / Mid-back / Waist-length"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Add-ons</span>
                <input
                  type="text"
                  value={cfg.salonExtras?.addOns ?? ''}
                  onChange={(e) => patch({ salonExtras: { ...cfg.salonExtras, addOns: e.target.value } })}
                  placeholder="e.g. Wash & blow, beads, extensions"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Buffer time (minutes)</span>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={cfg.salonExtras?.bufferMinutes ?? ''}
                  onChange={(e) =>
                    patch({
                      salonExtras: {
                        ...cfg.salonExtras,
                        bufferMinutes: e.target.value
                          ? Math.min(240, Math.max(0, Math.floor(Number(e.target.value) || 0)))
                          : undefined,
                      },
                    })
                  }
                  placeholder="e.g. 15"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
            </div>
          </div>
        ) : (
          (() => {
            const activeProfile = BUSINESS_TYPE_PROFILES[cfg.businessTypeProfile ?? 'salons'];
            return (
              <div className="p-2.5 rounded-md bg-[#F8FAFC] border border-[#E4E7EC] text-[11px] text-[#475569] space-y-1">
                <p>
                  <strong className="text-[#0F172A]">{activeProfile.label}</strong> ·{' '}
                  <span className="font-medium text-[#92400E]">{activeProfile.status}</span>
                </p>
                <p>Planned extras: {activeProfile.extras.join(' · ')}.</p>
                {activeProfile.note && <p className="text-[#64748B]">{activeProfile.note}</p>}
              </div>
            );
          })()
        )}
      </div>

      <div className={`grid grid-cols-1 ${showDeliveryControls ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
        {/* 1. Deposit & Lay-by */}
        <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <Wallet className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Deposit or lay-by
          </div>

          <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.allowDeposit || defaultDepositAmount > 0)}
              onChange={(e) => patch({ allowDeposit: e.target.checked })}
              className="accent-[#0F5C4D]"
            />
            Allow deposit + balance
          </label>
          {Boolean(cfg.allowDeposit) && (
            <label className="block space-y-1">
              <span className="text-[11px] text-[#64748B]">Deposit % (optional override)</span>
              <input
                type="number"
                min={5}
                max={95}
                value={cfg.depositPercent ?? ''}
                onChange={(e) =>
                  patch({
                    depositPercent: e.target.value ? Math.max(5, Math.min(95, Number(e.target.value))) : undefined,
                  })
                }
                placeholder={defaultDepositAmount > 0 ? 'Using fixed deposit' : 'e.g. 50'}
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
              />
            </label>
          )}

          <div className="pt-2 border-t border-[#E4E7EC] space-y-2">
            <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg.allowLayBy)}
                onChange={(e) =>
                  patch({
                    allowLayBy: e.target.checked,
                    layByDepositPercent: cfg.layByDepositPercent ?? 25,
                    layByTermDays: cfg.layByTermDays ?? 60,
                  })
                }
                className="accent-[#0F5C4D]"
              />
              Allow lay-by plan
            </label>
            {Boolean(cfg.allowLayBy) && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#64748B]">Start %</span>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={cfg.layByDepositPercent ?? 25}
                    onChange={(e) =>
                      patch({
                        layByDepositPercent: Math.max(10, Math.min(90, Number(e.target.value) || 25)),
                      })
                    }
                    className="w-full h-8 px-2 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#64748B]">Days</span>
                  <select
                    value={cfg.layByTermDays ?? 60}
                    onChange={(e) => patch({ layByTermDays: Number(e.target.value) || 60 })}
                    className="w-full h-8 px-2 rounded-md border border-[#D0D5DD] bg-white text-xs"
                  >
                    <option value={30}>30 days</option>
                    <option value={60}>60 days</option>
                    <option value={90}>90 days</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* 2. Mobile Money */}
        <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <Smartphone className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Mobile Money
          </div>

          <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.allowMobileMoney !== false}
              onChange={(e) => patch({ allowMobileMoney: e.target.checked })}
              className="accent-[#0F5C4D]"
            />
            Accept Mobile Money (MoMo / M-Pesa / eWallet)
          </label>

          <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.allowCashOnDelivery)}
              onChange={(e) => patch({ allowCashOnDelivery: e.target.checked })}
              className="accent-[#0F5C4D]"
            />
            Allow cash on pickup / delivery
          </label>

          {!hasMobileMoneyConfigured && onOpenPayments && (
            <button
              type="button"
              onClick={onOpenPayments}
              className="text-[11px] font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Add Mobile Money number in Payments →
            </button>
          )}
        </div>

        {/* 3. Pin or Pickup Delivery (shown for products or house calls) */}
        {showDeliveryControls && (
        <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <MapPin className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Pin or pickup delivery
          </div>

          <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.enablePickup)}
              onChange={(e) => patch({ enablePickup: e.target.checked })}
              className="accent-[#0F5C4D]"
            />
            <span className="inline-flex items-center gap-1">
              <Store className="w-3 h-3 text-[#64748B]" />
              Pickup point (shop / spaza / desk)
            </span>
          </label>
          {Boolean(cfg.enablePickup) && (
            <input
              type="number"
              min={0}
              value={cfg.pickupFee ?? 0}
              onChange={(e) => patch({ pickupFee: Math.max(0, Number(e.target.value) || 0) })}
              placeholder={`Pickup fee (${currency})`}
              aria-label={`Pickup fee for ${itemName}`}
              className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
            />
          )}

          <div className="pt-2 border-t border-[#E4E7EC] space-y-2">
            <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg.enablePinDelivery)}
                onChange={(e) => patch({ enablePinDelivery: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Map pin / landmark delivery
            </label>
            {Boolean(cfg.enablePinDelivery) && (
              <div className="space-y-1.5">
                <input
                  type="number"
                  min={0}
                  value={cfg.pinDeliveryFee ?? ''}
                  onChange={(e) =>
                    patch({
                      pinDeliveryFee: e.target.value ? Math.max(0, Number(e.target.value)) : undefined,
                    })
                  }
                  placeholder={`Zone fee (${currency}, optional)`}
                  aria-label={`Pin delivery fee for ${itemName}`}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
                <input
                  type="text"
                  value={cfg.deliveryNoteHint ?? ''}
                  onChange={(e) => patch({ deliveryNoteHint: e.target.value })}
                  placeholder="Hint e.g. Send Google Maps pin or gate landmark"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#E4E7EC] space-y-2">
            <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg.enableDistrictBusDelivery)}
                onChange={(e) => patch({ enableDistrictBusDelivery: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              District delivery / bus parcel
            </label>
            {Boolean(cfg.enableDistrictBusDelivery) && (
              <div className="space-y-1.5">
                <input
                  type="number"
                  min={0}
                  value={cfg.districtBusFee ?? ''}
                  onChange={(e) =>
                    patch({
                      districtBusFee: e.target.value ? Math.max(0, Number(e.target.value)) : undefined,
                    })
                  }
                  placeholder={`Parcel / district fee (${currency})`}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
                <input
                  type="text"
                  value={cfg.districtBusRouteHint ?? ''}
                  onChange={(e) => patch({ districtBusRouteHint: e.target.value })}
                  placeholder="e.g. Kampala, Jinja, Mbale bus park"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </div>
            )}
            <label className="flex items-center gap-2 text-[#334155] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(cfg.allowBulkQuote)}
                onChange={(e) => patch({ allowBulkQuote: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Allow bulk quotes for schools &amp; shops
            </label>
          </div>
        </div>
        )}
      </div>

      {/* Category-specific product settings (Hair products → Fashion → Vitamins) */}
      {!isServiceItem && (
      <div className="pt-3 border-t border-[#E4E7EC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-[#0F172A]">Product category &amp; safety fields</p>
            <p className="text-[11px] text-[#64748B]">
              Rollout order: Hair products first · Fashion second · Vitamins last (review required).
            </p>
          </div>
          <select
            aria-label={`Product category for ${itemName}`}
            value={category}
            onChange={(e) => {
              const nextCat = e.target.value as ProductCategory;
              patch({
                category: nextCat,
                ...(nextCat === 'vitamins' && !cfg.vitaminDetails?.reviewStatus
                  ? {
                      vitaminDetails: {
                        ...vitamin,
                        reviewStatus: 'pending_review',
                      },
                    }
                  : {}),
              });
            }}
            className="h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs font-medium text-[#0F172A]"
          >
            <option value="service">Service / booking</option>
            <option value="hair_products">Hair products (Rollout 1)</option>
            <option value="fashion">Fashion (Rollout 2)</option>
            <option value="vitamins">Vitamins &amp; supplements (Rollout 3 · review)</option>
            <option value="oranges">Farm produce — Oranges / citrus</option>
            <option value="honey">Farm produce — Honey (check UNBS)</option>
            <option value="mushrooms">Farm produce — Mushrooms (perishable)</option>
          </select>
        </div>

        {category !== 'service' && (
          <p className="text-[11px] text-[#475569]">
            <strong className="text-[#0F172A]">{meta.rolloutLabel}</strong> · Main risk: {meta.mainRisk}. {meta.guidance}
          </p>
        )}

        {category === 'hair_products' && (
          <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Hair type</span>
              <input
                type="text"
                value={hair.hairType ?? ''}
                onChange={(e) => patch({ hairDetails: { ...hair, hairType: e.target.value } })}
                placeholder="e.g. 4C coils / wigs / relaxed"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Size / volume</span>
              <input
                type="text"
                value={hair.size ?? ''}
                onChange={(e) => patch({ hairDetails: { ...hair, size: e.target.value } })}
                placeholder="e.g. 250 ml / 100 g"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Shade (if applicable)</span>
              <input
                type="text"
                value={hair.shade ?? ''}
                onChange={(e) => patch({ hairDetails: { ...hair, shade: e.target.value } })}
                placeholder="e.g. 1B Natural Black"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Batch number</span>
              <input
                type="text"
                value={hair.batchNumber ?? ''}
                onChange={(e) => patch({ hairDetails: { ...hair, batchNumber: e.target.value } })}
                placeholder="e.g. BATCH-2026-04"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono text-xs"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="block text-[11px] text-[#64748B]">Expiry date</span>
              <input
                type="date"
                value={hair.expiryDate ?? ''}
                onChange={(e) => patch({ hairDetails: { ...hair, expiryDate: e.target.value } })}
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
              />
            </label>
          </div>
        )}

        {category === 'fashion' && (
          <div className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Colour</span>
                <input
                  type="text"
                  value={fashion.colour ?? ''}
                  onChange={(e) => patch({ fashionDetails: { ...fashion, colour: e.target.value } })}
                  placeholder="e.g. Forest green / Black"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Made-to-order deposit % (optional)</span>
                <input
                  type="number"
                  min={0}
                  max={95}
                  value={fashion.madeToOrderDepositPercent ?? ''}
                  onChange={(e) =>
                    patch({
                      fashionDetails: {
                        ...fashion,
                        madeToOrderDepositPercent: e.target.value
                          ? Math.min(95, Math.max(0, Number(e.target.value)))
                          : undefined,
                      },
                    })
                  }
                  placeholder="e.g. 50"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Size chart / measurements</span>
                <textarea
                  rows={2}
                  value={fashion.sizeChart ?? ''}
                  onChange={(e) => patch({ fashionDetails: { ...fashion, sizeChart: e.target.value } })}
                  placeholder="e.g. S: bust 84cm · M: bust 92cm · L: bust 100cm"
                  className="w-full p-2 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Exchanges &amp; sizing note</span>
                <input
                  type="text"
                  value={fashion.exchangePolicy ?? ''}
                  onChange={(e) => patch({ fashionDetails: { ...fashion, exchangePolicy: e.target.value } })}
                  placeholder="e.g. Unworn size exchanges within 7 days of delivery"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
              <p className="text-[11px] font-semibold text-[#334155]">Stock per variant</p>
              {variantList.length > 0 && (
                <div className="divide-y divide-[#F1F5F9] border border-[#E4E7EC] rounded-md">
                  {variantList.map((v) => (
                    <div key={v.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#0F172A]">
                        {v.size || 'One size'} · {v.colour || 'Standard'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#475569]">{v.stock} in stock</span>
                        <button
                          type="button"
                          onClick={() =>
                            patch({
                              fashionDetails: {
                                ...fashion,
                                variants: variantList.filter((x) => x.id !== v.id),
                              },
                            })
                          }
                          aria-label={`Remove variant ${v.size} ${v.colour}`}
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
                  value={newVariantSize}
                  onChange={(e) => setNewVariantSize(e.target.value)}
                  placeholder="Size (e.g. M)"
                  className="col-span-4 h-8 px-2 rounded-md border border-[#D0D5DD] text-xs"
                />
                <input
                  type="text"
                  value={newVariantColour}
                  onChange={(e) => setNewVariantColour(e.target.value)}
                  placeholder="Colour"
                  className="col-span-4 h-8 px-2 rounded-md border border-[#D0D5DD] text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={newVariantStock}
                  onChange={(e) => setNewVariantStock(e.target.value)}
                  aria-label="Variant stock quantity"
                  className="col-span-2 h-8 px-2 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newVariantSize.trim() && !newVariantColour.trim()) return;
                    patch({
                      fashionDetails: {
                        ...fashion,
                        variants: [
                          ...variantList,
                          {
                            id: uid('var'),
                            size: newVariantSize.trim() || 'One size',
                            colour: newVariantColour.trim() || fashion.colour || 'Standard',
                            stock: Math.max(0, Number(newVariantStock) || 0),
                          },
                        ],
                      },
                    });
                    setNewVariantSize('');
                    setNewVariantColour('');
                    setNewVariantStock('1');
                  }}
                  className="col-span-2 h-8 px-2 rounded-md bg-[#0F5C4D] text-white inline-flex items-center justify-center gap-1 font-medium cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {category === 'vitamins' && (
          <div className="p-3.5 rounded-lg bg-white border border-[#FDE68A] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                <ShieldAlert className="w-3.5 h-3.5" />
                Supplement listing — review required before going live
              </p>
              <select
                aria-label={`Review status for ${itemName}`}
                value={vitamin.reviewStatus ?? 'pending_review'}
                onChange={(e) =>
                  patch({
                    vitaminDetails: {
                      ...vitamin,
                      reviewStatus: e.target.value as 'pending_review' | 'approved' | 'rejected',
                    },
                  })
                }
                className="h-7 px-2 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[11px] font-medium text-[#92400E]"
              >
                <option value="pending_review">Pending review (hidden)</option>
                <option value="approved">Approved to publish</option>
                <option value="rejected">Rejected / hold</option>
              </select>
            </div>

            {vitaminClaims.length > 0 && (
              <div className="p-2.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Possible health claim detected ({vitaminClaims.join(', ')}). Remove any claim that a product cures, treats, heals, diagnoses, or prevents disease before publishing.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Ingredients</span>
                <textarea
                  rows={2}
                  value={vitamin.ingredients ?? ''}
                  onChange={(e) => patch({ vitaminDetails: { ...vitamin, ingredients: e.target.value } })}
                  placeholder="Exact ingredients list from the bottle label"
                  className="w-full p-2 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Dosage (as labelled)</span>
                <input
                  type="text"
                  value={vitamin.dosageLabel ?? ''}
                  onChange={(e) => patch({ vitaminDetails: { ...vitamin, dosageLabel: e.target.value } })}
                  placeholder="e.g. 1 capsule daily with water"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Expiry date</span>
                <input
                  type="date"
                  value={vitamin.expiryDate ?? ''}
                  onChange={(e) => patch({ vitaminDetails: { ...vitamin, expiryDate: e.target.value } })}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Warnings</span>
                <input
                  type="text"
                  value={vitamin.warnings ?? ''}
                  onChange={(e) => patch({ vitaminDetails: { ...vitamin, warnings: e.target.value } })}
                  placeholder="e.g. Keep out of reach of children. Consult a doctor if pregnant."
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Supplier details</span>
                <input
                  type="text"
                  value={vitamin.supplierDetails ?? ''}
                  onChange={(e) => patch({ vitaminDetails: { ...vitamin, supplierDetails: e.target.value } })}
                  placeholder="Registered supplier name, batch & contact details"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
            </div>

            <label className="flex items-start gap-2 text-[11px] text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(vitamin.disclaimerConfirmed)}
                onChange={(e) =>
                  patch({
                    vitaminDetails: {
                      ...vitamin,
                      disclaimerConfirmed: e.target.checked,
                      disclaimerText:
                        vitamin.disclaimerText ||
                        'This unregistered medicine/supplement has not been evaluated for quality, safety, or intended use where applicable.',
                    },
                  })
                }
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                Required label disclaimer confirmed (no disease cure/treatment claims). Hold live sales until a regulatory adviser and your payment provider approve.
              </span>
            </label>

            {vitaminIssues.length > 0 && (
              <p className="text-[11px] text-[#92400E]">
                Before publishing: {vitaminIssues.join(' · ')}
              </p>
            )}
          </div>
        )}

        {category === 'oranges' && (
          <div className="p-3.5 rounded-lg bg-white border border-[#E4E7EC] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Selling unit</span>
                <select
                  value={oranges.sellingUnit ?? 'bag'}
                  onChange={(e) =>
                    patch({
                      orangeDetails: {
                        ...oranges,
                        sellingUnit: e.target.value as 'kg' | 'bag' | 'crate',
                      },
                    })
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs"
                >
                  <option value="kg">Per kg</option>
                  <option value="bag">Per bag</option>
                  <option value="crate">Per crate</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Grade</span>
                <input
                  type="text"
                  value={oranges.grade ?? ''}
                  onChange={(e) => patch({ orangeDetails: { ...oranges, grade: e.target.value } })}
                  placeholder="e.g. Grade 1 / Juicing / Export"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Harvest season</span>
                <input
                  type="text"
                  value={oranges.harvestSeason ?? ''}
                  onChange={(e) => patch({ orangeDetails: { ...oranges, harvestSeason: e.target.value } })}
                  placeholder="e.g. June – August"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Min. wholesale quantity</span>
                <input
                  type="number"
                  min={1}
                  value={oranges.minWholesaleQty ?? ''}
                  onChange={(e) =>
                    patch({
                      orangeDetails: {
                        ...oranges,
                        minWholesaleQty: e.target.value ? Math.max(1, Math.floor(Number(e.target.value))) : undefined,
                      },
                    })
                  }
                  placeholder="e.g. 10 bags"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Expected harvest date (pre-order)</span>
                <input
                  type="date"
                  value={oranges.expectedHarvestDate ?? ''}
                  onChange={(e) => patch({ orangeDetails: { ...oranges, expectedHarvestDate: e.target.value } })}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[#334155] pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(oranges.allowPreOrder)}
                  onChange={(e) => patch({ orangeDetails: { ...oranges, allowPreOrder: e.target.checked } })}
                  className="accent-[#0F5C4D]"
                />
                Allow pre-order before harvest
              </label>
            </div>
          </div>
        )}

        {category === 'honey' && (
          <div className="p-3.5 rounded-lg bg-white border border-[#FDE68A] space-y-3">
            <div className="p-2.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Check whether this honey needs <strong>UNBS certification</strong> before selling in Uganda.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Primary bottle size</span>
                <input
                  type="text"
                  value={honey.bottleSize ?? ''}
                  onChange={(e) => patch({ honeyDetails: { ...honey, bottleSize: e.target.value } })}
                  placeholder="e.g. 500 g / 1 kg / 250 ml"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Batch number</span>
                <input
                  type="text"
                  value={honey.batchNumber ?? ''}
                  onChange={(e) => patch({ honeyDetails: { ...honey, batchNumber: e.target.value } })}
                  placeholder="e.g. HNY-2026-09"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Bottling date</span>
                <input
                  type="date"
                  value={honey.bottlingDate ?? ''}
                  onChange={(e) => patch({ honeyDetails: { ...honey, bottlingDate: e.target.value } })}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[#64748B]">Certification status</span>
                <select
                  value={honey.certificationStatus ?? 'unbs_check_needed'}
                  onChange={(e) =>
                    patch({
                      honeyDetails: {
                        ...honey,
                        certificationStatus: e.target.value as
                          | 'unbs_check_needed'
                          | 'unbs_certified'
                          | 'pending_lab'
                          | 'exempt_note',
                      },
                    })
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs"
                >
                  <option value="unbs_check_needed">UNBS check required</option>
                  <option value="pending_lab">Pending UNBS / lab test</option>
                  <option value="unbs_certified">UNBS certified</option>
                  <option value="exempt_note">Verified exempt / note added</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[#64748B]">Certification / permit reference</span>
                <input
                  type="text"
                  value={honey.certificationNote ?? ''}
                  onChange={(e) => patch({ honeyDetails: { ...honey, certificationNote: e.target.value } })}
                  placeholder="e.g. UNBS Q-Mark ref or testing lab certificate"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
                />
              </label>
            </div>
            <label className="flex items-start gap-2 text-[11px] text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(honey.unbsCheckedConfirmed)}
                onChange={(e) => patch({ honeyDetails: { ...honey, unbsCheckedConfirmed: e.target.checked } })}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>I have checked whether this honey batch requires UNBS certification before sale.</span>
            </label>

            <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
              <p className="text-[11px] font-semibold text-[#334155]">Stock per bottle size</p>
              {honeyVariants.length > 0 && (
                <div className="divide-y divide-[#F1F5F9] border border-[#E4E7EC] rounded-md">
                  {honeyVariants.map((v) => (
                    <div key={v.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#0F172A]">{v.size}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#475569]">{v.stock} jars</span>
                        <button
                          type="button"
                          onClick={() =>
                            patch({
                              honeyDetails: {
                                ...honey,
                                variants: honeyVariants.filter((x) => x.id !== v.id),
                              },
                            })
                          }
                          aria-label={`Remove honey size ${v.size}`}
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
                  value={newHoneySize}
                  onChange={(e) => setNewHoneySize(e.target.value)}
                  placeholder="Bottle size (e.g. 500g)"
                  className="col-span-6 h-8 px-2 rounded-md border border-[#D0D5DD] text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={newHoneyStock}
                  onChange={(e) => setNewHoneyStock(e.target.value)}
                  aria-label="Bottle size stock"
                  className="col-span-3 h-8 px-2 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newHoneySize.trim()) return;
                    patch({
                      honeyDetails: {
                        ...honey,
                        variants: [
                          ...honeyVariants,
                          {
                            id: uid('hny'),
                            size: newHoneySize.trim(),
                            stock: Math.max(0, Math.floor(Number(newHoneyStock) || 0)),
                          },
                        ],
                      },
                    });
                    setNewHoneySize('');
                    setNewHoneyStock('10');
                  }}
                  className="col-span-3 h-8 px-2 rounded-md bg-[#0F5C4D] text-white inline-flex items-center justify-center gap-1 font-medium cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {category === 'mushrooms' && (
          <div className="p-3.5 rounded-lg bg-white border border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Fresh or dried</span>
              <select
                value={mushrooms.form ?? 'fresh'}
                onChange={(e) =>
                  patch({
                    mushroomDetails: { ...mushrooms, form: e.target.value as 'fresh' | 'dried' },
                  })
                }
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] bg-white text-xs"
              >
                <option value="fresh">Fresh (short shelf life)</option>
                <option value="dried">Dried (longer shelf life)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Harvest day</span>
              <input
                type="text"
                value={mushrooms.harvestDay ?? ''}
                onChange={(e) => patch({ mushroomDetails: { ...mushrooms, harvestDay: e.target.value } })}
                placeholder="e.g. Tuesdays & Fridays"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Order cut-off time</span>
              <input
                type="text"
                value={mushrooms.orderCutoff ?? ''}
                onChange={(e) => patch({ mushroomDetails: { ...mushrooms, orderCutoff: e.target.value } })}
                placeholder="e.g. 10:00 AM for same-day dispatch"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[#64748B]">Short shelf life note</span>
              <input
                type="text"
                value={mushrooms.shelfLifeNote ?? ''}
                onChange={(e) => patch({ mushroomDetails: { ...mushrooms, shelfLifeNote: e.target.value } })}
                placeholder="e.g. Best within 2–3 days chilled"
                className="w-full h-8 px-2.5 rounded-md border border-[#D0D5DD] text-xs"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={mushrooms.sameDayPickup !== false}
                onChange={(e) => patch({ mushroomDetails: { ...mushrooms, sameDayPickup: e.target.checked } })}
                className="accent-[#0F5C4D]"
              />
              Same-day pickup available
            </label>
            <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={mushrooms.sameDayDelivery !== false}
                onChange={(e) => patch({ mushroomDetails: { ...mushrooms, sameDayDelivery: e.target.checked } })}
                className="accent-[#0F5C4D]"
              />
              Same-day delivery available
            </label>
          </div>
        )}

        {isFarmProduceCategory(category) && (
          <p className="text-[11px] text-[#64748B]">
            Spoiled goods rule shown at checkout: {DEFAULT_SPOILED_GOODS_POLICY_TEXT}
          </p>
        )}
      </div>
      )}
    </div>
  );
};
