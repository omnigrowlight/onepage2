import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CreditCard,
  Layers,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createTemplateDraftFromCategory,
  LOCKED_TEMPLATE_MODULES,
  TEMPLATE_MODULE_CATALOG,
} from '../data/sectorTemplateDefaults';
import type { Sector, StaffRoleKey, WorkspaceTab } from '../types/omnigrow';
import {
  SECTOR_TEMPLATE_CATEGORIES,
  type SectorTemplate,
  type SectorTemplateCategory,
  type SectorTemplateInput,
} from '../types/sectorTemplates';

interface SectorTemplateWizardModalProps {
  existingTemplate?: SectorTemplate | null;
  onClose: () => void;
  onSave: (payload: SectorTemplateInput, existingId?: string) => Promise<void>;
}

const STEPS = [
  { id: 1, label: 'Sector & identity', icon: Sparkles },
  { id: 2, label: 'Wizard & billing', icon: CreditCard },
  { id: 3, label: 'Bookings & assets', icon: CalendarDays },
  { id: 4, label: 'Modules', icon: Layers },
  { id: 5, label: 'User roles', icon: Users },
] as const;

const MODULE_GROUPS = [
  'Core',
  'Front office',
  'Finance',
  'Documents & access',
  'Growth',
] as const;

const ESSENTIALS_SET = new Set<WorkspaceTab>([
  'checklist', 'wizard', 'crm', 'intake', 'reservations', 'share', 'import', 'billing_engine', 'setup', 'config_wizards', 'plans',
]);
const OPS_SET = new Set<WorkspaceTab>([
  ...Array.from(ESSENTIALS_SET),
  'schedule', 'payables', 'rewards', 'docs', 'contracts', 'dam', 'portals',
]);

function toDraft(tpl: SectorTemplate): SectorTemplateInput {
  return {
    slug: tpl.slug,
    name: tpl.name,
    category: tpl.category,
    tagline: tpl.tagline,
    description: tpl.description,
    baseSector: tpl.baseSector,
    enabled: tpl.enabled,
    terminology: { ...tpl.terminology },
    reservationConfig: {
      ...tpl.reservationConfig,
      resources: tpl.reservationConfig.resources.map((r) => ({ ...r })),
      offerings: tpl.reservationConfig.offerings.map((o) => ({ ...o })),
    },
    billingConfig: {
      ...tpl.billingConfig,
      catalog: tpl.billingConfig.catalog.map((c) => ({ ...c })),
    },
    enabledModules: { ...tpl.enabledModules },
    roles: tpl.roles.map((r) => ({ ...r, allowedTabs: [...r.allowedTabs] })),
    wizardSteps: tpl.wizardSteps.map((s) => ({ ...s })),
  };
}

export function SectorTemplateWizardModal({
  existingTemplate,
  onClose,
  onSave,
}: SectorTemplateWizardModalProps) {
  const isEditing = Boolean(existingTemplate);
  const [step, setStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRoleKey, setActiveRoleKey] = useState<StaffRoleKey>('manager');

  const [draft, setDraft] = useState<SectorTemplateInput>(() =>
    existingTemplate ? toDraft(existingTemplate) : createTemplateDraftFromCategory('travel')
  );

  const selectArchetype = (cat: SectorTemplateCategory) => {
    const fresh = createTemplateDraftFromCategory(cat);
    setDraft(fresh);
    setError(null);
  };

  const applyModulePreset = (preset: 'essentials' | 'operations' | 'full') => {
    const next: Partial<Record<WorkspaceTab, boolean>> = {};
    for (const m of TEMPLATE_MODULE_CATALOG) {
      if (m.locked) {
        next[m.id] = true;
      } else if (preset === 'full') {
        next[m.id] = true;
      } else if (preset === 'operations') {
        next[m.id] = OPS_SET.has(m.id);
      } else {
        next[m.id] = ESSENTIALS_SET.has(m.id);
      }
    }
    setDraft((prev) => ({ ...prev, enabledModules: next }));
  };

  const toggleModule = (modId: WorkspaceTab, locked?: boolean) => {
    if (locked) return;
    setDraft((prev) => ({
      ...prev,
      enabledModules: {
        ...prev.enabledModules,
        [modId]: prev.enabledModules[modId] === false,
      },
    }));
  };

  const enabledModuleCount = TEMPLATE_MODULE_CATALOG.filter(
    (m) => m.locked || draft.enabledModules[m.id] !== false
  ).length;
  const enabledRoleCount = draft.roles.filter((r) => r.key === 'owner' || r.enabled).length;

  const handleSubmit = async () => {
    if (!draft.name.trim()) {
      setError('Template name is required.');
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          ...draft,
          name: draft.name.trim(),
          slug:
            draft.slug.trim() ||
            draft.name
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, ''),
        },
        existingTemplate?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSaving(false);
    }
  };

  const selectedRole = draft.roles.find((r) => r.key === activeRoleKey) ?? draft.roles[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit sector template' : 'Create sector template'}
    >
      <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#0F5C4D]">
              Super Admin · Sector Template Wizard
            </p>
            <h2 className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
              {isEditing ? `Edit template: ${existingTemplate?.name}` : 'Create new sector template'}
            </h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <label className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer">
              <button
                type="button"
                role="switch"
                aria-checked={draft.enabled}
                onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                  draft.enabled ? 'bg-[#0F5C4D]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    draft.enabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
              {draft.enabled ? 'Enabled' : 'Disabled'}
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close wizard"
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 bg-[#F7F8FA] border-b border-[#E4E7EC] overflow-x-auto">
          <div className="flex items-center gap-2 min-w-[600px]">
            {STEPS.map((s, idx) => {
              const Icon = s.icon;
              const active = step === s.id;
              const done = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                      : done
                        ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F5C4D]'
                        : 'bg-white border-[#E4E7EC] text-[#475569] hover:border-[#0F5C4D]'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                  <span>
                    {idx + 1}. {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs">
              {error}
            </div>
          )}

          {/* STEP 1: SECTOR & IDENTITY */}
          {step === 1 && (
            <div className="space-y-6">
              {!isEditing && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Start from a sector archetype
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {SECTOR_TEMPLATE_CATEGORIES.slice(0, 10).map((cat) => {
                      const active = draft.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => selectArchetype(cat.id)}
                          className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0F5C4D] bg-[#EAF3F1]/70'
                              : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#0F172A]">{cat.shortLabel}</p>
                          <p className="text-[10px] text-[#64748B] line-clamp-2 mt-0.5 leading-snug">
                            {cat.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-[#334155]">Template name</span>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Safari & Travel Operator"
                    className="w-full h-10 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#334155]">Base engine</span>
                  <select
                    value={draft.baseSector}
                    onChange={(e) =>
                      setDraft({ ...draft, baseSector: e.target.value as Sector })
                    }
                    className="w-full h-10 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg"
                  >
                    <option value="salon">Booking / Service Engine</option>
                    <option value="school">Roster / Program Engine</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-[#334155]">Short tagline</span>
                  <input
                    type="text"
                    value={draft.tagline}
                    onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                    placeholder="e.g. Tours, lodges, deposits & guide rosters"
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#334155]">Template slug</span>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    placeholder="travel-tours"
                    className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-3">
                  <span className="text-xs font-medium text-[#334155]">Description</span>
                  <textarea
                    rows={2}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="w-full p-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-[#E4E7EC] space-y-3">
                <p className="text-xs font-semibold text-[#0F172A]">Sector terminology</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ['entityLabel', 'Record label (e.g. Trip, Stay, Event)'],
                      ['customerLabel', 'Customer label (e.g. Traveller, Guest, Donor)'],
                      ['offeringLabel', 'Offering label (e.g. Ticket Tier, Room Rate)'],
                      ['resourceLabel', 'Resource label (e.g. Vehicle, Suite, Stage)'],
                      ['invoiceLabel', 'Invoice label (e.g. Folio, Pledge Receipt)'],
                      ['bookingLabel', 'Booking label (e.g. Departure, Stay, Pass)'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1">
                      <span className="text-[11px] text-[#64748B]">{label}</span>
                      <input
                        type="text"
                        value={draft.terminology[field]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            terminology: { ...draft.terminology, [field]: e.target.value },
                          })
                        }
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SETUP WIZARD & BILLING */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Guided setup wizard steps
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      These steps load into the new workspace launch checklist so tenants configure in the right order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        wizardSteps: [
                          ...prev.wizardSteps,
                          {
                            id: `ws_${Date.now().toString(36)}`,
                            title: 'New setup step',
                            description: '',
                            targetTab: 'setup',
                            enabled: true,
                            order: prev.wizardSteps.length + 1,
                          },
                        ],
                      }))
                    }
                    className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add step
                  </button>
                </div>

                <div className="space-y-2">
                  {draft.wizardSteps.map((ws, idx) => (
                    <div
                      key={ws.id}
                      className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] grid sm:grid-cols-12 gap-2.5 items-center"
                    >
                      <div className="sm:col-span-1 flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={ws.enabled}
                          onChange={(e) => {
                            const next = [...draft.wizardSteps];
                            next[idx] = { ...ws, enabled: e.target.checked };
                            setDraft({ ...draft, wizardSteps: next });
                          }}
                          className="accent-[#0F5C4D]"
                        />
                        <span className="font-mono-num text-[11px] text-[#64748B]">{idx + 1}</span>
                      </div>
                      <input
                        type="text"
                        value={ws.title}
                        onChange={(e) => {
                          const next = [...draft.wizardSteps];
                          next[idx] = { ...ws, title: e.target.value };
                          setDraft({ ...draft, wizardSteps: next });
                        }}
                        placeholder="Step title"
                        className="sm:col-span-4 h-8 px-2.5 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                      />
                      <input
                        type="text"
                        value={ws.description}
                        onChange={(e) => {
                          const next = [...draft.wizardSteps];
                          next[idx] = { ...ws, description: e.target.value };
                          setDraft({ ...draft, wizardSteps: next });
                        }}
                        placeholder="Short instruction"
                        className="sm:col-span-4 h-8 px-2.5 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                      />
                      <div className="sm:col-span-3 flex items-center gap-1.5">
                        <select
                          value={ws.targetTab}
                          onChange={(e) => {
                            const next = [...draft.wizardSteps];
                            next[idx] = { ...ws, targetTab: e.target.value as WorkspaceTab };
                            setDraft({ ...draft, wizardSteps: next });
                          }}
                          className="flex-1 min-w-0 h-8 px-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                        >
                          {TEMPLATE_MODULE_CATALOG.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              wizardSteps: prev.wizardSteps.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                          aria-label="Remove step"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E4E7EC] space-y-4">
                <p className="text-xs font-semibold text-[#0F172A]">Billing &amp; tax defaults</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#64748B]">Invoice prefix</span>
                    <input
                      type="text"
                      value={draft.billingConfig.invoicePrefix}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          billingConfig: {
                            ...draft.billingConfig,
                            invoicePrefix: e.target.value.toUpperCase().slice(0, 10),
                          },
                        })
                      }
                      className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#64748B]">Tax label</span>
                    <input
                      type="text"
                      value={draft.billingConfig.taxLabel}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          billingConfig: { ...draft.billingConfig, taxLabel: e.target.value },
                        })
                      }
                      className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#64748B]">Payment terms (days)</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={draft.billingConfig.paymentTermsDays}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          billingConfig: {
                            ...draft.billingConfig,
                            paymentTermsDays: Number(e.target.value) || 0,
                          },
                        })
                      }
                      className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#334155] pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.billingConfig.lateFeeEnabled}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          billingConfig: {
                            ...draft.billingConfig,
                            lateFeeEnabled: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#0F5C4D]"
                    />
                    Enable late fees
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#334155]">
                      Starter products, tickets or pledges ({draft.billingConfig.catalog.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          billingConfig: {
                            ...prev.billingConfig,
                            catalog: [
                              ...prev.billingConfig.catalog,
                              {
                                sku: `SKU-${prev.billingConfig.catalog.length + 1}`,
                                name: 'New item',
                                category: 'General',
                                unitPriceZar: 0,
                                unitPriceUgx: 0,
                                billingCycle: 'one_time',
                              },
                            ],
                          },
                        }))
                      }
                      className="px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add catalog item
                    </button>
                  </div>
                  <div className="space-y-2">
                    {draft.billingConfig.catalog.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] grid sm:grid-cols-12 gap-2 items-center"
                      >
                        <input
                          type="text"
                          value={item.sku}
                          onChange={(e) => {
                            const next = [...draft.billingConfig.catalog];
                            next[idx] = { ...item, sku: e.target.value };
                            setDraft({ ...draft, billingConfig: { ...draft.billingConfig, catalog: next } });
                          }}
                          placeholder="SKU"
                          className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                        />
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => {
                            const next = [...draft.billingConfig.catalog];
                            next[idx] = { ...item, name: e.target.value };
                            setDraft({ ...draft, billingConfig: { ...draft.billingConfig, catalog: next } });
                          }}
                          placeholder="Name"
                          className="sm:col-span-3 h-8 px-2 text-xs bg-white border border-[#E4E7EC] rounded-md"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.unitPriceZar}
                          onChange={(e) => {
                            const next = [...draft.billingConfig.catalog];
                            next[idx] = { ...item, unitPriceZar: Number(e.target.value) || 0 };
                            setDraft({ ...draft, billingConfig: { ...draft.billingConfig, catalog: next } });
                          }}
                          placeholder="ZAR"
                          className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.unitPriceUgx}
                          onChange={(e) => {
                            const next = [...draft.billingConfig.catalog];
                            next[idx] = { ...item, unitPriceUgx: Number(e.target.value) || 0 };
                            setDraft({ ...draft, billingConfig: { ...draft.billingConfig, catalog: next } });
                          }}
                          placeholder="UGX"
                          className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                        />
                        <div className="sm:col-span-3 flex items-center gap-1">
                          <select
                            value={item.billingCycle}
                            onChange={(e) => {
                              const next = [...draft.billingConfig.catalog];
                              next[idx] = {
                                ...item,
                                billingCycle: e.target.value as 'one_time' | 'monthly' | 'termly' | 'annual',
                              };
                              setDraft({ ...draft, billingConfig: { ...draft.billingConfig, catalog: next } });
                            }}
                            className="flex-1 min-w-0 h-8 px-1.5 text-xs bg-white border border-[#E4E7EC] rounded-md"
                          >
                            <option value="one_time">Once-off</option>
                            <option value="monthly">Monthly</option>
                            <option value="termly">Termly</option>
                            <option value="annual">Annual</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                billingConfig: {
                                  ...prev.billingConfig,
                                  catalog: prev.billingConfig.catalog.filter((_, i) => i !== idx),
                                },
                              }))
                            }
                            className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: BOOKINGS & RESOURCES */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Default duration (min)</span>
                  <input
                    type="number"
                    min={15}
                    max={10080}
                    value={draft.reservationConfig.defaultDurationMinutes}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        reservationConfig: {
                          ...draft.reservationConfig,
                          defaultDurationMinutes: Number(e.target.value) || 60,
                        },
                      })
                    }
                    className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Default deposit %</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draft.reservationConfig.defaultDepositPercent}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        reservationConfig: {
                          ...draft.reservationConfig,
                          defaultDepositPercent: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Resource label</span>
                  <input
                    type="text"
                    value={draft.reservationConfig.resourceLabel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        reservationConfig: {
                          ...draft.reservationConfig,
                          resourceLabel: e.target.value,
                        },
                      })
                    }
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-[#334155] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.reservationConfig.allowOverbooking}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        reservationConfig: {
                          ...draft.reservationConfig,
                          allowOverbooking: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0F5C4D]"
                  />
                  Allow overbooking
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Starter resources (rooms, vehicles, stages, guides)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        reservationConfig: {
                          ...prev.reservationConfig,
                          resources: [
                            ...prev.reservationConfig.resources,
                            { name: 'New resource', kind: 'Room', capacity: 2, location: 'Main' },
                          ],
                        },
                      }))
                    }
                    className="px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add resource
                  </button>
                </div>
                {draft.reservationConfig.resources.map((r, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] grid sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.resources];
                        next[idx] = { ...r, name: e.target.value };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, resources: next } });
                      }}
                      placeholder="Resource name"
                      className="sm:col-span-5 h-8 px-2 text-xs bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="text"
                      value={r.kind}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.resources];
                        next[idx] = { ...r, kind: e.target.value };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, resources: next } });
                      }}
                      placeholder="Kind (Suite, Van, Venue)"
                      className="sm:col-span-3 h-8 px-2 text-xs bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="number"
                      min={1}
                      value={r.capacity}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.resources];
                        next[idx] = { ...r, capacity: Number(e.target.value) || 1 };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, resources: next } });
                      }}
                      placeholder="Cap."
                      className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          reservationConfig: {
                            ...prev.reservationConfig,
                            resources: prev.reservationConfig.resources.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="sm:col-span-2 justify-self-end p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#E4E7EC]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Starter bookable offerings (tours, nights, tickets, sessions)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        reservationConfig: {
                          ...prev.reservationConfig,
                          offerings: [
                            ...prev.reservationConfig.offerings,
                            {
                              name: 'New offering',
                              durationMinutes: 60,
                              priceZar: 500,
                              priceUgx: 120000,
                              depositPercent: prev.reservationConfig.defaultDepositPercent,
                            },
                          ],
                        },
                      }))
                    }
                    className="px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add offering
                  </button>
                </div>
                {draft.reservationConfig.offerings.map((o, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] grid sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={o.name}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.offerings];
                        next[idx] = { ...o, name: e.target.value };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, offerings: next } });
                      }}
                      placeholder="Offering name"
                      className="sm:col-span-4 h-8 px-2 text-xs bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="number"
                      min={15}
                      value={o.durationMinutes}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.offerings];
                        next[idx] = { ...o, durationMinutes: Number(e.target.value) || 60 };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, offerings: next } });
                      }}
                      placeholder="Mins"
                      className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="number"
                      min={0}
                      value={o.priceZar}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.offerings];
                        next[idx] = { ...o, priceZar: Number(e.target.value) || 0 };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, offerings: next } });
                      }}
                      placeholder="ZAR"
                      className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={o.depositPercent}
                      onChange={(e) => {
                        const next = [...draft.reservationConfig.offerings];
                        next[idx] = { ...o, depositPercent: Number(e.target.value) || 0 };
                        setDraft({ ...draft, reservationConfig: { ...draft.reservationConfig, offerings: next } });
                      }}
                      placeholder="Dep %"
                      className="sm:col-span-2 h-8 px-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          reservationConfig: {
                            ...prev.reservationConfig,
                            offerings: prev.reservationConfig.offerings.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="sm:col-span-2 justify-self-end p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: MODULES ENABLE / DISABLE */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Enable or disable workspace modules ({enabledModuleCount}/{TEMPLATE_MODULE_CATALOG.length})
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Core setup modules stay locked on. Everything else can be tailored for this sector.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['essentials', 'operations', 'full'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyModulePreset(preset)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg capitalize cursor-pointer"
                    >
                      {preset === 'full' ? 'All on' : preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {MODULE_GROUPS.map((group) => {
                  const mods = TEMPLATE_MODULE_CATALOG.filter((m) => m.group === group);
                  return (
                    <div key={group} className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        {group}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {mods.map((mod) => {
                          const on = mod.locked || draft.enabledModules[mod.id] !== false;
                          return (
                            <div
                              key={mod.id}
                              className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                                on
                                  ? 'border-[#E4E7EC] bg-white'
                                  : 'border-[#E4E7EC] bg-[#F7F8FA]/80'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-xs font-semibold ${
                                      on ? 'text-[#0F172A]' : 'text-[#64748B]'
                                    }`}
                                  >
                                    {mod.label}
                                  </span>
                                  {mod.locked && (
                                    <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B]">
                                      <Lock className="w-2.5 h-2.5" />
                                      Core
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                                  {mod.description}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                disabled={mod.locked}
                                aria-checked={on}
                                aria-label={`${on ? 'Disable' : 'Enable'} ${mod.label}`}
                                onClick={() => toggleModule(mod.id, mod.locked)}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
                                  mod.locked
                                    ? 'bg-[#EAF3F1] justify-end pr-1 cursor-not-allowed'
                                    : on
                                      ? 'bg-[#0F5C4D] cursor-pointer'
                                      : 'bg-[#CBD5E1] cursor-pointer'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                                    mod.locked
                                      ? 'bg-[#0F5C4D]/60'
                                      : on
                                        ? 'bg-white translate-x-4.5'
                                        : 'bg-white translate-x-1'
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: USER ROLES & PERMISSIONS */}
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Enable or disable user roles &amp; permissions ({enabledRoleCount}/4 active)
                </p>
                <p className="text-xs text-[#64748B]">
                  Rename roles for this sector (for example, Event Producer, Box Office Clerk, or Tour Guide) and control which modules each role can open.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Role selector cards */}
                <div className="lg:col-span-5 space-y-2.5">
                  {draft.roles.map((role) => {
                    const active = role.key === activeRoleKey;
                    const roleOn = role.key === 'owner' || role.enabled;
                    return (
                      <div
                        key={role.key}
                        onClick={() => setActiveRoleKey(role.key)}
                        className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                            : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-[#0F172A] truncate">
                                {role.label}
                              </span>
                              <span className="font-mono-num text-[10px] text-[#64748B]">
                                ({role.key})
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-2">
                              {role.summary}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            disabled={role.key === 'owner'}
                            aria-checked={roleOn}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (role.key === 'owner') return;
                              setDraft((prev) => ({
                                ...prev,
                                roles: prev.roles.map((r) =>
                                  r.key === role.key ? { ...r, enabled: !r.enabled } : r
                                ),
                              }));
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              role.key === 'owner'
                                ? 'bg-[#EAF3F1] justify-end pr-1 cursor-not-allowed'
                                : roleOn
                                  ? 'bg-[#0F5C4D] cursor-pointer'
                                  : 'bg-[#CBD5E1] cursor-pointer'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                                role.key === 'owner'
                                  ? 'bg-[#0F5C4D]/60'
                                  : roleOn
                                    ? 'bg-white translate-x-4.5'
                                    : 'bg-white translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] font-mono-num text-[#64748B]">
                          <span>{role.allowedTabs.length} modules allowed</span>
                          <span>{roleOn ? 'Active' : 'Disabled'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Role editor */}
                {selectedRole && (
                  <div className="lg:col-span-7 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#0F5C4D]" />
                        Configure “{selectedRole.label}”
                      </span>
                      {selectedRole.key === 'owner' && (
                        <span className="text-[11px] text-[#64748B] inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Always enabled with full access
                        </span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#64748B]">Display label</span>
                        <input
                          type="text"
                          value={selectedRole.label}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              roles: prev.roles.map((r) =>
                                r.key === selectedRole.key ? { ...r, label: e.target.value } : r
                              ),
                            }))
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#64748B]">Short label</span>
                        <input
                          type="text"
                          value={selectedRole.shortLabel}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              roles: prev.roles.map((r) =>
                                r.key === selectedRole.key
                                  ? { ...r, shortLabel: e.target.value }
                                  : r
                              ),
                            }))
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] text-[#64748B]">Summary</span>
                        <input
                          type="text"
                          value={selectedRole.summary}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              roles: prev.roles.map((r) =>
                                r.key === selectedRole.key ? { ...r, summary: e.target.value } : r
                              ),
                            }))
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] text-[#64748B]">Default landing tab</span>
                        <select
                          value={selectedRole.homeTab}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              roles: prev.roles.map((r) =>
                                r.key === selectedRole.key
                                  ? { ...r, homeTab: e.target.value as WorkspaceTab }
                                  : r
                              ),
                            }))
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                        >
                          {TEMPLATE_MODULE_CATALOG.filter(
                            (m) => selectedRole.key === 'owner' || selectedRole.allowedTabs.includes(m.id)
                          ).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Allowed modules for this role
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                        {TEMPLATE_MODULE_CATALOG.map((mod) => {
                          const moduleEnabledInTpl =
                            LOCKED_TEMPLATE_MODULES.includes(mod.id) ||
                            draft.enabledModules[mod.id] !== false;
                          const checked =
                            selectedRole.key === 'owner' ||
                            selectedRole.allowedTabs.includes(mod.id);
                          return (
                            <label
                              key={mod.id}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                                !moduleEnabledInTpl
                                  ? 'bg-[#F1F5F9] border-[#E4E7EC] text-[#94A3B8]'
                                  : checked
                                    ? 'bg-white border-[#B7DCD4] text-[#0F172A]'
                                    : 'bg-white border-[#E4E7EC] text-[#475569]'
                              } ${selectedRole.key === 'owner' ? 'opacity-80' : 'cursor-pointer'}`}
                            >
                              <input
                                type="checkbox"
                                disabled={selectedRole.key === 'owner'}
                                checked={checked}
                                onChange={(e) => {
                                  const on = e.target.checked;
                                  setDraft((prev) => ({
                                    ...prev,
                                    roles: prev.roles.map((r) => {
                                      if (r.key !== selectedRole.key) return r;
                                      const nextTabs = on
                                        ? Array.from(new Set<WorkspaceTab>([...r.allowedTabs, mod.id]))
                                        : r.allowedTabs.filter((t) => t !== mod.id);
                                      return { ...r, allowedTabs: nextTabs };
                                    }),
                                  }));
                                }}
                                className="accent-[#0F5C4D]"
                              />
                              <span className="truncate">{mod.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#64748B] font-mono-num">
            {enabledModuleCount} modules · {enabledRoleCount} roles ·{' '}
            {draft.wizardSteps.filter((s) => s.enabled).length} wizard steps ·{' '}
            {draft.billingConfig.catalog.length} catalog SKUs
          </div>
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            {step < STEPS.length ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                Next step
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmit()}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving
                  ? 'Saving…'
                  : isEditing
                    ? 'Save template changes'
                    : 'Create sector template'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
