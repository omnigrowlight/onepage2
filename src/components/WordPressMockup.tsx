import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Globe,
  MapPin,
  MessageCircle,
  Monitor,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl, formatMoney } from '../data/countryConfig';
import { isModuleEnabled } from '../data/modulesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { SELLING_SALON_IMAGES } from '../data/sellingPageConfig';
import {
  createDefaultSiteLaunch,
  getSectorCopyPack,
  getThemesForSector,
  resolveSectorCategory,
} from '../data/siteThemes';
import { todayIso } from '../store/storage';
import { computeAvailabilityStrip, formatFriendlyDate } from '../utils/availability';
import { downloadWordPressThemeZip } from '../utils/wpThemeGenerator';
import type { OmniGrowData, SalonStaff } from '../types/omnigrow';

interface WordPressMockupProps {
  data: OmniGrowData;
  /** True only when viewed inside the owner's workspace preview. Public shared links keep this false. */
  isOwnerPreview?: boolean;
  onSelectTheme?: (themeId: string) => void;
  onOpenIntakeForm: () => void;
  onOpenPortal?: (kind: 'parent' | 'client' | 'customer' | 'stylist') => void;
  onExit: () => void;
}

type MockupPageKey = 'home' | 'pricing' | 'directory' | 'shop' | 'contact';

function getActualPaymentSummary(data: OmniGrowData): { headline: string; detail: string } {
  const pay = data.settings.payments;
  const methods: string[] = [];

  if (pay.collectionMode === 'omnigrow_split') {
    return {
      headline: 'Secure online payments',
      detail: 'Pay by card, instant EFT, or mobile transfer through Paystack.',
    };
  }
  if (pay.collectionMode === 'flutterwave_split') {
    return {
      headline: 'Secure online payments',
      detail: 'Pay by card or Mobile Money through Flutterwave.',
    };
  }

  if (pay.gatewayStatus?.yoco) methods.push('Yoco card');
  if (pay.gatewayStatus?.payfast) methods.push('PayFast');
  if (pay.gatewayStatus?.pawapay) methods.push('Mobile Money');
  if (pay.gatewayStatus?.onegate) methods.push('online card');
  if (pay.mobileMoneyNumber) {
    methods.push(pay.mobileMoneyProvider || 'Mobile Money');
  }
  if (pay.bankName && pay.accountNumber) {
    methods.push(`EFT (${pay.bankName})`);
  } else if (pay.bankName) {
    methods.push('EFT');
  }

  if (methods.length === 0) {
    return {
      headline: 'Flexible payment options',
      detail: 'Payment details are shared when your booking is confirmed.',
    };
  }

  const unique = Array.from(new Set(methods));
  return {
    headline: unique.length === 1 ? `Pay via ${unique[0]}` : 'Multiple payment options',
    detail: `Accepted: ${unique.join(', ')}.`,
  };
}

function summarizeBusinessHours(staff: SalonStaff[]): { daysLabel: string; hoursLabel: string } {
  const allDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const workingSet = new Set<string>();
  let earliest = '';
  let latest = '';

  for (const st of staff) {
    const days = st.workingDays && st.workingDays.length > 0 ? st.workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    for (const d of days) workingSet.add(d.slice(0, 3));
    if (st.startHour && (!earliest || st.startHour < earliest)) earliest = st.startHour;
    if (st.endHour && (!latest || st.endHour > latest)) latest = st.endHour;
  }

  const ordered = allDays.filter((d) => workingSet.has(d));
  let daysLabel = 'Mon – Fri';
  if (ordered.length > 0) {
    const isContiguous =
      ordered.length >= 3 &&
      allDays.indexOf(ordered[ordered.length - 1]) - allDays.indexOf(ordered[0]) ===
        ordered.length - 1;
    daysLabel = isContiguous
      ? `${ordered[0]} – ${ordered[ordered.length - 1]}`
      : ordered.join(', ');
  }

  const hoursLabel = earliest && latest ? `${earliest} – ${latest}` : '08:30 – 17:30';
  return { daysLabel, hoursLabel };
}

function getHeroPhoto(resolvedCategory: string, themeId: string): string {
  if (resolvedCategory === 'beauty') {
    if (themeId === 'salon-atelier') return SELLING_SALON_IMAGES.braids;
    if (themeId === 'salon-luxe') return SELLING_SALON_IMAGES.silkPress;
    return SELLING_SALON_IMAGES.hero;
  }
  return SELLING_SALON_IMAGES.treatment;
}

export const WordPressMockup: React.FC<WordPressMockupProps> = ({
  data,
  isOwnerPreview = false,
  onSelectTheme,
  onOpenIntakeForm,
  onOpenPortal,
  onExit,
}) => {
  const { settings } = data;
  const resolvedCategory = resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const isSchool = resolvedCategory === 'education';
  const isStay = resolvedCategory === 'bnb';
  const isBeauty = resolvedCategory === 'beauty' || settings.sector === 'salon';
  const copy = useMemo(
    () => getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology),
    [settings.sector, resolvedCategory, settings.sectorTemplateTerminology]
  );
  const profile = COUNTRY_PROFILES[settings.country];
  const themes = useMemo(
    () => getThemesForSector(settings.sector, resolvedCategory),
    [settings.sector, resolvedCategory]
  );

  const siteCfg = useMemo(
    () =>
      data.siteLaunch ??
      createDefaultSiteLaunch(settings.slug, settings.sector, settings.country, resolvedCategory),
    [data.siteLaunch, settings.slug, settings.sector, settings.country, resolvedCategory]
  );

  const [localThemeId, setLocalThemeId] = useState<string>(siteCfg.themeId);
  const [activePage, setActivePage] = useState<MockupPageKey>('home');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  const theme =
    themes.find((t) => t.id === (isOwnerPreview && onSelectTheme ? siteCfg.themeId : localThemeId)) ??
    themes.find((t) => t.id === siteCfg.themeId) ??
    themes[0];

  const isOnePage = Boolean(theme.isOnePage);

  const hasOwnDomain =
    (siteCfg.domainMode === 'vanity_domain' &&
      Boolean(siteCfg.domainReserved || siteCfg.upfrontPaymentStatus === 'paid')) ||
    siteCfg.domainMode === 'existing_site';
  const displayDomain = hasOwnDomain
    ? siteCfg.selectedDomain
    : siteCfg.freeSubdomain || `${settings.slug}.omnigrow365.com`;

  const handleThemeChange = (nextId: string) => {
    setLocalThemeId(nextId);
    setActivePage('home');
    onSelectTheme?.(nextId);
  };

  const waHref = buildWhatsAppUrl(
    settings.whatsappNumber,
    copy.whatsappGreeting,
    profile.phoneCountryCode
  );

  // Use the exact same availability logic (including holidays & stylist working hours) as the booking engine.
  const liveAvailability = useMemo(
    () => (isSchool ? [] : computeAvailabilityStrip(data, todayIso(0), 10)),
    [data, isSchool]
  );
  const liveOpenDays = liveAvailability.filter((d) => !d.isBooked && !d.isClosed).length;
  const liveClosedDays = liveAvailability.filter((d) => d.isClosed).length;
  const liveFullDays = liveAvailability.filter((d) => d.isBooked && !d.isClosed).length;

  // Separate real services from physical retail products cleanly — never duplicate treatments under Shop.
  const bookableServices = useMemo(
    () =>
      data.services.filter(
        (svc) => !svc.archived && !svc.isDraft && svc.fulfillmentKind !== 'product'
      ),
    [data.services]
  );

  const physicalShopItems = useMemo(() => {
    const fromCatalog = data.services
      .filter((svc) => !svc.archived && !svc.isDraft && svc.fulfillmentKind === 'product')
      .map((svc) => ({
        id: svc.id,
        title: svc.name,
        category: svc.category || 'Retail',
        desc: svc.description || 'Available for pickup or order enquiry.',
        price: svc.price,
      }));
    if (fromCatalog.length > 0) return fromCatalog;

    if (isSchool) {
      return theme.sampleProducts.map((p, idx) => ({
        id: `sample-${idx}`,
        title: p.name,
        category: p.category,
        desc: `${p.category} · Order directly online.`,
        price: settings.country === 'UG' ? p.priceUgx : p.priceZar,
      }));
    }

    // For salons/services, only show sample items explicitly marked as physical products in full-site mode.
    if (isOnePage) return [];
    return theme.sampleProducts
      .filter((p) => p.kind === 'product')
      .map((p, idx) => ({
        id: `sample-${idx}`,
        title: p.name,
        category: p.category,
        desc: `${p.category} · Retail care item available at the studio.`,
        price: settings.country === 'UG' ? p.priceUgx : p.priceZar,
      }));
  }, [data.services, theme.sampleProducts, isSchool, isOnePage, settings.country]);

  const paymentSummary = useMemo(() => getActualPaymentSummary(data), [data]);
  const hoursSummary = useMemo(() => summarizeBusinessHours(data.staff), [data.staff]);

  const activeMemberships = useMemo(
    () => (data.membershipTiers ?? []).filter((t) => t.active),
    [data.membershipTiers]
  );
  const activePackages = useMemo(
    () => (data.reservationEngine?.packages ?? []).filter((p) => p.active),
    [data.reservationEngine?.packages]
  );

  const showMemberDirectory =
    Boolean(settings.memberDirectoryEnabled) && activeMemberships.length > 0;
  const showAccessGate = showMemberDirectory && isModuleEnabled(settings, 'card_studio');

  const navPages: { key: MockupPageKey; label: string }[] = isOnePage
    ? []
    : [
        { key: 'home', label: 'Home' },
        { key: 'pricing', label: copy.navOfferingsLabel },
        { key: 'directory', label: copy.navDirectoryLabel },
        ...(physicalShopItems.length > 0
          ? [{ key: 'shop' as MockupPageKey, label: copy.navShopLabel }]
          : []),
        { key: 'contact', label: copy.navContactLabel },
      ];

  const heroHeading =
    isBeauty && isOnePage ? 'Book your next hair appointment online.' : theme.heroHeading;
  const heroSubheading =
    isBeauty && isOnePage
      ? 'Browse services and prices, pick your stylist, and confirm your slot with a quick deposit.'
      : theme.heroSubheading;
  const primaryCtaLabel = isBeauty ? (isOnePage ? 'Book now' : theme.ctaLabel) : theme.ctaLabel;
  const heroPhotoUrl = isBeauty ? getHeroPhoto(resolvedCategory, theme.id) : null;

  const renderAvailabilityGrid = () => {
    if (isSchool || liveAvailability.length === 0) return null;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: theme.accentHex }}
            >
              Availability
            </p>
            <h2
              className="font-display text-lg md:text-xl font-bold mt-0.5"
              style={{ color: theme.textHex }}
            >
              Next 10 days
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-mono-num text-[#475569]">
              <strong style={{ color: theme.accentHex }}>{liveOpenDays}</strong> open
              {liveClosedDays > 0 ? ` · ${liveClosedDays} closed` : ''}
              {liveFullDays > 0 ? ` · ${liveFullDays} full` : ''}
            </span>
            <button
              type="button"
              onClick={onOpenIntakeForm}
              className="px-3 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: theme.accentHex }}
            >
              Choose a time
            </button>
          </div>
        </div>
        <div
          className={`grid gap-2 ${
            viewport === 'desktop' ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-5'
          }`}
        >
          {liveAvailability.map((day) => {
            const unavailable = Boolean(day.isBooked || day.isClosed);
            const statusText = day.isClosed ? 'Closed' : day.isBooked ? 'Full' : 'Open';
            const friendly = formatFriendlyDate(day.date);
            const tooltip = day.isClosed
              ? `${friendly} — ${day.closedReason || 'Closed'}`
              : day.isBooked
                ? `${friendly} — Fully booked`
                : `${friendly} — Open`;
            return (
              <button
                key={day.date}
                type="button"
                disabled={unavailable}
                onClick={onOpenIntakeForm}
                title={tooltip}
                className={`rounded-lg border px-2 py-2.5 text-center transition-colors ${
                  day.isClosed
                    ? 'bg-amber-50/70 border-amber-200/80 text-amber-800/80 cursor-not-allowed'
                    : day.isBooked
                      ? 'bg-[#F1F5F9] border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                      : 'bg-white border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D] cursor-pointer'
                }`}
              >
                <p className="text-[10px] opacity-75 leading-none">{day.dayShort}</p>
                <p className="font-mono-num text-sm font-bold mt-1 leading-none">{day.dayNum}</p>
                <p
                  className="text-[10px] font-semibold mt-1 leading-none"
                  style={unavailable ? undefined : { color: theme.accentHex }}
                >
                  {statusText}
                </p>
              </button>
            );
          })}
        </div>
        {liveClosedDays > 0 && (
          <p className="text-[11px] text-[#64748B]">
            Public holidays and closed team days are blocked automatically to match the booking form.
          </p>
        )}
      </div>
    );
  };

  const renderPaymentDetailsCard = () => {
    const pay = settings.payments;
    const hasEft = Boolean(pay.bankName && pay.accountNumber);
    const hasMomo = Boolean(pay.mobileMoneyNumber);
    return (
      <div className="p-6 rounded-xl border border-[#E4E7EC] bg-white space-y-2.5 text-sm">
        <p className="font-semibold text-[#0F172A]">{paymentSummary.headline}</p>
        <p className="text-xs text-[#475569]">{paymentSummary.detail}</p>
        {hasEft && (
          <div className="pt-1 space-y-1 text-xs text-[#475569]">
            <p>
              Bank: <strong>{pay.bankName}</strong>
            </p>
            <p className="font-mono-num">Account: {pay.accountNumber}</p>
          </div>
        )}
        {hasMomo && (
          <p className="text-xs text-[#475569] font-mono-num">
            {pay.mobileMoneyProvider || 'Mobile Money'}: {pay.mobileMoneyNumber}
          </p>
        )}
        <p className="text-[11px] text-[#64748B] pt-1">{profile.privacyShort}</p>
      </div>
    );
  };

  return (
    <div className={`min-h-screen flex flex-col ${isOwnerPreview ? 'bg-[#E2E8F0]' : 'bg-white'}`}>
      {/* Owner-only preview toolbar — never shown on public shared links */}
      {isOwnerPreview && (
        <div className="sticky top-0 z-50 bg-[#0F172A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to OmniGrow
            </button>
            <div className="hidden sm:flex items-center gap-2 text-white/70 truncate">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono-num truncate">https://{displayDomain}</span>
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-medium text-white/90">
                {isOnePage ? 'One-page preview (Free)' : 'Full site preview (5-page upgrade)'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-1.5 text-white/70">
              <span className="hidden md:inline">Theme:</span>
              <select
                aria-label="Switch website theme"
                value={theme.id}
                onChange={(e) => handleThemeChange(e.target.value)}
                className="bg-white/10 text-white border border-white/20 rounded-md px-2 py-1 text-xs focus:outline-none cursor-pointer"
              >
                {themes.map((t) => (
                  <option key={t.id} value={t.id} className="text-[#0F172A]">
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="hidden md:flex items-center bg-white/10 rounded-md p-0.5">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`p-1 rounded cursor-pointer ${
                  viewport === 'desktop' ? 'bg-white/25 text-white' : 'text-white/60 hover:text-white'
                }`}
                title="Desktop preview"
                aria-label="Desktop preview"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`p-1 rounded cursor-pointer ${
                  viewport === 'mobile' ? 'bg-white/25 text-white' : 'text-white/60 hover:text-white'
                }`}
                title="Mobile preview"
                aria-label="Mobile preview"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const mergedData: OmniGrowData = {
                  ...data,
                  siteLaunch: {
                    ...siteCfg,
                    themeId: theme.id,
                  },
                };
                downloadWordPressThemeZip(mergedData).catch(() => {});
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .zip
            </button>

            <button
              type="button"
              onClick={onOpenIntakeForm}
              className="px-3 py-1.5 rounded-md font-semibold text-white cursor-pointer shrink-0"
              style={{ backgroundColor: theme.accentHex }}
            >
              Test live form
            </button>
          </div>
        </div>
      )}

      {/* Site Canvas */}
      <div
        className={`flex-1 flex justify-center overflow-x-hidden ${
          isOwnerPreview ? 'py-0 md:py-6 px-0 md:px-6' : ''
        }`}
      >
        <div
          className={`w-full bg-white flex flex-col overflow-hidden ${
            isOwnerPreview
              ? viewport === 'mobile'
                ? 'max-w-[410px] rounded-2xl border-8 border-[#1E293B] my-4 shadow-xl'
                : 'max-w-[1200px] md:rounded-xl border border-[#CBD5E1] shadow-xl'
              : 'w-full'
          }`}
        >
          {/* Public Site Header */}
          <header className="border-b border-black/5 px-5 md:px-10 py-4 flex items-center justify-between gap-4 sticky top-0 z-30 bg-white/95 backdrop-blur">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-display font-bold text-sm shrink-0"
                style={{ backgroundColor: theme.accentHex }}
              >
                {settings.businessName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p
                  className="font-display font-bold text-sm md:text-base leading-tight truncate"
                  style={{ color: theme.textHex }}
                >
                  {settings.businessName}
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  {isOnePage
                    ? `${hoursSummary.daysLabel} · ${hoursSummary.hoursLabel}`
                    : displayDomain}
                </p>
              </div>
            </button>

            {/* Navigation menu shown ONLY for the full multi-page site */}
            {!isOnePage && viewport === 'desktop' && (
              <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#475569]">
                {navPages.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setActivePage(p.key)}
                    className={`cursor-pointer transition-colors pb-0.5 ${
                      activePage === p.key ? 'font-semibold border-b-2' : 'hover:text-[#0F172A]'
                    }`}
                    style={
                      activePage === p.key
                        ? { color: theme.accentHex, borderColor: theme.accentHex }
                        : undefined
                    }
                  >
                    {p.label}
                  </button>
                ))}
              </nav>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {!isOnePage && onOpenPortal && viewport === 'desktop' && (
                <button
                  type="button"
                  onClick={() => onOpenPortal(isSchool ? 'parent' : 'customer')}
                  className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {getSectorCopy(data.settings).portalName}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenIntakeForm}
                className="px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: theme.accentHex }}
              >
                {primaryCtaLabel}
              </button>
            </div>
          </header>

          {/* Compact mobile/tablet nav — ONLY for full multi-page site */}
          {!isOnePage && (
            <div
              className={`${
                viewport === 'desktop' ? 'lg:hidden' : ''
              } px-5 py-2 border-b border-black/5 bg-[#F8FAFC] flex items-center gap-4 overflow-x-auto text-xs`}
            >
              {navPages.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setActivePage(p.key)}
                  className={`whitespace-nowrap cursor-pointer ${
                    activePage === p.key ? 'font-semibold' : 'text-[#64748B]'
                  }`}
                  style={activePage === p.key ? { color: theme.accentHex } : undefined}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {/* ===================== ONE-PAGE (FREE) LAYOUT ===================== */}
          {isOnePage ? (
            <main className="flex-1">
              {/* 1. Salon name & photo */}
              <section
                className="px-5 md:px-10 py-10 md:py-16 border-b border-black/5"
                style={{ backgroundColor: theme.surfaceHex }}
              >
                <div
                  className={`max-w-5xl mx-auto grid gap-8 items-center ${
                    viewport === 'desktop' ? 'md:grid-cols-12' : 'grid-cols-1'
                  }`}
                >
                  <div className={`space-y-4 ${viewport === 'desktop' ? 'md:col-span-6' : ''}`}>
                    <p
                      className="text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                      style={{ color: theme.accentHex }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isSchool ? `${settings.currentTerm} ${settings.currentYear}` : 'Online booking open'}
                    </p>
                    <h1
                      className="font-display text-3xl md:text-4xl font-bold tracking-tight leading-[1.12] text-balance"
                      style={{ color: theme.textHex }}
                    >
                      {heroHeading}
                    </h1>
                    <p className="text-sm md:text-base text-[#475569] leading-relaxed">
                      {heroSubheading}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={onOpenIntakeForm}
                        className="px-5 py-3 text-sm font-semibold text-white rounded-lg inline-flex items-center gap-2 cursor-pointer"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        {primaryCtaLabel}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-3 text-sm font-medium bg-white border border-[#D0D5DD] text-[#0F172A] hover:border-[#94A3B8] rounded-lg inline-flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4" style={{ color: theme.accentHex }} />
                        WhatsApp
                      </a>
                    </div>
                  </div>
                  <div className={viewport === 'desktop' ? 'md:col-span-6' : ''}>
                    {heroPhotoUrl ? (
                      <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-black/10 bg-[#F1F5F9] shadow-sm">
                        <img
                          src={heroPhotoUrl}
                          alt={settings.businessName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-black/10 bg-white p-6 space-y-2">
                        <p className="font-display text-lg font-bold text-[#0F172A]">
                          {settings.businessName}
                        </p>
                        <p className="text-xs text-[#64748B]">{profile.label}</p>
                        <p className="text-xs font-mono-num text-[#475569]">
                          {hoursSummary.daysLabel} · {hoursSummary.hoursLabel}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. Services with Book buttons */}
              <section className="px-5 md:px-10 py-10 md:py-12 border-b border-[#E4E7EC] bg-white">
                <div className="max-w-5xl mx-auto space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold" style={{ color: theme.textHex }}>
                      {isSchool ? 'Fees & programmes' : isStay ? 'Rooms & rates' : 'Services & prices'}
                    </h2>
                    <p className="text-xs text-[#64748B] mt-1">
                      Choose a service to see open times and confirm your booking.
                    </p>
                  </div>
                  <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden bg-white">
                    {isSchool
                      ? data.feePlans.map((fp) => (
                          <div key={fp.id} className="p-4 sm:p-5 flex items-center justify-between gap-4">
                            <div>
                              <p className="font-semibold text-[#0F172A]">{fp.name}</p>
                              <p className="text-xs text-[#64748B]">Billed per {fp.cadence ?? 'term'}</p>
                            </div>
                            <span className="font-mono-num text-sm font-bold text-[#0F172A]">
                              {formatMoney(fp.amount, settings.country)}
                            </span>
                          </div>
                        ))
                      : bookableServices.map((svc) => (
                          <div
                            key={svc.id}
                            className="p-4 sm:p-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F172A] text-sm sm:text-base">
                                {svc.name}
                              </p>
                              <p className="text-xs text-[#64748B] mt-0.5">
                                {svc.durationMinutes} min
                                {svc.depositAmount > 0
                                  ? ` · ${formatMoney(svc.depositAmount, settings.country)} deposit`
                                  : ' · No deposit required'}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono-num text-sm sm:text-base font-bold text-[#0F172A]">
                                {formatMoney(svc.price, settings.country)}
                              </span>
                              <button
                                type="button"
                                onClick={onOpenIntakeForm}
                                className="px-3.5 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
                                style={{ backgroundColor: theme.accentHex }}
                              >
                                Book
                              </button>
                            </div>
                          </div>
                        ))}
                  </div>

                  {/* Optional physical add-ons only when real retail products exist */}
                  {physicalShopItems.length > 0 && (
                    <div className="pt-4 space-y-3">
                      <h3 className="text-sm font-semibold text-[#0F172A]">Optional add-ons</h3>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {physicalShopItems.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-[#E4E7EC] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#0F172A] truncate">{item.title}</p>
                              <p className="text-xs font-mono-num text-[#64748B]">
                                {formatMoney(item.price, settings.country)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={onOpenIntakeForm}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#D0D5DD] hover:border-[#0F5C4D] text-[#0F172A] cursor-pointer shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 3. Stylists */}
              <section
                className="px-5 md:px-10 py-10 md:py-12 border-b border-[#E4E7EC]"
                style={{ backgroundColor: theme.surfaceHex }}
              >
                <div className="max-w-5xl mx-auto space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold" style={{ color: theme.textHex }}>
                      {isSchool ? 'Classes & grades' : isStay ? 'Your hosts' : 'Our stylists'}
                    </h2>
                    <p className="text-xs text-[#64748B] mt-1">
                      {isSchool
                        ? 'Explore available grades for the upcoming term.'
                        : 'Pick your preferred stylist when you book.'}
                    </p>
                  </div>
                  <div
                    className={`grid gap-4 ${
                      viewport === 'desktop' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'
                    }`}
                  >
                    {isSchool
                      ? data.grades.map((g) => (
                          <div key={g.id} className="p-5 rounded-xl border border-[#E4E7EC] bg-white">
                            <p className="font-semibold text-[#0F172A]">{g.className}</p>
                            <p className="text-xs text-[#64748B] mt-0.5">{g.grade}</p>
                          </div>
                        ))
                      : data.staff.map((st) => (
                          <div
                            key={st.id}
                            className="p-5 rounded-xl border border-[#E4E7EC] bg-white space-y-2.5"
                          >
                            <div>
                              <p className="font-semibold text-[#0F172A]">{st.name}</p>
                              <p className="text-xs text-[#64748B]">
                                {st.role}
                                {st.chairLabel ? ` · ${st.chairLabel}` : ''}
                              </p>
                            </div>
                            {st.workingDays && st.workingDays.length > 0 && (
                              <p className="text-[11px] font-mono-num text-[#475569]">
                                {st.workingDays.join(', ')}
                                {st.startHour && st.endHour ? ` · ${st.startHour}–${st.endHour}` : ''}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={onOpenIntakeForm}
                              className="text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                              style={{ color: theme.accentHex }}
                            >
                              Book with {st.name.split(' ')[0]}
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                  </div>
                </div>
              </section>

              {/* 4. Location & hours (+ accurate calendar strip) */}
              <section className="px-5 md:px-10 py-10 md:py-12 border-b border-[#E4E7EC] bg-white">
                <div className="max-w-5xl mx-auto space-y-6">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="p-5 rounded-xl border border-[#E4E7EC] space-y-1.5">
                      <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" style={{ color: theme.accentHex }} />
                        Location
                      </p>
                      <p className="text-sm text-[#475569]">{settings.businessName}</p>
                      <p className="text-xs text-[#64748B]">{profile.label}</p>
                    </div>
                    <div className="p-5 rounded-xl border border-[#E4E7EC] space-y-1.5">
                      <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4" style={{ color: theme.accentHex }} />
                        Opening hours
                      </p>
                      <p className="text-sm text-[#0F172A] font-medium">{hoursSummary.daysLabel}</p>
                      <p className="text-xs font-mono-num text-[#64748B]">
                        {hoursSummary.hoursLabel} · Closed on public holidays
                      </p>
                    </div>
                  </div>
                  {renderAvailabilityGrid()}
                </div>
              </section>

              {/* 5. Contact */}
              <section
                className="px-5 md:px-10 py-10 md:py-12"
                style={{ backgroundColor: theme.surfaceHex }}
              >
                <div className="max-w-5xl mx-auto space-y-5">
                  <h2 className="font-display text-2xl font-bold" style={{ color: theme.textHex }}>
                    Contact &amp; payment
                  </h2>
                  <div
                    className={`grid gap-5 ${
                      viewport === 'desktop' ? 'md:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    <div className="p-6 rounded-xl border border-[#E4E7EC] bg-white space-y-3 text-sm">
                      <p className="font-semibold text-[#0F172A] inline-flex items-center gap-2">
                        <MessageCircle className="w-4 h-4" style={{ color: theme.accentHex }} />
                        Questions or same-day requests
                      </p>
                      <p className="font-mono-num text-[#475569]">{settings.whatsappNumber}</p>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex px-4 py-2 text-xs font-semibold text-white rounded-lg"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        Chat on WhatsApp
                      </a>
                    </div>
                    {renderPaymentDetailsCard()}
                  </div>
                </div>
              </section>
            </main>
          ) : (
            /* ===================== FULL SITE (5-PAGE UPGRADE) LAYOUT ===================== */
            <main className="flex-1">
              {/* HOME PAGE */}
              {activePage === 'home' && (
                <>
                  {/* Hero */}
                  <section
                    className="px-5 md:px-10 py-12 md:py-20 border-b border-black/5"
                    style={{ backgroundColor: theme.surfaceHex }}
                  >
                    <div
                      className={`grid gap-10 items-center ${
                        viewport === 'desktop' ? 'md:grid-cols-12' : 'grid-cols-1'
                      }`}
                    >
                      <div className={`space-y-5 ${viewport === 'desktop' ? 'md:col-span-7' : ''}`}>
                        <p
                          className="text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                          style={{ color: theme.accentHex }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {isSchool
                            ? `${settings.currentTerm} ${settings.currentYear} · ${profile.label}`
                            : `Online bookings open · ${profile.label}`}
                        </p>
                        <h1
                          className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-[1.08] text-balance"
                          style={{ color: theme.textHex }}
                        >
                          {heroHeading}
                        </h1>
                        <p className="text-sm md:text-base text-[#475569] leading-relaxed max-w-xl">
                          {heroSubheading}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <button
                            type="button"
                            onClick={onOpenIntakeForm}
                            className="px-5 py-3 text-sm font-semibold text-white rounded-lg inline-flex items-center gap-2 cursor-pointer"
                            style={{ backgroundColor: theme.accentHex }}
                          >
                            {primaryCtaLabel}
                            <ArrowRight className="w-4 h-4" />
                          </button>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-5 py-3 text-sm font-medium bg-white border border-[#D0D5DD] text-[#0F172A] hover:border-[#94A3B8] rounded-lg inline-flex items-center gap-2"
                          >
                            <MessageCircle className="w-4 h-4" style={{ color: theme.accentHex }} />
                            WhatsApp us
                          </a>
                        </div>
                        <p className="text-[11px] text-[#64748B] flex items-center gap-1.5 pt-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          {isSchool
                            ? `${profile.privacyLaw} compliant admissions & fee handling`
                            : 'Booking confirmations sent straight to WhatsApp'}
                        </p>
                      </div>

                      {/* Right Hero Card */}
                      <div className={viewport === 'desktop' ? 'md:col-span-5' : ''}>
                        {heroPhotoUrl && (
                          <div className="mb-4 aspect-[16/9] rounded-xl overflow-hidden border border-black/10 bg-[#F1F5F9]">
                            <img
                              src={heroPhotoUrl}
                              alt={settings.businessName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="bg-white rounded-xl border border-black/10 p-6 shadow-sm space-y-4">
                          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                            <span className="text-xs font-semibold text-[#0F172A]">
                              {isSchool ? 'Admissions at a glance' : isStay ? 'Rooms & rates' : 'Popular services'}
                            </span>
                            <span
                              className="text-[11px] font-mono-num font-semibold"
                              style={{ color: theme.accentHex }}
                            >
                              {profile.currencyCode}
                            </span>
                          </div>
                          <div className="divide-y divide-[#F1F5F9]">
                            {isSchool
                              ? data.feePlans.slice(0, 3).map((fp) => (
                                  <div key={fp.id} className="py-2.5 flex items-baseline justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-[#0F172A] truncate">{fp.name}</p>
                                      <p className="text-[11px] text-[#64748B]">Billed per {fp.cadence ?? 'term'}</p>
                                    </div>
                                    <span className="font-mono-num text-sm font-semibold text-[#0F172A] shrink-0">
                                      {formatMoney(fp.amount, settings.country)}
                                    </span>
                                  </div>
                                ))
                              : bookableServices.slice(0, 4).map((svc) => (
                                  <div key={svc.id} className="py-2.5 flex items-baseline justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-[#0F172A] truncate">{svc.name}</p>
                                      <p className="text-[11px] text-[#64748B]">
                                        {svc.durationMinutes} min
                                        {svc.depositAmount > 0
                                          ? ` · ${formatMoney(svc.depositAmount, settings.country)} deposit`
                                          : ''}
                                      </p>
                                    </div>
                                    <span className="font-mono-num text-sm font-semibold text-[#0F172A] shrink-0">
                                      {formatMoney(svc.price, settings.country)}
                                    </span>
                                  </div>
                                ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActivePage('pricing')}
                            className="w-full py-2 text-xs font-semibold rounded-lg border border-[#E4E7EC] hover:bg-[#F8FAFC] text-[#0F172A] cursor-pointer"
                          >
                            {isSchool ? 'View full fee schedule' : isStay ? 'View all rates' : 'View full service menu'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Key Info Strip */}
                  <section className="px-5 md:px-10 py-6 border-b border-[#E4E7EC] bg-white">
                    <div className={`grid gap-6 text-sm ${viewport === 'desktop' ? 'grid-cols-3' : 'grid-cols-1'}`}>
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                        <div>
                          <p className="font-semibold text-[#0F172A]">
                            {isSchool
                              ? `${data.grades.length} active grades & classes`
                              : isStay
                                ? `${bookableServices.length} rates & add-ons`
                                : `${bookableServices.length} salon services`}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {isSchool
                              ? 'Clear term fees and online applications.'
                              : 'Clear pricing, durations, and deposit details upfront.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <Calendar className="w-5 h-5 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                        <div>
                          <p className="font-semibold text-[#0F172A]">
                            {isSchool
                              ? `${settings.currentTerm} ${settings.currentYear} admissions open`
                              : isStay
                                ? 'Direct booking with your host'
                                : `${data.staff.length} stylists & specialists`}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {hoursSummary.daysLabel} · {hoursSummary.hoursLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <Clock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                        <div>
                          <p className="font-semibold text-[#0F172A]">{paymentSummary.headline}</p>
                          <p className="text-xs text-[#64748B]">{paymentSummary.detail}</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Availability Preview Strip */}
                  {!isSchool && liveAvailability.length > 0 && (
                    <section className="px-5 md:px-10 py-8 border-b border-[#E4E7EC] bg-[#F8FAFC]">
                      <div className="max-w-5xl mx-auto">{renderAvailabilityGrid()}</div>
                    </section>
                  )}

                  {/* Clean Booking CTA band (no shortcode/builder text) */}
                  <section className="px-5 md:px-10 py-14 bg-white">
                    <div className="max-w-3xl mx-auto rounded-2xl border border-[#E4E7EC] p-7 md:p-10 text-center space-y-4">
                      <h2 className="font-display text-2xl md:text-3xl font-bold" style={{ color: theme.textHex }}>
                        {isSchool
                          ? 'Ready to apply for enrolment?'
                          : 'Ready to book your appointment?'}
                      </h2>
                      <p className="text-sm text-[#475569] max-w-xl mx-auto leading-relaxed">
                        {isSchool
                          ? 'Complete the short enquiry form online and our admissions team will follow up directly.'
                          : 'Pick your service, choose a stylist and open time, and confirm your appointment online.'}
                      </p>
                      <div className="pt-2 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={onOpenIntakeForm}
                          className="px-6 py-3 text-sm font-semibold text-white rounded-lg cursor-pointer"
                          style={{ backgroundColor: theme.accentHex }}
                        >
                          {isSchool ? 'Open application form' : 'Book an appointment'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActivePage('directory')}
                          className="px-6 py-3 text-sm font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:bg-[#F8FAFC] rounded-lg cursor-pointer"
                        >
                          {isSchool ? 'Browse grades & classes' : 'Meet the stylists'}
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Retail Shop Preview — ONLY physical goods, never duplicate services */}
                  {physicalShopItems.length > 0 && (
                    <section
                      className="px-5 md:px-10 py-12 border-t border-[#E4E7EC]"
                      style={{ backgroundColor: theme.surfaceHex }}
                    >
                      <div className="flex items-end justify-between gap-4 mb-6">
                        <div>
                          <p
                            className="text-xs font-semibold inline-flex items-center gap-1.5"
                            style={{ color: theme.accentHex }}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            {isSchool ? 'School store' : 'Home care & retail'}
                          </p>
                          <h2 className="font-display text-xl md:text-2xl font-bold mt-1" style={{ color: theme.textHex }}>
                            {isSchool ? 'Uniforms & supplies' : 'Shop haircare & essentials'}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePage('shop')}
                          className="text-xs font-semibold hover:underline cursor-pointer"
                          style={{ color: theme.accentHex }}
                        >
                          View shop →
                        </button>
                      </div>
                      <div className={`grid gap-4 ${viewport === 'desktop' ? 'md:grid-cols-3' : 'grid-cols-1'}`}>
                        {physicalShopItems.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between gap-4"
                          >
                            <div>
                              <p className="text-[11px] font-medium text-[#64748B]">{item.category}</p>
                              <h3 className="text-sm font-semibold text-[#0F172A] mt-1">{item.title}</h3>
                              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{item.desc}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                              <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
                                {formatMoney(item.price, settings.country)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setActivePage('shop')}
                                className="text-xs font-semibold cursor-pointer"
                                style={{ color: theme.accentHex }}
                              >
                                View item
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Policies & FAQs summary (full-site upgrade content) */}
                  <section className="px-5 md:px-10 py-10 border-t border-[#E4E7EC] bg-white">
                    <div className={`max-w-5xl mx-auto grid gap-6 text-xs text-[#475569] ${viewport === 'desktop' ? 'md:grid-cols-3' : 'grid-cols-1'}`}>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F172A]">Deposits &amp; cancellations</p>
                        <p className="leading-relaxed">
                          Deposits lock in your selected time slot. Need to reschedule? Let us know via WhatsApp before your appointment.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F172A]">Opening hours</p>
                        <p className="leading-relaxed">
                          {hoursSummary.daysLabel}, {hoursSummary.hoursLabel}. Closed on public holidays.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F172A]">Privacy &amp; data</p>
                        <p className="leading-relaxed">{profile.privacyShort}</p>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* SERVICES / FEES PAGE */}
              {activePage === 'pricing' && (
                <section className="px-5 md:px-10 py-12 space-y-6">
                  <div>
                    <h1 className="font-display text-2xl md:text-3xl font-bold" style={{ color: theme.textHex }}>
                      {isSchool ? 'Admissions & fee schedule' : 'Services & price menu'}
                    </h1>
                    <p className="text-sm text-[#475569] mt-1">
                      {isSchool
                        ? `Transparent fees for ${settings.currentTerm} ${settings.currentYear} in ${profile.currencyCode}.`
                        : `Clear service pricing in ${profile.currencyCode}. Deposits apply where shown.`}
                    </p>
                  </div>
                  <div className="border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] bg-white">
                    {isSchool
                      ? data.feePlans.map((fp) => (
                          <div key={fp.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#0F172A]">{fp.name}</p>
                              {fp.description && <p className="text-xs text-[#64748B] mt-0.5">{fp.description}</p>}
                            </div>
                            <div className="sm:text-right">
                              <p className="font-mono-num text-base font-bold text-[#0F172A]">
                                {formatMoney(fp.amount, settings.country)}
                              </p>
                              <p className="text-[11px] text-[#64748B]">per {fp.cadence ?? 'term'}</p>
                            </div>
                          </div>
                        ))
                      : bookableServices.map((svc) => (
                          <div key={svc.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#0F172A]">{svc.name}</p>
                              <p className="text-xs text-[#64748B] mt-0.5">
                                {svc.durationMinutes} min
                                {svc.depositAmount > 0
                                  ? ` · Deposit ${formatMoney(svc.depositAmount, settings.country)}`
                                  : ' · No deposit required'}
                              </p>
                              {svc.description && (
                                <p className="text-xs text-[#475569] mt-1">{svc.description}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-4">
                              <span className="font-mono-num text-base font-bold text-[#0F172A]">
                                {formatMoney(svc.price, settings.country)}
                              </span>
                              <button
                                type="button"
                                onClick={onOpenIntakeForm}
                                className="px-3.5 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
                                style={{ backgroundColor: theme.accentHex }}
                              >
                                Book
                              </button>
                            </div>
                          </div>
                        ))}
                  </div>

                  {activeMemberships.length > 0 && (
                    <div className="space-y-4 pt-4">
                      <div>
                        <h2
                          className="font-display text-xl font-bold inline-flex items-center gap-2"
                          style={{ color: theme.textHex }}
                        >
                          <Award className="w-5 h-5" style={{ color: theme.accentHex }} />
                          Membership plans
                        </h2>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Enjoy member discounts and priority perks.
                        </p>
                      </div>
                      <div className={`grid gap-4 ${viewport === 'desktop' ? 'md:grid-cols-3' : 'grid-cols-1'}`}>
                        {activeMemberships.map((tier) => {
                          const fee =
                            tier.billingInterval === 'annual' && tier.annualFee > 0
                              ? tier.annualFee
                              : tier.monthlyFee || tier.annualFee;
                          return (
                            <div
                              key={tier.id}
                              className="p-5 rounded-xl border border-[#E4E7EC] bg-white flex flex-col justify-between gap-4"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-semibold text-[#0F172A]">{tier.name}</p>
                                  <span className="text-[11px] capitalize text-[#64748B]">{tier.billingInterval}</span>
                                </div>
                                {tier.description && <p className="text-xs text-[#64748B]">{tier.description}</p>}
                                <p className="font-mono-num text-lg font-bold text-[#0F172A]">
                                  {formatMoney(fee, settings.country)}
                                </p>
                              </div>
                              <a
                                href={
                                  tier.checkoutUrl ||
                                  `#/checkout/${encodeURIComponent(settings.slug)}${
                                    tier.promoCode ? `?promo=${encodeURIComponent(tier.promoCode)}` : ''
                                  }`
                                }
                                target={tier.checkoutUrl ? '_blank' : undefined}
                                rel={tier.checkoutUrl ? 'noopener noreferrer' : undefined}
                                className="text-center py-2 px-3 text-xs font-semibold text-white rounded-lg"
                                style={{ backgroundColor: theme.accentHex }}
                              >
                                {tier.promoCode ? `Join (${tier.promoCode})` : 'Join now'}
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activePackages.length > 0 && (
                    <div className="space-y-4 pt-4">
                      <div>
                        <h2
                          className="font-display text-xl font-bold inline-flex items-center gap-2"
                          style={{ color: theme.textHex }}
                        >
                          <Package className="w-5 h-5" style={{ color: theme.accentHex }} />
                          Packages
                        </h2>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Bundled treatments and special occasions.
                        </p>
                      </div>
                      <div className={`grid gap-4 ${viewport === 'desktop' ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
                        {activePackages.map((pkg) => (
                          <div
                            key={pkg.id}
                            className="p-5 rounded-xl border border-[#E4E7EC] bg-white flex flex-col justify-between gap-3"
                          >
                            <div>
                              <p className="font-semibold text-[#0F172A]">{pkg.title}</p>
                              {pkg.subtitle && <p className="text-xs text-[#64748B] mt-0.5">{pkg.subtitle}</p>}
                              {(pkg.dateLabel || pkg.location) && (
                                <p className="text-[11px] text-[#475569] mt-1">
                                  {[pkg.dateLabel, pkg.location].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>
                            <a
                              href={`#/package/${encodeURIComponent(pkg.slug)}`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                              style={{ color: theme.accentHex }}
                            >
                              View package
                              <ArrowRight className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* STYLISTS / DIRECTORY PAGE */}
              {activePage === 'directory' && (
                <section className="px-5 md:px-10 py-12 space-y-6">
                  <div>
                    <h1 className="font-display text-2xl md:text-3xl font-bold" style={{ color: theme.textHex }}>
                      {isSchool ? 'Grades & classes' : isStay ? 'Your hosts' : 'Our stylists & chairs'}
                    </h1>
                    <p className="text-sm text-[#475569] mt-1">
                      {isSchool
                        ? 'Explore the classes available for the upcoming term.'
                        : 'Choose who you would like to book with when reserving your appointment.'}
                    </p>
                  </div>
                  <div className={`grid gap-4 ${viewport === 'desktop' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                    {isSchool
                      ? data.grades.map((g) => (
                          <div key={g.id} className="p-5 rounded-xl border border-[#E4E7EC] bg-white space-y-1">
                            <p className="font-semibold text-[#0F172A]">{g.className}</p>
                            <p className="text-xs text-[#64748B]">
                              {g.grade}
                              {g.capacity ? ` · ${g.capacity} learner cap` : ''}
                            </p>
                          </div>
                        ))
                      : data.staff.map((st) => (
                          <div key={st.id} className="p-5 rounded-xl border border-[#E4E7EC] bg-white space-y-2.5">
                            <div>
                              <p className="font-semibold text-[#0F172A]">{st.name}</p>
                              <p className="text-xs text-[#64748B]">
                                {st.role}
                                {st.chairLabel ? ` · ${st.chairLabel}` : ''}
                              </p>
                            </div>
                            {st.bio && <p className="text-xs text-[#475569] leading-relaxed">{st.bio}</p>}
                            {st.workingDays && st.workingDays.length > 0 && (
                              <p className="text-[11px] font-mono-num text-[#475569]">
                                {st.workingDays.join(', ')}
                                {st.startHour && st.endHour ? ` · ${st.startHour}–${st.endHour}` : ''}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={onOpenIntakeForm}
                              className="text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                              style={{ color: theme.accentHex }}
                            >
                              Book with {st.name.split(' ')[0]}
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                  </div>
                </section>
              )}

              {/* SHOP PAGE — PHYSICAL GOODS ONLY */}
              {activePage === 'shop' && (
                <section className="px-5 md:px-10 py-12 space-y-6">
                  <div>
                    <h1 className="font-display text-2xl md:text-3xl font-bold" style={{ color: theme.textHex }}>
                      {isSchool ? 'Online school shop' : 'Salon shop'}
                    </h1>
                    <p className="text-sm text-[#475569] mt-1">
                      Physical products available to order or collect at your next visit.
                    </p>
                  </div>
                  {physicalShopItems.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[#CBD5E1] text-center text-sm text-[#64748B]">
                      No retail products are listed right now. Browse our services to book an appointment.
                    </div>
                  ) : (
                    <div className={`grid gap-4 ${viewport === 'desktop' ? 'md:grid-cols-3' : 'grid-cols-1'}`}>
                      {physicalShopItems.map((item) => (
                        <div
                          key={item.id}
                          className="p-5 rounded-xl border border-[#E4E7EC] bg-white flex flex-col justify-between gap-4"
                        >
                          <div>
                            <p className="text-[11px] font-medium text-[#64748B]">{item.category}</p>
                            <h3 className="font-semibold text-[#0F172A] mt-1">{item.title}</h3>
                            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{item.desc}</p>
                          </div>
                          <div className="space-y-3">
                            <p className="font-mono-num text-base font-bold text-[#0F172A]">
                              {formatMoney(item.price, settings.country)}
                            </p>
                            <a
                              href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                              className="block w-full text-center py-2 text-xs font-semibold text-white rounded-lg"
                              style={{ backgroundColor: theme.accentHex }}
                            >
                              Add to cart
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* CONTACT PAGE */}
              {activePage === 'contact' && (
                <section className="px-5 md:px-10 py-12 space-y-6">
                  <div>
                    <h1 className="font-display text-2xl md:text-3xl font-bold" style={{ color: theme.textHex }}>
                      Contact &amp; opening hours
                    </h1>
                    <p className="text-sm text-[#475569] mt-1">
                      Reach us directly on WhatsApp or book your slot online anytime.
                    </p>
                  </div>
                  <div className={`grid gap-6 ${viewport === 'desktop' ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
                    <div className="p-6 rounded-xl border border-[#E4E7EC] bg-white space-y-3 text-sm">
                      <p className="font-semibold text-[#0F172A] inline-flex items-center gap-2">
                        <MessageCircle className="w-4 h-4" style={{ color: theme.accentHex }} />
                        WhatsApp &amp; enquiries
                      </p>
                      <p className="font-mono-num text-[#475569]">{settings.whatsappNumber}</p>
                      <p className="text-xs text-[#64748B] inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        {profile.label}
                      </p>
                      <p className="text-xs text-[#475569]">
                        Hours: {hoursSummary.daysLabel} · {hoursSummary.hoursLabel} (Closed on public holidays)
                      </p>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex px-4 py-2 text-xs font-semibold text-white rounded-lg mt-2"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        Message on WhatsApp
                      </a>
                    </div>
                    {renderPaymentDetailsCard()}
                  </div>
                </section>
              )}
            </main>
          )}

          {/* Clean Customer Footer — no theme code name, no builder text, no unused member/gate links */}
          <footer className="bg-[#0F172A] text-white/80 px-5 md:px-10 py-8 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-display font-bold text-white text-sm">{settings.businessName}</p>
                <p className="text-white/60 mt-0.5">
                  {hoursSummary.daysLabel} · {hoursSummary.hoursLabel} · {profile.label}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-white/75">
                {!isOnePage && (
                  <>
                    {onOpenPortal ? (
                      <button
                        type="button"
                        onClick={() => onOpenPortal(isSchool ? 'parent' : 'customer')}
                        className="hover:text-white cursor-pointer"
                      >
                        {isSchool ? 'Parent Portal' : 'Customer Portal'}
                      </button>
                    ) : (
                      <a
                        href={`#/portal/${isSchool ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}`}
                        className="hover:text-white"
                      >
                        {isSchool ? 'Parent Portal' : 'Customer Portal'}
                      </a>
                    )}
                    <a href={`#/checkout/${encodeURIComponent(settings.slug)}`} className="hover:text-white">
                      Book &amp; pay
                    </a>
                  </>
                )}
                {showMemberDirectory && (
                  <a href={`#/members/${encodeURIComponent(settings.slug)}`} className="hover:text-white">
                    Member Directory
                  </a>
                )}
                {showAccessGate && (
                  <a
                    href={`#/members/${encodeURIComponent(settings.slug)}?mode=gate`}
                    className="hover:text-white"
                  >
                    Access Gate
                  </a>
                )}
                <span>{profile.privacyLaw} notice</span>
                <span className="font-mono-num">{settings.whatsappNumber}</span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
