import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  EVENTS_PACKAGE_CATEGORIES,
  PACKAGE_CATEGORY_META,
  PACKAGE_CURRENCY_META,
  SALON_PACKAGE_CATEGORIES,
  SUPPORTED_PACKAGE_CURRENCIES,
  buildPackageFromTemplate,
  createDemoEventPackages,
  createSalonStarterPackages,
  formatPackageMoney,
  loadPackageBookingsLocally,
  slugifyPackage,
  syncPackagesToLocalRegistry,
  type PackageCurrencyCode,
} from '../data/packageTemplates';
import type {
  ConciergePackage,
  PackageBookingSubmission,
  PackageCategory,
  PackageServiceItem,
  PackageVendorPartner,
} from '../types/engines';

interface PackagesEngineTabProps {
  packages: ConciergePackage[];
  packageBookings: PackageBookingSubmission[];
  isSalon?: boolean;
  eventsEnabled?: boolean;
  defaultCurrency?: PackageCurrencyCode;
  onChangePackages: (next: ConciergePackage[]) => void;
  onSyncBookingToDesk: (sub: PackageBookingSubmission) => void;
  onOpenPackageUrl: (slug: string) => void;
  onNotify: (msg: string) => void;
}

export const PackagesEngineTab: React.FC<PackagesEngineTabProps> = ({
  packages,
  packageBookings,
  isSalon = false,
  eventsEnabled = false,
  defaultCurrency = 'ZAR',
  onChangePackages,
  onSyncBookingToDesk,
  onOpenPackageUrl,
  onNotify,
}) => {
  // Never inject unrelated demo packages (like Bunmi Olabode, Lagos) into live workspaces.
  const effectivePackages = packages;
  const availableCategories: PackageCategory[] = isSalon
    ? eventsEnabled
      ? [...SALON_PACKAGE_CATEGORIES, ...EVENTS_PACKAGE_CATEGORIES]
      : SALON_PACKAGE_CATEGORIES
    : [...EVENTS_PACKAGE_CATEGORIES, ...SALON_PACKAGE_CATEGORIES];
  const safeDefaultCurrency: PackageCurrencyCode = SUPPORTED_PACKAGE_CURRENCIES.includes(defaultCurrency)
    ? defaultCurrency
    : 'ZAR';

  useEffect(() => {
    syncPackagesToLocalRegistry(effectivePackages);
  }, [effectivePackages]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create form state
  const [newCategory, setNewCategory] = useState<PackageCategory>(isSalon ? 'bridal' : 'event');
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newDates, setNewDates] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState('10');
  const [newCurrency, setNewCurrency] = useState<PackageCurrencyCode>(safeDefaultCurrency);

  // Add vendor inline state
  const [vRole, setVRole] = useState('');
  const [vName, setVName] = useState('');
  const [vAgency, setVAgency] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vEmail, setVEmail] = useState('');

  // Add service inline state
  const [sChapter, setSChapter] = useState('');
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sUnit, setSUnit] = useState('Per guest');
  const [sPrice, setSPrice] = useState('100');
  const [sQuoteOnly, setSQuoteOnly] = useState(false);
  const [sPerGuest, setSPerGuest] = useState(false);
  const [sVendorId, setSVendorId] = useState('');

  const editingPkg = editingId
    ? effectivePackages.find((p) => p.id === editingId)
    : undefined;

  const allBookings = (() => {
    const merged = [...packageBookings];
    for (const local of loadPackageBookingsLocally()) {
      if (!merged.some((m) => m.reference === local.reference)) merged.push(local);
    }
    return merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  })();

  const updatePackage = (id: string, patch: Partial<ConciergePackage>) => {
    const next = effectivePackages.map((p) =>
      p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
    );
    onChangePackages(next);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      onNotify('Enter a title for the package.');
      return;
    }
    const created = buildPackageFromTemplate({
      category: newCategory,
      title: newTitle,
      slug: newSlug || newTitle,
      location: newLocation,
      dateLabel: newDates,
      discountCode: newCode || undefined,
      discountPercent: Number(newDiscount) || 0,
      defaultCurrency: newCurrency,
    });
    const next = [created, ...effectivePackages];
    onChangePackages(next);
    setShowCreate(false);
    setEditingId(created.id);
    setNewTitle('');
    setNewSlug('');
    setNewLocation('');
    setNewDates('');
    setNewCode('');
    onNotify(`Created "${created.title}" — live at #/package/${created.slug}`);
  };

  const handleDuplicate = (pkg: ConciergePackage) => {
    const now = new Date().toISOString();
    const copySlug = slugifyPackage(`${pkg.slug}-copy-${Date.now().toString(36).slice(-3)}`);
    const dup: ConciergePackage = {
      ...pkg,
      id: `pkg-${Date.now().toString(36)}`,
      slug: copySlug,
      title: `${pkg.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    onChangePackages([dup, ...effectivePackages]);
    onNotify(`Duplicated package as #/package/${dup.slug}`);
  };

  const handleDelete = (id: string) => {
    onChangePackages(effectivePackages.filter((p) => p.id !== id));
    if (editingId === id) setEditingId(null);
    setConfirmDeleteId(null);
    onNotify('Removed package.');
  };

  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg || !vName.trim()) return;
    const vendor: PackageVendorPartner = {
      id: `vnd-${Date.now().toString(36)}`,
      role: vRole.trim() || 'Vendor',
      name: vName.trim(),
      agencyName: vAgency.trim() || undefined,
      phone: vPhone.trim() || undefined,
      whatsapp: vPhone.trim() || undefined,
      email: vEmail.trim() || undefined,
    };
    updatePackage(editingPkg.id, { vendors: [...editingPkg.vendors, vendor] });
    setVRole('');
    setVName('');
    setVAgency('');
    setVPhone('');
    setVEmail('');
    onNotify(`Added vendor "${vendor.name}".`);
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg || !sName.trim()) return;
    const svc: PackageServiceItem = {
      id: `svc-${Date.now().toString(36)}`,
      chapter: sChapter.trim() || '01. Included Services',
      name: sName.trim(),
      description: sDesc.trim() || 'Coordinated directly as part of this package.',
      unitLabel: sQuoteOnly ? 'Quoted by vendor' : sUnit.trim() || 'Per booking',
      priceUsd: sQuoteOnly ? 0 : Math.max(0, Number(sPrice) || 0),
      quoteOnly: sQuoteOnly,
      perGuest: sPerGuest,
      vendorId: sVendorId || undefined,
    };
    updatePackage(editingPkg.id, { services: [...editingPkg.services, svc] });
    setSName('');
    setSDesc('');
    setSPrice('100');
    setSQuoteOnly(false);
    setSPerGuest(false);
    onNotify(`Added "${svc.name}" to package.`);
  };

  const copyLink = (slug: string) => {
    const url = `${window.location.origin}${window.location.pathname}#/package/${encodeURIComponent(slug)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 1800);
    onNotify('Direct package booking link copied.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {isSalon && !eventsEnabled ? 'Salon packages & prepaid bundles' : 'Packages & bundles'}
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5 max-w-2xl">
            {isSalon && !eventsEnabled
              ? 'Offer bridal packages, multi-session bundles, or VIP service combos. New packages start as Draft until you switch them Live.'
              : 'Build reusable packages with custom promo codes, services, and optional partners. New packages start as Draft until you switch them Live.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSalon && !eventsEnabled && (
            <span className="text-[11px] text-[#64748B] bg-[#F7F8FA] border border-[#E4E7EC] px-2.5 py-1.5 rounded-lg">
              Travel &amp; event packages live in the optional Events module
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New package
          </button>
        </div>
      </div>

      {/* Create Package Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#C6DDD7] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">Create new package</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Template type</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as PackageCategory)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
              >
                {availableCategories.map((k) => (
                  <option key={k} value={k}>
                    {PACKAGE_CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="md:col-span-2 space-y-1">
              <span className="font-medium text-[#334155]">Package title</span>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (!newSlug) setNewSlug(slugifyPackage(e.target.value));
                }}
                placeholder={isSalon ? 'e.g. Bridal package or 5-session Silk Press bundle' : 'e.g. Weekend Retreat or VIP Bundle'}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Direct URL slug</span>
              <input
                type="text"
                value={newSlug}
                onChange={(e) => setNewSlug(slugifyPackage(e.target.value))}
                placeholder={isSalon ? 'bridal-package' : 'weekend-bundle'}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Location</span>
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder={isSalon ? 'e.g. In-studio or house call' : 'e.g. Cape Town or studio venue'}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Dates / validity</span>
              <input
                type="text"
                value={newDates}
                onChange={(e) => setNewDates(e.target.value)}
                placeholder={isSalon ? 'e.g. Valid 6 months' : 'e.g. Flexible dates'}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Promo code (optional)</span>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                placeholder={isSalon ? 'e.g. BRIDE10' : 'e.g. SAVE10'}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono uppercase"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Discount (%)</span>
              <input
                type="number"
                min={0}
                max={75}
                value={newDiscount}
                onChange={(e) => setNewDiscount(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Display currency</span>
              <select
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value as PackageCurrencyCode)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
              >
                {SUPPORTED_PACKAGE_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {PACKAGE_CURRENCY_META[c].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-[11px] text-[#64748B]">
            Starter vendors &amp; services for <strong>{PACKAGE_CATEGORY_META[newCategory].label}</strong> ({PACKAGE_CATEGORY_META[newCategory].defaultChapterHint}) will be pre-populated and can be edited freely.
          </p>
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Create &amp; configure package
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Empty State with relevant starter options */}
      {effectivePackages.length === 0 && (
        <div className="bg-white border border-dashed border-[#CBD5E1] rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F172A]">No packages created yet</p>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            {isSalon
              ? 'Start with ready-made salon templates like a Bridal package or a 5-session Silk Press bundle. Everything starts as Draft until you publish it.'
              : 'Create a custom package to bundle services, promo codes, and optional partners into one shareable page.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {isSalon && (
              <button
                type="button"
                onClick={() => {
                  const starters = createSalonStarterPackages(safeDefaultCurrency);
                  onChangePackages(starters);
                  onNotify('Added Draft Bridal package & 5-session bundle.');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Add Bridal &amp; 5-session bundle templates
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Create custom package
            </button>
            {eventsEnabled && (
              <button
                type="button"
                onClick={() => {
                  onChangePackages(createDemoEventPackages());
                  onNotify('Loaded sample Demo event package (Draft).');
                }}
                className="px-4 py-2 text-xs font-medium text-[#475569] bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg cursor-pointer"
              >
                Load Demo event package
              </button>
            )}
          </div>
        </div>
      )}

      {/* Package Cards */}
      {effectivePackages.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {effectivePackages.map((pkg) => {
            const bookingCount = allBookings.filter((b) => b.packageSlug === pkg.slug).length;
            const isLive = Boolean(pkg.active);
            return (
              <div
                key={pkg.id}
                className="bg-white border border-[#E4E7EC] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-[#64748B] truncate">
                      {PACKAGE_CATEGORY_META[pkg.category]?.label ?? 'Package'} · {pkg.location}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {pkg.isDemo && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                          Demo
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          updatePackage(pkg.id, { active: !isLive });
                          onNotify(`${pkg.title} switched to ${!isLive ? 'Live' : 'Draft'}.`);
                        }}
                        title={`Click to switch to ${isLive ? 'Draft' : 'Live'}`}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded border cursor-pointer ${
                          isLive
                            ? 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]'
                            : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                        }`}
                      >
                        {isLive ? 'Live' : 'Draft'}
                      </button>
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-[#0F172A]">{pkg.title}</h3>
                  <p className="text-[11px] text-[#64748B]">
                    {pkg.dateLabel} · Code <span className="font-mono text-[#0F5C4D] font-semibold">{pkg.discountCode || 'None'}</span>
                    {pkg.discountCode ? ` (${pkg.discountPercent}% off)` : ''}
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    {pkg.vendors.length > 0 ? `${pkg.vendors.length} partner(s) · ` : ''}{pkg.services.length} item(s) · {bookingCount} request(s)
                  </p>
                </div>

                {confirmDeleteId === pkg.id && (
                  <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B] space-y-2">
                    <p className="font-medium">
                      {isLive || bookingCount > 0
                        ? `Warning: this package is ${isLive ? 'Live (shared)' : 'linked to ' + bookingCount + ' request(s)'}. Deleting it breaks #/package/${pkg.slug}.`
                        : `Delete "${pkg.title}"?`}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {isLive && (
                        <button
                          type="button"
                          onClick={() => {
                            updatePackage(pkg.id, { active: false });
                            setConfirmDeleteId(null);
                            onNotify(`Moved "${pkg.title}" back to Draft instead of deleting.`);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-[#0F5C4D] bg-white border border-[#C6DDD7] rounded cursor-pointer"
                        >
                          Switch to Draft
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(pkg.id)}
                        className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded cursor-pointer"
                      >
                        Delete anyway
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-[11px] text-[#475569] bg-white border border-[#E4E7EC] rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E4E7EC]">
                  <button
                    type="button"
                    onClick={() => onOpenPackageUrl(pkg.slug)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                  >
                    {isLive ? 'Open page' : 'Preview'}
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={!isLive}
                    title={isLive ? 'Copy direct campaign link' : 'Switch to Live before sharing'}
                    onClick={() => copyLink(pkg.slug)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#334155] border border-[#E4E7EC] rounded-lg ${isLive ? 'hover:border-[#0F5C4D] cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                  >
                    {copiedSlug === pkg.slug ? <Check className="w-3 h-3 text-[#0F5C4D]" /> : <Copy className="w-3 h-3" />}
                    {copiedSlug === pkg.slug ? 'Copied' : 'Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === pkg.id ? null : pkg.id)}
                    className="p-1.5 text-[#475569] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg cursor-pointer"
                    title="Edit package & services"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(pkg)}
                    className="px-2 py-1.5 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(confirmDeleteId === pkg.id ? null : pkg.id)}
                    className="p-1.5 text-[#64748B] hover:text-rose-600 border border-[#E4E7EC] rounded-lg cursor-pointer"
                    title="Delete package"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline Package Editor (Settings + Vendors + Services) */}
      {editingPkg && (
        <section className="bg-white border border-[#C6DDD7] rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-4">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">Editing: {editingPkg.title}</h3>
              <p className="text-xs font-mono text-[#0F5C4D]">#/package/{editingPkg.slug}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="md:col-span-2 space-y-1">
              <span className="font-medium text-[#334155]">Title</span>
              <input
                type="text"
                value={editingPkg.title}
                onChange={(e) => updatePackage(editingPkg.id, { title: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Promo code</span>
              <input
                type="text"
                value={editingPkg.discountCode}
                onChange={(e) => updatePackage(editingPkg.id, { discountCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono uppercase"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Location</span>
              <input
                type="text"
                value={editingPkg.location}
                onChange={(e) => updatePackage(editingPkg.id, { location: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Dates</span>
              <input
                type="text"
                value={editingPkg.dateLabel}
                onChange={(e) => updatePackage(editingPkg.id, { dateLabel: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Discount (%)</span>
              <input
                type="number"
                min={0}
                max={75}
                value={editingPkg.discountPercent}
                onChange={(e) =>
                  updatePackage(editingPkg.id, {
                    discountPercent: Math.max(0, Math.min(75, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono-num"
              />
            </label>
            <label className="md:col-span-2 space-y-1">
              <span className="font-medium text-[#334155]">Organizer WhatsApp (for guest confirmation handoff)</span>
              <input
                type="tel"
                value={editingPkg.organizerWhatsapp ?? ''}
                onChange={(e) => updatePackage(editingPkg.id, { organizerWhatsapp: e.target.value })}
                placeholder="+44 7700 900123 or +234 803 000 0000"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#334155]">Cover image URL (optional)</span>
              <input
                type="url"
                value={editingPkg.heroImageUrl ?? ''}
                onChange={(e) => updatePackage(editingPkg.id, { heroImageUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
              />
            </label>
          </div>

          {/* Vendors & Travel Agents */}
          <div className="space-y-3 border-t border-[#E4E7EC] pt-5">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              Vendors &amp; travel partners ({editingPkg.vendors.length})
            </h4>
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl text-xs">
              {editingPkg.vendors.map((v) => (
                <div key={v.id} className="p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {v.role}: {v.name} {v.agencyName ? `(${v.agencyName})` : ''}
                    </p>
                    <p className="text-[#64748B]">
                      {[v.phone, v.email].filter(Boolean).join(' · ') || 'No contact info added yet'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updatePackage(editingPkg.id, {
                        vendors: editingPkg.vendors.filter((x) => x.id !== v.id),
                      })
                    }
                    className="p-1 text-[#64748B] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddVendor} className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
              <input
                type="text"
                value={vRole}
                onChange={(e) => setVRole(e.target.value)}
                placeholder="Role (e.g. Travel Agent)"
                className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="text"
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="Contact name"
                className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="text"
                value={vAgency}
                onChange={(e) => setVAgency(e.target.value)}
                placeholder="Agency / company"
                className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="text"
                value={vPhone}
                onChange={(e) => setVPhone(e.target.value)}
                placeholder="Phone / WhatsApp"
                className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
              />
              <div className="flex gap-1.5 col-span-2 md:col-span-1">
                <input
                  type="email"
                  value={vEmail}
                  onChange={(e) => setVEmail(e.target.value)}
                  placeholder="Email"
                  className="flex-1 min-w-0 px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-[#0F5C4D] text-white rounded-lg font-semibold cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          </div>

          {/* Services Builder */}
          <div className="space-y-3 border-t border-[#E4E7EC] pt-5">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              Package services ({editingPkg.services.length})
            </h4>
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl text-xs max-h-64 overflow-y-auto">
              {editingPkg.services.map((s) => (
                <div key={s.id} className="p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{s.name}</p>
                    <p className="text-[#64748B]">
                      {s.chapter} · {s.quoteOnly ? 'Quote only' : formatPackageMoney(s.priceUsd, 'USD')} · {s.unitLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updatePackage(editingPkg.id, {
                        services: editingPkg.services.filter((x) => x.id !== s.id),
                      })
                    }
                    className="p-1 text-[#64748B] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddService} className="space-y-2 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={sChapter}
                  onChange={(e) => setSChapter(e.target.value)}
                  placeholder="Section (e.g. 01. Flights)"
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  placeholder="Service name"
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="text"
                  value={sUnit}
                  onChange={(e) => setSUnit(e.target.value)}
                  placeholder="Unit (e.g. Per day)"
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  disabled={sQuoteOnly}
                  value={sPrice}
                  onChange={(e) => setSPrice(e.target.value)}
                  placeholder="Base USD price"
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg font-mono-num disabled:opacity-50"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={sVendorId}
                  onChange={(e) => setSVendorId(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">No linked vendor</option>
                  {editingPkg.vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.role}: {v.name}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sQuoteOnly}
                    onChange={(e) => setSQuoteOnly(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Quote-only (vendor quotes separately)
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sPerGuest}
                    onChange={(e) => setSPerGuest(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Per guest default
                </label>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F5C4D] text-white rounded-lg font-semibold cursor-pointer"
                >
                  Add service
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* Submitted Guest Bookings across All Packages */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Package booking requests ({allBookings.length})
          </h3>
          <span className="text-[11px] text-[#64748B]">Synced from all live #/package/ links</span>
        </div>
        {allBookings.length === 0 ? (
          <p className="p-6 text-xs text-[#64748B] text-center">
            No guest requests received yet. Share any package link above to start collecting bookings.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[720px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-left text-[11px] font-medium text-[#64748B] bg-[#F7F8FA]">
                  <th className="py-2.5 px-4">Guest</th>
                  <th className="py-2.5 px-4">Package</th>
                  <th className="py-2.5 px-4">Dates / Pax</th>
                  <th className="py-2.5 px-4 text-right">Estimate</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {allBookings.map((sub) => (
                  <tr key={sub.reference}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F172A]">{sub.fullName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">{sub.reference} · {sub.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-[#334155]">
                      {sub.packageTitle}
                      {sub.promoCodeApplied && (
                        <span className="block text-[10px] font-mono text-[#0F5C4D]">
                          Code: {sub.promoCodeApplied}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#475569]">
                      {sub.arrivalDate || 'TBD'} → {sub.departureDate || 'TBD'} ({sub.guests})
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold">
                      {formatPackageMoney(sub.total, sub.currency as PackageCurrencyCode)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSyncBookingToDesk(sub)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F5C4D] cursor-pointer"
                      >
                        Send to desk
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
