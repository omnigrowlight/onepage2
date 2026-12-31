import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../../data/countryConfig';
import {
  buildPackageFromTemplate,
  syncPackagesToLocalRegistry,
  type PackageCurrencyCode,
} from '../../data/packageTemplates';
import { getSectorCopy } from '../../data/sectorCopy';
import { uid } from '../../store/storage';
import type { ConciergePackage, PackageCategory } from '../../types/engines';
import type { OmniGrowData, SalonService, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame } from './WizardFrame';
import {
  INPUT_CLS,
  LABEL_CLS,
  SELECT_CLS,
  getReservationEngine,
} from './wizardUtils';

interface EventsWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenPackagesTab?: () => void;
  onNotify: (msg: string) => void;
}

export const EventsWizard: React.FC<EventsWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onOpenPackagesTab,
  onNotify,
}) => {
  const [step, setStep] = useState(0);
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const res = getReservationEngine(data);
  const packages: ConciergePackage[] = res.packages ?? [];
  const eventServices = (data.services ?? []).filter((s) => s.fulfillmentKind === 'event');
  const defaultCurrency: PackageCurrencyCode = settings.country === 'UG' ? 'UGX' : 'ZAR';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PackageCategory>('event');
  const [location, setLocation] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('10');

  const [passName, setPassName] = useState('');
  const [passPrice, setPassPrice] = useState('');
  const [passVenue, setPassVenue] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyLink = (key: string, hash: string, label: string) => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    onNotify(`Copied ${label}.`);
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) {
      onNotify('Enter a name for your event or package.');
      return;
    }
    const created = buildPackageFromTemplate({
      category,
      title: clean,
      location: location.trim() || undefined,
      dateLabel: dateLabel.trim() || undefined,
      discountCode: discountCode.trim() ? discountCode.trim().toUpperCase() : undefined,
      discountPercent: Math.min(90, Math.max(0, Number(discountPercent) || 0)),
      defaultCurrency,
      organizerWhatsapp: settings.whatsappNumber || undefined,
    });
    onUpdateData((prev) => {
      const prevRes = getReservationEngine(prev);
      const nextPkgs = [created, ...(prevRes.packages ?? [])];
      syncPackagesToLocalRegistry(nextPkgs);
      return {
        ...prev,
        reservationEngine: { ...prevRes, packages: nextPkgs },
      };
    });
    setTitle('');
    setLocation('');
    setDateLabel('');
    setDiscountCode('');
    onNotify(`Published "${clean}". Share link is ready in step 4.`);
  };

  const togglePackageActive = (pkgId: string) => {
    onUpdateData((prev) => {
      const prevRes = getReservationEngine(prev);
      const nextPkgs = (prevRes.packages ?? []).map((p) =>
        p.id === pkgId ? { ...p, active: !p.active } : p
      );
      syncPackagesToLocalRegistry(nextPkgs);
      return { ...prev, reservationEngine: { ...prevRes, packages: nextPkgs } };
    });
  };

  const deletePackage = (pkgId: string) => {
    onUpdateData((prev) => {
      const prevRes = getReservationEngine(prev);
      const nextPkgs = (prevRes.packages ?? []).filter((p) => p.id !== pkgId);
      syncPackagesToLocalRegistry(nextPkgs);
      return { ...prev, reservationEngine: { ...prevRes, packages: nextPkgs } };
    });
    onNotify('Removed event package.');
  };

  const handleAddPass = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = passName.trim();
    const price = Math.max(0, Number(passPrice) || 0);
    if (!clean) return;
    const item: SalonService = {
      id: uid('svc'),
      name: clean,
      durationMinutes: 120,
      price,
      depositAmount: 0,
      fulfillmentKind: 'event',
      eventVenue: passVenue.trim() || undefined,
    };
    onUpdateData((prev) => ({
      ...prev,
      services: [...prev.services, item],
    }));
    setPassName('');
    setPassPrice('');
    setPassVenue('');
    onNotify(`Added "${clean}" event pass.`);
  };

  const activePackages = packages.filter((p) => p.active);

  const steps = [
    {
      id: 'event-details',
      label: 'Event details',
      title: 'Create your events & packages',
      description:
        'Each event gets its own public booking page with venue, dates, optional promo code, and direct checkout link.',
      complete: activePackages.length > 0,
    },
    {
      id: 'event-passes',
      label: 'Passes & pricing',
      title: 'Add event passes or bookings',
      description:
        'Create priced event items that automatically issue QR tickets after payment approval.',
      complete: eventServices.length > 0,
    },
    {
      id: 'event-rules',
      label: 'Approvals & rules',
      title: 'Control when seats confirm',
      description:
        'Decide whether registrations wait for staff payment confirmation before locking seats and issuing QR tickets.',
      complete: true,
    },
    {
      id: 'event-share',
      label: 'Publish & share',
      title: 'Share your live event links',
      description:
        'Copy links straight to WhatsApp, Instagram, or your website. Promo codes apply automatically in One-Page Checkout.',
      complete: activePackages.length > 0 || eventServices.length > 0,
    },
  ];

  const holdPolicy = settings.calendarHoldPolicy ?? 'approved_or_paid';

  return (
    <WizardFrame
      groupLabel="Sell & engage · Events"
      title="Events management wizard"
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => {
        if (onOpenPackagesTab) {
          onOpenPackagesTab();
        } else {
          onNavigate('reservations');
        }
      }}
      finishLabel="Open Events & packages"
    >
      {step === 0 && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddEvent}
            className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-6 border-b border-[#E4E7EC]"
          >
            <div>
              <label htmlFor="ev-title" className={LABEL_CLS}>
                Event or package name
              </label>
              <input
                id="ev-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`e.g. Annual ${copy.customerLabel} Showcase`}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="ev-cat" className={LABEL_CLS}>
                Category
              </label>
              <select
                id="ev-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PackageCategory)}
                className={SELECT_CLS}
              >
                <option value="event">Event &amp; celebration</option>
                <option value="travel">Travel &amp; group tour</option>
                <option value="wedding">Wedding &amp; vendors</option>
                <option value="corporate">Corporate retreat</option>
                <option value="concierge">VIP experience</option>
                <option value="custom">Custom bundle</option>
              </select>
            </div>
            <div>
              <label htmlFor="ev-date" className={LABEL_CLS}>
                Date or weekend label
              </label>
              <input
                id="ev-date"
                type="text"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="e.g. Sat 14 Jun 2026"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="ev-loc" className={LABEL_CLS}>
                Venue or city
              </label>
              <input
                id="ev-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Sandton Convention Centre"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="ev-code" className={LABEL_CLS}>
                Promo code (optional)
              </label>
              <input
                id="ev-code"
                type="text"
                value={discountCode}
                onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                placeholder="e.g. EARLYBIRD"
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="w-28 shrink-0">
                <label htmlFor="ev-pct" className={LABEL_CLS}>
                  Discount %
                </label>
                <input
                  id="ev-pct"
                  type="number"
                  min={0}
                  max={90}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <button
                type="submit"
                className="flex-1 h-10 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add event
              </button>
            </div>
          </form>

          {packages.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No events created yet. Add your first event above to publish a booking page immediately.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">{pkg.title}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {[
                        pkg.dateLabel || 'Date TBA',
                        pkg.location || 'Venue TBA',
                        pkg.discountCode ? `Code ${pkg.discountCode} (${pkg.discountPercent ?? 0}% off)` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePackageActive(pkg.id)}
                      className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                        pkg.active
                          ? 'border-[#0F5C4D] text-[#0F5C4D] bg-[#EAF3F1]'
                          : 'border-[#D0D5DD] text-[#475569] bg-white'
                      }`}
                    >
                      {pkg.active ? 'Published' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePackage(pkg.id)}
                      aria-label={`Remove ${pkg.title}`}
                      className="p-2 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddPass}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 pb-6 border-b border-[#E4E7EC] items-end"
          >
            <div>
              <label htmlFor="ev-pass-name" className={LABEL_CLS}>
                Pass or session name
              </label>
              <input
                id="ev-pass-name"
                type="text"
                value={passName}
                onChange={(e) => setPassName(e.target.value)}
                placeholder="e.g. VIP Workshop Pass"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="ev-pass-price" className={LABEL_CLS}>
                Price ({settings.country === 'UG' ? 'UGX' : 'ZAR'})
              </label>
              <input
                id="ev-pass-price"
                type="number"
                min={0}
                value={passPrice}
                onChange={(e) => setPassPrice(e.target.value)}
                placeholder="350"
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="ev-pass-venue" className={LABEL_CLS}>
                Venue (optional)
              </label>
              <input
                id="ev-pass-venue"
                type="text"
                value={passVenue}
                onChange={(e) => setPassVenue(e.target.value)}
                placeholder="Main hall"
                className={INPUT_CLS}
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Add pass
            </button>
          </form>

          {eventServices.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No event passes added yet. Create one above, or configure detailed ticket tiers in the Tickets &amp; QR wizard.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {eventServices.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A]">{s.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {s.eventVenue || 'Venue flexible'} · Issues QR ticket after payment
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                      {formatMoney(s.price, settings.country)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData((prev) => ({
                          ...prev,
                          services: prev.services.filter((x) => x.id !== s.id),
                        }))
                      }
                      aria-label={`Remove ${s.name}`}
                      className="p-2 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                id: 'approved_or_paid' as const,
                title: 'Confirm after payment approval',
                desc: 'Recommended. Unpaid event requests wait in your Approvals inbox until staff confirm payment and issue the QR ticket.',
              },
              {
                id: 'immediate' as const,
                title: 'Hold seats immediately',
                desc: 'Reserve calendar capacity right when a visitor submits the form, even before payment is verified.',
              },
            ].map((opt) => {
              const active = holdPolicy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onUpdateData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, calendarHoldPolicy: opt.id },
                    }));
                    onNotify(`Event seat policy updated to: ${opt.title}.`);
                  }}
                  className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F5C4D] bg-[#EAF3F1]/50'
                      : 'border-[#E4E7EC] hover:border-[#D0D5DD] bg-white'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#0F172A]">{opt.title}</p>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('crm')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Open Approvals inbox
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Manage custom event forms
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
            <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">One-Page Checkout</p>
                <p className="text-xs text-[#64748B]">Accept event bookings, deposits, and promo codes on one link.</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] border border-[#D0D5DD] rounded-lg hover:border-[#0F5C4D]"
                >
                  Open <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => copyLink('checkout', `#/checkout/${encodeURIComponent(settings.slug)}`, 'checkout link')}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  {copiedKey === 'checkout' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'checkout' ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>

            {activePackages.map((pkg) => {
              const hash = `#/package/${encodeURIComponent(pkg.slug)}`;
              const key = `pkg-${pkg.id}`;
              return (
                <div key={pkg.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{pkg.title}</p>
                    <p className="text-xs text-[#64748B]">
                      {[pkg.dateLabel, pkg.location, pkg.discountCode ? `Promo ${pkg.discountCode}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'Published event page'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={hash}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] border border-[#D0D5DD] rounded-lg hover:border-[#0F5C4D]"
                    >
                      Open <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => copyLink(key, hash, pkg.title)}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                    >
                      {copiedKey === key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === key ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </WizardFrame>
  );
};
