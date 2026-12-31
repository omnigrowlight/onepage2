export type DocsEngineKey =
  | 'bookstack'
  | 'dokuwiki'
  | 'docsify_github'
  | 'mkdocs_github'
  | 'wikijs';

export type DocsBillingCycle = 'monthly' | 'annual';

export type DocsDeployMethod = 'php_app' | 'github_static' | 'external_container';

export type DocsEnhanceSupport = 'native_php' | 'native_github' | 'container_note';

export type DocsProvisionMode = 'enhance_live' | 'staged_blueprint';

export type DocsInstanceStatus =
  | 'active'
  | 'staged'
  | 'provisioning'
  | 'degraded'
  | 'suspended'
  | 'deprovisioned';

export type DocsStepStatus = 'completed' | 'staged' | 'skipped' | 'failed';

export type DocsInstanceAction = 'retry' | 'sync' | 'suspend' | 'resume' | 'deprovision';

export interface DocsProvisionStep {
  order: number;
  key: string;
  label: string;
  method: 'POST' | 'PUT' | 'GET' | 'DELETE';
  endpoint: string;
  status: DocsStepStatus;
  detail: string;
  timestamp: string;
}

export interface DocsHealthCheck {
  checkedAt: string;
  ok: boolean;
  statusCode?: number;
  message: string;
}

export interface DocsEngineCatalogItem {
  key: DocsEngineKey;
  name: string;
  shortTag: string;
  deployMethod: DocsDeployMethod;
  enhanceSupport: DocsEnhanceSupport;
  needsMysql: boolean;
  usesGithubDeploy: boolean;
  recommendedSubdomainPrefix: string;
  summary: string;
  requirementsNote: string;
  defaultRepoUrl?: string;
  defaultBranch?: string;
  monthlyFeeZar: number;
  annualFeeZar: number;
  monthlyFeeUgx: number;
  annualFeeUgx: number;
  setupFeeZar: number;
  setupFeeUgx: number;
}

export interface DocsHostingInstanceSummary {
  id: string;
  tenantId: string;
  tenantSlug: string;
  businessName: string;
  engineKey: DocsEngineKey;
  engineName: string;
  deployMethod: DocsDeployMethod;
  subdomain: string;
  parentDomain: string;
  fullUrl: string;
  mainWebsiteDomain?: string;
  isolatedFromWebsiteId?: string;
  enhanceOrgId: string;
  enhanceWebsiteId: string;
  enhanceDomainId?: string;
  enhanceMysqlDbName?: string;
  hasDbCredentials: boolean;
  githubRepoUrl?: string;
  githubBranch?: string;
  sslEnabled: boolean;
  billingCycle: DocsBillingCycle;
  currency: 'ZAR' | 'UGX';
  feeAmount: number;
  setupFeeAmount: number;
  billingStatus: 'ledger_recorded' | 'suspended' | 'cancelled';
  lastBilledAt?: string;
  nextBillingDate?: string;
  status: DocsInstanceStatus;
  deliveryMode: DocsProvisionMode;
  statusMessage: string;
  steps: DocsProvisionStep[];
  healthCheck?: DocsHealthCheck;
  note?: string;
  actorEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocsHostingCatalogResponse {
  enhance: {
    configured: boolean;
    enabled: boolean;
    baseUrlHost: string;
    orgId: string;
    defaultSubdomainRoot: string;
    hasApiToken: boolean;
  };
  githubDeployRuleNote: string;
  engines: DocsEngineCatalogItem[];
}

export interface ProvisionDocsInput {
  tenantSlug?: string;
  businessName?: string;
  engineKey: DocsEngineKey;
  subdomainPrefix: string;
  parentDomain: string;
  mainWebsiteDomain?: string;
  mainWebsiteId?: string;
  githubRepoUrl?: string;
  githubBranch?: string;
  billingCycle: DocsBillingCycle;
  currency: 'ZAR' | 'UGX';
  sslEnabled?: boolean;
  note?: string;
}

export interface ProvisionDocsResponse {
  instance: DocsHostingInstanceSummary;
  message: string;
  hostingFeeRecorded: boolean;
}

export interface DocsBlueprintResponse {
  instanceId: string;
  subdomain: string;
  engineKey: DocsEngineKey;
  deliveryMode: DocsProvisionMode;
  note: string;
  apiSequence: Array<{
    order: number;
    label: string;
    method: string;
    endpoint: string;
    payloadPreview: Record<string, unknown>;
  }>;
  envTemplate: Record<string, string>;
}
