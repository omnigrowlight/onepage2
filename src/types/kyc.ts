export type KycCheckType =
  | 'home_affairs_id'
  | 'liveness_session'
  | 'id_document_ocr'
  | 'face_match'
  | 'bank_avs'
  | 'aml_pep'
  | 'cipc_company';

export type KycStatus =
  | 'pending_link'
  | 'in_progress'
  | 'verified'
  | 'review_required'
  | 'failed'
  | 'expired';

export type KycBillingSource = 'platform_credits' | 'tenant_byok';

export type KycConfigMode = 'platform' | 'byok';

export type KycEnvironment = 'sandbox' | 'live';

export interface KycCheckMeta {
  type: KycCheckType;
  label: string;
  shortLabel: string;
  description: string;
  endpointPath: string;
  supportsHostedCapture: boolean;
  defaultPriceZar: number;
  defaultPriceUgx: number;
}

export const KYC_CHECK_CATALOG: KycCheckMeta[] = [
  {
    type: 'home_affairs_id',
    label: 'Home Affairs ID (HANIS)',
    shortLabel: 'SA ID Check',
    description: 'Real-time 13-digit SA ID validation against DHA returning names, DOB, citizenship & vital status.',
    endpointPath: '/api/verifynow/home_affairs_id_photo',
    supportsHostedCapture: false,
    defaultPriceZar: 12,
    defaultPriceUgx: 3200,
  },
  {
    type: 'liveness_session',
    label: 'Biometric Liveness & Embed',
    shortLabel: 'Liveness',
    description: 'Hosted selfie liveness session (passive/hybrid/active) with optional DHA ID cross-check.',
    endpointPath: '/api/external/v2/biometrics/liveness/sessions',
    supportsHostedCapture: true,
    defaultPriceZar: 18,
    defaultPriceUgx: 4800,
  },
  {
    type: 'id_document_ocr',
    label: 'ID Document OCR & Fraud',
    shortLabel: 'Doc OCR',
    description: 'Smart ID, green ID book, driver licence & passport MRZ OCR with tamper detection.',
    endpointPath: '/api/external/id-document-verify',
    supportsHostedCapture: true,
    defaultPriceZar: 15,
    defaultPriceUgx: 4000,
  },
  {
    type: 'face_match',
    label: 'Biometric Face Match',
    shortLabel: 'Face Match',
    description: 'Compares a live selfie against the official Home Affairs ID photo or uploaded document.',
    endpointPath: '/api/external/facematch',
    supportsHostedCapture: true,
    defaultPriceZar: 14,
    defaultPriceUgx: 3800,
  },
  {
    type: 'bank_avs',
    label: 'Bank Account Verification (AVS)',
    shortLabel: 'Bank AVS',
    description: 'Confirms bank account validity and holder name match before payouts or debit orders.',
    endpointPath: '/bank-account-verification',
    supportsHostedCapture: false,
    defaultPriceZar: 10,
    defaultPriceUgx: 2700,
  },
  {
    type: 'aml_pep',
    label: 'AML / PEP & Sanctions',
    shortLabel: 'AML / PEP',
    description: 'Screens individuals or businesses against OFAC, UN, EU, UK watchlists & PEP lists.',
    endpointPath: '/api/verifynow/aml-screening',
    supportsHostedCapture: false,
    defaultPriceZar: 9,
    defaultPriceUgx: 2400,
  },
  {
    type: 'cipc_company',
    label: 'CIPC Company & Director KYB',
    shortLabel: 'CIPC KYB',
    description: 'Verifies South African company registration status, addresses, and registered directors.',
    endpointPath: '/api/verifynow/cipc_company_match',
    supportsHostedCapture: false,
    defaultPriceZar: 20,
    defaultPriceUgx: 5400,
  },
];

export type KycPricingMap = Record<KycCheckType, { zar: number; ugx: number }>;

export interface KycPlatformConfigPublic {
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  allowTenantByok: boolean;
  hasApiKey: boolean;
  apiKeyPreview: string;
  envApiKeyActive: boolean;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  envWebhookSecretActive: boolean;
  pricing: KycPricingMap;
  webhookPath: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface KycPlatformConfigInput {
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  allowTenantByok: boolean;
  apiKey?: string;
  webhookSecret?: string;
  pricing: KycPricingMap;
}

export interface KycTenantConfigPublic {
  tenantId: string;
  mode: KycConfigMode;
  enabled: boolean;
  sandbox: boolean;
  hasByokApiKey: boolean;
  byokApiKeyPreview: string;
  hasByokWebhookSecret: boolean;
  byokWebhookSecretPreview: string;
  returnUrl: string;
  customBrandingTitle: string;
  consentNote: string;
  autoCreateOnIntake: boolean;
  requiredChecks: KycCheckType[];
  platformAvailable: boolean;
  allowTenantByok: boolean;
  platformPricing: KycPricingMap;
  effectiveEnvironment: KycEnvironment;
  effectiveLiveReady: boolean;
  webhookPath: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface KycTenantConfigInput {
  mode: KycConfigMode;
  enabled: boolean;
  sandbox: boolean;
  byokApiKey?: string;
  byokWebhookSecret?: string;
  returnUrl?: string;
  customBrandingTitle?: string;
  consentNote?: string;
  autoCreateOnIntake?: boolean;
  requiredChecks?: KycCheckType[];
}

export interface KycEvent {
  id: string;
  timestamp: string;
  type: 'created' | 'consent_granted' | 'provider_request' | 'provider_response' | 'webhook_received' | 'simulated' | 'manual_review';
  summary: string;
  status: KycStatus;
  signatureVerified?: boolean;
}

export interface KycVerificationRecord {
  id: string;
  tenantId: string;
  referenceId: string;
  checkType: KycCheckType;
  subjectName: string;
  subjectEmail?: string;
  subjectPhone?: string;
  idNumberMasked?: string;
  companyRegNumber?: string;
  bankCode?: string;
  accountNumberMasked?: string;
  linkedEntityType?: 'learner' | 'guardian' | 'client' | 'staff' | 'supplier' | 'other';
  linkedEntityId?: string;
  status: KycStatus;
  environment: KycEnvironment;
  billingSource: KycBillingSource;
  chargeAmount: number;
  currency: 'ZAR' | 'UGX';
  providerSessionToken?: string;
  captureUrl?: string;
  embedToken: string;
  idempotencyKey: string;
  confidenceScore?: number;
  livenessPassed?: boolean;
  resultSummary?: string;
  resultFlags: string[];
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  consentGrantedAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  events: KycEvent[];
}

export interface InitiateKycInput {
  checkType: KycCheckType;
  subjectName: string;
  subjectEmail?: string;
  subjectPhone?: string;
  idNumber?: string;
  companyRegNumber?: string;
  bankCode?: string;
  accountNumber?: string;
  linkedEntityType?: KycVerificationRecord['linkedEntityType'];
  linkedEntityId?: string;
  returnUrl?: string;
  livenessMode?: 'passive' | 'hybrid' | 'active';
  verifyIdWithLiveness?: boolean;
}

export interface PublicKycSession {
  referenceId: string;
  businessName: string;
  brandingTitle: string;
  checkType: KycCheckType;
  checkLabel: string;
  checkDescription: string;
  subjectName: string;
  status: KycStatus;
  environment: KycEnvironment;
  captureUrl?: string;
  returnUrl?: string;
  consentNote: string;
  consentGrantedAt?: string;
  resultSummary?: string;
  confidenceScore?: number;
  completedAt?: string;
  updatedAt: string;
}

export interface KycAdminOverview {
  totalVerifications: number;
  verifiedCount: number;
  pendingCount: number;
  flaggedCount: number;
  liveCount: number;
  sandboxCount: number;
  platformRevenueZar: number;
  platformRevenueUgx: number;
  byTenant: Array<{
    tenantId: string;
    tenantName: string;
    total: number;
    verified: number;
    pending: number;
    flagged: number;
    revenueZar: number;
    revenueUgx: number;
  }>;
}
