export type WooSyncSource = 'catalog' | 'fee_plan' | 'service';

export interface WooSyncItem {
  sku: string;
  name: string;
  regularPrice: number;
  type: 'simple' | 'virtual';
  category: string;
  shortDescription: string;
  description: string;
  source: WooSyncSource;
}

export interface WooSyncedProductRecord {
  sku: string;
  wooProductId?: number;
  name: string;
  price: number;
  status: 'created' | 'updated' | 'staged' | 'error';
  error?: string;
  syncedAt: string;
}

export type WooSyncLogKind =
  | 'push_live'
  | 'push_staged'
  | 'push_error'
  | 'connection_test'
  | 'order_paid'
  | 'error_callback';

export type WooSyncLogStatus = 'ok' | 'warning' | 'error';

export type WooSyncLogFilter = 'all' | 'live' | 'staged' | 'errors' | 'callbacks';

export interface WooSyncItemError {
  sku: string;
  message: string;
  code?: string;
  wooProductId?: number;
}

export interface WooSyncLogEntry {
  id: string;
  timestamp: string;
  kind: WooSyncLogKind;
  status: WooSyncLogStatus;
  message: string;
  httpStatus?: number;
  durationMs?: number;
  actorEmail?: string;
  createdCount?: number;
  updatedCount?: number;
  stagedCount?: number;
  failedCount?: number;
  sku?: string;
  wooProductId?: number;
  errorCode?: string;
  callbackSource?: string;
  acknowledged?: boolean;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  itemErrors?: WooSyncItemError[];
  details?: Record<string, string | number | boolean | null>;
}

export interface WooSyncLogsSummary {
  totalPushes: number;
  liveSyncedItems: number;
  stagedPushes: number;
  openErrors: number;
  openCallbacks: number;
  totalCallbacks: number;
  lastPushAt?: string;
  lastCallbackAt?: string;
  configured: boolean;
  enabled: boolean;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  storeUrl: string;
  webhookPath: string;
  orderWebhookPath?: string;
}

export interface WooSyncLogsResponse {
  summary: WooSyncLogsSummary;
  counts: Record<WooSyncLogFilter, number>;
  logs: WooSyncLogEntry[];
}

export interface WooStoreConfigPublic {
  configured: boolean;
  enabled: boolean;
  storeUrl: string;
  hasConsumerKey: boolean;
  consumerKeyPreview: string;
  hasConsumerSecret: boolean;
  consumerSecretPreview: string;
  hasWebhookSecret?: boolean;
  webhookSecretPreview?: string;
  openErrorCount?: number;
  lastSyncedAt?: string;
  lastSyncMessage?: string;
  syncedProducts: WooSyncedProductRecord[];
}

export interface WooSyncRunResult {
  mode: 'live' | 'staged';
  createdCount: number;
  updatedCount: number;
  stagedCount: number;
  failedCount: number;
  message: string;
  storeUrl: string;
  syncedAt: string;
  items: WooSyncedProductRecord[];
}
