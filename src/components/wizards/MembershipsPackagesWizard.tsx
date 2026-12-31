import React, { useState } from 'react';
import {
  Award,
  Check,
  Copy,
  ExternalLink,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatMoney } from '../../data/countryConfig';
import {
  buildPackageFromTemplate,
  createSalonStarterPackages,
  createDemoEventPackages,
  slugifyPackage,
  syncPackagesToLocalRegistry,
  type PackageCurrencyCode,
} from '../../data/packageTemplates';
import { isModuleEnabled } from '../../data/modulesConfig';
import { uid } from '../../store/storage';
import type { ConciergePackage, PackageCategory } from '../../types/engines';
import type {
  MembershipBillingInterval,
  MembershipTier,
  OmniGrowData,
  SalonService,
  WorkspaceTab,
} from '../../types/omnigrow';
import {
  DEFAULT_GRACE_DAYS,
  DEFAULT_MEMBER_DISCOUNT_PERCENT,
  WELCOME_BONUS_POINTS,
} from '../../utils/membershipActivation';
import { WizardFrame } from './WizardFrame';
import {
  INPUT_CLS,
  LABEL_CLS,
  SELECT_CLS,
  getReservationEngine,
} from './wizardUtils';

interface MembershipsPackagesWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenPackagesTab?: () => void;
  onNotify: (msg: string) => void;
}

export const MembershipsPackagesWizard: React.FC<MembershipsPackagesWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onOpenPackagesTab,
  onNotify,
}) => {
  const [step, setStep] = useState(0);
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const isSalon = settings.sector === 'salon';
  const eventsEnabled = isModuleEnabled(settings, 'reservations');
  const tiers = data.membershipTiers ?? [];
  const res = getReservationEngine(data);
  const packages: ConciergePackage[] = res.packages ?? [];

  // Inline add tier state
  const [tName, setTName] = useState('');
  const [tInterval, setTInterval] = useState<MembershipBillingInterval>('annual');
  const [tMonthly, setTMonthly] = useState('250');
  const [tAnnual, setTAnnual] = useState('2500');
  const [tDiscount, setTDiscount] = useState(String(DEFAULT_MEMBER_DISCOUNT_PERCENT));
  const [tPoints, setTPoints] = useState(String(WELCOME_BONUS_POINTS));
  const [tAutoCert, setTAutoCert] = useState(true);
  const [tSyncBookings, setTSyncBookings] = useState(true);

  // Inline add package state
  const [pTitle, setPTitle] = useState('');
  const [pCategory, setPCategory] = useState<PackageCategory>(isSalon ? 'bridal' : 'event');
  const [pLocation, setPLocation] = useState('');
  const [pDates, setPDates] = useState('');
  const [pCode, setPCode] = useState('');
  const [pDiscount, setPDiscount] = useState('10');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const defaultCurrency: PackageCurrencyCode = settings.country === 'UG' ? 'UGX' : 'ZAR';

  const copyPortalUrl = (key: string, hash: string, label: string) => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    onNotify(`Copied ${label} link.`);
  };

  const handleAddTier = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tName.trim();
    if (!cleanName) {
      onNotify('Enter a name for the membership tier.');
      return;
    }
    const monthlyFee = Math.max(0, Number(tMonthly) || 0);
    const annualFee = Math.max(0, Number(tAnnual) || 0);
    const durationMonths = tInterval === 'monthly' ? 1 : tInterval === 'annual' ? 12 : 0;
    const primaryPrice = tInterval === 'monthly' ? monthlyFee : annualFee || monthlyFee;
    const nowIso = new Date().toISOString();

    onUpdateData((prev) => {
      const tierId = uid('tier');
      let linkedServiceId: string | undefined;
      let nextServices = [...prev.services];

      if (tSyncBookings) {
        linkedServiceId = uid('svc');
        const svc: SalonService = {
          id: linkedServiceId,
          name: `${cleanName} Membership`,
          durationMinutes: 30,
          price: primaryPrice,
          depositAmount: 0,
          fulfillmentKind: 'membership',
          membershipDurationMonths: durationMonths,
        };
        nextServices = [svc, ...nextServices];
      }

      const tier: MembershipTier = {
        id: tierId,
        name: cleanName,
        billingInterval: tInterval,
        monthlyFee,
        annualFee,
        durationMonths,
        autoIssueCertificate: tAutoCert,
        certificatePrefix: 'CERT',
        graceDays: DEFAULT_GRACE_DAYS,
        discountPercent: Math.max(0, Math.min(100, Number(tDiscount) || 0)),
        welcomePoints: Math.max(0, Math.floor(Number(tPoints) || 0)),
        syncToBookings: tSyncBookings,
        linkedServiceId,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        ...prev,
        membershipTiers: [tier, ...(prev.membershipTiers ?? [])],
        services: nextServices,
      };
    });

    setTName('');
    onNotify(`Added "${cleanName}" membership tier.`);
  };

  const toggleTierActive = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      membershipTiers: (prev.membershipTiers ?? []).map((t) =>
        t.id === id ? { ...t, active: !t.active, updatedAt: new Date().toISOString() } : t
      ),
    }));
  };

  const removeTier = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      membershipTiers: (prev.membershipTiers ?? []).filter((t) => t.id !== id),
    }));
    onNotify('Removed membership tier.');
  };

  const handleLoadStarterPackage = () => {
    const starters = isSalon
      ? createSalonStarterPackages(defaultCurrency)
      : eventsEnabled
        ? createDemoEventPackages()
        : createSalonStarterPackages(defaultCurrency);
    onUpdateData((prev) => {
      const base = prev.reservationEngine ?? res;
      const existing = base.packages ?? [];
      const toAdd = starters.filter((s) => !existing.some((e) => e.slug === s.slug));
      const next = [...toAdd, ...existing];
      syncPackagesToLocalRegistry(next);
      return {
        ...prev,
        reservationEngine: { ...base, packages: next },
      };
    });
    onNotify(
      isSalon
        ? 'Added draft Bridal package and 5-session bundle templates.'
        : 'Starter templates added as drafts.'
    );
  };

  const handleAddPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) {
      onNotify('Enter a title for the package.');
      return;
    }
    const created = buildPackageFromTemplate({
      category: pCategory,
      title: pTitle.trim(),
      slug: slugifyPackage(pTitle.trim()),
      location: pLocation.trim() || undefined,
      dateLabel: pDates.trim() || undefined,
      discountCode: pCode.trim() || undefined,
      discountPercent: Number(pDiscount) || 0,
      defaultCurrency,
    });
    onUpdateData((prev) => {
      const base = prev.reservationEngine ?? res;
      const next = [created, ...(base.packages ?? [])];
      syncPackagesToLocalRegistry(next);
      return {
        ...prev,
        reservationEngine: { ...base, packages: next },
      };
    });
    setPTitle('');
    setPLocation('');
    setPDates('');
    setPCode('');
    onNotify(`Created package "${created.title}" — live at #/package/${created.slug}`);
  };

  const togglePackageActive = (id: string) => {
    onUpdateData((prev) => {
      const base = prev.reservationEngine ?? res;
      const next = (base.packages ?? []).map((p) =>
        p.id === id ? { ...p, active: !p.active, updatedAt: new Date().toISOString() } : p
      );
      syncPackagesToLocalRegistry(next);
      return {
        ...prev,
        reservationEngine: { ...base, packages: next },
      };
    });
  };

  const removePackage = (id: string) => {
    onUpdateData((prev) => {
      const base = prev.reservationEngine ?? res;
      const next = (base.packages ?? []).filter((p) => p.id !== id);
      syncPackagesToLocalRegistry(next);
      return {
        ...prev,
        reservationEngine: { ...base, packages: next },
      };
    });
    onNotify('Removed package.');
  };

  const activeTiers = tiers.filter((t) => t.active);
  const activePackages = packages.filter((p) => p.active);

  const portalLinks = [
    {
      id: 'portal_customer',
      label: isSchool ? 'Parent Portal' : 'Customer Self-Service Portal',
      desc: isSchool
        ? 'Learners, attendance, fees, documents, contracts, and membership links.'
        : 'Memberships, certificates, bookings, invoices, contracts, and packages.',
      hash: `#/portal/${isSchool ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}`,
    },
    {
      id: 'checkout',
      label: 'One-Page Express Checkout',
      desc: 'Public checkout for services, fee plans, and deposits.',
      hash: `#/checkout/${encodeURIComponent(settings.slug)}`,
    },
    {
      id: 'members_dir',
      label: 'Public Member Directory',
      desc: 'Live searchable directory of active verified members.',
      hash: `#/members/${encodeURIComponent(settings.slug)}`,
    },
    {
      id: 'members_gate',
      label: 'Member Access Gate / Check',
      desc: 'Verify member number status (current, grace, expired) at check-in.',
      hash: `#/members/${encodeURIComponent(settings.slug)}?mode=gate`,
    },
    {
      id: 'site',
      label: 'Public Website Preview',
      desc: 'Full storefront with offerings, active membership tiers, and packages.',
      hash: `#/site/${encodeURIComponent(settings.slug)}`,
    },
    {
      id: 'intake',
      label: isSchool ? 'Public Admissions Form' : 'Public Booking Form',
      desc: 'Mobile-first intake and booking request form.',
      hash: `#/intake/${encodeURIComponent(settings.slug)}`,
    },
  ];

  const steps = [
    {
      id: 'tiers',
      label: 'Membership tiers',
      title: 'Configure membership tiers & perks',
      description:
        'Add monthly, annual, or lifetime tiers. Active tiers automatically appear in your Customer Portal, Public Website, and Checkout.',
      complete: activeTiers.length > 0,
    },
    {
      id: 'packages',
      label: 'Packages & events',
      title: 'Publish dynamic packages & bundles',
      description:
        'Create event, travel, wedding, or custom packages. Each published package gets its own booking link (#/package/<slug>) and appears in your public portals.',
      complete: activePackages.length > 0,
    },
    {
      id: 'portals',
      label: 'Public portals',
      title: 'Share & preview every portal link',
      description:
        'Open or copy direct links to your Customer Portal, Member Directory, Access Gate, Express Checkout, Website, and Intake Form.',
      complete: true,
    },
    {
      id: 'review',
      label: 'Review & open',
      title: 'Ready to go live',
      description:
        'Jump straight into the full Membership Tiers desk or Packages & Vendors builder anytime to manage enrollments, certificates, vendors, and line items.',
      complete: activeTiers.length > 0 || activePackages.length > 0,
    },
  ];

  return (
    <WizardFrame
      groupLabel="Memberships, packages & portals"
      title="Memberships, packages & public portals"
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => onNavigate('memberships')}
      finishLabel="Open membership tiers"
    >
      {step === 0 && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddTier}
            className="p-4 sm:p-5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#0F5C4D]" />
                Quick-add membership tier
              </p>
              <button
                type="button"
                onClick={() => onNavigate('memberships')}
                className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
              >
                Open full Membership Tiers desk →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Tier name *</label>
                <input
                  type="text"
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g. Gold Member, Full Member"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Billing interval</label>
                <select
                  value={tInterval}
                  onChange={(e) => setTInterval(e.target.value as MembershipBillingInterval)}
                  className={SELECT_CLS}
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                  <option value="lifetime">Lifetime (once-off)</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>
                  {tInterval === 'monthly' ? 'Monthly fee' : 'Annual / once-off fee'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={tInterval === 'monthly' ? tMonthly : tAnnual}
                  onChange={(e) =>
                    tInterval === 'monthly' ? setTMonthly(e.target.value) : setTAnnual(e.target.value)
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Member discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tDiscount}
                  onChange={(e) => setTDiscount(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Welcome loyalty points</label>
                <input
                  type="number"
                  min={0}
                  value={tPoints}
                  onChange={(e) => setTPoints(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5 text-xs text-[#334155]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tAutoCert}
                    onChange={(e) => setTAutoCert(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Auto-issue certificate &amp; ID
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tSyncBookings}
                    onChange={(e) => setTSyncBookings(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Sync to booking catalog
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add tier
            </button>
          </form>

          {tiers.length === 0 ? (
            <p className="text-xs text-[#64748B] border border-dashed border-[#D0D5DD] rounded-xl p-5 text-center">
              No membership tiers yet. Add your first tier above to display plans across your portals and website.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden bg-white">
              {tiers.map((tier) => {
                const price =
                  tier.billingInterval === 'monthly'
                    ? `${formatMoney(tier.monthlyFee, settings.country)}/mo`
                    : tier.billingInterval === 'annual'
                    ? `${formatMoney(tier.annualFee, settings.country)}/yr`
                    : `${formatMoney(tier.annualFee || tier.monthlyFee, settings.country)} once-off`;
                return (
                  <div
                    key={tier.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">
                        {tier.name}{' '}
                        <span className="font-mono-num text-[#64748B] font-normal">· {price}</span>
                      </p>
                      <p className="text-[#64748B] mt-0.5">
                        {tier.discountPercent}% discount · {tier.welcomePoints} welcome pts
                        {tier.autoIssueCertificate ? ' · Auto-cert' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleTierActive(tier.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          tier.active
                            ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {tier.active ? 'Published' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTier(tier.id)}
                        aria-label={`Remove ${tier.name}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddPackage}
            className="p-4 sm:p-5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#0F5C4D]" />
                Quick-add dynamic package
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadStarterPackage}
                  className="text-xs font-medium text-[#475569] hover:text-[#0F5C4D] cursor-pointer"
                >
                  Load starter template
                </button>
                {onOpenPackagesTab && (
                  <button
                    type="button"
                    onClick={onOpenPackagesTab}
                    className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Open full Packages &amp; Vendors →
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Package title *</label>
                <input
                  type="text"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="e.g. Annual Gala Weekend"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Type</label>
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value as PackageCategory)}
                  className={SELECT_CLS}
                >
                  {isSalon ? (
                    <>
                      <option value="bridal">Bridal package</option>
                      <option value="bundle">Multi-session bundle</option>
                      <option value="concierge">VIP concierge</option>
                      <option value="custom">Custom package</option>
                    </>
                  ) : null}
                  {(!isSalon || eventsEnabled) && (
                    <>
                      <option value="event">Event &amp; celebration</option>
                      <option value="travel">Travel &amp; group tour</option>
                      <option value="wedding">Wedding &amp; vendors</option>
                      <option value="corporate">Corporate retreat</option>
                    </>
                  )}
                  {!isSalon && (
                    <>
                      <option value="concierge">VIP concierge</option>
                      <option value="custom">Custom package</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Location</label>
                <input
                  type="text"
                  value={pLocation}
                  onChange={(e) => setPLocation(e.target.value)}
                  placeholder="e.g. Cape Town"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Date label</label>
                <input
                  type="text"
                  value={pDates}
                  onChange={(e) => setPDates(e.target.value)}
                  placeholder="e.g. 12–14 Nov 2026"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Promo code (optional)</label>
                <input
                  type="text"
                  value={pCode}
                  onChange={(e) => setPCode(e.target.value.toUpperCase())}
                  placeholder="e.g. VIP10"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Promo discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={pDiscount}
                  onChange={(e) => setPDiscount(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create package
            </button>
          </form>

          {packages.length === 0 ? (
            <p className="text-xs text-[#64748B] border border-dashed border-[#D0D5DD] rounded-xl p-5 text-center">
              No custom packages created yet. Add one above or load the starter template.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden bg-white">
              {packages.map((pkg) => {
                const pkgHash = `#/package/${encodeURIComponent(pkg.slug)}`;
                return (
                  <div
                    key={pkg.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-[#0F172A] truncate">{pkg.title}</p>
                        {pkg.isDemo && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                            Demo
                          </span>
                        )}
                      </div>
                      <p className="text-[#64748B] font-mono-num mt-0.5 truncate">
                        {pkg.active ? pkgHash : 'Draft (not shared yet)'}
                        {pkg.discountCode ? ` · Code: ${pkg.discountCode} (${pkg.discountPercent}%)` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePackageActive(pkg.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          pkg.active
                            ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {pkg.active ? 'Live' : 'Draft'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          window.location.hash = pkgHash;
                        }}
                        className="px-2.5 py-1 rounded-md border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => copyPortalUrl(pkg.id, pkgHash, pkg.title)}
                        className="p-1.5 text-[#64748B] hover:text-[#0F5C4D] cursor-pointer"
                        aria-label={`Copy link for ${pkg.title}`}
                      >
                        {copiedKey === pkg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#0F5C4D]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removePackage(pkg.id)}
                        aria-label={`Remove ${pkg.title}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="p-4 bg-[#EAF3F1]/50 border border-[#C6DDD7] rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#0F172A]">
                Public Member Directory: {settings.memberDirectoryEnabled ? 'Enabled' : 'Hidden'}
              </p>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Single workspace toggle covering both Membership Tiers and custom Membership Forms (name, category &amp; status only).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !settings.memberDirectoryEnabled;
                onUpdateData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, memberDirectoryEnabled: next },
                }));
                onNotify(next ? 'Public Member Directory enabled.' : 'Public Member Directory hidden.');
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                settings.memberDirectoryEnabled
                  ? 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  : 'bg-[#0F5C4D] text-white hover:bg-[#0B4A3E]'
              }`}
            >
              {settings.memberDirectoryEnabled ? 'Turn off' : 'Enable directory'}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {portalLinks.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-white border border-[#E4E7EC] rounded-xl flex flex-col justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{item.label}</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{item.desc}</p>
                <p className="text-[11px] font-mono-num text-[#0F5C4D] mt-2 truncate">
                  {item.hash}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = item.hash;
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  Open
                  <ExternalLink className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => copyPortalUrl(item.id, item.hash, item.label)}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === item.id ? (
                    <Check className="w-3 h-3 text-[#0F5C4D]" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#64748B]" />
                  )}
                  {copiedKey === item.id ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Published tiers</p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-1">
                {activeTiers.length}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Live packages</p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-1">
                {activePackages.length}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Public links active</p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F5C4D] mt-1">
                {portalLinks.length + activePackages.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('memberships')}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Open Membership Tiers
            </button>
            {onOpenPackagesTab && (
              <button
                type="button"
                onClick={onOpenPackagesTab}
                className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Open Packages &amp; Vendors
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('portals')}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Open Roles &amp; Portals
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = `#/site/${encodeURIComponent(settings.slug)}`;
              }}
              className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              Preview public website
            </button>
          </div>
        </div>
      )}
    </WizardFrame>
  );
};
