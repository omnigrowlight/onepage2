import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  BILLING_CYCLE_LABELS,
  formatGlobalMoney,
} from '../../data/enginesConfig';
import { formatMoney } from '../../data/countryConfig';
import { uid } from '../../store/storage';
import type { BillingCycle } from '../../types/engines';
import type { OmniGrowData, SalonService, WorkspaceTab } from '../../types/omnigrow';
import { resolveFulfillmentKind } from '../../utils/bookingFulfillment';
import {
  AddItemWizardModal,
  type AddItemWizardMode,
} from '../AddItemWizardModal';
import { WizardFrame, type WizardStepDef } from './WizardFrame';
import { getBillingEngine, INPUT_CLS, LABEL_CLS, SELECT_CLS } from './wizardUtils';

interface ProductsServicesWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

interface StarterServiceTemplate {
  id: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceZar: number;
  priceUgx: number;
  depositZar: number;
  depositUgx: number;
  description: string;
}

const STARTER_SERVICE_TEMPLATES: StarterServiceTemplate[] = [
  {
    id: 'tpl_silk_press',
    name: 'Silk Press & Trim',
    category: 'Styling',
    durationMinutes: 90,
    priceZar: 450,
    priceUgx: 85000,
    depositZar: 120,
    depositUgx: 25000,
    description: 'Deep cleanse, conditioning steam, smooth press, and healthy ends trim.',
  },
  {
    id: 'tpl_knotless',
    name: 'Knotless Braids',
    category: 'Braiding',
    durationMinutes: 240,
    priceZar: 950,
    priceUgx: 150000,
    depositZar: 250,
    depositUgx: 45000,
    description: 'Lightweight, scalp-friendly knotless braids. Wash & blow included.',
  },
  {
    id: 'tpl_gel_mani',
    name: 'Gel Manicure',
    category: 'Nails',
    durationMinutes: 60,
    priceZar: 280,
    priceUgx: 55000,
    depositZar: 80,
    depositUgx: 15000,
    description: 'Cuticle care, nail shaping, and long-wear gel polish.',
  },
  {
    id: 'tpl_barber_fade',
    name: 'Barber Fade & Lineup',
    category: 'Barbering',
    durationMinutes: 45,
    priceZar: 180,
    priceUgx: 35000,
    depositZar: 50,
    depositUgx: 10000,
    description: 'Precision skin or taper fade with crisp hairline finish.',
  },
  {
    id: 'tpl_deep_cond',
    name: 'Deep Conditioning Treatment',
    category: 'Hair Care',
    durationMinutes: 45,
    priceZar: 240,
    priceUgx: 45000,
    depositZar: 60,
    depositUgx: 15000,
    description: 'Steam hydration mask with scalp massage to restore moisture.',
  },
];

function formatItemPrice(svc: SalonService, country: OmniGrowData['settings']['country']): string {
  if (svc.commerce?.priceMode === 'quote') return 'Quote';
  const prefix = svc.commerce?.priceMode === 'from' ? 'From ' : '';
  return `${prefix}${formatMoney(svc.price, country)}`;
}

export const ProductsServicesWizard: React.FC<ProductsServicesWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const isSchool = data.settings.sector === 'school';
  const isUg = data.settings.country === 'UG';
  const billing = getBillingEngine(data);
  const cfg = billing.config;

  const [step, setStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => new Set());
  const [skippedSteps, setSkippedSteps] = useState<Set<number>>(() => new Set());

  // Shared item editor modal (same as Offerings & pricing)
  const [wizardModal, setWizardModal] = useState<{
    mode: AddItemWizardMode;
    item?: SalonService;
    defaultType?: 'service' | 'product';
  } | null>(null);

  // Confirm delete / archive + Undo banner
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [lastDeleted, setLastDeleted] = useState<SalonService | null>(null);

  // Ready-made template picker state
  const [showTemplates, setShowTemplates] = useState(data.services.filter((s) => !s.archived).length === 0);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [templatePrices, setTemplatePrices] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const tpl of STARTER_SERVICE_TEMPLATES) {
      out[tpl.id] = String(isUg ? tpl.priceUgx : tpl.priceZar);
    }
    return out;
  });

  // Booking link copy indicator
  const [copiedLink, setCopiedLink] = useState(false);

  // School class form
  const [className, setClassName] = useState('');
  const [classCap, setClassCap] = useState('30');

  // School product / levy form
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Uniforms & books');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCycle, setProdCycle] = useState<BillingCycle>('one_time');

  const activeCatalog = useMemo(
    () => data.services.filter((s) => !s.archived),
    [data.services]
  );

  const serviceItems = useMemo(
    () =>
      activeCatalog.filter(
        (s) => resolveFulfillmentKind({ service: s }) !== 'product'
      ),
    [activeCatalog]
  );

  const productItems = useMemo(
    () =>
      activeCatalog.filter(
        (s) => resolveFulfillmentKind({ service: s }) === 'product'
      ),
    [activeCatalog]
  );

  const liveServices = useMemo(
    () => serviceItems.filter((s) => !s.isDraft),
    [serviceItems]
  );
  const liveProducts = useMemo(
    () => productItems.filter((s) => !s.isDraft),
    [productItems]
  );
  const draftCount = useMemo(
    () => activeCatalog.filter((s) => s.isDraft).length,
    [activeCatalog]
  );

  const getBookingCount = (s: SalonService) =>
    data.bookings.filter((b) => b.serviceId === s.id || b.serviceName === s.name).length;

  const getAssignedStaffLabel = (s: SalonService) => {
    if (!s.staffIds || s.staffIds.length === 0) return 'Any available';
    const names = s.staffIds
      .map((id) => data.staff.find((st) => st.id === id)?.name)
      .filter(Boolean) as string[];
    return names.length > 0 ? names.join(', ') : 'Any available';
  };

  const hasPaymentSetup = Boolean(
    data.settings.payments.bankName ||
      data.settings.payments.accountNumber ||
      data.settings.payments.mobileMoneyNumber ||
      Object.values(data.settings.payments.gatewayStatus ?? {}).some(Boolean)
  );
  const hasOnlineGateway = Object.values(
    data.settings.payments.gatewayStatus ?? {}
  ).some(Boolean);
  const bookingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/#/intake/${data.settings.slug}`
      : `#/intake/${data.settings.slug}`;

  const markStepCompleteAndAdvance = () => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(step);
      return next;
    });
    setSkippedSteps((prev) => {
      if (!prev.has(step)) return prev;
      const next = new Set(prev);
      next.delete(step);
      return next;
    });
    setConfirmRemoveId(null);
    setStep((curr) => Math.min(3, curr + 1));
  };

  const handleSkipProducts = () => {
    setSkippedSteps((prev) => {
      const next = new Set(prev);
      next.add(1);
      return next;
    });
    setCompletedSteps((prev) => {
      if (!prev.has(1)) return prev;
      const next = new Set(prev);
      next.delete(1);
      return next;
    });
    setConfirmRemoveId(null);
    setStep(2);
    onNotify('Skipped retail products. You can add them anytime under Offerings & pricing.');
  };

  const handleWizardSave = (item: SalonService, isNew: boolean) => {
    onUpdateData((prev) => ({
      ...prev,
      services: isNew
        ? [...prev.services, item]
        : prev.services.map((x) => (x.id === item.id ? item : x)),
    }));
    setWizardModal(null);
    onNotify(isNew ? `Added "${item.name}".` : `Updated "${item.name}".`);
  };

  const handleDeleteOrArchive = (item: SalonService, archiveOnly: boolean) => {
    if (archiveOnly) {
      onUpdateData((prev) => ({
        ...prev,
        services: prev.services.map((x) =>
          x.id === item.id ? { ...x, archived: true } : x
        ),
      }));
      setConfirmRemoveId(null);
      onNotify(`Archived "${item.name}". Past bookings stay intact.`);
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      services: prev.services.filter((x) => x.id !== item.id),
    }));
    setLastDeleted(item);
    setConfirmRemoveId(null);
    onNotify(`Deleted "${item.name}". Click Undo to restore it.`);
  };

  const handleUndoDelete = () => {
    if (!lastDeleted) return;
    const restored = lastDeleted;
    onUpdateData((prev) => ({
      ...prev,
      services: prev.services.some((x) => x.id === restored.id)
        ? prev.services
        : [...prev.services, restored],
    }));
    setLastDeleted(null);
    onNotify(`Restored "${restored.name}".`);
  };

  const handleAddSelectedTemplates = () => {
    const existingNames = new Set(
      data.services.map((s) => s.name.trim().toLowerCase())
    );
    const toAdd: SalonService[] = [];
    for (const tpl of STARTER_SERVICE_TEMPLATES) {
      if (!selectedTemplateIds.includes(tpl.id)) continue;
      if (existingNames.has(tpl.name.toLowerCase())) continue;
      const rawPrice = Number(templatePrices[tpl.id]);
      const fallbackPrice = isUg ? tpl.priceUgx : tpl.priceZar;
      const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : fallbackPrice;
      const depositAmount = isUg ? tpl.depositUgx : tpl.depositZar;
      toAdd.push({
        id: uid('svc'),
        name: tpl.name,
        category: tpl.category,
        description: tpl.description,
        durationMinutes: tpl.durationMinutes,
        price,
        depositAmount: Math.min(price, depositAmount),
        fulfillmentKind: 'service',
        serviceLocation: 'salon',
        fulfillmentMode: 'appointment',
        paymentTiming: data.settings.requireDeposit ? 'deposit' : 'full',
      });
    }
    if (toAdd.length === 0) {
      onNotify('Select at least one new template that is not already on your menu.');
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      services: [...prev.services, ...toAdd],
    }));
    setSelectedTemplateIds([]);
    setShowTemplates(false);
    onNotify(`Added ${toAdd.length} starter service${toAdd.length === 1 ? '' : 's'}.`);
  };

  const handleCopyBookingLink = () => {
    navigator.clipboard?.writeText(bookingUrl).catch(() => {});
    setCopiedLink(true);
    onNotify('Booking link copied.');
    window.setTimeout(() => setCopiedLink(false), 2600);
  };

  const handleAddClass = () => {
    if (!className.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      grades: [
        ...prev.grades,
        {
          id: uid('grd'),
          grade: className.trim(),
          className: className.trim(),
          capacity: Math.max(1, Number(classCap) || 30),
        },
      ],
    }));
    setClassName('');
    onNotify('Grade / class added.');
  };

  const handleAddSchoolItem = () => {
    const price = Number(prodPrice);
    if (!prodName.trim() || Number.isNaN(price) || price < 0) return;
    onUpdateData((prev) => {
      const current = getBillingEngine(prev);
      return {
        ...prev,
        billingEngine: {
          ...current,
          config: {
            ...current.config,
            catalog: [
              ...current.config.catalog,
              {
                id: uid('cat'),
                name: prodName.trim(),
                sku: `PRD-${String(current.config.catalog.length + 1).padStart(3, '0')}`,
                category: prodCategory.trim() || 'Items',
                unitPrice: price,
                billingCycle: prodCycle,
                taxExempt: true,
                description: '',
              },
            ],
          },
        },
      };
    });
    setProdName('');
    setProdPrice('');
    onNotify('School item added.');
  };

  const steps: WizardStepDef[] = isSchool
    ? [
        {
          id: 'core',
          label: 'Grades & classes',
          title: 'Set up grades & class groups',
          description: 'Define the classes learners can enrol into, with optional seat capacities.',
          complete: completedSteps.has(0),
        },
        {
          id: 'products',
          label: 'Items & levies',
          title: 'Add uniforms, transport & school items',
          description: 'Optional billable goods or recurring levies linked to tuition billing.',
          complete: completedSteps.has(1),
          skipped: skippedSteps.has(1),
        },
        {
          id: 'pricing',
          label: 'Billing rules',
          title: 'Check billing defaults',
          description: 'Verify how new enrolments link to fee schedules and promotions.',
          complete: completedSteps.has(2),
        },
        {
          id: 'publish',
          label: 'Preview & publish',
          title: 'Preview & finish setup',
          description: 'Review what parents see and share or test your enrolment link.',
          complete: completedSteps.has(3),
        },
      ]
    : [
        {
          id: 'services',
          label: 'Services',
          title: 'Set up your service menu & prices',
          description:
            'Uses the same list and item editor as Offerings & pricing. Tick starter templates or add custom services.',
          complete: completedSteps.has(0),
        },
        {
          id: 'products',
          label: 'Products',
          title: 'Add retail products (optional)',
          description:
            'Sell hair care, oils, or add-ons with stock counts and variants—or skip this step for now.',
          complete: completedSteps.has(1),
          skipped: skippedSteps.has(1),
        },
        {
          id: 'rules',
          label: 'Booking & payment rules',
          title: 'Set booking, deposit & payout defaults',
          description:
            'Configure defaults for deposits, operating hours, cancellations, staff commissions, and payment approval.',
          complete: completedSteps.has(2),
        },
        {
          id: 'publish',
          label: 'Preview & publish',
          title: 'Preview what customers see & go live',
          description:
            'Check for anything still missing, then copy your booking link or make a test booking.',
          complete: completedSteps.has(3),
        },
      ];

  const missingChecklist = isSchool
    ? [
        { ok: data.grades.length > 0, label: 'At least one grade or class added', actionTab: null as WorkspaceTab | null, jumpStep: 0 },
        { ok: data.feePlans.length > 0, label: 'Tuition fee plans configured', actionTab: 'setup' as WorkspaceTab, jumpStep: null },
        { ok: hasPaymentSetup, label: 'Bank or payment account added', actionTab: 'setup' as WorkspaceTab, jumpStep: null },
      ]
    : [
        { ok: liveServices.length > 0, label: 'At least one active service published', actionTab: null as WorkspaceTab | null, jumpStep: 0 },
        { ok: data.staff.length > 0, label: 'At least one staff member or stylist added', actionTab: 'chairs' as WorkspaceTab, jumpStep: null },
        { ok: Boolean(data.settings.openHour && data.settings.closeHour), label: 'Opening and closing hours configured', actionTab: null as WorkspaceTab | null, jumpStep: 2 },
        { ok: hasPaymentSetup, label: 'Bank, Mobile Money, or gateway connected', actionTab: 'setup' as WorkspaceTab, jumpStep: null },
      ];

  const renderItemRow = (item: SalonService, isProduct: boolean) => {
    const isConfirming = confirmRemoveId === item.id;
    const bookingCount = getBookingCount(item);
    const kind = resolveFulfillmentKind({ service: item });
    const hasDurationAsProduct = kind === 'product' && item.durationMinutes > 0;

    return (
      <div key={item.id} className="py-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium text-sm text-[#0F172A]">{item.name}</p>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                  item.isDraft
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#EAF3F1] text-[#0F5C4D]'
                }`}
              >
                {item.isDraft ? 'Draft' : 'Active'}
              </span>
              {item.category && (
                <span className="text-[11px] text-[#64748B]">{item.category}</span>
              )}
            </div>

            <p className="text-xs text-[#64748B] font-mono tabular-nums">
              {isProduct ? (
                <>
                  Stock: {item.productStock ?? 0}
                  {item.productUnit ? ` ${item.productUnit}` : ''}
                  {item.productVariants ? (
                    <span className="font-sans"> · Variants: {item.productVariants}</span>
                  ) : null}
                </>
              ) : (
                <>
                  {item.durationMinutes} min · Deposit{' '}
                  {formatMoney(item.depositAmount, data.settings.country)}
                  <span className="font-sans"> · {getAssignedStaffLabel(item)}</span>
                </>
              )}
            </p>

            {hasDurationAsProduct && (
              <p className="text-[11px] text-[#92400E] flex flex-wrap items-center gap-2 pt-0.5">
                <span>
                  Set as Product, but takes {item.durationMinutes} min.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData((prev) => ({
                      ...prev,
                      services: prev.services.map((x) =>
                        x.id === item.id
                          ? { ...x, fulfillmentKind: 'service', serviceLocation: x.serviceLocation ?? 'salon' }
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

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span className="font-mono tabular-nums text-sm font-semibold text-[#0F172A] min-w-[72px] sm:text-right">
              {formatItemPrice(item, data.settings.country)}
            </span>
            <button
              type="button"
              onClick={() => setWizardModal({ mode: 'edit', item })}
              aria-label={`Edit ${item.name}`}
              title="Edit"
              className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs font-medium text-[#334155] hover:border-[#0F5C4D] hover:text-[#0F5C4D] inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setWizardModal({ mode: 'duplicate', item })}
              aria-label={`Duplicate ${item.name}`}
              title="Duplicate"
              className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs font-medium text-[#334155] hover:border-[#0F5C4D] hover:text-[#0F5C4D] inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemoveId(isConfirming ? null : item.id)}
              aria-label={bookingCount > 0 ? `Archive ${item.name}` : `Delete ${item.name}`}
              title={bookingCount > 0 ? 'Archive' : 'Delete'}
              className="h-8 w-8 rounded-lg border border-transparent hover:border-[#FECACA] hover:bg-[#FEF2F2] text-[#64748B] hover:text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
            >
              {bookingCount > 0 ? <Archive className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isConfirming && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-[#991B1B]">
              {bookingCount > 0
                ? `"${item.name}" has ${bookingCount} existing booking${bookingCount === 1 ? '' : 's'}. Archive it to keep history intact.`
                : `Delete "${item.name}"? You can also archive it instead.`}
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
                onClick={() => handleDeleteOrArchive(item, true)}
                className="px-2.5 py-1.5 rounded-md bg-[#0F5C4D] text-white font-semibold cursor-pointer"
              >
                Archive
              </button>
              {bookingCount === 0 && (
                <button
                  type="button"
                  onClick={() => handleDeleteOrArchive(item, false)}
                  className="px-2.5 py-1.5 rounded-md bg-[#B91C1C] text-white font-semibold cursor-pointer"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <WizardFrame
        groupLabel="Catalog & pricing"
        title={isSchool ? 'Classes, fees & items catalog' : 'Services, products & pricing'}
        steps={steps}
        activeStep={step}
        onSelectStep={setStep}
        onNext={markStepCompleteAndAdvance}
        primaryNextLabel="Save and continue"
        secondaryAction={
          step === 1
            ? { label: isSchool ? 'Skip items' : 'Skip products', onClick: handleSkipProducts }
            : undefined
        }
        onBackToHub={onBackToHub}
        onFinish={() => {
          setCompletedSteps((prev) => new Set(prev).add(3));
          onNotify('Setup wizard completed.');
          onNavigate('intake');
        }}
        finishLabel={isSchool ? 'Make a test enrolment' : 'Make a test booking'}
        hideFooterPrimary={!isSchool && step === 3}
        showTopActions
      >
        {lastDeleted && (
          <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#166534]">
            <span>
              Removed <strong>{lastDeleted.name}</strong>.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndoDelete}
                className="px-2.5 py-1 rounded-md bg-white border border-[#86EFAC] text-[#166534] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#DCFCE7]"
              >
                <RotateCcw className="w-3 h-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setLastDeleted(null)}
                className="text-[#475569] hover:text-[#0F172A] cursor-pointer px-1"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* STEP 0: SERVICES (non-school) */}
        {step === 0 && !isSchool && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#64748B]">
                {serviceItems.length} service{serviceItems.length === 1 ? '' : 's'} ·{' '}
                {liveServices.length} active ·{' '}
                {serviceItems.length - liveServices.length} draft
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="min-h-[38px] px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {showTemplates ? 'Hide starter templates' : 'Pick from templates'}
                </button>
                <button
                  type="button"
                  onClick={() => setWizardModal({ mode: 'create', defaultType: 'service' })}
                  className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add service
                </button>
              </div>
            </div>

            {showTemplates && (
              <div className="border border-[#E4E7EC] rounded-xl bg-[#F7F8FA] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Quick-start service templates
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Tick the services you offer and adjust prices before adding them.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSelectedTemplates}
                    disabled={selectedTemplateIds.length === 0}
                    className="min-h-[34px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-40 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Add selected ({selectedTemplateIds.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {STARTER_SERVICE_TEMPLATES.map((tpl) => {
                    const alreadyExists = data.services.some(
                      (s) => !s.archived && s.name.trim().toLowerCase() === tpl.name.toLowerCase()
                    );
                    const checked = selectedTemplateIds.includes(tpl.id);
                    return (
                      <div
                        key={tpl.id}
                        className={`p-3 rounded-lg border bg-white flex items-center justify-between gap-3 ${
                          checked ? 'border-[#0F5C4D]' : 'border-[#E4E7EC]'
                        } ${alreadyExists ? 'opacity-60' : ''}`}
                      >
                        <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={alreadyExists}
                            checked={checked}
                            onChange={(e) =>
                              setSelectedTemplateIds((prev) =>
                                e.target.checked
                                  ? [...prev, tpl.id]
                                  : prev.filter((id) => id !== tpl.id)
                              )
                            }
                            className="mt-0.5 w-4 h-4 accent-[#0F5C4D]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">
                              {tpl.name}
                            </p>
                            <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                              {tpl.durationMinutes} min · {tpl.category}
                              {alreadyExists ? ' · Already added' : ''}
                            </p>
                          </div>
                        </label>
                        {!alreadyExists && (
                          <div className="w-24 shrink-0">
                            <label htmlFor={`tpl-price-${tpl.id}`} className="sr-only">
                              Price for {tpl.name}
                            </label>
                            <input
                              id={`tpl-price-${tpl.id}`}
                              type="number"
                              min={0}
                              value={templatePrices[tpl.id] ?? ''}
                              onChange={(e) =>
                                setTemplatePrices((prev) => ({
                                  ...prev,
                                  [tpl.id]: e.target.value,
                                }))
                              }
                              className="w-full h-8 px-2 text-xs font-mono tabular-nums border border-[#D0D5DD] rounded-md"
                              placeholder="Price"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {serviceItems.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-[#0F172A]">No services yet</p>
                  <p className="text-xs text-[#64748B]">
                    Tick starter templates above or click &ldquo;Add service&rdquo; to create your first offering.
                  </p>
                </div>
              ) : (
                serviceItems.map((svc) => renderItemRow(svc, false))
              )}
            </div>
          </div>
        )}

        {/* STEP 0: SCHOOL GRADES */}
        {step === 0 && isSchool && (
          <div className="space-y-4">
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {data.grades.map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-medium text-[#0F172A]">{g.className}</span>
                    <span className="text-xs text-[#64748B] ml-2 font-mono tabular-nums">
                      · Capacity {g.capacity ?? 30}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${g.className}`}
                    onClick={() =>
                      onUpdateData((prev) => ({
                        ...prev,
                        grades: prev.grades.filter((x) => x.id !== g.id),
                      }))
                    }
                    className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                placeholder="Grade or class (e.g. Grade 4B)"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="number"
                min={1}
                placeholder="Capacity"
                value={classCap}
                onChange={(e) => setClassCap(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
              <button
                type="button"
                onClick={handleAddClass}
                className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add class
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: PRODUCTS (non-school — unified data.services) */}
        {step === 1 && !isSchool && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#64748B]">
                {productItems.length} product{productItems.length === 1 ? '' : 's'} · Optional step
              </p>
              <button
                type="button"
                onClick={() => setWizardModal({ mode: 'create', defaultType: 'product' })}
                className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add product
              </button>
            </div>

            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {productItems.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-[#0F172A]">No retail products added yet</p>
                  <p className="text-xs text-[#64748B]">
                    Add products with stock &amp; variants now, or click &ldquo;Skip products&rdquo; to continue to booking &amp; payment rules.
                  </p>
                </div>
              ) : (
                productItems.map((prod) => renderItemRow(prod, true))
              )}
            </div>
          </div>
        )}

        {/* STEP 1: SCHOOL ITEMS */}
        {step === 1 && isSchool && (
          <div className="space-y-4">
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {cfg.catalog.length === 0 ? (
                <p className="py-4 text-xs text-[#64748B]">
                  No items or levies yet. Add items below or click &ldquo;Skip items&rdquo;.
                </p>
              ) : (
                cfg.catalog.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{item.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {item.sku} · {item.category} · {BILLING_CYCLE_LABELS[item.billingCycle]}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {formatGlobalMoney(item.unitPrice, cfg.defaultCurrency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() =>
                          onUpdateData((prev) => {
                            const current = getBillingEngine(prev);
                            return {
                              ...prev,
                              billingEngine: {
                                ...current,
                                config: {
                                  ...current.config,
                                  catalog: current.config.catalog.filter((c) => c.id !== item.id),
                                },
                              },
                            };
                          })
                        }
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                type="text"
                placeholder="Item (e.g. School uniform)"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                placeholder="Category"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                type="number"
                placeholder="Price"
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
              <button
                type="button"
                onClick={handleAddSchoolItem}
                className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="max-w-[220px]">
              <label htmlFor="wiz-prod-cycle" className={LABEL_CLS}>
                Billing cycle
              </label>
              <select
                id="wiz-prod-cycle"
                value={prodCycle}
                onChange={(e) => setProdCycle(e.target.value as BillingCycle)}
                className={SELECT_CLS}
              >
                {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map((cy) => (
                  <option key={cy} value={cy}>
                    {BILLING_CYCLE_LABELS[cy]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* STEP 2: BOOKING & PAYMENT RULES (non-school) */}
        {step === 2 && !isSchool && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={data.settings.requireDeposit}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, requireDeposit: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[#0F5C4D]"
                  />
                  Require a deposit to confirm new bookings
                </label>
              </div>
              <div>
                <label htmlFor="wiz-def-dep" className={LABEL_CLS}>
                  Default deposit (%)
                </label>
                <input
                  id="wiz-def-dep"
                  type="number"
                  min={0}
                  max={100}
                  value={data.settings.defaultDepositPercent}
                  onChange={(e) =>
                    onUpdateData((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        defaultDepositPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="wiz-def-comm" className={LABEL_CLS}>
                  Default commission rate for new staff (%)
                </label>
                <input
                  id="wiz-def-comm"
                  type="number"
                  min={0}
                  max={100}
                  value={data.settings.commissionRate}
                  onChange={(e) =>
                    onUpdateData((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        commissionRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="wiz-open-hr" className={LABEL_CLS}>
                  Opening time
                </label>
                <input
                  id="wiz-open-hr"
                  type="time"
                  value={data.settings.openHour || '08:30'}
                  onChange={(e) =>
                    onUpdateData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, openHour: e.target.value },
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="wiz-close-hr" className={LABEL_CLS}>
                  Closing time
                </label>
                <input
                  id="wiz-close-hr"
                  type="time"
                  value={data.settings.closeHour || '17:30'}
                  onChange={(e) =>
                    onUpdateData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, closeHour: e.target.value },
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] space-y-1.5">
                <p className="font-semibold text-[#0F172A]">Payment confirmation &amp; payouts</p>
                <p className="text-[#475569] leading-relaxed">
                  {hasOnlineGateway
                    ? 'Online gateway payments confirm bookings automatically and hold unpaid slots for 15 minutes. Manual EFT, cash, and Mobile Money still need staff approval.'
                    : 'No online gateway connected yet. Bookings wait for staff verification after EFT, cash, or Mobile Money deposit.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('setup')}
                  className="pt-1 text-[#0F5C4D] font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  Open Payments &amp; policies
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              <div className="p-4 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] space-y-1.5">
                <p className="font-semibold text-[#0F172A]">Staff &amp; cancellations</p>
                <p className="text-[#475569] leading-relaxed">
                  {data.staff.length} staff member{data.staff.length === 1 ? '' : 's'} configured.
                  Per-item cancellation, refund, and exchange terms can be edited inside each item.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('chairs')}
                  className="pt-1 text-[#0F5C4D] font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  Manage Team &amp; commissions
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: SCHOOL BILLING RULES */}
        {step === 2 && isSchool && (
          <div className="space-y-3 text-sm text-[#475569]">
            <p>
              Active term:{' '}
              <span className="font-semibold text-[#0F172A]">{data.settings.currentTerm}</span> ·{' '}
              {data.feePlans.length} tuition fee plans configured.
            </p>
            <p>
              New items added in step 2 automatically inherit tax-exempt status for education unless
              changed in <span className="font-semibold text-[#0F172A]">Billing &amp; tax</span>.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('rewards')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Configure sibling promos &amp; fee vouchers
            </button>
          </div>
        )}

        {/* STEP 3: PREVIEW & PUBLISH */}
        {step === 3 && (
          <div className="space-y-6">
            {/* Missing-item checklist */}
            <div className="border border-[#E4E7EC] rounded-xl p-5 space-y-3 bg-[#F7F8FA]">
              <p className="text-sm font-semibold text-[#0F172A]">Launch readiness checklist</p>
              <ul className="space-y-2 text-xs">
                {missingChecklist.map((check) => (
                  <li key={check.label} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[#334155]">
                      {check.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0" />
                      )}
                      {check.label}
                    </span>
                    {!check.ok && (
                      <button
                        type="button"
                        onClick={() => {
                          if (check.jumpStep !== null) {
                            setStep(check.jumpStep);
                          } else if (check.actionTab) {
                            onNavigate(check.actionTab);
                          }
                        }}
                        className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                      >
                        Fix now →
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Customer-facing preview */}
            {!isSchool && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    What customers see on your booking page
                  </p>
                  {draftCount > 0 && (
                    <span className="text-xs text-[#92400E]">
                      {draftCount} draft item{draftCount === 1 ? '' : 's'} hidden from customers
                    </span>
                  )}
                </div>

                <div className="border border-[#E4E7EC] rounded-xl overflow-hidden bg-white divide-y divide-[#E4E7EC]">
                  {liveServices.length === 0 && liveProducts.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[#64748B]">
                      No active items published yet. Go back to publish a service or product.
                    </p>
                  ) : (
                    <>
                      {liveServices.map((svc) => (
                        <div key={svc.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#0F172A]">{svc.name}</p>
                            <p className="text-xs text-[#64748B] font-mono tabular-nums">
                              {svc.durationMinutes} min · Deposit{' '}
                              {formatMoney(svc.depositAmount, data.settings.country)}
                              <span className="font-sans"> · {getAssignedStaffLabel(svc)}</span>
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#0F172A] shrink-0">
                            {formatItemPrice(svc, data.settings.country)}
                          </span>
                        </div>
                      ))}
                      {liveProducts.map((prod) => (
                        <div key={prod.id} className="px-5 py-3.5 flex items-center justify-between gap-3 bg-[#F7F8FA]/50">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#0F172A]">{prod.name}</p>
                            <p className="text-xs text-[#64748B] font-mono tabular-nums">
                              Product · {prod.productStock ?? 0} in stock
                              {prod.productVariants ? (
                                <span className="font-sans"> · {prod.productVariants}</span>
                              ) : null}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#0F172A] shrink-0">
                            {formatItemPrice(prod, data.settings.country)}
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Final CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleCopyBookingLink}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] border border-[#0F5C4D]/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                {copiedLink ? 'Booking link copied' : 'Copy booking link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedSteps((prev) => new Set(prev).add(3));
                  onNavigate('intake');
                }}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isSchool ? 'Make a test enrolment' : 'Make a test booking'}
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="min-h-[42px] px-4 py-2 text-xs font-medium text-[#475569] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Open Offerings &amp; pricing
              </button>
            </div>
          </div>
        )}
      </WizardFrame>

      {wizardModal && (
        <AddItemWizardModal
          mode={wizardModal.mode}
          initialItem={wizardModal.item}
          defaultType={wizardModal.defaultType}
          data={data}
          onSave={handleWizardSave}
          onClose={() => setWizardModal(null)}
        />
      )}
    </>
  );
};
