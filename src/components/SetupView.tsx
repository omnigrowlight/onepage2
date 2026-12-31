import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Building2,
  Copy,
  CreditCard,
  Database,
  LayoutGrid,
  Lock,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import { getEnabledModuleCounts, isModuleEnabled } from '../data/modulesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { todayIso, uid } from '../store/storage';
import type {
  CountryCode,
  FeeCadence,
  OfferingFulfillmentKind,
  OmniGrowData,
  SalonService,
} from '../types/omnigrow';
import {
  FULFILLMENT_META,
  FULFILLMENT_ORDER,
  resolveFulfillmentKind,
} from '../utils/bookingFulfillment';
import { PUBLIC_HOLIDAYS_BY_COUNTRY } from '../utils/availability';
import {
  AddItemWizardModal,
  type AddItemWizardMode,
} from './AddItemWizardModal';
import { DatabaseMigrationPanel } from './DatabaseMigrationPanel';
import { ItemCommerceEditor } from './ItemCommerceEditor';
import { PaystackPayoutPanel } from './PaystackPayoutPanel';
import { WhatsAppSettingsCard } from './WhatsAppSettingsCard';
import { WorkspaceModulesPanel } from './WorkspaceModulesPanel';
import {
  type ConfigWizardKey,
  getWizardDefinitions,
  getWizardReadiness,
} from './wizards/wizardUtils';

type SettingsSectionId =
  | 'general'
  | 'catalog'
  | 'team'
  | 'payments'
  | 'whatsapp'
  | 'modules'
  | 'wizards'
  | 'data';

interface SetupViewProps {
  data: OmniGrowData;
  tenantId?: string;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenWizards?: () => void;
  onOpenWizard?: (key: ConfigWizardKey) => void;
  onNotify: (msg: string) => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  data,
  tenantId,
  onUpdateData,
  onOpenWizards,
  onOpenWizard,
  onNotify,
}) => {
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const moduleCounts = getEnabledModuleCounts(settings);

  const [section, setSection] = useState<SettingsSectionId>('general');
  const [navSearch, setNavSearch] = useState('');

  // School quick-add inputs
  const [newClass, setNewClass] = useState('');
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanAmount, setNewPlanAmount] = useState('');
  const [newPlanCadence, setNewPlanCadence] = useState<FeeCadence>('term');

  // Add / Edit / Duplicate item wizard modal + delete/archive confirm
  const [wizardModal, setWizardModal] = useState<{
    mode: AddItemWizardMode;
    item?: SalonService;
  } | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  // Team quick-add inputs
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState(copy.resourceLabel);
  const [newStaffRate, setNewStaffRate] = useState(String(settings.commissionRate ?? 40));

  // Per-item local pay & delivery expandable row + pickup point quick-add
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [newPickupLabel, setNewPickupLabel] = useState('');
  const [newPickupLandmark, setNewPickupLandmark] = useState('');
  const [newPickupFee, setNewPickupFee] = useState('0');

  const eventsModuleEnabled = isModuleEnabled(settings, 'reservations');
  const ticketsModuleEnabled = isModuleEnabled(settings, 'card_studio');
  const hasTransactions = data.bookings.length > 0 || data.invoices.length > 0;

  // Ensure Silk Press & Trim is always typed as a Service even on older cached workspaces
  useEffect(() => {
    const needsFix = data.services.some(
      (s) => s.name.trim().toLowerCase() === 'silk press & trim' && s.fulfillmentKind === 'product'
    );
    if (!needsFix) return;
    onUpdateData((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.name.trim().toLowerCase() === 'silk press & trim' && s.fulfillmentKind === 'product'
          ? { ...s, fulfillmentKind: 'service', serviceLocation: s.serviceLocation ?? 'salon' }
          : s
      ),
    }));
  }, [data.services, onUpdateData]);

  const pageTitle = isSchool
    ? 'School setup'
    : copy.setupMenuLabel || 'Workspace setup';

  const sections: {
    id: SettingsSectionId;
    label: string;
    meta: string;
    icon: React.FC<{ className?: string }>;
  }[] = useMemo(
    () => [
      {
        id: 'general',
        label: 'General & policies',
        meta: `${profile.currencyCode} · ${settings.businessName}`,
        icon: Building2,
      },
      {
        id: 'catalog',
        label: isSchool ? 'Fees & classes' : 'Offerings & pricing',
        meta: isSchool
          ? `${data.feePlans.length} plans · ${data.grades.length} classes`
          : `${data.services.length} items`,
        icon: Package,
      },
      ...(!isSchool
        ? [
            {
              id: 'team' as const,
              label: 'Team & commissions',
              meta: `${data.staff.length} members`,
              icon: Users,
            },
          ]
        : []),
      {
        id: 'payments',
        label: 'Payments & payouts',
        meta:
          settings.country === 'ZA' && settings.payments.collectionMode === 'omnigrow_split'
            ? 'Split via Paystack (ZA pilot)'
            : settings.payments.bankName || 'Set up bank or MoMo',
        icon: CreditCard,
      },
      {
        id: 'whatsapp',
        label: 'WhatsApp & alerts',
        meta: settings.whatsappNumber || 'Configure chat',
        icon: MessageCircle,
      },
      {
        id: 'modules',
        label: 'Workspace modules',
        meta: `${moduleCounts.enabled}/${moduleCounts.total} active`,
        icon: LayoutGrid,
      },
      {
        id: 'data',
        label: 'Data & backups',
        meta: 'Export & migration',
        icon: Database,
      },
    ],
    [
      profile.currencyCode,
      settings.businessName,
      settings.payments.bankName,
      settings.whatsappNumber,
      isSchool,
      data.feePlans.length,
      data.grades.length,
      data.services.length,
      data.staff.length,
      moduleCounts.enabled,
      moduleCounts.total,
    ]
  );

  const visibleSections = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) => s.label.toLowerCase().includes(q) || s.meta.toLowerCase().includes(q)
    );
  }, [sections, navSearch]);

  const currentSection = sections.find((s) => s.id === section) ?? sections[0];
  const wizards = useMemo(() => {
    return getWizardDefinitions(settings.sector).filter((w) => {
      if (w.key === 'events' && !eventsModuleEnabled) return false;
      if (w.key === 'tickets' && !ticketsModuleEnabled) return false;
      return true;
    });
  }, [settings.sector, eventsModuleEnabled, ticketsModuleEnabled]);

  const activeServices = useMemo(
    () => data.services.filter((s) => !s.archived),
    [data.services]
  );
  const archivedServices = useMemo(
    () => data.services.filter((s) => Boolean(s.archived)),
    [data.services]
  );
  const getBookingCountForService = (s: SalonService) =>
    data.bookings.filter((b) => b.serviceId === s.id || b.serviceName === s.name).length;

  const launchWizard = (key: ConfigWizardKey) => {
    if (onOpenWizard) {
      onOpenWizard(key);
    } else if (onOpenWizards) {
      onOpenWizards();
    }
  };

  const markReviewed = () => {
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, setupReviewedAt: todayIso(0) },
    }));
    onNotify('Setup saved and marked complete on your checklist.');
  };

  const switchCountry = (next: CountryCode) => {
    if (next === settings.country) return;
    if (hasTransactions) {
      onNotify(
        `Country and currency are locked after your first transaction so ${formatMoney(450, settings.country)} never becomes ${next === 'UG' ? 'UGX 450' : 'R450'}.`
      );
      return;
    }
    const nextProfile = COUNTRY_PROFILES[next];
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        country: next,
        currentTerm: nextProfile.terms[0],
        payments: {
          ...prev.settings.payments,
          mobileMoneyProvider: next === 'UG' ? 'MTN MoMo / Airtel Money' : '',
        },
      },
      ...(isSchool
        ? {
            grades: nextProfile.defaultGrades.map((g) => ({
              id: uid('grd'),
              grade: g.grade,
              className: g.className,
            })),
            feePlans: nextProfile.defaultFeePlans.map((fp) => ({
              id: uid('fp'),
              name: fp.name,
              amount: fp.amount,
              description: fp.description,
            })),
          }
        : {}),
    }));
    onNotify(`Switched region to ${nextProfile.label} (${nextProfile.currencyCode}).`);
  };

  const addGradeClass = () => {
    if (!newClass.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      grades: [...prev.grades, { id: uid('grd'), grade: newClass.trim(), className: newClass.trim() }],
    }));
    setNewClass('');
  };

  const addFeePlan = () => {
    const amt = Number(newPlanAmount);
    if (!newPlanName.trim() || !amt) return;
    onUpdateData((prev) => ({
      ...prev,
      feePlans: [
        ...prev.feePlans,
        { id: uid('fp'), name: newPlanName.trim(), amount: amt, cadence: newPlanCadence },
      ],
    }));
    setNewPlanName('');
    setNewPlanAmount('');
  };

  const toggleFeePlanCadence = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      feePlans: prev.feePlans.map((fp) =>
        fp.id === id ? { ...fp, cadence: (fp.cadence ?? 'term') === 'term' ? 'month' : 'term' } : fp
      ),
    }));
  };

  const handleWizardSave = (item: SalonService, isNew: boolean) => {
    onUpdateData((prev) => ({
      ...prev,
      services: isNew
        ? [...prev.services, item]
        : prev.services.map((x) => (x.id === item.id ? item : x)),
    }));
    setWizardModal(null);
    onNotify(
      item.isDraft
        ? `Saved "${item.name}" as draft.`
        : isNew
        ? `Published "${item.name}".`
        : `Updated "${item.name}".`
    );
  };

  const addStaff = () => {
    if (!newStaffName.trim()) return;
    const rate = Math.min(100, Math.max(0, Number(newStaffRate) || settings.commissionRate || 40));
    onUpdateData((prev) => ({
      ...prev,
      staff: [
        ...prev.staff,
        {
          id: uid('stf'),
          name: newStaffName.trim(),
          role: newStaffRole.trim() || 'Team member',
          commissionRate: rate,
        },
      ],
    }));
    setNewStaffName('');
  };

  const updateStaffRate = (staffId: string, rate: number) => {
    const clamped = Math.min(100, Math.max(0, Number(rate) || 0));
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((st) => (st.id === staffId ? { ...st, commissionRate: clamped } : st)),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Shopify-style clean header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            Settings <span aria-hidden="true">/</span> {currentSection.label}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            {pageTitle}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={markReviewed}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save setup
          </button>
        </div>
      </div>

      {/* Shopify 2-column Settings Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Settings Navigation */}
        <aside className="lg:sticky lg:top-6 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search settings..."
              aria-label="Search settings"
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#D0D5DD] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]"
            />
          </div>

          <nav
            aria-label="Settings sections"
            className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0"
          >
            {visibleSections.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer whitespace-nowrap shrink-0 lg:w-full ${
                    active
                      ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                      : 'text-[#334155] hover:bg-white hover:text-[#0F172A] font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Active Panel */}
        <div className="min-w-0 space-y-5">
          {section === 'general' && (
            <>
              <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Business details &amp; region
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Used on invoices, booking pages, portals, and WhatsApp links.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="st-biz" className="block text-xs font-medium text-[#334155]">
                      Business name
                    </label>
                    <input
                      id="st-biz"
                      type="text"
                      value={settings.businessName}
                      onChange={(e) =>
                        onUpdateData((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, businessName: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="st-wa" className="block text-xs font-medium text-[#334155]">
                      WhatsApp number
                    </label>
                    <input
                      id="st-wa"
                      type="text"
                      value={settings.whatsappNumber}
                      onChange={(e) =>
                        onUpdateData((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, whatsappNumber: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E4E7EC] space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        Country &amp; currency
                        {hasTransactions && <Lock className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Sets default currency, payment gateways, and privacy rules.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg shrink-0">
                      {(['ZA', 'UG'] as CountryCode[]).map((code) => {
                        const isActive = settings.country === code;
                        const lockedOut = hasTransactions && !isActive;
                        return (
                          <button
                            key={code}
                            type="button"
                            disabled={lockedOut}
                            onClick={() => switchCountry(code)}
                            title={
                              lockedOut
                                ? 'Locked after your first transaction so prices are never mislabelled.'
                                : undefined
                            }
                            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                              isActive
                                ? 'bg-white text-[#0F172A] shadow-xs cursor-default'
                                : lockedOut
                                ? 'text-[#94A3B8] cursor-not-allowed'
                                : 'text-[#475569] hover:text-[#0F172A] cursor-pointer'
                            }`}
                          >
                            {COUNTRY_PROFILES[code].label} ({COUNTRY_PROFILES[code].currencyCode})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#92400E]">
                    {hasTransactions
                      ? 'Locked after your first transaction so existing amounts like R450 can never turn into UGX 450.'
                      : 'Choose this before taking your first order or booking. Switching later is locked so R450 never becomes UGX 450.'}
                  </p>
                </div>

                {isSchool && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E4E7EC]">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#334155]">Current term</label>
                      <select
                        value={settings.currentTerm}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            settings: { ...prev.settings, currentTerm: e.target.value },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                      >
                        {profile.terms.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#334155]">
                        {profile.schoolIdLabel}
                      </label>
                      <input
                        type="text"
                        value={settings.schoolExternalId ?? ''}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            settings: { ...prev.settings, schoolExternalId: e.target.value },
                          }))
                        }
                        placeholder="Optional"
                        className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#334155]">School category</label>
                      <select
                        value={settings.schoolCategory ?? 'independent'}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            settings: {
                              ...prev.settings,
                              schoolCategory: e.target.value as 'independent' | 'creche' | 'fee_public',
                            },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                      >
                        <option value="independent">Independent school</option>
                        <option value="creche">Crèche / ECD centre</option>
                        <option value="fee_public">Fee-charging public school</option>
                      </select>
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC]">
                <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-lg">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Payment approval for manual payments
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Gateway-verified payments confirm automatically. Staff approval applies only to EFT, cash, or manual mobile money before bookings, cards, or QR tickets are issued.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={(settings.calendarHoldPolicy ?? 'approved_or_paid') === 'approved_or_paid'}
                    aria-label="Require staff approval for EFT, cash, or manual mobile money"
                    onClick={() =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          calendarHoldPolicy:
                            (prev.settings.calendarHoldPolicy ?? 'approved_or_paid') === 'approved_or_paid'
                              ? 'immediate'
                              : 'approved_or_paid',
                        },
                      }))
                    }
                    className="inline-flex items-center gap-2.5 text-xs font-medium text-[#0F172A] cursor-pointer shrink-0"
                  >
                    <span
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        (settings.calendarHoldPolicy ?? 'approved_or_paid') === 'approved_or_paid'
                          ? 'bg-[#0F5C4D]'
                          : 'bg-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          (settings.calendarHoldPolicy ?? 'approved_or_paid') === 'approved_or_paid'
                            ? 'translate-x-6'
                            : 'translate-x-1'
                        }`}
                      />
                    </span>
                    <span>
                      {(settings.calendarHoldPolicy ?? 'approved_or_paid') === 'approved_or_paid'
                        ? 'On (EFT / cash / manual MoMo)'
                        : 'Off'}
                    </span>
                  </button>
                </div>

                <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-lg">
                    <p className="text-sm font-semibold text-[#0F172A]">Member directory</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Off by default. Clients are not listed publicly at{' '}
                      <span className="font-mono text-[#0F172A]">#/members/{settings.slug}</span>{' '}
                      unless you turn this on and each person has opted in.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.memberDirectoryEnabled)}
                    aria-label="Member directory"
                    onClick={() =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          memberDirectoryEnabled: !prev.settings.memberDirectoryEnabled,
                        },
                      }))
                    }
                    className="inline-flex items-center gap-2.5 text-xs font-medium text-[#0F172A] cursor-pointer shrink-0"
                  >
                    <span
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        settings.memberDirectoryEnabled ? 'bg-[#0F5C4D]' : 'bg-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          settings.memberDirectoryEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                    <span>{settings.memberDirectoryEnabled ? 'On' : 'Off'}</span>
                  </button>
                </div>

                {!isSchool && (
                  <>
                    <div className="p-5 space-y-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">Operating hours</p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Time slots that would run past closing time are automatically hidden from customers.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <label className="space-y-1">
                          <span className="block font-medium text-[#334155]">Opens</span>
                          <input
                            type="time"
                            value={settings.openHour ?? '08:30'}
                            onChange={(e) =>
                              onUpdateData((prev) => ({
                                ...prev,
                                settings: { ...prev.settings, openHour: e.target.value || '08:30' },
                              }))
                            }
                            className="h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm bg-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-[#334155]">Closes</span>
                          <input
                            type="time"
                            value={settings.closeHour ?? '17:30'}
                            onChange={(e) =>
                              onUpdateData((prev) => ({
                                ...prev,
                                settings: { ...prev.settings, closeHour: e.target.value || '17:30' },
                              }))
                            }
                            className="h-9 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm bg-white"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          Public holiday closures ({profile.label})
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Public holidays are closed by default. Turn any holiday on if your business chooses to trade that day.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(PUBLIC_HOLIDAYS_BY_COUNTRY[settings.country] ?? {})
                          .filter(([iso]) => iso >= todayIso(0))
                          .slice(0, 6)
                          .map(([iso, holidayName]) => {
                            const overridden = (settings.holidayOverrides ?? []).includes(iso);
                            return (
                              <div
                                key={iso}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-[#0F172A] truncate">{holidayName}</p>
                                  <p className="text-[11px] font-mono tabular-nums text-[#64748B]">{iso}</p>
                                </div>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={overridden}
                                  onClick={() =>
                                    onUpdateData((prev) => {
                                      const cur = prev.settings.holidayOverrides ?? [];
                                      const next = cur.includes(iso)
                                        ? cur.filter((d) => d !== iso)
                                        : [...cur, iso];
                                      return {
                                        ...prev,
                                        settings: { ...prev.settings, holidayOverrides: next },
                                      };
                                    })
                                  }
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer shrink-0 ${
                                    overridden
                                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                                      : 'bg-white border-[#D0D5DD] text-[#475569]'
                                  }`}
                                >
                                  {overridden ? 'Open' : 'Closed'}
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </>
                )}
              </section>
            </>
          )}

          {section === 'catalog' && isSchool && (
            <>
              <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                      Fee schedule ({profile.currencyCode})
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Termly tuition and monthly care plans in one place.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => launchWizard('catalog')}
                    className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Open catalog wizard →
                  </button>
                </div>

                <div className="divide-y divide-[#E4E7EC]">
                  {data.feePlans.map((fp) => {
                    const cadence = fp.cadence ?? 'term';
                    const isOpen = expandedItemId === fp.id;
                    return (
                      <div key={fp.id} className="py-3 space-y-2 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="font-medium text-[#0F172A]">{fp.name}</p>
                            {fp.description && (
                              <p className="text-xs text-[#64748B]">{fp.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setExpandedItemId(isOpen ? null : fp.id)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                isOpen
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]'
                              }`}
                            >
                              {isOpen ? 'Done' : 'Payment options'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFeePlanCadence(fp.id)}
                              className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D] cursor-pointer"
                            >
                              {cadence === 'month' ? 'Per month' : 'Per term'}
                            </button>
                            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                              {formatMoney(fp.amount, settings.country)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateData((prev) => ({
                                  ...prev,
                                  feePlans: prev.feePlans.filter((x) => x.id !== fp.id),
                                }))
                              }
                              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                              aria-label={`Remove ${fp.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {isOpen && (
                          <ItemCommerceEditor
                            itemName={fp.name}
                            country={settings.country}
                            value={fp.commerce}
                            hasMobileMoneyConfigured={Boolean(settings.payments.mobileMoneyNumber)}
                            onOpenPayments={() => setSection('payments')}
                            onChange={(nextCommerce) =>
                              onUpdateData((prev) => ({
                                ...prev,
                                feePlans: prev.feePlans.map((x) =>
                                  x.id === fp.id ? { ...x, commerce: nextCommerce } : x
                                ),
                              }))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    placeholder="e.g. Monthly Aftercare"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                  <select
                    value={newPlanCadence}
                    onChange={(e) => setNewPlanCadence(e.target.value as FeeCadence)}
                    className="w-full sm:w-32 h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    <option value="term">Per term</option>
                    <option value="month">Per month</option>
                  </select>
                  <input
                    type="number"
                    value={newPlanAmount}
                    onChange={(e) => setNewPlanAmount(e.target.value)}
                    placeholder={`Amount (${profile.currencyCode})`}
                    className="w-full sm:w-36 h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                  />
                  <button
                    type="button"
                    onClick={addFeePlan}
                    className="px-4 h-10 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add plan
                  </button>
                </div>
              </section>

              <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Grades &amp; classes ({data.grades.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {data.grades.map((g) => (
                    <div
                      key={g.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E4E7EC] text-xs text-[#0F172A]"
                    >
                      <span>{g.className}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            grades: prev.grades.filter((x) => x.id !== g.id),
                          }))
                        }
                        className="text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                        aria-label={`Remove ${g.className}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 max-w-md">
                  <input
                    type="text"
                    value={newClass}
                    onChange={(e) => setNewClass(e.target.value)}
                    placeholder="e.g. Grade 10 - A"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                  <button
                    type="button"
                    onClick={addGradeClass}
                    className="px-4 h-10 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Add class
                  </button>
                </div>
              </section>
            </>
          )}

          {section === 'catalog' && !isSchool && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    {copy.offeringLabel} &amp; pricing
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Shown on your booking page and One-Page Checkout. Draft and archived items stay hidden from customers.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {ticketsModuleEnabled && (
                    <button
                      type="button"
                      onClick={() => launchWizard('tickets')}
                      className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Tickets wizard →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWizardModal({ mode: 'create' })}
                    className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add item
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
                {activeServices.length === 0 && (
                  <p className="py-8 text-center text-xs text-[#64748B]">
                    No active items yet. Click &ldquo;Add item&rdquo; to publish your first service or product.
                  </p>
                )}
                {activeServices.map((s) => {
                  const kind = resolveFulfillmentKind({ service: s });
                  const meta = FULFILLMENT_META[kind];
                  const isOpen = expandedItemId === s.id;
                  const isConfirming = confirmRemoveId === s.id;
                  const isServiceOnly =
                    kind === 'service' && (s.serviceLocation ?? 'salon') === 'salon';
                  const hasDurationAsProduct = kind === 'product' && s.durationMinutes > 0;
                  const bookingCount = getBookingCountForService(s);
                  const assignedStaffNames =
                    s.staffIds && s.staffIds.length > 0
                      ? s.staffIds
                          .map((id) => data.staff.find((st) => st.id === id)?.name)
                          .filter(Boolean)
                          .join(', ')
                      : '';
                  const c = s.commerce;
                  const activeHints = [
                    c?.allowLayBy ? `Lay-by ${c.layByDepositPercent ?? 25}%` : '',
                    c?.allowDeposit ? `Deposit ${c.depositPercent ? `${c.depositPercent}%` : 'on'}` : '',
                    c?.allowMobileMoney === false ? 'No MoMo' : c?.allowMobileMoney ? 'MoMo' : '',
                    !isServiceOnly && c?.enablePickup ? 'Pickup' : '',
                    !isServiceOnly && c?.enablePinDelivery
                      ? `Pin delivery${c.pinDeliveryFee ? ` ${formatMoney(c.pinDeliveryFee, settings.country)}` : ''}`
                      : '',
                  ].filter(Boolean);
                  return (
                    <div key={s.id} className="py-3 space-y-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-[#0F172A]">{s.name}</p>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                s.isDraft
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : 'bg-[#EAF3F1] text-[#0F5C4D]'
                              }`}
                            >
                              {s.isDraft ? 'Draft' : 'Active'}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                            {kind === 'product'
                              ? `${s.productStock ?? 0} in stock`
                              : `${s.durationMinutes} min`}{' '}
                            · Deposit {formatMoney(s.depositAmount, settings.country)} ·{' '}
                            <span className="font-sans">{meta.outcomeLabel}</span>
                            {kind !== 'product' && (
                              <span className="font-sans">
                                {' '}
                                · {assignedStaffNames || 'Any available'}
                              </span>
                            )}
                            {activeHints.length > 0 && (
                              <span className="font-sans text-[#0F5C4D]">
                                {' '}
                                · {activeHints.join(' · ')}
                              </span>
                            )}
                          </p>
                          {hasDurationAsProduct && (
                            <p className="text-[11px] text-[#92400E] mt-1 flex flex-wrap items-center gap-2">
                              <span>
                                Set as Product, but takes {s.durationMinutes} min. Switch to Service so it gets booking handling.
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateData((prev) => ({
                                    ...prev,
                                    services: prev.services.map((x) =>
                                      x.id === s.id
                                        ? {
                                            ...x,
                                            fulfillmentKind: 'service',
                                            serviceLocation: x.serviceLocation ?? 'salon',
                                          }
                                        : x
                                    ),
                                  }))
                                }
                                className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                              >
                                Switch to Service
                              </button>
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedItemId(isOpen ? null : s.id)}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                              isOpen
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#D0D5DD] bg-white text-[#334155] hover:border-[#0F5C4D]'
                            }`}
                          >
                            {isOpen
                              ? 'Done'
                              : isServiceOnly
                              ? 'Payment options'
                              : 'Pay & delivery'}
                          </button>
                          <select
                            value={kind}
                            onChange={(e) => {
                              const nextKind = e.target.value as OfferingFulfillmentKind;
                              onUpdateData((prev) => ({
                                ...prev,
                                services: prev.services.map((x) =>
                                  x.id === s.id ? { ...x, fulfillmentKind: nextKind } : x
                                ),
                              }));
                            }}
                            aria-label={`Item type for ${s.name}`}
                            className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs text-[#0F172A] cursor-pointer"
                          >
                            {FULFILLMENT_ORDER.map((k) => (
                              <option key={k} value={k}>
                                {FULFILLMENT_META[k].shortLabel}
                              </option>
                            ))}
                          </select>
                          <span className="font-mono tabular-nums font-semibold text-[#0F172A] min-w-[54px] text-right">
                            {s.commerce?.priceMode === 'quote'
                              ? 'Quote'
                              : `${s.commerce?.priceMode === 'from' ? 'From ' : ''}${formatMoney(s.price, settings.country)}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setWizardModal({ mode: 'edit', item: s })}
                            className="p-1.5 text-[#475569] hover:text-[#0F5C4D] cursor-pointer"
                            aria-label={`Edit ${s.name}`}
                            title="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setWizardModal({ mode: 'duplicate', item: s })}
                            className="p-1.5 text-[#475569] hover:text-[#0F5C4D] cursor-pointer"
                            aria-label={`Duplicate ${s.name}`}
                            title="Duplicate"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(isConfirming ? null : s.id)}
                            className="p-1.5 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                            aria-label={`Delete or archive ${s.name}`}
                            title={bookingCount > 0 ? 'Archive item' : 'Delete item'}
                          >
                            {bookingCount > 0 ? (
                              <Archive className="w-4 h-4" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isConfirming && (
                        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-3 text-xs">
                          <p className="text-[#991B1B]">
                            {bookingCount > 0
                              ? `"${s.name}" already has ${bookingCount} booking${bookingCount === 1 ? '' : 's'}. Archive it to keep past records intact.`
                              : `Delete "${s.name}"? You can also archive it instead.`}
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2.5 py-1.5 rounded-md border border-[#D0D5DD] bg-white text-[#334155] font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateData((prev) => ({
                                  ...prev,
                                  services: prev.services.map((x) =>
                                    x.id === s.id ? { ...x, archived: true } : x
                                  ),
                                }));
                                setConfirmRemoveId(null);
                                onNotify(`Archived "${s.name}".`);
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#0F5C4D] text-white font-semibold cursor-pointer"
                            >
                              Archive
                            </button>
                            {bookingCount === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateData((prev) => ({
                                    ...prev,
                                    services: prev.services.filter((x) => x.id !== s.id),
                                  }));
                                  setConfirmRemoveId(null);
                                  onNotify(`Deleted "${s.name}".`);
                                }}
                                className="px-2.5 py-1.5 rounded-md bg-[#B91C1C] text-white font-semibold cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {isOpen && (
                        <ItemCommerceEditor
                          itemName={s.name}
                          country={settings.country}
                          value={s.commerce}
                          defaultDepositAmount={s.depositAmount}
                          hasMobileMoneyConfigured={Boolean(settings.payments.mobileMoneyNumber)}
                          fulfillmentKind={kind}
                          serviceLocation={s.serviceLocation}
                          onOpenPayments={() => setSection('payments')}
                          onChange={(nextCommerce) =>
                            onUpdateData((prev) => ({
                              ...prev,
                              services: prev.services.map((x) =>
                                x.id === s.id ? { ...x, commerce: nextCommerce } : x
                              ),
                            }))
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="space-y-0.5">
                  <p className="text-xs text-[#64748B]">
                    Use <strong className="text-[#0F172A]">Add item</strong> to set clear Price, Deposit ({profile.currencySymbol}), and Duration (minutes) fields, start from a template, or preview how buyers see it.
                  </p>
                  {archivedServices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowArchived((prev) => !prev)}
                      className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                    >
                      {showArchived ? 'Hide archived' : `Show archived (${archivedServices.length})`}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setWizardModal({ mode: 'create' })}
                  className="min-h-[40px] px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add item
                </button>
              </div>

              {showArchived && archivedServices.length > 0 && (
                <div className="border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] bg-[#F7F8FA]">
                  <p className="px-4 py-2 text-[11px] font-semibold text-[#64748B]">
                    Archived items (hidden from customers)
                  </p>
                  {archivedServices.map((s) => (
                    <div
                      key={s.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[#475569]">
                        {s.name} · {formatMoney(s.price, settings.country)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateData((prev) => ({
                            ...prev,
                            services: prev.services.map((x) =>
                              x.id === s.id ? { ...x, archived: false } : x
                            ),
                          }));
                          onNotify(`Restored "${s.name}".`);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {section === 'team' && !isSchool && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Team members &amp; commissions
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Set each team member’s commission percentage for automatic payout calculations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchWizard('schedule')}
                  className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                >
                  Hours &amp; schedule wizard →
                </button>
              </div>

              <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
                {data.staff.map((st) => (
                  <div key={st.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <span className="font-medium text-[#0F172A]">{st.name}</span>
                      <span className="text-xs text-[#64748B] ml-2">· {st.role}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="flex items-center gap-1 text-xs text-[#64748B]">
                        <span>Rate</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={st.commissionRate ?? settings.commissionRate ?? 40}
                          onChange={(e) => updateStaffRate(st.id, Number(e.target.value))}
                          className="w-16 h-8 px-2 rounded border border-[#D0D5DD] font-mono tabular-nums text-xs text-[#0F172A]"
                        />
                        <span>%</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            staff: prev.staff.filter((x) => x.id !== st.id),
                          }))
                        }
                        className="p-1.5 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                        aria-label={`Remove ${st.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Name"
                  className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                />
                <input
                  type="text"
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  placeholder="Role"
                  className="w-full sm:w-36 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newStaffRate}
                  onChange={(e) => setNewStaffRate(e.target.value)}
                  placeholder="%"
                  className="w-full sm:w-20 h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                />
                <button
                  type="button"
                  onClick={addStaff}
                  className="px-4 h-10 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Add member
                </button>
              </div>
            </section>
          )}

          {section === 'payments' && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Payments &amp; payouts
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Choose whether customers pay you directly or through Paystack split deposits (South Africa pilot).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchWizard('payments')}
                  className="min-h-[38px] px-3.5 text-xs font-semibold text-[#0F5C4D] border border-[#0F5C4D] hover:bg-[#EAF3F1] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Launch payment wizard
                </button>
              </div>

              <PaystackPayoutPanel
                data={data}
                tenantId={tenantId}
                onUpdateData={onUpdateData}
                onNotify={onNotify}
              />

              <div className="pt-5 border-t border-[#E4E7EC] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Direct payment details (EFT &amp; Mobile Money)
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Shown when customers pay you directly or pay their remaining balance in person.
                  </p>
                </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#334155]">Bank name (for EFT)</label>
                  <input
                    type="text"
                    value={settings.payments.bankName}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          payments: { ...prev.settings.payments, bankName: e.target.value },
                        },
                      }))
                    }
                    placeholder={
                      settings.country === 'UG' ? 'e.g. Stanbic Bank Uganda' : 'e.g. Standard Bank / FNB'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#334155]">Account number</label>
                  <input
                    type="text"
                    value={settings.payments.accountNumber}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          payments: { ...prev.settings.payments, accountNumber: e.target.value },
                        },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#334155]">
                    Mobile Money provider
                  </label>
                  <input
                    type="text"
                    value={settings.payments.mobileMoneyProvider}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          payments: { ...prev.settings.payments, mobileMoneyProvider: e.target.value },
                        },
                      }))
                    }
                    placeholder={settings.country === 'UG' ? 'MTN MoMo / Airtel Money' : 'M-Pesa / eWallet / PayShap'}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#334155]">
                    Mobile Money merchant / phone number
                  </label>
                  <input
                    type="text"
                    value={settings.payments.mobileMoneyNumber}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          payments: { ...prev.settings.payments, mobileMoneyNumber: e.target.value },
                        },
                      }))
                    }
                    placeholder={settings.country === 'UG' ? '+256 772 555 010' : '+27 82 555 0100'}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-sm"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155]">
                    Mobile Money instructions shown at checkout (optional)
                  </label>
                  <input
                    type="text"
                    value={settings.delivery?.mobileMoneyInstructions ?? ''}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          delivery: { ...prev.settings.delivery, mobileMoneyInstructions: e.target.value },
                        },
                      }))
                    }
                    placeholder="e.g. Send MoMo with your order reference, then share confirmation on WhatsApp."
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
                  />
                </div>
              </div>

              {/* Pickup Points & Pin Delivery Defaults */}
              <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0F5C4D]" />
                      Pickup points &amp; pin delivery defaults
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Shop counter, spaza shop, or bus/taxi parcel desk options reused across One-Page Checkout.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#334155]">
                    <span>Default pin fee ({profile.currencyCode})</span>
                    <input
                      type="number"
                      min={0}
                      value={settings.delivery?.defaultPinDeliveryFee ?? 0}
                      onChange={(e) =>
                        onUpdateData((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            delivery: {
                              ...prev.settings.delivery,
                              defaultPinDeliveryFee: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                        }))
                      }
                      className="w-24 h-8 px-2 rounded-md border border-[#D0D5DD] font-mono tabular-nums text-xs"
                    />
                  </label>
                </div>

                {(settings.delivery?.pickupLocations ?? []).length > 0 && (
                  <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg">
                    {(settings.delivery?.pickupLocations ?? []).map((loc) => (
                      <div key={loc.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A]">{loc.label}</p>
                          {loc.landmark && <p className="text-[#64748B] truncate">{loc.landmark}</p>}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono tabular-nums text-[#0F5C4D]">
                            {loc.fee > 0 ? formatMoney(loc.fee, settings.country) : 'Free'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                settings: {
                                  ...prev.settings,
                                  delivery: {
                                    ...prev.settings.delivery,
                                    pickupLocations: (prev.settings.delivery?.pickupLocations ?? []).filter(
                                      (x) => x.id !== loc.id
                                    ),
                                  },
                                },
                              }))
                            }
                            className="p-1 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                            aria-label={`Remove ${loc.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newPickupLabel}
                    onChange={(e) => setNewPickupLabel(e.target.value)}
                    placeholder="Pickup point (e.g. Main Shop / Taxi Rank)"
                    className="sm:col-span-5 h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                  />
                  <input
                    type="text"
                    value={newPickupLandmark}
                    onChange={(e) => setNewPickupLandmark(e.target.value)}
                    placeholder="Landmark or hours (optional)"
                    className="sm:col-span-4 h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newPickupFee}
                    onChange={(e) => setNewPickupFee(e.target.value)}
                    placeholder="Fee"
                    aria-label="Pickup fee"
                    className="sm:col-span-1 h-9 px-2 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const label = newPickupLabel.trim();
                      if (!label) return;
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          delivery: {
                            ...prev.settings.delivery,
                            pickupLocations: [
                              ...(prev.settings.delivery?.pickupLocations ?? []),
                              {
                                id: uid('pkp'),
                                label,
                                landmark: newPickupLandmark.trim() || undefined,
                                fee: Math.max(0, Number(newPickupFee) || 0),
                              },
                            ],
                          },
                        },
                      }));
                      setNewPickupLabel('');
                      setNewPickupLandmark('');
                      setNewPickupFee('0');
                      onNotify(`Added pickup point "${label}".`);
                    }}
                    className="sm:col-span-2 h-9 px-3 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                  >
                    Add point
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">Ask for deposit on bookings</p>
                  <p className="text-xs text-[#64748B]">Default deposit applies across checkout links.</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.requireDeposit}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, requireDeposit: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[#0F5C4D]"
                  />
                  {settings.requireDeposit ? 'Enabled' : 'Disabled'}
                </label>
              </div>

              <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
                <p className="text-xs font-semibold text-[#475569]">Optional direct payment gateways</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.gatewayLabels.map((gw) => {
                    const enabled = Boolean(settings.payments.gatewayStatus[gw.key]);
                    return (
                      <div
                        key={gw.key}
                        className="p-3.5 rounded-lg border border-[#E4E7EC] flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#0F172A]">{gw.name}</p>
                          <p className="text-xs text-[#64748B] mt-0.5">{gw.note}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateData((prev) => ({
                              ...prev,
                              settings: {
                                ...prev.settings,
                                payments: {
                                  ...prev.settings.payments,
                                  gatewayStatus: {
                                    ...prev.settings.payments.gatewayStatus,
                                    [gw.key]: !enabled,
                                  },
                                },
                              },
                            }));
                            onNotify(
                              `${gw.name} marked as ${!enabled ? 'ready' : 'connect later'}.`
                            );
                          }}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md shrink-0 cursor-pointer ${
                            enabled
                              ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'bg-[#F2F4F7] text-[#475569]'
                          }`}
                        >
                          {enabled ? 'Ready' : 'Off'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>
            </section>
          )}

          {section === 'whatsapp' && (
            <WhatsAppSettingsCard data={data} onUpdateData={onUpdateData} onNotify={onNotify} />
          )}

          {section === 'modules' && (
            <WorkspaceModulesPanel data={data} onUpdateData={onUpdateData} onNotify={onNotify} />
          )}

          {section === 'wizards' && (
            <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#E4E7EC]">
              <div className="p-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Guided setup wizards
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Pick a wizard below to configure active features step by step.
                  </p>
                </div>
              </div>
              {wizards.map((w) => {
                const r = getWizardReadiness(w.key, data);
                return (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => launchWizard(w.key)}
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A]">{w.title}</p>
                      <p className="text-xs text-[#64748B] truncate">{w.summary}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-[#64748B] hidden sm:inline">
                        {r.statusLabel}
                      </span>
                      <span className="text-xs font-semibold text-[#0F5C4D] inline-flex items-center gap-1">
                        Open
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </section>
          )}

          {section === 'data' && (
            <DatabaseMigrationPanel
              fallbackWorkspace={{
                tenantId: tenantId || 'local_workspace',
                data,
              }}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>

      {wizardModal && (
        <AddItemWizardModal
          mode={wizardModal.mode}
          initialItem={wizardModal.item}
          data={data}
          onSave={handleWizardSave}
          onClose={() => setWizardModal(null)}
        />
      )}
    </div>
  );
};
