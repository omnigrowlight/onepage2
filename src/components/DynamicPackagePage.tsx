import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Minus,
  Plus,
} from 'lucide-react';
import defaultEventHero from '../assets/images/bunmi50_hero_1798726979524.jpg';
import {
  PACKAGE_CATEGORY_META,
  PACKAGE_CURRENCY_META,
  findPackageBySlug,
  formatPackageMoney,
  savePackageBookingLocally,
  type PackageCurrencyCode,
} from '../data/packageTemplates';
import type {
  ConciergePackage,
  PackageBookingSubmission,
  PackageServiceItem,
} from '../types/engines';

interface DynamicPackagePageProps {
  slug: string;
  tenantSlug?: string;
  packages?: ConciergePackage[];
  onBack?: () => void;
  onRecordBooking?: (submission: PackageBookingSubmission) => void;
}

export const DynamicPackagePage: React.FC<DynamicPackagePageProps> = ({
  slug,
  tenantSlug,
  packages,
  onBack,
  onRecordBooking,
}) => {
  const pkg = useMemo(() => findPackageBySlug(slug, packages), [slug, packages]);

  const [currency, setCurrency] = useState<PackageCurrencyCode>(
    (pkg?.defaultCurrency as PackageCurrencyCode) || 'GBP'
  );
  const [selected, setSelected] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    if (pkg) {
      for (const s of pkg.services) {
        if (s.defaultQty && s.defaultQty > 0) init[s.id] = s.defaultQty;
      }
    }
    return init;
  });

  const [promoInput, setPromoInput] = useState(pkg?.discountCode ?? '');
  const [promoApplied, setPromoApplied] = useState<string | null>(
    pkg?.discountCode ? pkg.discountCode : null
  );
  const [promoError, setPromoError] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [guests, setGuests] = useState(1);
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [hotelPreference, setHotelPreference] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmed, setConfirmed] = useState<PackageBookingSubmission | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const chapters = useMemo(() => {
    if (!pkg) return [];
    const order: string[] = [];
    for (const s of pkg.services) {
      if (!order.includes(s.chapter)) order.push(s.chapter);
    }
    return order.map((chapter) => ({
      chapter,
      items: pkg.services.filter((s) => s.chapter === chapter),
    }));
  }, [pkg]);

  const selectedItems = useMemo(() => {
    if (!pkg) return [];
    return pkg.services
      .filter((s) => (selected[s.id] ?? 0) > 0)
      .map((s) => ({ ...s, qty: selected[s.id] }));
  }, [pkg, selected]);

  if (!pkg) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center px-5 text-center space-y-4">
        <p className="text-xs font-medium text-[#A87B32]">Package not found</p>
        <h1 className="font-serif text-3xl font-semibold text-[#0F5C4D]">
          We could not find &ldquo;{slug}&rdquo;
        </h1>
        <p className="text-sm text-[#57534E] max-w-md">
          This package link may be paused or removed. Check the link with your organizer or create a new package inside Reservations → Packages &amp; vendors.
        </p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-lg bg-[#0F5C4D] text-white text-xs font-semibold cursor-pointer"
          >
            Back to workspace
          </button>
        )}
      </div>
    );
  }

  const vendorMap = new Map(pkg.vendors.map((v) => [v.id, v]));
  const subtotalUsd = selectedItems.reduce((sum, i) => sum + i.priceUsd * i.qty, 0);
  const discountActive =
    Boolean(pkg.discountCode) &&
    promoApplied !== null &&
    promoApplied.toUpperCase() === pkg.discountCode.toUpperCase();
  const discountUsd = discountActive
    ? (subtotalUsd * Math.max(0, Math.min(75, pkg.discountPercent))) / 100
    : 0;
  const totalUsd = Math.max(0, subtotalUsd - discountUsd);
  const hasQuoteItems = selectedItems.some((i) => i.quoteOnly);

  const toggleService = (item: PackageServiceItem) => {
    setSelected((prev) => {
      if ((prev[item.id] ?? 0) > 0) {
        const next = { ...prev };
        delete next[item.id];
        return next;
      }
      return { ...prev, [item.id]: item.perGuest ? guests : 1 };
    });
  };

  const adjustQty = (id: string, delta: number) => {
    setSelected((prev) => {
      const nextQty = (prev[id] ?? 0) + delta;
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: Math.min(50, nextQty) };
    });
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setPromoApplied(null);
      setPromoError('');
      return;
    }
    if (pkg.discountCode && code === pkg.discountCode.toUpperCase()) {
      setPromoApplied(code);
      setPromoError('');
    } else {
      setPromoApplied(null);
      setPromoError(
        pkg.discountCode
          ? `Code "${code}" not recognized. Use ${pkg.discountCode} for this package.`
          : 'No discount code is active for this package.'
      );
    }
  };

  const buildSummaryText = (sub: PackageBookingSubmission) => {
    return [
      `${sub.packageTitle.toUpperCase()}`,
      `Reference: ${sub.reference}`,
      `Guest: ${sub.fullName} (${sub.guests} guest${sub.guests === 1 ? '' : 's'})`,
      `Phone / WhatsApp: ${sub.phone}`,
      `Email: ${sub.email}`,
      sub.arrivalDate || sub.departureDate
        ? `Dates: ${sub.arrivalDate || 'TBD'} to ${sub.departureDate || 'TBD'}`
        : '',
      sub.flightNumber ? `Flight: ${sub.flightNumber}` : '',
      sub.hotelPreference ? `Hotel preference: ${sub.hotelPreference}` : '',
      '',
      'Selected Services:',
      ...sub.selectedServices.map(
        (s) =>
          `- ${s.name} (x${s.qty})${s.priceUsd > 0 ? ` — ${formatPackageMoney(s.priceUsd * s.qty, sub.currency)}` : ' — Quoted separately'}`
      ),
      '',
      `Estimated subtotal: ${formatPackageMoney(sub.subtotal, sub.currency)}`,
      sub.promoCodeApplied
        ? `Discount (${sub.promoCodeApplied} · ${sub.discountPercent}% off): -${formatPackageMoney(sub.discountAmount, sub.currency)}`
        : '',
      `Estimated total: ${formatPackageMoney(sub.total, sub.currency)}${hasQuoteItems ? ' + quoted items' : ''}`,
      sub.notes ? `\nNotes: ${sub.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D+/g, '').length < 7) {
      setFormError('Please enter a valid WhatsApp or phone number.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (selectedItems.length === 0) {
      setFormError('Select at least one service to include in your package.');
      return;
    }
    setFormError('');
    const prefix = pkg.slug.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 4) || 'PKG';
    const ref = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    const submission: PackageBookingSubmission = {
      id: `pbook-${Date.now().toString(36)}`,
      packageId: pkg.id,
      packageSlug: pkg.slug,
      packageTitle: pkg.title,
      reference: ref,
      createdAt: new Date().toISOString(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      guests,
      arrivalDate,
      departureDate,
      flightNumber: flightNumber.trim(),
      hotelPreference: hotelPreference.trim(),
      promoCodeApplied: discountActive ? pkg.discountCode : null,
      discountPercent: discountActive ? pkg.discountPercent : 0,
      currency,
      subtotal: subtotalUsd,
      discountAmount: discountUsd,
      total: totalUsd,
      selectedServices: selectedItems.map((i) => ({
        id: i.id,
        name: i.name,
        unitLabel: i.unitLabel,
        qty: i.qty,
        priceUsd: i.priceUsd,
        vendorId: i.vendorId,
      })),
      notes: notes.trim(),
      status: 'new',
    };

    savePackageBookingLocally(submission);
    onRecordBooking?.(submission);
    setConfirmed(submission);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadItinerary = (sub: PackageBookingSubmission) => {
    const blob = new Blob([buildSummaryText(sub)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sub.reference}-itinerary.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}#/package/${encodeURIComponent(pkg.slug)}`;
  const copyShareUrl = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const firstVendorWa = pkg.vendors.find((v) => v.whatsapp)?.whatsapp ?? '';
  const whatsappTarget = (pkg.organizerWhatsapp || firstVendorWa).replace(/\D+/g, '');
  const heroSrc = pkg.heroImageUrl?.trim() || defaultEventHero;
  const catLabel = PACKAGE_CATEGORY_META[pkg.category]?.label ?? 'Package';

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917] font-sans">
      <header className="sticky top-0 z-30 bg-[#FAF7F2]/95 backdrop-blur border-b border-[#E5DEC9]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#0F5C4D] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Workspace
              </button>
            )}
            <span className="font-serif text-lg font-semibold tracking-tight text-[#0F5C4D] truncate">
              {pkg.title}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <select
              aria-label="Select display currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as PackageCurrencyCode)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D6CEB8] bg-white text-[#1C1917] font-medium cursor-pointer"
            >
              {(Object.keys(PACKAGE_CURRENCY_META) as PackageCurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {PACKAGE_CURRENCY_META[code].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex items-center gap-1.5 text-[#57534E] hover:text-[#0F5C4D] font-medium cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0F5C4D]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>
      </header>

      {confirmed ? (
        <main className="max-w-3xl mx-auto px-5 py-16 space-y-8">
          <div className="space-y-3 text-center">
            <p className="text-xs font-medium text-[#A87B32]">
              Request received · Reference {confirmed.reference}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#0F5C4D] text-balance">
              Thank you, {confirmed.fullName.split(' ')[0]}
            </h1>
            <p className="text-sm text-[#57534E] max-w-xl mx-auto leading-relaxed">
              Your customized package request for <strong>{pkg.title}</strong> has been logged. Keep your reference number handy while our team coordinates with each vendor.
            </p>
          </div>

          <div className="bg-white border border-[#E5DEC9] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#EFEAE0] text-xs">
              <div>
                <p className="text-[#78716C]">Arrival</p>
                <p className="font-mono tabular-nums font-semibold mt-0.5">{confirmed.arrivalDate || 'TBD'}</p>
              </div>
              <div>
                <p className="text-[#78716C]">Departure</p>
                <p className="font-mono tabular-nums font-semibold mt-0.5">{confirmed.departureDate || 'TBD'}</p>
              </div>
              <div>
                <p className="text-[#78716C]">Guests</p>
                <p className="font-mono tabular-nums font-semibold mt-0.5">{confirmed.guests}</p>
              </div>
              <div>
                <p className="text-[#78716C]">Code</p>
                <p className="font-mono font-semibold text-[#0F5C4D] mt-0.5">
                  {confirmed.promoCodeApplied ? `${confirmed.promoCodeApplied} (-${confirmed.discountPercent}%)` : 'None'}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#EFEAE0] text-sm">
              {confirmed.selectedServices.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <span>
                    {s.name} <span className="text-[#78716C] text-xs">× {s.qty}</span>
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {s.priceUsd > 0 ? formatPackageMoney(s.priceUsd * s.qty, confirmed.currency) : 'Quoted separately'}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E5DEC9] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#57534E]">
                <span>Estimated subtotal</span>
                <span className="font-mono tabular-nums">{formatPackageMoney(confirmed.subtotal, confirmed.currency)}</span>
              </div>
              {confirmed.discountAmount > 0 && (
                <div className="flex justify-between text-[#0F5C4D]">
                  <span>{confirmed.promoCodeApplied} discount ({confirmed.discountPercent}%)</span>
                  <span className="font-mono tabular-nums">-{formatPackageMoney(confirmed.discountAmount, confirmed.currency)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base pt-1">
                <span>Estimated total</span>
                <span className="font-mono tabular-nums">{formatPackageMoney(confirmed.total, confirmed.currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleDownloadItinerary(confirmed)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download itinerary
            </button>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(buildSummaryText(confirmed)).catch(() => {})}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold border border-[#D6CEB8] bg-white hover:border-[#0F5C4D] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy summary
            </button>
            {whatsappTarget && (
              <a
                href={`https://wa.me/${whatsappTarget}?text=${encodeURIComponent(buildSummaryText(confirmed))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold border border-[#0F5C4D] text-[#0F5C4D] hover:bg-[#0F5C4D]/5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Send on WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="px-4 py-2.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Make another request
            </button>
          </div>
        </main>
      ) : (
        <>
          {/* Hero */}
          <section className="relative overflow-hidden bg-[#0F2A24] text-[#FAF7F2]">
            <img
              src={heroSrc}
              alt={pkg.title}
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1F1A]/90 via-[#0A1F1A]/55 to-[#0A1F1A]/35" />
            <div className="relative max-w-6xl mx-auto px-5 py-20 sm:py-28">
              <div className="max-w-2xl space-y-5">
                <p className="text-xs sm:text-sm font-medium text-[#E5C992]">
                  {catLabel} · {pkg.dateLabel} · {pkg.location}
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] text-white text-balance">
                  {pkg.title}
                </h1>
                <p className="text-sm sm:text-base text-[#EAE3D2] leading-relaxed max-w-xl">
                  {pkg.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href="#package-builder"
                    className="px-6 py-3 rounded-lg bg-[#C9A257] hover:bg-[#B89044] text-[#141A18] text-xs font-semibold transition-colors"
                  >
                    Build your package
                  </a>
                  {pkg.discountCode && (
                    <span className="text-xs text-[#E5C992]">
                      Save {pkg.discountPercent}% with code{' '}
                      <span className="font-mono font-semibold text-white">{pkg.discountCode}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Dynamic Partners & Vendors Strip */}
          {pkg.vendors.length > 0 && (
            <section className="max-w-6xl mx-auto px-5 py-10 border-b border-[#E5DEC9]">
              <p className="text-xs font-medium text-[#A87B32] mb-4">
                Coordinating vendors &amp; travel partners
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {pkg.vendors.map((v) => (
                  <div key={v.id} className="space-y-1">
                    <p className="text-xs text-[#78716C]">
                      {v.role}
                      {v.agencyName ? ` · ${v.agencyName}` : ''}
                    </p>
                    <p className="font-serif text-xl font-semibold text-[#0F5C4D]">{v.name}</p>
                    {v.note && <p className="text-xs text-[#57534E] leading-relaxed">{v.note}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-[#44403C]">
                      {v.phone && <span className="font-mono tabular-nums">{v.phone}</span>}
                      {v.email && (
                        <a
                          href={`mailto:${v.email}`}
                          className="inline-flex items-center gap-1 text-[#0F5C4D] hover:underline"
                        >
                          <Mail className="w-3 h-3" />
                          {v.email}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Package Builder + Sticky Form */}
          <main id="package-builder" className="max-w-6xl mx-auto px-5 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-7 space-y-12">
                {chapters.length === 0 ? (
                  <p className="text-sm text-[#78716C]">No services have been added to this package yet.</p>
                ) : (
                  chapters.map(({ chapter, items }) => (
                    <section key={chapter} className="space-y-4">
                      <h2 className="font-serif text-2xl font-semibold text-[#0F5C4D] pb-2 border-b border-[#E5DEC9]">
                        {chapter}
                      </h2>
                      <div className="divide-y divide-[#E5DEC9]">
                        {items.map((item) => {
                          const qty = selected[item.id] ?? 0;
                          const active = qty > 0;
                          const linkedVendor = item.vendorId ? vendorMap.get(item.vendorId) : undefined;
                          return (
                            <div
                              key={item.id}
                              className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                            >
                              <div className="flex items-start gap-3 pr-2">
                                <input
                                  id={`dyn-${item.id}`}
                                  type="checkbox"
                                  checked={active}
                                  onChange={() => toggleService(item)}
                                  className="mt-1 w-4 h-4 accent-[#0F5C4D] cursor-pointer shrink-0"
                                />
                                <div>
                                  <label
                                    htmlFor={`dyn-${item.id}`}
                                    className="text-sm sm:text-base font-semibold text-[#1C1917] cursor-pointer"
                                  >
                                    {item.name}
                                  </label>
                                  <p className="text-xs sm:text-sm text-[#57534E] leading-relaxed mt-0.5 max-w-lg">
                                    {item.description}
                                  </p>
                                  <p className="text-xs text-[#78716C] mt-1">
                                    {item.quoteOnly
                                      ? item.unitLabel
                                      : `${formatPackageMoney(item.priceUsd, currency)} · ${item.unitLabel}`}
                                    {linkedVendor ? ` · Via ${linkedVendor.agencyName || linkedVendor.name}` : ''}
                                  </p>
                                </div>
                              </div>

                              {active && (
                                <div className="pl-7 sm:pl-0 flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    aria-label={`Decrease quantity for ${item.name}`}
                                    onClick={() => adjustQty(item.id, -1)}
                                    className="w-8 h-8 rounded-lg border border-[#D6CEB8] bg-white flex items-center justify-center text-[#44403C] hover:border-[#0F5C4D] cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Increase quantity for ${item.name}`}
                                    onClick={() => adjustQty(item.id, 1)}
                                    className="w-8 h-8 rounded-lg border border-[#D6CEB8] bg-white flex items-center justify-center text-[#44403C] hover:border-[#0F5C4D] cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>

              <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E5DEC9] rounded-xl p-6 sm:p-7 space-y-6">
                <div className="space-y-1">
                  <h2 className="font-serif text-2xl font-semibold text-[#0F5C4D]">
                    Your package summary
                  </h2>
                  <p className="text-xs text-[#78716C]">
                    {selectedItems.length} item{selectedItems.length === 1 ? '' : 's'} selected · Estimate in {currency}
                  </p>
                </div>

                {selectedItems.length === 0 ? (
                  <p className="text-xs text-[#78716C] py-4 border-y border-[#EFEAE0]">
                    Select services on the left to build your tailored itinerary.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFEAE0] border-y border-[#EFEAE0] max-h-52 overflow-y-auto text-xs">
                    {selectedItems.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-[#292524] truncate">
                          {item.name} <span className="text-[#78716C]">×{item.qty}</span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {item.quoteOnly ? 'Quote' : formatPackageMoney(item.priceUsd * item.qty, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {pkg.discountCode && (
                  <form onSubmit={handleApplyPromo} className="space-y-2">
                    <label htmlFor="dyn-promo" className="text-xs font-medium text-[#44403C]">
                      Discount code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="dyn-promo"
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder={pkg.discountCode}
                        className="flex-1 h-10 px-3 rounded-lg border border-[#D6CEB8] font-mono text-xs uppercase focus:outline-none focus:border-[#0F5C4D]"
                      />
                      <button
                        type="submit"
                        className="px-4 h-10 rounded-lg border border-[#0F5C4D] text-[#0F5C4D] text-xs font-semibold hover:bg-[#0F5C4D]/5 cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {discountActive && (
                      <p className="text-xs text-[#0F5C4D]">
                        {pkg.discountCode} applied · {pkg.discountPercent}% off priced services
                      </p>
                    )}
                    {promoError && <p className="text-xs text-[#B91C1C]">{promoError}</p>}
                    {tenantSlug && (
                      <a
                        href={`#/checkout/${encodeURIComponent(tenantSlug)}?promo=${encodeURIComponent(pkg.discountCode)}`}
                        className="inline-block text-[11px] font-semibold text-[#0F5C4D] hover:underline"
                      >
                        Use {pkg.discountCode} in express checkout →
                      </a>
                    )}
                  </form>
                )}

                <div className="space-y-1.5 text-xs pt-1 border-t border-[#EFEAE0]">
                  <div className="flex justify-between text-[#57534E]">
                    <span>Estimated subtotal</span>
                    <span className="font-mono tabular-nums">{formatPackageMoney(subtotalUsd, currency)}</span>
                  </div>
                  {discountUsd > 0 && (
                    <div className="flex justify-between text-[#0F5C4D] font-medium">
                      <span>{pkg.discountCode} savings ({pkg.discountPercent}%)</span>
                      <span className="font-mono tabular-nums">-{formatPackageMoney(discountUsd, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold pt-1.5">
                    <span>Estimated total</span>
                    <span className="font-mono tabular-nums">{formatPackageMoney(totalUsd, currency)}</span>
                  </div>
                  {hasQuoteItems && (
                    <p className="text-[11px] text-[#78716C]">
                      Quoted items (such as flights) will be confirmed separately by the assigned vendor.
                    </p>
                  )}
                </div>

                <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#EFEAE0] text-xs">
                  <div className="space-y-1">
                    <label htmlFor="dg-name" className="font-medium text-[#44403C]">Full name</label>
                    <input
                      id="dg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="dg-phone" className="font-medium text-[#44403C]">WhatsApp / phone</label>
                      <input
                        id="dg-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="dg-email" className="font-medium text-[#44403C]">Email address</label>
                      <input
                        id="dg-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="dg-arr" className="font-medium text-[#44403C]">Arrival</label>
                      <input
                        id="dg-arr"
                        type="date"
                        value={arrivalDate}
                        onChange={(e) => setArrivalDate(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="dg-dep" className="font-medium text-[#44403C]">Departure</label>
                      <input
                        id="dg-dep"
                        type="date"
                        value={departureDate}
                        onChange={(e) => setDepartureDate(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <label htmlFor="dg-guests" className="font-medium text-[#44403C]">Guests</label>
                      <input
                        id="dg-guests"
                        type="number"
                        min={1}
                        max={50}
                        value={guests}
                        onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] font-mono tabular-nums focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="dg-flight" className="font-medium text-[#44403C]">Flight no. (optional)</label>
                      <input
                        id="dg-flight"
                        type="text"
                        value={flightNumber}
                        onChange={(e) => setFlightNumber(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="dg-hotel" className="font-medium text-[#44403C]">Stay preference</label>
                      <input
                        id="dg-hotel"
                        type="text"
                        value={hotelPreference}
                        onChange={(e) => setHotelPreference(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="dg-notes" className="font-medium text-[#44403C]">Preferences or special requests</label>
                    <textarea
                      id="dg-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D6CEB8] focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>

                  {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}

                  <button
                    type="submit"
                    className="w-full h-11 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Submit package booking request
                  </button>
                </form>
              </aside>
            </div>
          </main>
        </>
      )}

      <footer className="border-t border-[#E5DEC9] py-8 px-5 text-center text-xs text-[#78716C]">
        {pkg.title} · {pkg.location} · {pkg.dateLabel}
        {pkg.discountCode ? ` · Code ${pkg.discountCode}` : ''}
      </footer>
    </div>
  );
};
