import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { TEMPLATE_MODULE_CATALOG } from '../data/sectorTemplateDefaults';
import type { TenantSummary } from '../types/saas';
import {
  SECTOR_TEMPLATE_CATEGORIES,
  type SectorTemplate,
  type SectorTemplateCategory,
  type SectorTemplateInput,
} from '../types/sectorTemplates';
import { saasApi } from '../utils/saasApi';
import { SectorTemplateWizardModal } from './SectorTemplateWizardModal';

interface SuperAdminTemplatesPanelProps {
  tenants: TenantSummary[];
  onRefreshPlatform: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function SuperAdminTemplatesPanel({
  tenants,
  onRefreshPlatform,
  onNotify,
}: SuperAdminTemplatesPanelProps) {
  const [templates, setTemplates] = useState<SectorTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SectorTemplateCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SectorTemplate | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [applyModalTemplate, setApplyModalTemplate] = useState<SectorTemplate | null>(null);
  const [targetTenantId, setTargetTenantId] = useState('');
  const [applyMode, setApplyMode] = useState<'access_only' | 'full_setup'>('full_setup');
  const [applying, setApplying] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await saasApi.listAdminSectorTemplates();
      setTemplates(res.templates);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load sector templates.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (tenants.length > 0 && !targetTenantId) {
      setTargetTenantId(tenants[0].id);
    }
  }, [tenants, targetTenantId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (statusFilter === 'enabled' && !t.enabled) return false;
      if (statusFilter === 'disabled' && t.enabled) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q)
      );
    });
  }, [templates, search, categoryFilter, statusFilter]);

  const stats = useMemo(() => {
    const enabled = templates.filter((t) => t.enabled).length;
    const assigned = templates.reduce((sum, t) => sum + (t.usageCount ?? 0), 0);
    return {
      total: templates.length,
      enabled,
      disabled: templates.length - enabled,
      assigned,
    };
  }, [templates]);

  const handleSaveTemplate = async (payload: SectorTemplateInput, existingId?: string) => {
    if (existingId) {
      await saasApi.updateSectorTemplate(existingId, payload);
      onNotify(`Saved sector template "${payload.name}".`);
    } else {
      await saasApi.createSectorTemplate(payload);
      onNotify(`Created sector template "${payload.name}".`);
    }
    await loadTemplates();
  };

  const handleToggleEnabled = async (tpl: SectorTemplate) => {
    try {
      const res = await saasApi.toggleSectorTemplate(tpl.id, !tpl.enabled);
      setTemplates((prev) => prev.map((item) => (item.id === tpl.id ? res.template : item)));
      onNotify(
        `${res.template.name} is now ${res.template.enabled ? 'enabled' : 'disabled'}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to toggle template.');
    }
  };

  const handleDuplicate = async (tpl: SectorTemplate) => {
    try {
      const res = await saasApi.duplicateSectorTemplate(tpl.id);
      onNotify(`Duplicated "${tpl.name}" as "${res.template.name}" (disabled draft).`);
      await loadTemplates();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not duplicate template.');
    }
  };

  const handleReset = async (tpl: SectorTemplate) => {
    try {
      const res = await saasApi.resetSectorTemplate(tpl.id);
      setTemplates((prev) => prev.map((item) => (item.id === tpl.id ? res.template : item)));
      onNotify(`Reset "${tpl.name}" to default configuration.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reset template.');
    }
  };

  const handleDelete = async (tpl: SectorTemplate) => {
    try {
      await saasApi.deleteSectorTemplate(tpl.id);
      setConfirmDeleteId(null);
      onNotify(`Deleted custom template "${tpl.name}".`);
      await loadTemplates();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete template.');
    }
  };

  const handleApplyToTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyModalTemplate || !targetTenantId) return;
    setApplying(true);
    try {
      const res = await saasApi.applySectorTemplateToTenant(targetTenantId, {
        templateId: applyModalTemplate.id,
        mode: applyMode,
      });
      onNotify(`Loaded "${res.templateName}" onto ${res.tenant.businessName}.`);
      setApplyModalTemplate(null);
      await Promise.all([loadTemplates(), onRefreshPlatform()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not apply template.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Sector templates &amp; access
          </h1>
          <p className="text-xs text-[#64748B] mt-1">
            Build reusable configuration wizards for Travel, BnB, NGO, Events &amp; Ticketing, Schools, and Salons. Enable or disable templates, modules, and user roles anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingTemplate(null);
            setWizardOpen(true);
          }}
          className="px-4 py-2 bg-[#0F5C4D] hover:bg-[#0B473C] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New template wizard
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-xs text-[#64748B]">Total templates</p>
          <p className="font-display font-mono-num text-2xl font-bold text-[#0F172A] mt-0.5">
            {stats.total}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-xs text-[#64748B]">Enabled</p>
          <p className="font-display font-mono-num text-2xl font-bold text-[#0F5C4D] mt-0.5">
            {stats.enabled}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-xs text-[#64748B]">Disabled</p>
          <p className="font-display font-mono-num text-2xl font-bold text-[#64748B] mt-0.5">
            {stats.disabled}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-xs text-[#64748B]">Workspaces using</p>
          <p className="font-display font-mono-num text-2xl font-bold text-[#0F172A] mt-0.5">
            {stats.assigned}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Travel, BnB, NGO, Events…"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'all' | SectorTemplateCategory)
          }
          className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
        >
          <option value="all">All sectors</option>
          {SECTOR_TEMPLATE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'enabled' | 'disabled')
          }
          className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
        >
          <option value="all">All statuses</option>
          <option value="enabled">Enabled only</option>
          <option value="disabled">Disabled only</option>
        </select>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#64748B]">Loading sector templates…</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 px-4 text-center bg-white border border-dashed border-[#E4E7EC] rounded-xl space-y-2">
          <Layers className="w-6 h-6 text-[#94A3B8] mx-auto" />
          <p className="text-sm font-medium text-[#0F172A]">No sector templates match your filter</p>
          <p className="text-xs text-[#64748B]">
            Try clearing your filter or launch the wizard to create a new sector template.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((tpl) => {
            const modOn = TEMPLATE_MODULE_CATALOG.filter(
              (m) => m.locked || tpl.enabledModules[m.id] !== false
            ).length;
            const roleOn = tpl.roles.filter((r) => r.key === 'owner' || r.enabled).length;
            const catMeta = SECTOR_TEMPLATE_CATEGORIES.find((c) => c.id === tpl.category);
            return (
              <article
                key={tpl.id}
                className={`bg-white border rounded-xl p-5 flex flex-col gap-4 transition-colors ${
                  tpl.enabled ? 'border-[#E4E7EC]' : 'border-[#E4E7EC] bg-[#F7F8FA]/60 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-semibold text-[#0F172A]">
                        {tpl.name}
                      </h2>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E4E7EC] text-[#475569]">
                        {catMeta?.shortLabel ?? tpl.category}
                      </span>
                      {!tpl.isBuiltIn && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#EAF3F1] text-[#0F5C4D]">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] mt-1">{tpl.tagline}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={tpl.enabled}
                    aria-label={`${tpl.enabled ? 'Disable' : 'Enable'} ${tpl.name}`}
                    onClick={() => void handleToggleEnabled(tpl)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      tpl.enabled ? 'bg-[#0F5C4D]' : 'bg-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        tpl.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="py-2 px-1.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC]">
                    <p className="font-mono-num text-xs font-semibold text-[#0F172A]">
                      {modOn}/{TEMPLATE_MODULE_CATALOG.length}
                    </p>
                    <p className="text-[10px] text-[#64748B]">Modules</p>
                  </div>
                  <div className="py-2 px-1.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC]">
                    <p className="font-mono-num text-xs font-semibold text-[#0F172A]">
                      {roleOn}/{tpl.roles.length}
                    </p>
                    <p className="text-[10px] text-[#64748B]">Roles</p>
                  </div>
                  <div className="py-2 px-1.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC]">
                    <p className="font-mono-num text-xs font-semibold text-[#0F172A]">
                      {tpl.wizardSteps.filter((s) => s.enabled).length}
                    </p>
                    <p className="text-[10px] text-[#64748B]">Steps</p>
                  </div>
                  <div className="py-2 px-1.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC]">
                    <p className="font-mono-num text-xs font-semibold text-[#0F172A]">
                      {tpl.usageCount ?? 0}
                    </p>
                    <p className="text-[10px] text-[#64748B]">Tenants</p>
                  </div>
                </div>

                {/* Role chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#64748B] shrink-0 mr-0.5" />
                  {tpl.roles.map((r) => (
                    <span
                      key={r.key}
                      className={`text-[11px] px-2 py-0.5 rounded-md border ${
                        r.key === 'owner' || r.enabled
                          ? 'bg-white border-[#B7DCD4] text-[#0F5C4D]'
                          : 'bg-[#F1F5F9] border-[#E4E7EC] text-[#94A3B8] line-through'
                      }`}
                    >
                      {r.shortLabel}
                    </span>
                  ))}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 mt-auto">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplate(tpl);
                        setWizardOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit wizard
                    </button>
                    <button
                      type="button"
                      disabled={tenants.length === 0}
                      onClick={() => {
                        setApplyModalTemplate(tpl);
                        setApplyMode('full_setup');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-[#64748B]" />
                      Load onto tenant
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(tpl)}
                      title="Duplicate template"
                      className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {tpl.isBuiltIn ? (
                      <button
                        type="button"
                        onClick={() => void handleReset(tpl)}
                        title="Reset built-in template to defaults"
                        className="p-1.5 text-[#64748B] hover:text-[#0F5C4D] rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : confirmDeleteId === tpl.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(tpl)}
                        className="px-2 py-1 text-[11px] font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tpl.id)}
                        title="Delete custom template"
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Wizard Modal */}
      {wizardOpen && (
        <SectorTemplateWizardModal
          existingTemplate={editingTemplate}
          onClose={() => {
            setWizardOpen(false);
            setEditingTemplate(null);
          }}
          onSave={handleSaveTemplate}
        />
      )}

      {/* Load Template Onto Tenant Modal */}
      {applyModalTemplate && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Load template onto tenant"
        >
          <form
            onSubmit={handleApplyToTenant}
            className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Load “{applyModalTemplate.name}”
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Apply this template’s modules, roles, and optional starter configuration to an existing tenant without deleting their saved records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalTemplate(null)}
                className="p-1 text-[#64748B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#334155]">Target tenant workspace</span>
              <select
                required
                value={targetTenantId}
                onChange={(e) => setTargetTenantId(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.businessName} ({t.country})
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#334155]">What should be loaded?</span>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E4E7EC] cursor-pointer hover:border-[#0F5C4D]">
                <input
                  type="radio"
                  name="applyMode"
                  checked={applyMode === 'access_only'}
                  onChange={() => setApplyMode('access_only')}
                  className="accent-[#0F5C4D] mt-0.5"
                />
                <span>
                  <span className="block text-xs font-semibold text-[#0F172A]">
                    Modules, roles &amp; wizard steps only
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Updates enabled/disabled modules and user roles while keeping current billing and bookings untouched.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E4E7EC] cursor-pointer hover:border-[#0F5C4D]">
                <input
                  type="radio"
                  name="applyMode"
                  checked={applyMode === 'full_setup'}
                  onChange={() => setApplyMode('full_setup')}
                  className="accent-[#0F5C4D] mt-0.5"
                />
                <span>
                  <span className="block text-xs font-semibold text-[#0F172A]">
                    Full configuration setup
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Also seeds starter catalog items, resources, booking offerings, and invoice prefix/terms.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyModalTemplate(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={applying}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {applying ? 'Applying…' : 'Load template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
