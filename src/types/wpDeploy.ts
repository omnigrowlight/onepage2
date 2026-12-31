export type WpDeployKind = 'theme' | 'plugin' | 'bundle';

export type WpDeployStatus = 'pushed' | 'staged' | 'rolled_back' | 'failed';

export type WpDeliveryMode = 'enhance_live' | 'staged_snapshot';

export interface WpDeployFile {
  path: string;
  content: string;
}

export interface WpPluginSpec {
  slug: string;
  name: string;
  version?: string;
  source: 'omnigrow' | 'wordpress_org';
  activate: boolean;
}

export interface WpPreflightCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface WpHealthCheckResult {
  checkedAt: string;
  url: string;
  ok: boolean;
  statusCode?: number;
  message: string;
}

export interface WpDeploymentRecord {
  id: string;
  version: string;
  sequence: number;
  kind: WpDeployKind;
  slug: string;
  displayName: string;
  tenantId: string;
  tenantSlug: string;
  businessName: string;
  targetDomain: string;
  enhanceOrgId: string;
  enhanceWebsiteId: string;
  enhanceAppId: string;
  checksum: string;
  fileCount: number;
  totalBytes: number;
  files: WpDeployFile[];
  plugins: WpPluginSpec[];
  preflightChecks: WpPreflightCheck[];
  status: WpDeployStatus;
  deliveryMode: WpDeliveryMode;
  enhanceMessage: string;
  healthCheck?: WpHealthCheckResult;
  autoRolledBack?: boolean;
  previousVersionId?: string;
  rolledBackFromId?: string;
  note?: string;
  actorEmail: string;
  createdAt: string;
  pushedAt?: string;
}

export type WpDeploymentSummary = Omit<WpDeploymentRecord, 'files'> & {
  filePaths: string[];
};

export interface EnhanceSiteOption {
  websiteId: string;
  domain: string;
  appId?: string;
  status?: string;
}

export interface EnhanceWpStatus {
  configured: boolean;
  enabled: boolean;
  baseUrlHost: string;
  orgId: string;
  defaultSubdomainRoot: string;
  hasApiToken: boolean;
  sites: EnhanceSiteOption[];
  activeThemeVersion?: string;
  activePluginVersion?: string;
}

export interface PushWpDeployInput {
  assets?: Array<{ path: string; base64: string }>;
  kind: WpDeployKind;
  slug: string;
  displayName: string;
  tenantSlug: string;
  businessName: string;
  targetDomain: string;
  enhanceWebsiteId?: string;
  enhanceAppId?: string;
  files: WpDeployFile[];
  plugins: WpPluginSpec[];
  note?: string;
  autoHealthCheck?: boolean;
}

export interface PushWpDeployResponse {
  deployment: WpDeploymentSummary;
  rollbackTriggered?: boolean;
  restoredDeployment?: WpDeploymentSummary;
  message: string;
}
