export type VertoAccountStatus =
  | 'draft'
  | 'pending_kyc'
  | 'pending_compliance'
  | 'tc_required'
  | 'active'
  | 'suspended';

export type VertoCurrency = 'ZAR' | 'USD' | 'GBP' | 'EUR' | 'UGX';

export type VertoCardStatus = 'active' | 'frozen' | 'cancelled';

export interface VertoSubmissionCheckIssue {
  code: string;
  severity: 'blocking' | 'warning';
  field: string;
  message: string;
}

export interface VertoWalletAccount {
  id: string;
  currency: VertoCurrency;
  accountName: string;
  accountNumberMasked: string;
  routingOrBranchCode: string;
  ibanOrSwift?: string;
  bankName: string;
  balance: number;
  updatedAt: string;
}

export interface VertoVirtualCard {
  id: string;
  tenantId: string;
  cardholderName: string;
  staffEmail?: string;
  department: string;
  label: string;
  currency: VertoCurrency;
  brand: 'Visa' | 'Mastercard';
  last4: string;
  expiryMasked: string;
  status: VertoCardStatus;
  balance: number;
  monthlyLimit: number;
  monthlySpent: number;
  singleTxLimit: number;
  allowedCategories: string[];
  environment: 'sandbox' | 'live';
  createdAt: string;
  updatedAt: string;
}

export interface VertoTransaction {
  id: string;
  tenantId: string;
  type:
    | 'gateway_topup'
    | 'card_load'
    | 'card_spend'
    | 'fx_conversion'
    | 'reward_redemption'
    | 'account_credit';
  direction: 'credit' | 'debit';
  amount: number;
  currency: VertoCurrency;
  description: string;
  reference: string;
  cardId?: string;
  cardLast4?: string;
  gatewayProvider?: string;
  paymentEngineTxId?: string;
  pointsEarned: number;
  status: 'completed' | 'pending' | 'failed';
  environment: 'sandbox' | 'live';
  createdAt: string;
}

export interface VertoRewardLedgerItem {
  id: string;
  tenantId: string;
  type: 'earn_topup' | 'earn_card_spend' | 'earn_fx' | 'redeem_credit';
  points: number;
  description: string;
  reference: string;
  createdAt: string;
}

export interface VertoKycLinkStatus {
  verifiedCount: number;
  pendingCount: number;
  latestStatus: string | null;
  latestReferenceId: string | null;
  meetsRequirement: boolean;
  requireKycForAccount: boolean;
}

export interface VertoTenantAccount {
  id: string;
  tenantId: string;
  legalBusinessName: string;
  registrationNumber: string;
  country: string;
  businessType: string;
  directorName: string;
  directorEmail: string;
  directorIdMasked?: string;
  requestedCurrencies: VertoCurrency[];
  status: VertoAccountStatus;
  environment: 'sandbox' | 'live';
  vertoCompanyId?: string;
  tcAcceptedAt?: string;
  tcAcceptedBy?: string;
  submissionIssues: VertoSubmissionCheckIssue[];
  wallets: VertoWalletAccount[];
  rewardsPoints: number;
  lifetimeRewardsPoints: number;
  rewardsTier: 'Silver' | 'Gold' | 'Platinum';
  complianceNote?: string;
  createdAt: string;
  updatedAt: string;
  activatedAt?: string;
}

export interface VertoGatewayOption {
  id: string;
  name: string;
  providerKey: string;
  category: string;
  sandbox: boolean;
  defaultCurrency: string;
  supportedModes: string[];
}

export interface VertoWorkspaceResponse {
  account: VertoTenantAccount | null;
  cards: VertoVirtualCard[];
  transactions: VertoTransaction[];
  rewardLedger: VertoRewardLedgerItem[];
  kycStatus: VertoKycLinkStatus;
  gateways: VertoGatewayOption[];
  platformInfo: {
    enabled: boolean;
    sandbox: boolean;
    requireKycForAccount: boolean;
    fxMarkupPercent: number;
    rewardsEarnRatePer100: number;
    rewardsPointValueZar: number;
    docsUrl: string;
    webhookPath: string;
  };
}

export interface VertoPlatformConfigPublic {
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  clientId: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  envApiKeyActive: boolean;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  envWebhookSecretActive: boolean;
  requireKycForAccount: boolean;
  fxMarkupPercent: number;
  rewardsEarnRatePer100: number;
  rewardsPointValueZar: number;
  webhookPath: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface VertoPlatformConfigInput {
  enabled: boolean;
  sandbox: boolean;
  baseUrl: string;
  clientId: string;
  apiKey?: string;
  webhookSecret?: string;
  requireKycForAccount: boolean;
  fxMarkupPercent: number;
  rewardsEarnRatePer100: number;
  rewardsPointValueZar: number;
}

export interface VertoAdminOverview {
  totalAccounts: number;
  activeAccounts: number;
  pendingAccounts: number;
  totalCards: number;
  activeCards: number;
  totalVolumeZar: number;
  totalRewardsIssued: number;
  accounts: Array<{
    tenantId: string;
    tenantName: string;
    legalBusinessName: string;
    status: VertoAccountStatus;
    environment: 'sandbox' | 'live';
    kycVerified: boolean;
    walletCount: number;
    cardCount: number;
    rewardsPoints: number;
    updatedAt: string;
  }>;
}

export const VERTO_CURRENCIES: VertoCurrency[] = ['ZAR', 'USD', 'GBP', 'EUR', 'UGX'];

export const VERTO_CARD_CATEGORIES = [
  'Transport & Fuel',
  'Supplies & Stock',
  'Meals & Travel',
  'Software & Cloud',
  'Marketing & Ads',
  'Utilities & Repairs',
];

export const VERTO_ATLAS_DOCS_URL = 'https://docs.verto.co/docs/atlas-for-platform';
