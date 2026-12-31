import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DAM_STORAGE_PLANS, formatBytes } from '../data/educationTemplates';
import { downloadTextFile, toCsv } from '../store/storage';
import type { CountryCode, DamStoragePlan, OmniGrowData, PlanTier, Sector, StaffRoleKey } from '../types/omnigrow';
import type {
  PlatformSettings,
  SaasAuditEntry,
  SaasMetrics,
  SaasStatus,
  SaasUser,
  SuperAdminTab,
  TenantStatus,
  TenantSummary,
  TenantUserRecord,
} from '../types/saas';
import type { SectorTemplate } from '../types/sectorTemplates';
import type { VertoAdminOverview, VertoCurrency } from '../types/vertoFinance';
import { saasApi } from '../utils/saasApi';
import { vertoFinanceApi } from '../utils/vertoFinanceApi';
import { SuperAdminInfraPanel } from './SuperAdminInfraPanel';
import { SuperAdminTemplatesPanel } from './SuperAdminTemplatesPanel';
import { DatabaseMigrationPanel } from './DatabaseMigrationPanel';

interface SuperAdminConsoleProps {
  user: SaasUser;
  onOpenTenant: (tenant: TenantSummary, workspace: OmniGrowData | null) => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

function formatMoney(amount: number, currency: 'ZAR' | 'UGX'): string {
  if (currency === 'UGX') {
    return `UGX ${Math.round(amount).toLocaleString('en-US')}`;
  }
  return `R${Math.round(amount).toLocaleString('en-US')}`;
}

export function SuperAdminConsole({
  user,
  onOpenTenant,
  onLogout,
  onNotify,
}: SuperAdminConsoleProps) {
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [metrics, setMetrics] = useState<SaasMetrics | null>(null);
  const [users, setUsers] = useState<TenantUserRecord[]>([]);
  const [audit, setAudit] = useState<SaasAuditEntry[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings | null>(null);

  // Filters
  const [tenantSearch, setTenantSearch] = useState('');
  const [filterSector, setFilterSector] = useState<'all' | Sector>('all');
  const [filterCountry, setFilterCountry] = useState<'all' | CountryCode>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TenantStatus>('all');
  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  // Confirm delete / suspend state
  const [confirmDeleteTenantId, setConfirmDeleteTenantId] = useState<string | null>(null);
  const [suspendingTenant, setSuspendingTenant] = useState<TenantSummary | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  // Verto account status & request drawer inside Tenants tab
  const [vertoOverview, setVertoOverview] = useState<VertoAdminOverview | null>(null);
  const [vertoTenantId, setVertoTenantId] = useState<string | null>(null);
  const [vertoReqLegalName, setVertoReqLegalName] = useState('');
  const [vertoReqRegNo, setVertoReqRegNo] = useState('');
  const [vertoReqDirName, setVertoReqDirName] = useState('');
  const [vertoReqDirEmail, setVertoReqDirEmail] = useState('');
  const [vertoReqCurrencies, setVertoReqCurrencies] = useState<VertoCurrency[]>(['ZAR', 'USD']);
  const [vertoBusy, setVertoBusy] = useState(false);

  // Provision tenant form
  const [provName, setProvName] = useState('');
  const [provSector, setProvSector] = useState<Sector>('school');
  const [provCountry, setProvCountry] = useState<CountryCode>('ZA');
  const [provOwnerName, setProvOwnerName] = useState('');
  const [provOwnerEmail, setProvOwnerEmail] = useState('');
  const [provOwnerPassword, setProvOwnerPassword] = useState('');
  const [provWhatsapp, setProvWhatsapp] = useState('+27 ');
  const [provWhatsappMode, setProvWhatsappMode] = useState<'number' | 'cloud_api'>('number');
  const [provPlan, setProvPlan] = useState<PlanTier>('school');
  const [provStatus, setProvStatus] = useState<TenantStatus>('active');
  const [provSize, setProvSize] = useState<'starter' | 'small' | 'growth' | 'campus'>('small');
  const [provChairs, setProvChairs] = useState(4);
  const [provDamPlan, setProvDamPlan] = useState<DamStoragePlan>('growth_5gb');
  const [provDomain, setProvDomain] = useState('');
  const [provNotes, setProvNotes] = useState('');
  const [provTrialDays, setProvTrialDays] = useState(90);
  const [provSeedSample, setProvSeedSample] = useState(true);
  const [provTemplateId, setProvTemplateId] = useState('');
  const [sectorTemplates, setSectorTemplates] = useState<SectorTemplate[]>([]);
  const [provisioning, setProvisioning] = useState(false);

  const selectedProvTemplate = useMemo(
    () => sectorTemplates.find((t) => t.id === provTemplateId) ?? null,
    [sectorTemplates, provTemplateId]
  );

  const isCustomProvTemplate = Boolean(
    selectedProvTemplate &&
      selectedProvTemplate.id !== 'tpl_school_default' &&
      selectedProvTemplate.id !== 'tpl_salon_default'
  );

  const provTerm = selectedProvTemplate?.terminology ?? null;
  const provOrgPlaceholder = selectedProvTemplate
    ? selectedProvTemplate.category === 'travel'
      ? 'e.g. Savannah Routes Travel'
      : selectedProvTemplate.category === 'bnb'
        ? 'e.g. Acacia Ridge Guesthouse'
        : selectedProvTemplate.category === 'ngo'
          ? 'e.g. Ubuntu Youth Foundation'
          : selectedProvTemplate.category === 'events_ticketing'
            ? 'e.g. Horizon Summit Events'
            : selectedProvTemplate.baseSector === 'school'
              ? 'e.g. Victoria Heights School'
              : 'e.g. Crown Braids Studio'
    : provSector === 'school'
      ? 'e.g. Victoria Heights School'
      : 'e.g. Crown Braids Studio';
  const provDomainPlaceholder =
    provCountry === 'UG'
      ? selectedProvTemplate?.baseSector === 'school' || (!selectedProvTemplate && provSector === 'school')
        ? 'organization.ac.ug'
        : 'business.co.ug'
      : 'business.co.za';

  // Add user form
  const [newUserTenantId, setNewUserTenantId] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<StaffRoleKey>('manager');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [addingUser, setAddingUser] = useState(false);

  // Reset user password inline
  const [pwUserId, setPwUserId] = useState<string | null>(null);
  const [pwDraft, setPwDraft] = useState('');

  // Optional Super Admin access lock
  const [platformStatus, setPlatformStatus] = useState<SaasStatus | null>(null);
  const [lockEmail, setLockEmail] = useState(user.email);
  const [lockPassword, setLockPassword] = useState('');
  const [lockingPassword, setLockingPassword] = useState(false);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, uRes, aRes, sRes, stRes, tplRes, vRes] = await Promise.all([
        saasApi.listTenants(),
        saasApi.listUsers(),
        saasApi.listAudit(),
        saasApi.getSettings(),
        saasApi.getStatus(),
        saasApi.listAdminSectorTemplates().catch(() => ({ templates: [] as SectorTemplate[] })),
        vertoFinanceApi.getAdminOverview().catch(() => null),
      ]);
      setTenants(tRes.tenants);
      setMetrics(tRes.metrics);
      setUsers(uRes.users);
      setAudit(aRes.audit);
      setSettings(sRes.settings);
      setSettingsDraft(sRes.settings);
      setPlatformStatus(stRes);
      setSectorTemplates(tplRes.templates);
      if (vRes?.overview) setVertoOverview(vRes.overview);
      if (tRes.tenants.length > 0) {
        setNewUserTenantId((curr) => curr || tRes.tenants[0].id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load platform data.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const vertoByTenant = useMemo(() => {
    const map = new Map<string, VertoAdminOverview['accounts'][number]>();
    for (const acc of vertoOverview?.accounts ?? []) {
      map.set(acc.tenantId, acc);
    }
    return map;
  }, [vertoOverview]);

  const openVertoPanel = (t: TenantSummary) => {
    if (vertoTenantId === t.id) {
      setVertoTenantId(null);
      return;
    }
    setVertoTenantId(t.id);
    setVertoReqLegalName(t.businessName);
    setVertoReqRegNo('');
    setVertoReqDirName(t.ownerName);
    setVertoReqDirEmail(t.ownerEmail);
    setVertoReqCurrencies(t.country === 'UG' ? ['UGX', 'USD'] : ['ZAR', 'USD']);
  };

  const handleVertoRequest = async (t: TenantSummary) => {
    setVertoBusy(true);
    try {
      const res = await vertoFinanceApi.adminRequestAccount(t.id, {
        legalBusinessName: vertoReqLegalName.trim() || t.businessName,
        registrationNumber: vertoReqRegNo.trim(),
        country: t.country,
        directorName: vertoReqDirName.trim() || t.ownerName,
        directorEmail: vertoReqDirEmail.trim() || t.ownerEmail,
        requestedCurrencies: vertoReqCurrencies,
      });
      onNotify(
        `Verto account request saved for ${t.businessName} (status: ${res.account.status.replace('_', ' ')}).`
      );
      const vRes = await vertoFinanceApi.getAdminOverview().catch(() => null);
      if (vRes?.overview) setVertoOverview(vRes.overview);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to request Verto account.');
    } finally {
      setVertoBusy(false);
    }
  };

  const handleVertoReview = async (
    t: TenantSummary,
    decision: 'approve_tc' | 'activate' | 'suspend'
  ) => {
    setVertoBusy(true);
    try {
      const res = await vertoFinanceApi.adminReviewAccount(t.id, decision);
      onNotify(
        `Updated Verto status for ${t.businessName}: ${res.account.status.replace('_', ' ')}.`
      );
      const vRes = await vertoFinanceApi.getAdminOverview().catch(() => null);
      if (vRes?.overview) setVertoOverview(vRes.overview);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update Verto account.');
    } finally {
      setVertoBusy(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const filteredTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return tenants.filter((t) => {
      if (filterSector !== 'all' && t.sector !== filterSector) return false;
      if (filterCountry !== 'all' && t.country !== filterCountry) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (!q) return true;
      return (
        t.businessName.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.domain ?? '').toLowerCase().includes(q)
      );
    });
  }, [tenants, tenantSearch, filterSector, filterCountry, filterStatus]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.tenantName ?? '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return audit;
    return audit.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.actorEmail.toLowerCase().includes(q) ||
        (a.targetTenantName ?? '').toLowerCase().includes(q) ||
        a.detail.toLowerCase().includes(q)
    );
  }, [audit, auditSearch]);

  const handleOpenTenantWorkspace = async (tenantId: string) => {
    try {
      const res = await saasApi.getWorkspace(tenantId);
      onOpenTenant(res.tenant, res.workspace);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not open tenant workspace.');
    }
  };

  const handleProvision = async (e: React.FormEvent, openAfter: boolean) => {
    e.preventDefault();
    setProvisioning(true);
    try {
      const res = await saasApi.provisionTenant({
        businessName: provName.trim(),
        sector: provSector,
        country: provCountry,
        ownerName: provOwnerName.trim(),
        ownerEmail: provOwnerEmail.trim(),
        ownerPassword: provOwnerPassword || undefined,
        whatsappNumber: provWhatsapp.trim(),
        whatsappMode: provWhatsappMode,
        plan: provPlan,
        status: provStatus,
        estimatedSize: provSize,
        chairCount: provSector === 'salon' ? provChairs : undefined,
        damStoragePlan: provDamPlan,
        sectorTemplateId: provTemplateId || undefined,
        domain: provDomain.trim() || undefined,
        notes: provNotes.trim() || undefined,
        trialDays: provTrialDays,
        seedSample: isCustomProvTemplate ? false : provSeedSample,
      });
      onNotify(`Provisioned tenant: ${res.tenant.businessName}`);
      setProvName('');
      setProvOwnerName('');
      setProvOwnerEmail('');
      setProvOwnerPassword('');
      setProvWhatsappMode('number');
      setProvDomain('');
      setProvNotes('');
      setProvTemplateId('');
      await refreshAll();
      if (openAfter) {
        onOpenTenant(res.tenant, res.workspace);
      } else {
        setActiveTab('tenants');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not provision tenant.');
    } finally {
      setProvisioning(false);
    }
  };

  const handlePatchTenant = async (
    tenantId: string,
    patch: Parameters<typeof saasApi.updateTenant>[1],
    label: string
  ) => {
    try {
      await saasApi.updateTenant(tenantId, patch);
      onNotify(label);
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleConfirmSuspend = async () => {
    if (!suspendingTenant) return;
    await handlePatchTenant(
      suspendingTenant.id,
      { status: 'suspended', suspendedReason: suspendReason.trim() || 'Suspended by Super Admin' },
      `Suspended ${suspendingTenant.businessName}.`
    );
    setSuspendingTenant(null);
    setSuspendReason('');
  };

  const handleDeleteTenant = async (tenant: TenantSummary) => {
    try {
      await saasApi.deleteTenant(tenant.id);
      setConfirmDeleteTenantId(null);
      onNotify(`Deleted tenant: ${tenant.businessName}`);
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete tenant.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserTenantId) {
      onNotify('Select a tenant first.');
      return;
    }
    setAddingUser(true);
    try {
      await saasApi.createUser(newUserTenantId, {
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        role: newUserRole,
        password: newUserPassword || undefined,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      onNotify('Added user to tenant.');
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add user.');
    } finally {
      setAddingUser(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Parameters<typeof saasApi.updateUser>[1],
    msg: string
  ) => {
    try {
      await saasApi.updateUser(userId, patch);
      onNotify(msg);
      setPwUserId(null);
      setPwDraft('');
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  const handleDeleteUser = async (u: TenantUserRecord) => {
    try {
      await saasApi.deleteUser(u.id);
      onNotify(`Removed ${u.email}.`);
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove user.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      const res = await saasApi.updateSettings(settingsDraft);
      setSettings(res.settings);
      setSettingsDraft(res.settings);
      onNotify('Saved global platform settings.');
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save platform settings.');
    }
  };

  const handleLockSuperAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockPassword.length < 8) {
      onNotify('Password must be at least 8 characters.');
      return;
    }
    setLockingPassword(true);
    try {
      await saasApi.setSuperAdminPassword({
        email: lockEmail.trim(),
        name: user.name,
        password: lockPassword,
      });
      setLockPassword('');
      onNotify('Super Admin password lock enabled.');
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not enable password lock.');
    } finally {
      setLockingPassword(false);
    }
  };

  const handleExportTenantsCsv = () => {
    const csv = toCsv(
      [
        'ID',
        'Business Name',
        'Slug',
        'Sector',
        'Country',
        'Plan',
        'Status',
        'Owner Name',
        'Owner Email',
        'WhatsApp',
        'Domain',
        'MRR',
        'Currency',
        'Records',
        'Users',
        'DAM Plan',
        'Pilot Ends',
        'Created',
      ],
      filteredTenants.map((t) => [
        t.id,
        t.businessName,
        t.slug,
        t.sector,
        t.country,
        t.plan,
        t.status,
        t.ownerName,
        t.ownerEmail,
        t.whatsappNumber,
        t.domain ?? '',
        t.monthlyMrr,
        t.mrrCurrency,
        t.learnerOrClientCount,
        t.userCount,
        t.damStoragePlan,
        t.pilotEndsAt ?? '',
        t.createdAt,
      ])
    );
    downloadTextFile(`omnigrow-tenants-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    onNotify(`Exported ${filteredTenants.length} tenant(s) to CSV.`);
  };

  const handleExportPlatformJson = async () => {
    try {
      const dump = await saasApi.exportPlatformBackup();
      downloadTextFile(
        `omnigrow-platform-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(dump, null, 2),
        'application/json;charset=utf-8;'
      );
      onNotify('Downloaded platform JSON backup.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const navItems: { id: SuperAdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'tenants', label: 'Tenants', icon: Building2 },
    { id: 'provision', label: 'New tenant', icon: Plus },
    { id: 'templates', label: 'Templates & roles', icon: Layers },
    { id: 'users', label: 'Users & access', icon: Users },
    { id: 'billing', label: 'Billing & MRR', icon: CreditCard },
    { id: 'audit', label: 'Audit log', icon: Activity },
    { id: 'infrastructure', label: 'APIs & gateways', icon: Server },
    { id: 'settings', label: 'Platform settings', icon: Settings },
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) ?? navItems[0];

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-[248px] shrink-0 bg-white border-r border-[#E4E7EC] flex-col justify-between sticky top-0 h-screen">
        <div className="p-5 space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F5C4D]" />
              <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
                {settings?.platformName || 'OmniGrow SaaS'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-1">Super Admin Console</p>
            <p className="text-[11px] text-[#94A3B8] truncate mt-0.5" title={user.email}>
              {user.email}
            </p>
          </div>

          <nav className="space-y-0.5" aria-label="Super Admin navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F8FA] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'tenants' && metrics && (
                    <span className="text-[11px] font-mono-num text-[#94A3B8]">
                      {metrics.totalTenants}
                    </span>
                  )}
                  {item.id === 'users' && metrics && (
                    <span className="text-[11px] font-mono-num text-[#94A3B8]">
                      {metrics.totalUsers}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E4E7EC] space-y-2">
          <button
            type="button"
            onClick={() => setShowMigrationModal(true)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            Database migration
          </button>
          <button
            type="button"
            onClick={handleExportPlatformJson}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Export platform JSON
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA] rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 bg-white h-full border-r border-[#E4E7EC] p-5 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-display text-base font-bold text-[#0F172A]">
                    {settings?.platformName || 'OmniGrow SaaS'}
                  </span>
                  <p className="text-xs text-[#64748B]">Super Admin</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-1 text-[#64748B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-0.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg cursor-pointer ${
                        activeTab === item.id
                          ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                          : 'text-[#475569] font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-2 px-3 py-2 text-xs text-[#64748B] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-[#475569]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[#64748B] hidden sm:inline">Super Admin</span>
            <span className="text-[#CBD5E1] hidden sm:inline">/</span>
            <span className="text-sm font-semibold text-[#0F172A] truncate">{activeNav.label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshAll}
              className="p-2 text-[#64748B] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg bg-white cursor-pointer"
              title="Refresh platform data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('provision')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0F5C4D] hover:bg-[#0B473C] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New tenant
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
          {loading && !metrics ? (
            <div className="py-20 text-center text-sm text-[#64748B]">Loading platform metrics…</div>
          ) : (
            <>
              {/* OVERVIEW */}
              {activeTab === 'overview' && metrics && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                        Platform overview
                      </h1>
                      <p className="text-xs text-[#64748B] mt-1">
                        {metrics.schoolTenants} schools · {metrics.salonTenants} salons ·{' '}
                        {metrics.zaTenants} South Africa · {metrics.ugTenants} Uganda
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tenants')}
                      className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer self-start sm:self-auto"
                    >
                      Manage all tenants →
                    </button>
                  </div>

                  {/* KPI Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Total tenants</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F172A] mt-1">
                        {metrics.totalTenants}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1 font-mono-num">
                        {metrics.activeTenants} active · {metrics.trialTenants} trial ·{' '}
                        {metrics.suspendedTenants} suspended
                      </p>
                    </div>
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Monthly MRR (ZAR)</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                        {formatMoney(metrics.mrrZar, 'ZAR')}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">Active paid ZA tenants</p>
                    </div>
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Monthly MRR (UGX)</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                        {formatMoney(metrics.mrrUgx, 'UGX')}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">Active paid UG tenants</p>
                    </div>
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Platform records</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F172A] mt-1">
                        {metrics.totalRecords}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1 font-mono-num">
                        {metrics.totalUsers} users · {formatBytes(metrics.totalStorageBytes)} DAM
                      </p>
                    </div>
                  </div>

                  {/* Recent Tenants Table */}
                  <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#0F172A]">Tenant workspaces</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('provision')}
                        className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                      >
                        + Provision tenant
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                            <th className="py-2.5 px-4 font-medium">Workspace</th>
                            <th className="py-2.5 px-4 font-medium">Type</th>
                            <th className="py-2.5 px-4 font-medium">Country</th>
                            <th className="py-2.5 px-4 font-medium">Plan</th>
                            <th className="py-2.5 px-4 font-medium">Status</th>
                            <th className="py-2.5 px-4 font-medium text-right">MRR</th>
                            <th className="py-2.5 px-4 font-medium text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tenants.slice(0, 6).map((t) => (
                            <tr
                              key={t.id}
                              className="border-b border-[#F1F5F9] hover:bg-[#F7F8FA]/60 last:border-0"
                            >
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#0F172A]">{t.businessName}</p>
                                <p className="text-[11px] text-[#64748B]">{t.ownerEmail}</p>
                              </td>
                              <td className="py-3 px-4 capitalize text-[#334155]">{t.sector}</td>
                              <td className="py-3 px-4 font-mono-num text-[#334155]">{t.country}</td>
                              <td className="py-3 px-4 capitalize text-[#334155]">{t.plan}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-medium capitalize ${
                                    t.status === 'active'
                                      ? 'text-[#0F5C4D]'
                                      : t.status === 'trial'
                                      ? 'text-[#B45309]'
                                      : 'text-[#B91C1C]'
                                  }`}
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num text-[#0F172A]">
                                {formatMoney(t.monthlyMrr, t.mrrCurrency)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleOpenTenantWorkspace(t.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer"
                                >
                                  Open
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Recent Audit Activity */}
                  <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#0F172A]">Recent activity</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('audit')}
                        className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        Full audit log →
                      </button>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {audit.slice(0, 5).map((entry) => (
                        <div key={entry.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                          <div>
                            <p className="text-[#0F172A]">
                              <span className="font-mono-num text-[#0F5C4D] font-medium">
                                {entry.action}
                              </span>{' '}
                              · {entry.detail}
                            </p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              {entry.actorEmail}
                              {entry.targetTenantName ? ` · ${entry.targetTenantName}` : ''}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono-num text-[#94A3B8] shrink-0">
                            {entry.timestamp.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* TENANTS DIRECTORY */}
              {activeTab === 'tenants' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                        Tenants
                      </h1>
                      <p className="text-xs text-[#64748B] mt-1">
                        Manage plans, storage quotas, suspension state, or open any tenant workspace
                        directly.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportTenantsCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('provision')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New tenant
                      </button>
                    </div>
                  </div>

                  {/* Filters */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tenantSearch}
                        onChange={(e) => setTenantSearch(e.target.value)}
                        placeholder="Search name, owner, email, or domain…"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </div>
                    <select
                      value={filterSector}
                      onChange={(e) => setFilterSector(e.target.value as 'all' | Sector)}
                      className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                    >
                      <option value="all">All sectors</option>
                      <option value="school">Schools</option>
                      <option value="salon">Salons</option>
                    </select>
                    <select
                      value={filterCountry}
                      onChange={(e) => setFilterCountry(e.target.value as 'all' | CountryCode)}
                      className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                    >
                      <option value="all">All countries</option>
                      <option value="ZA">South Africa</option>
                      <option value="UG">Uganda</option>
                    </select>
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value as 'all' | TenantStatus)}
                      className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                    >
                      <option value="all">All statuses</option>
                      <option value="active">Active</option>
                      <option value="trial">Trial</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>

                  {/* Table */}
                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                            <th className="py-2.5 px-4 font-medium">Tenant</th>
                            <th className="py-2.5 px-3 font-medium">Owner</th>
                            <th className="py-2.5 px-3 font-medium">Plan</th>
                            <th className="py-2.5 px-3 font-medium">DAM Quota</th>
                            <th className="py-2.5 px-3 font-medium">Status</th>
                            <th className="py-2.5 px-3 font-medium">Verto</th>
                            <th className="py-2.5 px-3 font-medium text-right">Records</th>
                            <th className="py-2.5 px-3 font-medium text-right">MRR</th>
                            <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTenants.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="py-12 text-center text-[#64748B]">
                                No tenants match your filter.
                              </td>
                            </tr>
                          ) : (
                            filteredTenants.map((t) => {
                              const vAcc = vertoByTenant.get(t.id);
                              return (
                              <Fragment key={t.id}>
                              <tr
                                className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F7F8FA]/60"
                              >
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-[#0F172A]">{t.businessName}</p>
                                  <p className="text-[11px] text-[#64748B]">
                                    {t.sectorTemplateName || t.sector} · {t.country} · {t.domain || t.slug}
                                  </p>
                                </td>
                                <td className="py-3 px-3">
                                  <p className="text-[#0F172A]">{t.ownerName}</p>
                                  <p className="text-[11px] text-[#64748B]">{t.ownerEmail}</p>
                                </td>
                                <td className="py-3 px-3">
                                  <select
                                    aria-label={`Change plan for ${t.businessName}`}
                                    value={t.plan}
                                    onChange={(e) =>
                                      handlePatchTenant(
                                        t.id,
                                        { plan: e.target.value as PlanTier },
                                        `Updated ${t.businessName} to ${e.target.value} plan.`
                                      )
                                    }
                                    className="px-2 py-1 text-xs border border-[#E4E7EC] rounded-md bg-white"
                                  >
                                    <option value="free">Free</option>
                                    <option value="pilot">Pilot (90d)</option>
                                    <option value="school">School paid</option>
                                    <option value="salon">Salon paid</option>
                                  </select>
                                </td>
                                <td className="py-3 px-3">
                                  <select
                                    aria-label={`Change DAM quota for ${t.businessName}`}
                                    value={t.damStoragePlan}
                                    onChange={(e) =>
                                      handlePatchTenant(
                                        t.id,
                                        { damStoragePlan: e.target.value as DamStoragePlan },
                                        `Updated storage quota for ${t.businessName}.`
                                      )
                                    }
                                    className="px-2 py-1 text-xs border border-[#E4E7EC] rounded-md bg-white"
                                  >
                                    {DAM_STORAGE_PLANS.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.quotaLabel}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`font-semibold capitalize ${
                                      t.status === 'active'
                                        ? 'text-[#0F5C4D]'
                                        : t.status === 'trial'
                                        ? 'text-[#B45309]'
                                        : 'text-[#B91C1C]'
                                    }`}
                                  >
                                    {t.status}
                                  </span>
                                  {t.pilotEndsAt && t.status === 'trial' && (
                                    <p className="text-[11px] font-mono-num text-[#94A3B8]">
                                      ends {t.pilotEndsAt}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  <button
                                    type="button"
                                    onClick={() => openVertoPanel(t)}
                                    className={`text-[11px] font-semibold capitalize px-2 py-0.5 rounded-md border cursor-pointer whitespace-nowrap ${
                                      vAcc?.status === 'active'
                                        ? 'bg-[#EAF3F1] border-[#C6DDD7] text-[#0F5C4D]'
                                        : vAcc
                                        ? 'bg-[#FEF3C7]/60 border-[#FDE68A] text-[#92400E]'
                                        : 'bg-white border-[#E4E7EC] text-[#64748B] hover:border-[#0F5C4D] hover:text-[#0F5C4D]'
                                    }`}
                                  >
                                    {vAcc ? vAcc.status.replace('_', ' ') : 'Request'}
                                  </button>
                                </td>
                                <td className="py-3 px-3 text-right font-mono-num text-[#334155]">
                                  {t.learnerOrClientCount}
                                </td>
                                <td className="py-3 px-3 text-right font-mono-num text-[#0F172A]">
                                  {formatMoney(t.monthlyMrr, t.mrrCurrency)}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenTenantWorkspace(t.id)}
                                      className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer"
                                    >
                                      Open
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openVertoPanel(t)}
                                      className="px-2 py-1 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <CreditCard className="w-3 h-3 text-[#0F5C4D]" />
                                      Verto
                                    </button>
                                    {t.status === 'suspended' ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handlePatchTenant(
                                            t.id,
                                            { status: 'active', suspendedReason: '' },
                                            `Reactivated ${t.businessName}.`
                                          )
                                        }
                                        className="px-2 py-1 text-xs font-medium text-[#0F5C4D] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer"
                                      >
                                        Activate
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSuspendingTenant(t);
                                          setSuspendReason(t.suspendedReason ?? '');
                                        }}
                                        className="px-2 py-1 text-xs font-medium text-[#B45309] border border-[#E4E7EC] hover:border-[#F59E0B] rounded-md cursor-pointer"
                                      >
                                        Suspend
                                      </button>
                                    )}
                                    {confirmDeleteTenantId === t.id ? (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteTenant(t)}
                                        className="px-2 py-1 text-xs font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteTenantId(t.id)}
                                        title="Delete tenant"
                                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              {vertoTenantId === t.id && (
                                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC]">
                                  <td colSpan={9} className="p-4">
                                    <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 space-y-4">
                                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                                        <div>
                                          <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                                            <CreditCard className="w-4 h-4 text-[#0F5C4D]" />
                                            Verto Atlas account · {t.businessName}
                                          </p>
                                          <p className="text-[11px] text-[#64748B]">
                                            {vAcc
                                              ? `Status: ${vAcc.status.replace('_', ' ')} · ${vAcc.walletCount} wallet(s) · ${vAcc.cardCount} card(s) · ${vAcc.rewardsPoints} pts · ${vAcc.environment}`
                                              : 'No Verto global account requested yet. Submit a request below to onboard this tenant.'}
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => setVertoTenantId(null)}
                                          className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                                          aria-label="Close Verto panel"
                                        >
                                          <X className="w-4 h-4" />
                                        </button>
                                      </div>

                                      <div className="grid sm:grid-cols-4 gap-3 text-xs">
                                        <div>
                                          <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                            Legal business name
                                          </label>
                                          <input
                                            type="text"
                                            value={vertoReqLegalName}
                                            onChange={(e) => setVertoReqLegalName(e.target.value)}
                                            className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                            Reg. number (optional)
                                          </label>
                                          <input
                                            type="text"
                                            value={vertoReqRegNo}
                                            onChange={(e) => setVertoReqRegNo(e.target.value)}
                                            placeholder="CIPC / URSB no."
                                            className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                            Director name
                                          </label>
                                          <input
                                            type="text"
                                            value={vertoReqDirName}
                                            onChange={(e) => setVertoReqDirName(e.target.value)}
                                            className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                            Director email
                                          </label>
                                          <input
                                            type="email"
                                            value={vertoReqDirEmail}
                                            onChange={(e) => setVertoReqDirEmail(e.target.value)}
                                            className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                                          />
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                          <span className="text-[#64748B]">Currencies:</span>
                                          {(['ZAR', 'UGX', 'USD', 'GBP', 'EUR'] as VertoCurrency[]).map((cur) => {
                                            const on = vertoReqCurrencies.includes(cur);
                                            return (
                                              <button
                                                key={cur}
                                                type="button"
                                                onClick={() =>
                                                  setVertoReqCurrencies((prev) =>
                                                    prev.includes(cur)
                                                      ? prev.length > 1
                                                        ? prev.filter((c) => c !== cur)
                                                        : prev
                                                      : [...prev, cur]
                                                  )
                                                }
                                                className={`px-2 py-1 rounded border text-[11px] font-mono-num font-semibold cursor-pointer ${
                                                  on
                                                    ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                                                    : 'bg-white border-[#E4E7EC] text-[#64748B]'
                                                }`}
                                              >
                                                {cur}
                                              </button>
                                            );
                                          })}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={vertoBusy}
                                            onClick={() => void handleVertoRequest(t)}
                                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50"
                                          >
                                            {vAcc ? 'Update account request' : 'Request Verto account'}
                                          </button>
                                          {vAcc && (
                                            <>
                                              <button
                                                type="button"
                                                disabled={vertoBusy}
                                                onClick={() => void handleVertoReview(t, 'approve_tc')}
                                                className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                                              >
                                                Approve T&amp;C
                                              </button>
                                              <button
                                                type="button"
                                                disabled={vertoBusy}
                                                onClick={() => void handleVertoReview(t, 'activate')}
                                                className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                                              >
                                                Activate
                                              </button>
                                              <button
                                                type="button"
                                                disabled={vertoBusy}
                                                onClick={() => void handleVertoReview(t, 'suspend')}
                                                className="px-2.5 py-1.5 text-xs font-medium text-[#B45309] bg-white border border-[#E4E7EC] hover:border-[#F59E0B] rounded-lg cursor-pointer"
                                              >
                                                Suspend
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                              {suspendingTenant?.id === t.id && (
                                <tr className="bg-[#FFFBEB]/80 border-b border-[#FDE68A]">
                                  <td colSpan={9} className="py-3 px-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs font-semibold text-[#92400E]">
                                          Suspend {t.businessName}?
                                        </p>
                                        <p className="text-[11px] text-[#B45309]">
                                          Users will be blocked from signing in until reactivated. Workspace data stays safe.
                                        </p>
                                      </div>
                                      <input
                                        type="text"
                                        value={suspendReason}
                                        onChange={(e) => setSuspendReason(e.target.value)}
                                        placeholder="Reason shown on login screen"
                                        className="sm:w-64 px-3 py-1.5 text-xs bg-white border border-[#FCD34D] rounded-lg focus:outline-none focus:border-[#B45309]"
                                      />
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => setSuspendingTenant(null)}
                                          className="px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleConfirmSuspend}
                                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg cursor-pointer"
                                        >
                                          Confirm suspend
                                        </button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                              </Fragment>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* PROVISION NEW TENANT */}
              {activeTab === 'provision' && (
                <form
                  onSubmit={(e) => handleProvision(e, false)}
                  className="max-w-3xl space-y-6"
                >
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                      Provision new tenant
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Create an isolated workspace for any sector with its template, owner account,
                      WhatsApp mode, storage quota, and starting plan.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
                    {/* 1. Sector & identity */}
                    <section className="space-y-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                          1. Sector &amp; identity
                        </h2>
                        {selectedProvTemplate && (
                          <span className="text-[11px] font-medium text-[#0F5C4D]">
                            {selectedProvTemplate.name}
                          </span>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Sector template
                          </label>
                          <select
                            value={provTemplateId}
                            onChange={(e) => {
                              const tid = e.target.value;
                              setProvTemplateId(tid);
                              const matched = sectorTemplates.find((t) => t.id === tid);
                              if (matched) {
                                setProvSector(matched.baseSector);
                                setProvPlan(matched.baseSector === 'school' ? 'school' : 'salon');
                                if (
                                  matched.id !== 'tpl_school_default' &&
                                  matched.id !== 'tpl_salon_default'
                                ) {
                                  setProvSeedSample(false);
                                }
                              }
                            }}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="">
                              Default ({provSector === 'school' ? 'School / Crèche' : 'Salon / Booking'})
                            </option>
                            {sectorTemplates
                              .filter((t) => t.enabled)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.category.replace('_', ' ')})
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Base engine
                          </label>
                          <select
                            value={provSector}
                            onChange={(e) => {
                              const s = e.target.value as Sector;
                              setProvSector(s);
                              setProvPlan(s === 'school' ? 'school' : 'salon');
                              if (selectedProvTemplate && selectedProvTemplate.baseSector !== s) {
                                setProvTemplateId('');
                              }
                            }}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="school">Roster / Program</option>
                            <option value="salon">Booking / Service</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-1">
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Country &amp; compliance
                          </label>
                          <select
                            value={provCountry}
                            onChange={(e) => {
                              const c = e.target.value as CountryCode;
                              setProvCountry(c);
                              setProvWhatsapp(c === 'UG' ? '+256 ' : '+27 ');
                            }}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="ZA">South Africa (ZAR · POPIA)</option>
                            <option value="UG">Uganda (UGX · DPPA)</option>
                          </select>
                        </div>
                        <div className="sm:col-span-1">
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            {selectedProvTemplate
                              ? `${selectedProvTemplate.name} name`
                              : 'Organization name'}
                          </label>
                          <input
                            type="text"
                            required
                            value={provName}
                            onChange={(e) => setProvName(e.target.value)}
                            placeholder={provOrgPlaceholder}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Custom domain (optional)
                          </label>
                          <input
                            type="text"
                            value={provDomain}
                            onChange={(e) => setProvDomain(e.target.value)}
                            placeholder={provDomainPlaceholder}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                      </div>
                    </section>

                    {/* 2. Owner account & WhatsApp */}
                    <section className="border-t border-[#F1F5F9] pt-5 space-y-4">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        2. Owner account &amp; WhatsApp
                      </h2>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Owner full name
                          </label>
                          <input
                            type="text"
                            required
                            value={provOwnerName}
                            onChange={(e) => setProvOwnerName(e.target.value)}
                            placeholder="e.g. Thandi Dlamini"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Owner login email
                          </label>
                          <input
                            type="email"
                            required
                            value={provOwnerEmail}
                            onChange={(e) => setProvOwnerEmail(e.target.value)}
                            placeholder="owner@business.co.za"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            WhatsApp number
                          </label>
                          <input
                            type="tel"
                            required
                            value={provWhatsapp}
                            onChange={(e) => setProvWhatsapp(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Initial owner password (optional, min 6 chars)
                          </label>
                          <input
                            type="password"
                            minLength={6}
                            value={provOwnerPassword}
                            onChange={(e) => setProvOwnerPassword(e.target.value)}
                            placeholder="Leave blank to set later"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-[#334155]">
                          Default WhatsApp mode
                        </label>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {(
                            [
                              {
                                id: 'number' as const,
                                title: 'Own WhatsApp number',
                                desc: 'One-tap wa.me links with zero API setup required.',
                              },
                              {
                                id: 'cloud_api' as const,
                                title: 'Own WhatsApp Business API',
                                desc: 'Tenant connects their Meta Cloud API keys under Setup.',
                              },
                            ] as const
                          ).map((opt) => {
                            const active = provWhatsappMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setProvWhatsappMode(opt.id)}
                                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                                  active
                                    ? 'border-[#0F5C4D] bg-[#EAF3F1]/60'
                                    : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                                }`}
                              >
                                <MessageCircle
                                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                                    active ? 'text-[#0F5C4D]' : 'text-[#64748B]'
                                  }`}
                                />
                                <div>
                                  <p className="text-xs font-semibold text-[#0F172A]">{opt.title}</p>
                                  <p className="text-[11px] text-[#64748B] mt-0.5">{opt.desc}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </section>

                    {/* 3. Plan, capacity & storage */}
                    <section className="border-t border-[#F1F5F9] pt-5 space-y-4">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        3. Plan, capacity &amp; storage
                      </h2>
                      <div className="grid sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Plan tier
                          </label>
                          <select
                            value={provPlan}
                            onChange={(e) => setProvPlan(e.target.value as PlanTier)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="free">Starter Free</option>
                            <option value="pilot">90-day Pilot</option>
                            <option value={provSector === 'school' ? 'school' : 'salon'}>
                              {selectedProvTemplate
                                ? `${selectedProvTemplate.name} Paid`
                                : provSector === 'school'
                                  ? 'Roster / School Paid'
                                  : 'Booking / Growth Paid'}
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Initial status
                          </label>
                          <select
                            value={provStatus}
                            onChange={(e) => setProvStatus(e.target.value as TenantStatus)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            <option value="active">Active</option>
                            <option value="trial">Trial / Pilot</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            DAM storage quota
                          </label>
                          <select
                            value={provDamPlan}
                            onChange={(e) => setProvDamPlan(e.target.value as DamStoragePlan)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            {DAM_STORAGE_PLANS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label} ({p.quotaLabel})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        {provSector === 'school' ? (
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              {provTerm ? `${provTerm.customerLabel} size band` : 'Roster size band'}
                            </label>
                            <select
                              value={provSize}
                              onChange={(e) =>
                                setProvSize(
                                  e.target.value as 'starter' | 'small' | 'growth' | 'campus'
                                )
                              }
                              className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                            >
                              <option value="starter">
                                Starter (up to 30 {provTerm ? provTerm.customerLabel.toLowerCase() + 's' : 'records'})
                              </option>
                              <option value="small">
                                Small (31–120 {provTerm ? provTerm.customerLabel.toLowerCase() + 's' : 'records'})
                              </option>
                              <option value="growth">
                                Growing (121–300 {provTerm ? provTerm.customerLabel.toLowerCase() + 's' : 'records'})
                              </option>
                              <option value="campus">
                                Large (300+ {provTerm ? provTerm.customerLabel.toLowerCase() + 's' : 'records'})
                              </option>
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              {provTerm ? `${provTerm.resourceLabel} count` : 'Active units / staff / chairs'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={provChairs}
                              onChange={(e) => setProvChairs(Number(e.target.value) || 2)}
                              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Trial duration (days)
                          </label>
                          <input
                            type="number"
                            min={7}
                            max={365}
                            value={provTrialDays}
                            onChange={(e) => setProvTrialDays(Number(e.target.value) || 90)}
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Internal admin notes
                        </label>
                        <textarea
                          rows={2}
                          value={provNotes}
                          onChange={(e) => setProvNotes(e.target.value)}
                          placeholder="Onboarding context, sales contact, or SLA notes…"
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </div>

                      <label
                        className={`flex items-center gap-2 text-xs ${
                          isCustomProvTemplate
                            ? 'text-[#94A3B8] cursor-not-allowed'
                            : 'text-[#475569] cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isCustomProvTemplate}
                          checked={!isCustomProvTemplate && provSeedSample}
                          onChange={(e) => setProvSeedSample(e.target.checked)}
                          className="accent-[#0F5C4D]"
                        />
                        {isCustomProvTemplate
                          ? `Starter resources & catalog will be seeded cleanly from "${selectedProvTemplate?.name}".`
                          : provSector === 'school'
                            ? 'Pre-seed starter sample records (roster, attendance & fee invoices)'
                            : 'Pre-seed starter sample records (clients, services & bookings)'}
                      </label>
                    </section>

                    {/* Live summary */}
                    <div className="rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] px-4 py-3 text-xs text-[#475569] flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-semibold text-[#0F172A]">Summary:</span>
                      <span>
                        {selectedProvTemplate
                          ? selectedProvTemplate.name
                          : provSector === 'school'
                            ? 'Roster / School'
                            : 'Booking / Service'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {provCountry === 'UG' ? 'UGX · DPPA' : 'ZAR · POPIA'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        WhatsApp: {provWhatsappMode === 'cloud_api' ? 'Business API' : 'Own number'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{provDamPlan.replace('_', ' ')}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={provisioning}
                        className="px-5 py-2.5 bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        {provisioning ? 'Provisioning…' : 'Create tenant'}
                      </button>
                      <button
                        type="button"
                        disabled={provisioning}
                        onClick={(e) => handleProvision(e, true)}
                        className="px-4 py-2.5 bg-[#EAF3F1] hover:bg-[#DCECE8] text-[#0F5C4D] text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        Create &amp; open workspace
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* SECTOR TEMPLATES, MODULES & ROLES */}
              {activeTab === 'templates' && (
                <SuperAdminTemplatesPanel
                  tenants={tenants}
                  onRefreshPlatform={refreshAll}
                  onNotify={onNotify}
                />
              )}

              {/* USERS & ACCESS */}
              {activeTab === 'users' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                      Users &amp; access
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Assign tenant owners, bursars, clerks, or staff across all workspaces and
                      control sign-in credentials.
                    </p>
                  </div>

                  {/* Add User Form */}
                  <form
                    onSubmit={handleCreateUser}
                    className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid sm:grid-cols-6 gap-3 items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Tenant
                      </label>
                      <select
                        required
                        value={newUserTenantId}
                        onChange={(e) => setNewUserTenantId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                      >
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.businessName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Full name
                      </label>
                      <input
                        type="text"
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Jane Doe"
                        className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="jane@school.co.za"
                        className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Role
                      </label>
                      <select
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value as StaffRoleKey)}
                        className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                      >
                        <option value="owner">Owner / Principal</option>
                        <option value="manager">Bursar / Manager</option>
                        <option value="clerk">Front desk / Clerk</option>
                        <option value="staff">Teacher / Stylist</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Password (opt)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="password"
                          minLength={6}
                          value={newUserPassword}
                          onChange={(e) => setNewUserPassword(e.target.value)}
                          placeholder="Min 6"
                          className="w-full min-w-0 px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                        />
                        <button
                          type="submit"
                          disabled={addingUser}
                          className="px-3 py-2 bg-[#0F5C4D] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </form>

                  <div className="relative max-w-sm">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Filter users by name, email, or tenant…"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                    />
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                            <th className="py-2.5 px-4 font-medium">User</th>
                            <th className="py-2.5 px-4 font-medium">Tenant</th>
                            <th className="py-2.5 px-4 font-medium">Role</th>
                            <th className="py-2.5 px-4 font-medium">Login</th>
                            <th className="py-2.5 px-4 font-medium">Status</th>
                            <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.map((u) => (
                            <tr
                              key={u.id}
                              className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F7F8FA]/60"
                            >
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#0F172A]">{u.name}</p>
                                <p className="text-[11px] text-[#64748B]">{u.email}</p>
                              </td>
                              <td className="py-3 px-4 text-[#334155]">{u.tenantName}</td>
                              <td className="py-3 px-4">
                                <select
                                  value={u.role}
                                  onChange={(e) =>
                                    handleUpdateUser(
                                      u.id,
                                      { role: e.target.value as StaffRoleKey },
                                      `Updated role for ${u.email}.`
                                    )
                                  }
                                  className="px-2 py-1 text-xs border border-[#E4E7EC] rounded-md bg-white"
                                >
                                  <option value="owner">Owner</option>
                                  <option value="manager">Manager</option>
                                  <option value="clerk">Clerk</option>
                                  <option value="staff">Staff</option>
                                </select>
                              </td>
                              <td className="py-3 px-4 text-[#64748B]">
                                {u.hasPassword ? 'Password set' : 'No password yet'}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-medium capitalize ${
                                    u.status === 'active' ? 'text-[#0F5C4D]' : 'text-[#B91C1C]'
                                  }`}
                                >
                                  {u.status}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  {pwUserId === u.id ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="password"
                                        minLength={6}
                                        value={pwDraft}
                                        onChange={(e) => setPwDraft(e.target.value)}
                                        placeholder="New pw (6+)"
                                        className="w-28 px-2 py-1 text-xs border border-[#E4E7EC] rounded-md"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateUser(
                                            u.id,
                                            { password: pwDraft },
                                            `Updated password for ${u.email}.`
                                          )
                                        }
                                        className="px-2 py-1 bg-[#0F5C4D] text-white rounded-md cursor-pointer"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPwUserId(null);
                                          setPwDraft('');
                                        }}
                                        className="px-1.5 py-1 text-[#64748B] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPwUserId(u.id);
                                        setPwDraft('');
                                      }}
                                      className="px-2 py-1 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] rounded-md cursor-pointer"
                                    >
                                      Set password
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateUser(
                                        u.id,
                                        { status: u.status === 'active' ? 'disabled' : 'active' },
                                        `${u.status === 'active' ? 'Disabled' : 'Enabled'} ${u.email}.`
                                      )
                                    }
                                    className="px-2 py-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] border border-[#E4E7EC] rounded-md cursor-pointer"
                                  >
                                    {u.status === 'active' ? 'Disable' : 'Enable'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u)}
                                    title="Remove user"
                                    className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* BILLING & MRR */}
              {activeTab === 'billing' && metrics && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                      Billing &amp; MRR
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Recurring revenue grouped by currency, active pilot expirations, and plan
                      distribution across all tenants.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">South Africa MRR</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                        {formatMoney(metrics.mrrZar, 'ZAR')}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Annualized run rate: {formatMoney(metrics.mrrZar * 12, 'ZAR')}
                      </p>
                    </div>
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Uganda MRR</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                        {formatMoney(metrics.mrrUgx, 'UGX')}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Annualized run rate: {formatMoney(metrics.mrrUgx * 12, 'UGX')}
                      </p>
                    </div>
                    <div className="p-5 bg-white border border-[#E4E7EC] rounded-xl">
                      <p className="text-xs text-[#64748B]">Active trials / pilots</p>
                      <p className="font-display text-3xl font-bold font-mono-num text-[#0F172A] mt-1">
                        {metrics.trialTenants}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Convert to paid plans inside Tenants
                      </p>
                    </div>
                  </div>

                  <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E4E7EC]">
                      <h2 className="text-sm font-semibold text-[#0F172A]">
                        Revenue breakdown by tenant
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                            <th className="py-2.5 px-4 font-medium">Tenant</th>
                            <th className="py-2.5 px-4 font-medium">Plan</th>
                            <th className="py-2.5 px-4 font-medium">Status</th>
                            <th className="py-2.5 px-4 font-medium">Pilot ends</th>
                            <th className="py-2.5 px-4 font-medium">DAM Tier</th>
                            <th className="py-2.5 px-4 font-medium text-right">Monthly MRR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tenants.map((t) => (
                            <tr key={t.id} className="border-b border-[#F1F5F9] last:border-0">
                              <td className="py-3 px-4 font-medium text-[#0F172A]">
                                {t.businessName}
                              </td>
                              <td className="py-3 px-4 capitalize text-[#334155]">{t.plan}</td>
                              <td className="py-3 px-4 capitalize text-[#334155]">{t.status}</td>
                              <td className="py-3 px-4 font-mono-num text-[#64748B]">
                                {t.pilotEndsAt || '—'}
                              </td>
                              <td className="py-3 px-4 text-[#64748B]">
                                {DAM_STORAGE_PLANS.find((p) => p.id === t.damStoragePlan)?.quotaLabel ??
                                  t.damStoragePlan}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F172A]">
                                {formatMoney(t.monthlyMrr, t.mrrCurrency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* AUDIT LOG */}
              {activeTab === 'audit' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                        Audit log
                      </h1>
                      <p className="text-xs text-[#64748B] mt-1">
                        Chronological trail of logins, tenant provisioning, plan changes,
                        suspensions, and workspace access.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Filter audit events…"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                            <th className="py-2.5 px-4 font-medium">Timestamp</th>
                            <th className="py-2.5 px-4 font-medium">Action</th>
                            <th className="py-2.5 px-4 font-medium">Actor</th>
                            <th className="py-2.5 px-4 font-medium">Tenant</th>
                            <th className="py-2.5 px-4 font-medium">Detail</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAudit.map((entry) => (
                            <tr key={entry.id} className="border-b border-[#F1F5F9] last:border-0">
                              <td className="py-2.5 px-4 font-mono-num text-[#64748B] whitespace-nowrap">
                                {entry.timestamp.slice(0, 19).replace('T', ' ')}
                              </td>
                              <td className="py-2.5 px-4 font-mono-num font-medium text-[#0F5C4D] whitespace-nowrap">
                                {entry.action}
                              </td>
                              <td className="py-2.5 px-4 text-[#334155]">{entry.actorEmail}</td>
                              <td className="py-2.5 px-4 text-[#334155]">
                                {entry.targetTenantName || '—'}
                              </td>
                              <td className="py-2.5 px-4 text-[#475569]">{entry.detail}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* APIs & GATEWAYS (DOMAINS, PAYMENTS, SYSTEM APIs, METERED BILLING) */}
              {activeTab === 'infrastructure' && (
                <SuperAdminInfraPanel tenants={tenants} onNotify={onNotify} />
              )}

              {/* PLATFORM SETTINGS */}
              {activeTab === 'settings' && settingsDraft && (
                <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                      Platform settings
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Global defaults applied when new tenants sign up or are provisioned.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Platform brand name
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.platformName}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, platformName: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Support email
                        </label>
                        <input
                          type="email"
                          value={settingsDraft.supportEmail}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Support WhatsApp
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.supportWhatsapp}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, supportWhatsapp: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Default trial length (days)
                        </label>
                        <input
                          type="number"
                          min={7}
                          max={365}
                          value={settingsDraft.defaultTrialDays}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultTrialDays: Number(e.target.value) || 90,
                            })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Default country
                        </label>
                        <select
                          value={settingsDraft.defaultCountry}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultCountry: e.target.value as CountryCode,
                            })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white"
                        >
                          <option value="ZA">South Africa (ZAR)</option>
                          <option value="UG">Uganda (UGX)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Default DAM quota
                        </label>
                        <select
                          value={settingsDraft.defaultDamPlan}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultDamPlan: e.target.value as DamStoragePlan,
                            })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white"
                        >
                          {DAM_STORAGE_PLANS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label} ({p.quotaLabel})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Global maintenance banner (optional)
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.maintenanceBanner}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, maintenanceBanner: e.target.value })
                        }
                        placeholder="Leave blank to hide banner"
                        className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={settingsDraft.allowSelfSignup}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, allowSelfSignup: e.target.checked })
                        }
                        className="accent-[#0F5C4D]"
                      />
                      Allow self-service tenant signup on the login page
                    </label>

                    <div className="pt-2">
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-[#0F5C4D] hover:bg-[#0B473C] text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        Save platform settings
                      </button>
                    </div>
                  </div>

                  {/* Optional Super Admin access lock card */}
                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Lock className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                        <div>
                          <h2 className="text-sm font-semibold text-[#0F172A]">
                            Super Admin password lock
                          </h2>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            {platformStatus?.envPasscodeConfigured
                              ? 'Managed via SUPER_ADMIN_PASSCODE in environment secrets.'
                              : platformStatus?.hasSuperAdminClaimed
                              ? `Password protection is enabled for ${platformStatus.defaultSuperAdminEmail}.`
                              : 'Currently open in preview mode with no password required. Set a password here or add SUPER_ADMIN_PASSCODE in Settings → Secrets before sharing publicly.'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          platformStatus?.envPasscodeConfigured || platformStatus?.hasSuperAdminClaimed
                            ? 'text-[#0F5C4D]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {platformStatus?.envPasscodeConfigured || platformStatus?.hasSuperAdminClaimed
                          ? 'Locked'
                          : 'Open preview'}
                      </span>
                    </div>

                    {!platformStatus?.envPasscodeConfigured && (
                      <div className="grid sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Super Admin email
                          </label>
                          <input
                            type="email"
                            value={lockEmail}
                            onChange={(e) => setLockEmail(e.target.value)}
                            placeholder="you@domain.com"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            New password (min 8 chars)
                          </label>
                          <input
                            type="password"
                            minLength={8}
                            value={lockPassword}
                            onChange={(e) => setLockPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            disabled={lockingPassword || lockPassword.length < 8}
                            onClick={handleLockSuperAdminPassword}
                            className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] disabled:opacity-50 rounded-lg cursor-pointer"
                          >
                            {lockingPassword
                              ? 'Saving password…'
                              : platformStatus?.hasSuperAdminClaimed
                              ? 'Update Super Admin password'
                              : 'Enable password lock'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {showMigrationModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
          onClick={() => setShowMigrationModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E4E7EC] shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#0F172A]">
                Cloud database migration
              </span>
              <button
                type="button"
                onClick={() => setShowMigrationModal(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA] rounded-lg cursor-pointer"
                aria-label="Close database migration dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <DatabaseMigrationPanel onNotify={onNotify} compact />
          </div>
        </div>
      )}
    </div>
  );
}
