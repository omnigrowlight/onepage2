import type { OmniGrowData, StaffRoleKey } from '../types/omnigrow';
import type {
  DomainAvailabilityResult,
  DomainRegistrarInput,
  DomainRegistrarPublic,
  EnhanceHostingInput,
  EnhanceHostingPublic,
  EnhanceSiteConfigResponse,
  EnhanceSiteProvisionResponse,
  ManualUsageEventInput,
  PaymentGatewayInput,
  PaymentGatewayPublic,
  PlatformInfraPublic,
  PlatformSettings,
  ProvisionTenantInput,
  RateCardInput,
  RateCardItem,
  SaasAuditEntry,
  SaasAuthSession,
  SaasMetrics,
  SaasStatus,
  SaasUser,
  SystemApiInput,
  SystemApiPublic,
  TenantSummary,
  TenantUserRecord,
  UsageLedgerEvent,
  UsageLedgerResponse,
} from '../types/saas';
import type {
  EnhanceWpStatus,
  PushWpDeployInput,
  PushWpDeployResponse,
  WpDeployKind,
  WpDeploymentSummary,
} from '../types/wpDeploy';
import type {
  DocsBlueprintResponse,
  DocsHostingCatalogResponse,
  DocsHostingInstanceSummary,
  DocsInstanceAction,
  ProvisionDocsInput,
  ProvisionDocsResponse,
} from '../types/docsHosting';
import type {
  WooStoreConfigPublic,
  WooSyncItem,
  WooSyncLogEntry,
  WooSyncLogFilter,
  WooSyncLogsResponse,
  WooSyncRunResult,
} from '../types/wooSync';
import type {
  ApplySectorTemplateInput,
  SectorTemplate,
  SectorTemplateInput,
} from '../types/sectorTemplates';

// Session token lives in sessionStorage: it survives a page refresh and is cleared when the tab closes.
const TOKEN_KEY = 'omnigrow_session';

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

let memoryToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage blocked: the session lasts until refresh.
  }
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }
  if (!res.ok) {
    const msg = typeof json.error === 'string' ? json.error : `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export interface WpSyncStatus {
  linked: boolean;
  lastSeenAt?: string;
  latestVersion?: string;
  inSync?: boolean;
  report?: {
    wpVersion: string;
    themeSlug: string;
    message: string;
    conflicts: string[];
    plugins: Array<{ slug: string; name: string; version: string; active: boolean }>;
  };
}

export const saasApi = {
  getStatus: () => apiFetch<SaasStatus>('/api/saas/status'),

  enterPreviewSuperAdmin: (payload?: { email?: string; name?: string }) =>
    apiFetch<SaasAuthSession>('/api/saas/auth/enter-preview', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  setSuperAdminPassword: (payload: { email: string; name?: string; password: string }) =>
    apiFetch<{ ok: boolean; email: string }>('/api/saas/auth/set-super-admin-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bootstrapSuperAdmin: (payload: { email: string; name: string; password: string }) =>
    apiFetch<SaasAuthSession>('/api/saas/auth/bootstrap-super-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string; mode?: 'super_admin' | 'tenant' | 'any' }) =>
    apiFetch<SaasAuthSession>('/api/saas/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signup: (payload: ProvisionTenantInput) =>
    apiFetch<{ session: SaasAuthSession; tenant: TenantSummary; workspace: OmniGrowData }>(
      '/api/saas/auth/signup',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/saas/auth/logout', { method: 'POST' }),

  me: () => apiFetch<{ user: SaasUser }>('/api/saas/auth/me'),

  listTenants: () =>
    apiFetch<{ tenants: TenantSummary[]; metrics: SaasMetrics }>('/api/saas/tenants'),

  provisionTenant: (payload: ProvisionTenantInput) =>
    apiFetch<{ tenant: TenantSummary; workspace: OmniGrowData }>('/api/saas/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTenant: (
    tenantId: string,
    patch: Partial<{
      businessName: string;
      ownerName: string;
      ownerEmail: string;
      whatsappNumber: string;
      plan: TenantSummary['plan'];
      status: TenantSummary['status'];
      damStoragePlan: TenantSummary['damStoragePlan'];
      estimatedSize: TenantSummary['estimatedSize'];
      chairCount: number;
      domain: string;
      pilotEndsAt: string;
      notes: string;
      suspendedReason: string;
    }>
  ) =>
    apiFetch<{ tenant: TenantSummary }>(`/api/saas/tenants/${encodeURIComponent(tenantId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteTenant: (tenantId: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/tenants/${encodeURIComponent(tenantId)}`, {
      method: 'DELETE',
    }),

  getWorkspace: (tenantId: string) =>
    apiFetch<{ tenant: TenantSummary; workspace: OmniGrowData | null }>(
      `/api/saas/workspaces/${encodeURIComponent(tenantId)}`
    ),

  saveWorkspace: (tenantId: string, workspace: OmniGrowData) =>
    apiFetch<{ tenant: TenantSummary; ok: boolean }>(
      `/api/saas/workspaces/${encodeURIComponent(tenantId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ workspace }),
      }
    ),

  listUsers: (tenantId?: string) =>
    apiFetch<{ users: TenantUserRecord[] }>(
      tenantId
        ? `/api/saas/tenants/${encodeURIComponent(tenantId)}/users`
        : '/api/saas/users'
    ),

  createUser: (
    tenantId: string,
    payload: { name: string; email: string; role: StaffRoleKey; password?: string }
  ) =>
    apiFetch<{ user: TenantUserRecord }>(
      `/api/saas/tenants/${encodeURIComponent(tenantId)}/users`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateUser: (
    userId: string,
    patch: Partial<{ name: string; role: StaffRoleKey; status: 'active' | 'disabled'; password: string }>
  ) =>
    apiFetch<{ user: TenantUserRecord }>(`/api/saas/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteUser: (userId: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  listAudit: () => apiFetch<{ audit: SaasAuditEntry[] }>('/api/saas/audit'),

  getSettings: () => apiFetch<{ settings: PlatformSettings }>('/api/saas/settings'),

  updateSettings: (patch: Partial<PlatformSettings>) =>
    apiFetch<{ settings: PlatformSettings }>('/api/saas/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  exportPlatformBackup: () =>
    apiFetch<{ exportedAt: string; platformSettings: PlatformSettings; tenants: TenantSummary[]; users: TenantUserRecord[]; audit: SaasAuditEntry[] }>(
      '/api/saas/export'
    ),

  getMigrationSnapshot: () =>
    apiFetch<{
      exportedAt: string;
      scope: 'platform' | 'tenant';
      platformSettings: {
        platformName: string;
        supportEmail: string;
        supportWhatsapp: string;
        defaultCountry: string;
        defaultTrialDays: number;
        allowSelfSignup: boolean;
        maintenanceBanner: string;
        defaultDamPlan: string;
      } | null;
      tenants: Array<{
        id: string;
        slug: string;
        businessName: string;
        sector: string;
        country: string;
        plan: string;
        status: string;
        ownerName: string;
        ownerEmail: string;
        whatsappNumber: string;
        domain: string;
        estimatedSize: string;
        damStoragePlan: string;
        pilotEndsAt?: string;
        chairCount?: number;
        suspendedReason?: string;
        notes: string;
        sourceCreatedAt: string;
        sourceUpdatedAt: string;
      }>;
      workspaces: Record<string, OmniGrowData>;
      users: Array<{
        id: string;
        tenantId: string;
        name: string;
        email: string;
        role: string;
        status: 'active' | 'disabled';
        sourceCreatedAt: string;
      }>;
      sectorTemplates: Array<{
        id: string;
        slug: string;
        name: string;
        category: string;
        tagline: string;
        description: string;
        baseSector: string;
        enabled: boolean;
        isBuiltIn: boolean;
        terminology: Record<string, unknown>;
        reservationConfig: Record<string, unknown>;
        billingConfig: Record<string, unknown>;
        enabledModules: Record<string, unknown>;
        roles: Record<string, unknown>[];
        wizardSteps: Record<string, unknown>[];
        sourceCreatedAt: string;
        sourceUpdatedAt: string;
      }>;
      audit: Array<{
        id: string;
        timestamp: string;
        actorEmail: string;
        actorRole: string;
        action: string;
        targetTenantId: string;
        targetTenantName: string;
        detail: string;
      }>;
      diskFiles: Array<{
        file: string;
        exists: boolean;
        bytes: number;
        migratable: boolean;
        purpose: string;
      }>;
    }>('/api/saas/migration-snapshot'),

  getInfra: () => apiFetch<PlatformInfraPublic>('/api/saas/infra'),

  createRegistrar: (payload: DomainRegistrarInput) =>
    apiFetch<{ registrar: DomainRegistrarPublic }>('/api/saas/infra/registrars', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRegistrar: (id: string, patch: Partial<DomainRegistrarInput>) =>
    apiFetch<{ registrar: DomainRegistrarPublic }>(
      `/api/saas/infra/registrars/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  deleteRegistrar: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/infra/registrars/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  testRegistrar: (id: string) =>
    apiFetch<{ ok: boolean; message: string; registrar: DomainRegistrarPublic }>(
      `/api/saas/infra/registrars/${encodeURIComponent(id)}/test`,
      { method: 'POST' }
    ),

  checkDomainAvailability: (domain: string) =>
    apiFetch<DomainAvailabilityResult>('/api/saas/infra/domains/check', {
      method: 'POST',
      body: JSON.stringify({ domain }),
    }),

  updateEnhance: (patch: Partial<EnhanceHostingInput>) =>
    apiFetch<{ enhance: EnhanceHostingPublic }>('/api/saas/infra/enhance', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  testEnhance: () =>
    apiFetch<{ ok: boolean; message: string; enhance: EnhanceHostingPublic }>(
      '/api/saas/infra/enhance/test',
      { method: 'POST' }
    ),

  createPaymentGateway: (payload: PaymentGatewayInput) =>
    apiFetch<{ gateway: PaymentGatewayPublic }>('/api/saas/infra/gateways', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePaymentGateway: (id: string, patch: Partial<PaymentGatewayInput>) =>
    apiFetch<{ gateway: PaymentGatewayPublic }>(
      `/api/saas/infra/gateways/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  deletePaymentGateway: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/infra/gateways/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  testPaymentGateway: (id: string) =>
    apiFetch<{ ok: boolean; message: string; gateway: PaymentGatewayPublic }>(
      `/api/saas/infra/gateways/${encodeURIComponent(id)}/test`,
      { method: 'POST' }
    ),

  createSystemApi: (payload: SystemApiInput) =>
    apiFetch<{ api: SystemApiPublic }>('/api/saas/infra/apis', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSystemApi: (id: string, patch: Partial<SystemApiInput>) =>
    apiFetch<{ api: SystemApiPublic }>(
      `/api/saas/infra/apis/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  deleteSystemApi: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/infra/apis/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  testSystemApi: (id: string) =>
    apiFetch<{ ok: boolean; message: string; api: SystemApiPublic }>(
      `/api/saas/infra/apis/${encodeURIComponent(id)}/test`,
      { method: 'POST' }
    ),

  createRateCard: (payload: RateCardInput) =>
    apiFetch<{ rateCard: RateCardItem }>('/api/saas/infra/rate-cards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRateCard: (id: string, patch: Partial<RateCardInput>) =>
    apiFetch<{ rateCard: RateCardItem }>(
      `/api/saas/infra/rate-cards/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  deleteRateCard: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/saas/infra/rate-cards/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getUsageLedger: (month?: string, tenantId?: string) => {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (tenantId) params.set('tenantId', tenantId);
    const qs = params.toString();
    return apiFetch<UsageLedgerResponse>(`/api/saas/usage${qs ? `?${qs}` : ''}`);
  },

  logManualUsageEvent: (payload: ManualUsageEventInput) =>
    apiFetch<{ event: UsageLedgerEvent }>('/api/saas/usage/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markUsageBilled: (payload: { eventIds?: string[]; tenantId?: string; month?: string; billed?: boolean }) =>
    apiFetch<{ updatedCount: number }>('/api/saas/usage/mark-billed', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportUsageCsv: async (month?: string): Promise<string> => {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    const qs = params.toString();
    const headers = new Headers();
    if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`);
    const res = await fetch(`/api/saas/usage/export.csv${qs ? `?${qs}` : ''}`, { headers });
    if (!res.ok) {
      throw new Error(`CSV export failed (${res.status})`);
    }
    return res.text();
  },

  getEnhanceWpStatus: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<EnhanceWpStatus>(`/api/saas/enhance/wp/status${qs}`);
  },

  listWpDeployments: (params?: { tenantSlug?: string; kind?: WpDeployKind }) => {
    const sp = new URLSearchParams();
    if (params?.tenantSlug) sp.set('tenantSlug', params.tenantSlug);
    if (params?.kind) sp.set('kind', params.kind);
    const qs = sp.toString();
    return apiFetch<{ deployments: WpDeploymentSummary[] }>(
      `/api/saas/enhance/wp/deployments${qs ? `?${qs}` : ''}`
    );
  },

  getWpDeploymentFile: (deploymentId: string, filePath: string) =>
    apiFetch<{ path: string; content: string; version: string }>(
      `/api/saas/enhance/wp/deployments/${encodeURIComponent(deploymentId)}/file?path=${encodeURIComponent(filePath)}`
    ),

  pushWpDeploy: (payload: PushWpDeployInput) =>
    apiFetch<PushWpDeployResponse>('/api/saas/enhance/wp/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rollbackWpDeploy: (payload: {
    deploymentId: string;
    note?: string;
    autoHealthCheck?: boolean;
  }) =>
    apiFetch<PushWpDeployResponse>('/api/saas/enhance/wp/rollback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getWpSyncStatus: (tenantSlug: string, domain: string) =>
    apiFetch<WpSyncStatus>(`/api/saas/wp-sync/status?${new URLSearchParams({ tenantSlug, domain })}`),

  createWpSyncKey: (tenantSlug: string, domain: string) =>
    apiFetch<{ key: string }>('/api/saas/wp-sync/keys', {
      method: 'POST',
      body: JSON.stringify({ tenantSlug, domain }),
    }),

  getDocsHostingCatalog: () =>
    apiFetch<DocsHostingCatalogResponse>('/api/saas/enhance/docs/catalog'),

  listDocsHostingInstances: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<{ instances: DocsHostingInstanceSummary[] }>(
      `/api/saas/enhance/docs/instances${qs}`
    );
  },

  provisionDocsHosting: (payload: ProvisionDocsInput) =>
    apiFetch<ProvisionDocsResponse>('/api/saas/enhance/docs/provision', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runDocsHostingAction: (instanceId: string, action: DocsInstanceAction) =>
    apiFetch<{ instance: DocsHostingInstanceSummary; message: string }>(
      `/api/saas/enhance/docs/instances/${encodeURIComponent(instanceId)}/action`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  getDocsHostingBlueprint: (instanceId: string) =>
    apiFetch<DocsBlueprintResponse>(
      `/api/saas/enhance/docs/instances/${encodeURIComponent(instanceId)}/blueprint`
    ),

  getWooStatus: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<WooStoreConfigPublic>(`/api/saas/woo/status${qs}`);
  },

  saveWooConfig: (payload: {
    tenantSlug?: string;
    storeUrl?: string;
    consumerKey?: string;
    consumerSecret?: string;
    webhookSecret?: string;
    enabled?: boolean;
  }) =>
    apiFetch<WooStoreConfigPublic>('/api/saas/woo/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testWooConnection: (tenantSlug?: string) =>
    apiFetch<{ ok: boolean; message: string }>('/api/saas/woo/test', {
      method: 'POST',
      body: JSON.stringify({ tenantSlug }),
    }),

  syncWooProducts: (payload: { tenantSlug?: string; items: WooSyncItem[] }) =>
    apiFetch<WooSyncRunResult>('/api/saas/woo/products/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getWooSyncLogs: (tenantSlug?: string, filter: WooSyncLogFilter = 'all') => {
    const params = new URLSearchParams();
    if (tenantSlug) params.set('tenantSlug', tenantSlug);
    if (filter && filter !== 'all') params.set('filter', filter);
    const qs = params.toString();
    return apiFetch<WooSyncLogsResponse>(`/api/saas/woo/logs${qs ? `?${qs}` : ''}`);
  },

  ackWooSyncLog: (logId: string, tenantSlug?: string) =>
    apiFetch<{ ok: boolean; log: WooSyncLogEntry }>(
      `/api/saas/woo/logs/${encodeURIComponent(logId)}/ack`,
      {
        method: 'POST',
        body: JSON.stringify({ tenantSlug }),
      }
    ),

  clearWooSyncLogs: (tenantSlug?: string, acknowledgedOnly = false) =>
    apiFetch<{ ok: boolean; removed: number }>('/api/saas/woo/logs', {
      method: 'DELETE',
      body: JSON.stringify({ tenantSlug, acknowledgedOnly }),
    }),

  listPublicSectorTemplates: () =>
    apiFetch<{ templates: SectorTemplate[] }>('/api/saas/sector-templates'),

  listAdminSectorTemplates: () =>
    apiFetch<{ templates: SectorTemplate[] }>('/api/saas/admin/sector-templates'),

  createSectorTemplate: (payload: SectorTemplateInput) =>
    apiFetch<{ template: SectorTemplate }>('/api/saas/admin/sector-templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSectorTemplate: (id: string, payload: Partial<SectorTemplateInput>) =>
    apiFetch<{ template: SectorTemplate }>(
      `/api/saas/admin/sector-templates/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  toggleSectorTemplate: (id: string, enabled?: boolean) =>
    apiFetch<{ template: SectorTemplate }>(
      `/api/saas/admin/sector-templates/${encodeURIComponent(id)}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify(enabled === undefined ? {} : { enabled }),
      }
    ),

  duplicateSectorTemplate: (id: string) =>
    apiFetch<{ template: SectorTemplate }>(
      `/api/saas/admin/sector-templates/${encodeURIComponent(id)}/duplicate`,
      { method: 'POST' }
    ),

  resetSectorTemplate: (id: string) =>
    apiFetch<{ template: SectorTemplate }>(
      `/api/saas/admin/sector-templates/${encodeURIComponent(id)}/reset`,
      { method: 'POST' }
    ),

  deleteSectorTemplate: (id: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/saas/admin/sector-templates/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  applySectorTemplateToTenant: (tenantId: string, payload: ApplySectorTemplateInput) =>
    apiFetch<{ ok: boolean; tenant: TenantSummary; templateName: string; mode: string }>(
      `/api/saas/admin/tenants/${encodeURIComponent(tenantId)}/apply-template`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  getEnhanceSiteConfig: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<EnhanceSiteConfigResponse>(`/api/saas/enhance/site/config${qs}`);
  },

  provisionEnhanceSite: (payload: {
    tenantSlug?: string;
    domain: string;
    phpVersion?: '8.2' | '8.3';
    sslEnabled?: boolean;
  }) =>
    apiFetch<EnhanceSiteProvisionResponse>('/api/saas/enhance/site/provision', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  installWordPress: (payload: {
    tenantSlug?: string;
    sector?: string;
    plugins?: string[];
  }) =>
    apiFetch<{
      message: string;
      login?: { url: string; username: string; password: string };
      warnings: string[];
    }>('/api/saas/enhance/site/wordpress', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPublicSite: async (slug: string): Promise<Record<string, unknown>> => {
    const res = await fetch(`/api/public/site/${encodeURIComponent(slug)}`);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(typeof json.error === 'string' ? json.error : 'Site not found.');
    }
    return json;
  },

  getCustomDomainTarget: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<{ cnameTarget: string; serverIp: string; rootDomain: string }>(
      `/api/saas/domains/custom/target${qs}`
    );
  },

  verifyCustomDomain: (payload: {
    tenantSlug?: string;
    hostname: string;
    verifyToken?: string;
  }) =>
    apiFetch<{
      ok: boolean;
      hostname: string;
      isSubdomain: boolean;
      dnsHost: string;
      rootDomain: string;
      status: 'verified' | 'pending' | 'mismatch' | 'error';
      message: string;
      cnameTarget: string;
      serverIp: string;
      resolvedCnames: string[];
      resolvedIps: string[];
      resolvedWwwCnames: string[];
      cnameChain: string[];
      cnameMatched: boolean;
      ipMatched: boolean;
      txtMatched: boolean;
      wwwCnameMatched: boolean;
      checks: Array<{
        type: 'CNAME' | 'A' | 'TXT';
        host: string;
        expected: string;
        observed: string;
        status: 'verified' | 'mismatch' | 'pending';
        required: boolean;
      }>;
      checkedAt: string;
    }>('/api/saas/domains/custom/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyAllCustomDomains: (payload: {
    tenantSlug?: string;
    domains: Array<{ id: string; hostname: string; verifyToken?: string }>;
  }) =>
    apiFetch<{
      checkedAt: string;
      results: Array<{
        id: string;
        hostname: string;
        ok: boolean;
        isSubdomain?: boolean;
        dnsHost?: string;
        rootDomain?: string;
        status: 'verified' | 'pending' | 'mismatch' | 'error';
        message: string;
        resolvedCnames?: string[];
        resolvedIps?: string[];
        resolvedWwwCnames?: string[];
        cnameChain?: string[];
        cnameMatched?: boolean;
        ipMatched?: boolean;
        txtMatched?: boolean;
        wwwCnameMatched?: boolean;
        checks?: Array<{
          type: 'CNAME' | 'A' | 'TXT';
          host: string;
          expected: string;
          observed: string;
          status: 'verified' | 'mismatch' | 'pending';
          required: boolean;
        }>;
        checkedAt: string;
      }>;
    }>('/api/saas/domains/custom/verify-all', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolvePublicDomain: async (host?: string): Promise<{
    matched: boolean;
    hostname?: string;
    slug?: string;
    businessName?: string;
    sector?: string;
    target?: 'site' | 'intake' | 'portal' | 'wordpress';
    cnameTarget: string;
    serverIp: string;
  }> => {
    const qs = host ? `?host=${encodeURIComponent(host)}` : '';
    const res = await fetch(`/api/public/domain-resolve${qs}`);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return { matched: false, cnameTarget: 'sites.omnigrow365.com', serverIp: '' };
    }
    return {
      matched: Boolean(json.matched),
      hostname: typeof json.hostname === 'string' ? json.hostname : undefined,
      slug: typeof json.slug === 'string' ? json.slug : undefined,
      businessName: typeof json.businessName === 'string' ? json.businessName : undefined,
      sector: typeof json.sector === 'string' ? json.sector : undefined,
      target:
        json.target === 'site' ||
        json.target === 'intake' ||
        json.target === 'portal' ||
        json.target === 'wordpress'
          ? json.target
          : undefined,
      cnameTarget:
        typeof json.cnameTarget === 'string' ? json.cnameTarget : 'sites.omnigrow365.com',
      serverIp: typeof json.serverIp === 'string' ? json.serverIp : '',
    };
  },

  getDomainPricing: (tenantSlug?: string) => {
    const qs = tenantSlug ? `?tenantSlug=${encodeURIComponent(tenantSlug)}` : '';
    return apiFetch<import('../types/saas').DomainPricingResponse>(
      `/api/saas/domains/pricing${qs}`
    );
  },

  searchDomains: (payload: { query: string; tenantSlug?: string }) =>
    apiFetch<import('../types/saas').DomainSearchResponse>('/api/saas/domains/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDomainTransferQuote: (payload: { domain: string; eppCode?: string; tenantSlug?: string }) =>
    apiFetch<import('../types/saas').DomainTransferQuoteResponse>(
      '/api/saas/domains/transfer-quote',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  diagnoseCustomDomain: (payload: { tenantSlug?: string; hostname: string }) =>
    apiFetch<import('../types/saas').CustomDomainDiagnosticResponse>(
      '/api/saas/domains/custom/diagnose',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
