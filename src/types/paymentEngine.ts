export type PaymentEngineProviderKey =
  | 'paycloud_africa'
  | 'onegate'
  | 'payfast'
  | 'yoco'
  | 'ikhokha'
  | 'snapscan'
  | 'zapper'
  | 'masterpass_scan_to_pay'
  | 'pawapay_momo'
  | 'mtn_momo'
  | 'airtel_money'
  | 'stripe'
  | 'shopify_payments'
  | 'wix_payments'
  | 'woocommerce_checkout'
  | 'meta_commerce'
  | 'tiktok_shop'
  | 'custom_rest'
  | 'custom_emv_qr';

export type PaymentEngineAuthMode =
  | 'none'
  | 'bearer'
  | 'api_key_header'
  | 'basic'
  | 'hmac_sha256'
  | 'rsa2_paycloud';

export type PaymentEngineMode =
  | 'mpm_qr'
  | 'cpm_qr'
  | 'cloud_push'
  | 'gateway_link';

export type PaymentEngineTxStatus =
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'partially_refunded';

export type PaymentEngineCategory = 'cloud_gateway' | 'qr_provider' | 'card_eft' | 'mobile_money';

export interface PaymentEngineCustomHeader {
  key: string;
  value: string;
}

export interface PaymentEngineProviderPublic {
  id: string;
  scopeId: string;
  name: string;
  providerKey: PaymentEngineProviderKey;
  category: PaymentEngineCategory;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  supportedModes: PaymentEngineMode[];
  currencies: string[];
  defaultCurrency: string;
  apiBaseUrl: string;
  initiatePath: string;
  statusPath: string;
  refundPath: string;
  cancelPath: string;
  authMode: PaymentEngineAuthMode;
  authHeaderName: string;
  merchantId: string;
  storeId: string;
  terminalId: string;
  appId: string;
  payScenario: string;
  qrMerchantName: string;
  qrMerchantCity: string;
  qrBaseUri: string;
  callbackUrl: string;
  customHeaders: PaymentEngineCustomHeader[];
  timeoutSeconds: number;
  qrExpiryMinutes: number;
  notes?: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasSecretKey: boolean;
  secretKeyPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  hasRsaPrivateKey: boolean;
  rsaPrivateKeyPreview: string;
  webhookPath: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEngineProviderInput {
  name: string;
  providerKey: PaymentEngineProviderKey;
  category: PaymentEngineCategory;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  supportedModes: PaymentEngineMode[];
  currencies: string[];
  defaultCurrency: string;
  apiBaseUrl: string;
  initiatePath: string;
  statusPath: string;
  refundPath: string;
  cancelPath: string;
  authMode: PaymentEngineAuthMode;
  authHeaderName: string;
  merchantId: string;
  storeId: string;
  terminalId: string;
  appId: string;
  payScenario: string;
  qrMerchantName: string;
  qrMerchantCity: string;
  qrBaseUri: string;
  callbackUrl: string;
  customHeaders: PaymentEngineCustomHeader[];
  timeoutSeconds: number;
  qrExpiryMinutes: number;
  notes?: string;
  apiKey?: string;
  secretKey?: string;
  webhookSecret?: string;
  rsaPrivateKeyPem?: string;
}

export interface PaymentEngineEventEntry {
  id: string;
  timestamp: string;
  type:
    | 'initiated'
    | 'signed_request'
    | 'provider_response'
    | 'status_query'
    | 'webhook_received'
    | 'webhook_rejected'
    | 'cancelled'
    | 'refunded'
    | 'simulated';
  summary: string;
  status?: PaymentEngineTxStatus;
  signatureVerified?: boolean;
  rawSnippet?: string;
}

export interface PaymentEngineTransaction {
  id: string;
  scopeId: string;
  merchantOrderNo: string;
  providerOrderNo?: string;
  providerId: string;
  providerName: string;
  providerKey: PaymentEngineProviderKey;
  mode: PaymentEngineMode;
  payScenario: string;
  sandbox: boolean;
  status: PaymentEngineTxStatus;
  amount: number;
  refundedAmount: number;
  currency: string;
  description: string;
  customerName?: string;
  customerPhone?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  terminalId?: string;
  qrPayload?: string;
  qrFormat?: 'emvco' | 'uri' | 'provider';
  cpmBarcodeMasked?: string;
  checkoutUrl?: string;
  authMode: PaymentEngineAuthMode;
  signatureAlgorithm?: string;
  signaturePreview?: string;
  canonicalPreview?: string;
  webhookVerified?: boolean;
  expiresAt?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
  events: PaymentEngineEventEntry[];
}

export interface InitiatePaymentEngineInput {
  providerId: string;
  mode: PaymentEngineMode;
  amount: number;
  currency: string;
  merchantOrderNo?: string;
  description: string;
  customerName?: string;
  customerPhone?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  terminalId?: string;
  payScenario?: string;
  cpmBarcode?: string;
  notifyUrl?: string;
  returnUrl?: string;
}
