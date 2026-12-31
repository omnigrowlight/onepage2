import type { CountryCode, DamStoragePlan, OmniGrowData, PlanTier, Sector, StaffRoleKey } from './omnigrow';

export type SaasRole = 'super_admin' | 'tenant_owner' | 'tenant_staff';
export type TenantStatus = 'active' | 'trial' | 'suspended';

export interface SaasUser {
  id: string;
  email: string;
  name: string;
  role: SaasRole;
  tenantId?: string;
  tenantName?: string;
  tenantRole?: StaffRoleKey;
}

export interface SaasAuthSession {
  token: string;
  user: SaasUser;
}

export interface SaasStatus {
  setupRequired: boolean;
  previewOpenAccess?: boolean;
  envPasscodeConfigured: boolean;
  hasSuperAdminClaimed: boolean;
  defaultSuperAdminEmail: string;
  allowSelfSignup: boolean;
  platformName: string;
  supportEmail: string;
  maintenanceBanner: string;
  tenantCount: number;
}

export interface TenantSummary {
  id: string;
  slug: string;
  businessName: string;
  sector: Sector;
  country: CountryCode;
  plan: PlanTier;
  status: TenantStatus;
  ownerName: string;
  ownerEmail: string;
  whatsappNumber: string;
  domain?: string;
  estimatedSize?: 'starter' | 'small' | 'growth' | 'campus';
  chairCount?: number;
  damStoragePlan: DamStoragePlan;
  monthlyMrr: number;
  mrrCurrency: 'ZAR' | 'UGX';
  pilotEndsAt?: string;
  learnerOrClientCount: number;
  invoiceOrBookingCount: number;
  storageUsedBytes: number;
  enabledModulesCount: number;
  userCount: number;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  suspendedReason?: string;
  hasWorkspaceData: boolean;
  sectorTemplateId?: string;
  sectorTemplateName?: string;
  sectorTemplateCategory?: string;
}

export interface TenantUserRecord {
  id: string;
  tenantId: string;
  tenantName?: string;
  name: string;
  email: string;
  role: StaffRoleKey;
  status: 'active' | 'disabled';
  hasPassword: boolean;
  lastActiveAt?: string;
  createdAt: string;
}

export interface SaasAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: SaasRole;
  action: string;
  targetTenantId?: string;
  targetTenantName?: string;
  detail: string;
}

export interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  supportWhatsapp: string;
  defaultCountry: CountryCode;
  defaultTrialDays: number;
  allowSelfSignup: boolean;
  maintenanceBanner: string;
  defaultDamPlan: DamStoragePlan;
}

export interface SaasMetrics {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  suspendedTenants: number;
  schoolTenants: number;
  salonTenants: number;
  zaTenants: number;
  ugTenants: number;
  mrrZar: number;
  mrrUgx: number;
  totalRecords: number;
  totalTransactions: number;
  totalStorageBytes: number;
  totalUsers: number;
}

export interface ProvisionTenantInput {
  businessName: string;
  sector: Sector;
  country: CountryCode;
  ownerName: string;
  ownerEmail: string;
  ownerPassword?: string;
  whatsappNumber: string;
  whatsappMode?: 'number' | 'cloud_api';
  plan: PlanTier;
  status: TenantStatus;
  estimatedSize?: 'starter' | 'small' | 'growth' | 'campus';
  chairCount?: number;
  damStoragePlan?: DamStoragePlan;
  modulePreset?: 'essentials' | 'operations' | 'full';
  sectorTemplateId?: string;
  domain?: string;
  trialDays?: number;
  notes?: string;
  seedSample?: boolean;
  workspace?: OmniGrowData;
}

export type RegistrarProviderKey =
  | 'domains_co_za'
  | 'namecheap'
  | 'cloudflare'
  | 'opensrs'
  | 'whmcs_custom';

export interface DomainRegistrarPublic {
  id: string;
  name: string;
  provider: RegistrarProviderKey;
  apiBaseUrl: string;
  username: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasPassword: boolean;
  passwordPreview: string;
  tlds: string[];
  nameservers: string[];
  priority: number;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  whmcsModulePath?: string;
  wooProductId?: string;
  registrationCostsText?: string;
  transferCostsText?: string;
  renewalCostsText?: string;
  searchExtensions?: string;
  markupPercent?: number;
  markupFixedZar?: number;
  disableAutoRenew?: boolean;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface DomainRegistrarInput {
  name: string;
  provider: RegistrarProviderKey;
  apiBaseUrl: string;
  username: string;
  apiKey?: string;
  apiPassword?: string;
  tlds: string[];
  nameservers: string[];
  priority: number;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  whmcsModulePath?: string;
  wooProductId?: string;
  registrationCostsText?: string;
  transferCostsText?: string;
  renewalCostsText?: string;
  searchExtensions?: string;
  markupPercent?: number;
  markupFixedZar?: number;
  disableAutoRenew?: boolean;
}

export interface EnhanceHostingPublic {
  enabled: boolean;
  baseUrl: string;
  orgId: string;
  defaultPlanId: string;
  defaultServerGroupId: string;
  defaultServerIp?: string;
  defaultPhpVersion: string;
  defaultSubdomainRoot: string;
  autoSsl: boolean;
  autoWordPress: boolean;
  hostingMonthlyZar?: number;
  hostingYearlyZar?: number;
  prepaidMonthsDefault?: number;
  monthlyInvoiceLeadDays?: number;
  sendYearlyRenewalInvoices?: boolean;
  expiryInvoiceLeadDays?: number;
  ownNameserver1?: string;
  ownNameserver2?: string;
  cloudflareAccountId?: string;
  hasCloudflareApiToken?: boolean;
  cloudflareApiTokenPreview?: string;
  cloudflareProxy?: boolean;
  cnameTarget?: string;
  schoolThemeSlug?: string;
  salonThemeSlug?: string;
  defaultWpPlugins?: string;
  hasApiToken: boolean;
  apiTokenPreview: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface EnhanceHostingInput {
  enabled: boolean;
  baseUrl: string;
  orgId: string;
  defaultPlanId: string;
  defaultServerGroupId: string;
  defaultServerIp?: string;
  defaultPhpVersion: string;
  defaultSubdomainRoot: string;
  autoSsl: boolean;
  autoWordPress: boolean;
  apiToken?: string;
  hostingMonthlyZar?: number;
  hostingYearlyZar?: number;
  prepaidMonthsDefault?: number;
  monthlyInvoiceLeadDays?: number;
  sendYearlyRenewalInvoices?: boolean;
  expiryInvoiceLeadDays?: number;
  ownNameserver1?: string;
  ownNameserver2?: string;
  cloudflareAccountId?: string;
  cloudflareApiToken?: string;
  cloudflareProxy?: boolean;
  cnameTarget?: string;
  schoolThemeSlug?: string;
  salonThemeSlug?: string;
  defaultWpPlugins?: string;
}

export interface EnhanceSiteConfigResponse {
  configured: boolean;
  enabled: boolean;
  orgId: string;
  defaultSubdomainRoot: string;
  defaultServerIp: string;
  defaultPhpVersion: string;
  autoSsl: boolean;
  hasApiToken: boolean;
  reservedSubdomains: string[];
}

export interface EnhanceSiteProvisionResponse {
  dkimError?: string;
  ok: true;
  enhanceOrgId: string;
  enhanceWebsiteId: string;
  domain: string;
  subdomainRoot: string;
  serverIp: string;
  phpVersion: '8.2' | '8.3';
  sslEnabled: boolean;
  createdAt: string;
}

export type PaymentGatewayProviderKey =
  | 'payfast'
  | 'yoco'
  | 'ikhokha'
  | 'onegate'
  | 'paycloud'
  | 'pawapay_momo'
  | 'stripe'
  | 'custom';

export interface PaymentGatewayPublic {
  id: string;
  name: string;
  provider: PaymentGatewayProviderKey;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  currencies: Array<'ZAR' | 'UGX' | 'USD'>;
  countries: Array<'ZA' | 'UG' | 'ALL'>;
  apiBaseUrl: string;
  merchantId: string;
  webhookUrl: string;
  feePercent: number;
  feeFixed: number;
  feeCurrency: 'ZAR' | 'UGX' | 'USD';
  settlementDays: number;
  notes?: string;
  hasMerchantKey: boolean;
  merchantKeyPreview: string;
  hasSecretKey: boolean;
  secretKeyPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface PaymentGatewayInput {
  name: string;
  provider: PaymentGatewayProviderKey;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  currencies: Array<'ZAR' | 'UGX' | 'USD'>;
  countries: Array<'ZA' | 'UG' | 'ALL'>;
  apiBaseUrl: string;
  merchantId: string;
  webhookUrl: string;
  feePercent: number;
  feeFixed: number;
  feeCurrency: 'ZAR' | 'UGX' | 'USD';
  settlementDays: number;
  notes?: string;
  merchantKey?: string;
  secretKey?: string;
  webhookSecret?: string;
}

export type SystemApiProviderKey =
  | 'gemini'
  | 'ocr'
  | 'whatsapp'
  | 'sms'
  | 'email'
  | 'docuseal'
  | 'storage'
  | 'moodle'
  | 'n8n'
  | 'custom';

export interface SystemApiPublic {
  id: string;
  name: string;
  provider: SystemApiProviderKey;
  category: 'ai' | 'messaging' | 'documents' | 'storage' | 'lms' | 'automation' | 'custom';
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  accountId: string;
  modelOrSender: string;
  envFallbackKey?: string;
  envFallbackActive?: boolean;
  notes?: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasApiSecret: boolean;
  apiSecretPreview: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface SystemApiInput {
  name: string;
  provider: SystemApiProviderKey;
  category: SystemApiPublic['category'];
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  accountId: string;
  modelOrSender: string;
  notes?: string;
  apiKey?: string;
  apiSecret?: string;
}

export interface RateCardItem {
  id: string;
  serviceKey: string;
  label: string;
  unitLabel: string;
  wholesaleZar: number;
  retailZar: number;
  wholesaleUgx: number;
  retailUgx: number;
  monthlyFreeAllowance: number;
  enabled: boolean;
  autoMetered: boolean;
  updatedAt: string;
}

export interface RateCardInput {
  serviceKey: string;
  label: string;
  unitLabel: string;
  wholesaleZar: number;
  retailZar: number;
  wholesaleUgx: number;
  retailUgx: number;
  monthlyFreeAllowance: number;
  enabled: boolean;
  autoMetered?: boolean;
}

export type UsageEventSource = 'auto' | 'manual';

export interface UsageLedgerEvent {
  id: string;
  timestamp: string;
  month: string; // YYYY-MM
  tenantId: string;
  tenantName: string;
  serviceKey: string;
  action: string;
  units: number;
  currency: 'ZAR' | 'UGX';
  wholesaleUnitCost: number;
  retailUnitPrice: number;
  wholesaleTotal: number;
  retailTotal: number;
  source: UsageEventSource;
  billed: boolean;
  billedAt?: string;
  billedBy?: string;
  note?: string;
}

export interface ManualUsageEventInput {
  tenantId: string;
  serviceKey: string;
  action: string;
  units: number;
  currency: 'ZAR' | 'UGX';
  note?: string;
}

export interface TenantUsageRollup {
  tenantId: string;
  tenantName: string;
  month: string;
  currency: 'ZAR' | 'UGX';
  totalEvents: number;
  totalUnits: number;
  billableUnits: number;
  freeAllowanceUsed: number;
  wholesaleTotal: number;
  retailTotal: number;
  marginTotal: number;
  unbilledEvents: number;
  unbilledRetailTotal: number;
  byService: Array<{
    serviceKey: string;
    label: string;
    units: number;
    freeAllowance: number;
    billableUnits: number;
    retailTotal: number;
    wholesaleTotal: number;
    unbilledCount: number;
  }>;
}

export interface UsageLedgerSummary {
  month: string;
  totalEvents: number;
  unbilledEvents: number;
  autoEvents: number;
  manualEvents: number;
  totalWholesaleZar: number;
  totalRetailZar: number;
  unbilledRetailZar: number;
  totalWholesaleUgx: number;
  totalRetailUgx: number;
  unbilledRetailUgx: number;
}

export interface UsageLedgerResponse {
  month: string;
  availableMonths: string[];
  summary: UsageLedgerSummary;
  rollups: TenantUsageRollup[];
  events: UsageLedgerEvent[];
  rateCards: RateCardItem[];
}

export interface PlatformInfraPublic {
  registrars: DomainRegistrarPublic[];
  enhance: EnhanceHostingPublic;
  paymentGateways: PaymentGatewayPublic[];
  systemApis: SystemApiPublic[];
  rateCards: RateCardItem[];
}

export interface DomainAvailabilityResult {
  ok: boolean;
  domain: string;
  registrarName: string;
  available?: boolean;
  message: string;
  live: boolean;
}

export interface DomainExtensionPrice {
  tld: string;
  registrationCostZar: number;
  registrationPriceZar: number;
  transferPriceZar: number;
  renewalPriceZar: number;
}

export interface DomainPricingResponse {
  registrarName: string;
  liveChecksEnabled: boolean;
  extensions: string[];
  prices: DomainExtensionPrice[];
  markupPercent: number;
  markupFixedZar: number;
  hostingMonthlyZar: number;
  hostingYearlyZar: number;
  cnameTarget: string;
  serverIp: string;
  ownNameservers: string[];
}

export interface DomainSearchItem {
  domain: string;
  tld: string;
  available?: boolean;
  live: boolean;
  message: string;
  registrationPriceZar: number;
  renewalPriceZar: number;
  transferPriceZar: number;
}

export interface DomainSearchResponse {
  query: string;
  baseName: string;
  registrarName: string;
  live: boolean;
  results: DomainSearchItem[];
}

export interface DomainTransferQuoteResponse {
  domain: string;
  tld: string;
  registrarName: string;
  transferPriceZar: number;
  renewalPriceZar: number;
  ownNameservers: string[];
  cnameTarget: string;
  serverIp: string;
  eppProvided: boolean;
  message: string;
}

export interface DnsResolverDiagnostic {
  resolver: string;
  resolverIp: string;
  method: 'system' | 'doh' | 'udp';
  ok: boolean;
  cnames: string[];
  aRecords: string[];
  ttl: number | null;
  cnameMatched: boolean;
  ipMatched: boolean;
  status: 'propagated' | 'mismatch' | 'not_found' | 'unreachable';
  latencyMs: number;
  error?: string;
}

export interface CustomDomainDiagnosticResponse {
  hostname: string;
  isSubdomain: boolean;
  dnsHost: string;
  rootDomain: string;
  expectedCname: string;
  expectedIp: string;
  propagationPercent: number;
  propagatedCount: number;
  reachableCount: number;
  recommendation: string;
  resolvers: DnsResolverDiagnostic[];
  wwwCheck: {
    host: string;
    cnames: string[];
    matched: boolean;
    ttl: number | null;
  } | null;
  checkedAt: string;
}

export type ApiInfraSubTab = 'domains' | 'gateways' | 'apis' | 'kyc' | 'verto' | 'metering';

export type SuperAdminTab =
  | 'overview'
  | 'tenants'
  | 'provision'
  | 'templates'
  | 'users'
  | 'billing'
  | 'audit'
  | 'infrastructure'
  | 'settings';
