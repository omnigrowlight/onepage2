export type LedgerCurrency = 'ZAR' | 'UGX' | 'USD' | 'GBP' | 'EUR';

export type LedgerPaymentMethod =
  | 'cash'
  | 'eft'
  | 'card'
  | 'mobile_money'
  | 'bank_transfer'
  | 'online_link'
  | 'credit_pack';

export type LedgerInvoiceStatus = 'open' | 'partial' | 'paid' | 'credited' | 'void';
export type LedgerUsageStatus = 'unbilled' | 'invoiced' | 'covered_by_pack' | 'waived';
export type LedgerPackStatus = 'active' | 'exhausted' | 'expired';
export type LedgerAllocationMode = 'fifo' | 'manual';
export type LedgerContactSource = 'customer' | 'client' | 'learner';

export interface LedgerRoot {
  id: string;
  ownerId: string;
  tenantKey: string;
  currency: LedgerCurrency;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  sourceType: LedgerContactSource;
  externalRef: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerInvoice {
  id: string;
  contactId: string;
  externalKey: string;
  invoiceNumber: string;
  currency: LedgerCurrency;
  /** Whole cents (>= 0). Never floats. */
  totalCents: number;
  dueDate: string; // YYYY-MM-DD
  status: LedgerInvoiceStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerInvoiceLine {
  id: string;
  invoiceId: string;
  description: string;
  qty: number;
  unitAmountCents: number;
  amountCents: number;
  usageChargeId: string;
  createdAt?: unknown;
}

export interface LedgerPayment {
  id: string;
  contactId: string;
  idempotencyKey: string;
  method: LedgerPaymentMethod;
  currency: LedgerCurrency;
  amountCents: number;
  reference: string;
  receivedDate: string; // YYYY-MM-DD
  createdAt?: unknown;
}

export interface LedgerAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  amountCents: number;
  mode: LedgerAllocationMode;
  createdAt?: unknown;
}

export interface LedgerCreditNote {
  id: string;
  invoiceId: string;
  creditNumber: string;
  amountCents: number;
  reason: string;
  createdAt?: unknown;
}

export interface UsageCharge {
  id: string;
  contactId: string;
  serviceName: string;
  description: string;
  qty: number;
  unitAmountCents: number;
  amountCents: number;
  currency: LedgerCurrency;
  occurredAt: string; // YYYY-MM-DD
  status: LedgerUsageStatus;
  invoiceId: string;
  packId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditPack {
  id: string;
  contactId: string;
  serviceName: string;
  packLabel: string;
  totalSessions: number;
  remainingSessions: number;
  priceCents: number;
  currency: LedgerCurrency;
  expiresAt: string; // YYYY-MM-DD or ""
  status: LedgerPackStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PackRedemption {
  id: string;
  packId: string;
  contactId: string;
  serviceName: string;
  sessionsUsed: number;
  note: string;
  usageChargeId: string;
  redeemedAt: string; // YYYY-MM-DD
  createdAt?: unknown;
}

export interface CustomerLedgerSnapshot {
  contacts: LedgerContact[];
  invoices: LedgerInvoice[];
  invoiceLines: LedgerInvoiceLine[];
  payments: LedgerPayment[];
  allocations: LedgerAllocation[];
  creditNotes: LedgerCreditNote[];
  usageCharges: UsageCharge[];
  creditPacks: CreditPack[];
  packRedemptions: PackRedemption[];
}

export interface ComputedInvoiceBalance {
  invoice: LedgerInvoice;
  lines: LedgerInvoiceLine[];
  allocatedCents: number;
  creditedCents: number;
  balanceDueCents: number;
  derivedStatus: LedgerInvoiceStatus;
}

export interface ComputedPaymentBalance {
  payment: LedgerPayment;
  allocatedCents: number;
  unallocatedCents: number;
}

export const LEDGER_METHOD_LABELS: Record<LedgerPaymentMethod, string> = {
  cash: 'Cash',
  eft: 'EFT',
  card: 'Card',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Bank Transfer',
  online_link: 'Online Link',
  credit_pack: 'Credit Pack',
};

export const LEDGER_CURRENCY_SYMBOLS: Record<LedgerCurrency, string> = {
  ZAR: 'R',
  UGX: 'UGX ',
  USD: '$',
  GBP: '£',
  EUR: '€',
};

export interface PendingLedgerDraft {
  source: 'appointment' | 'attendance' | 'reservation';
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  contactSourceType: LedgerContactSource;
  contactExternalRef?: string;
  serviceName: string;
  description: string;
  qty: number;
  unitAmountCents: number;
  occurredAt: string;
  preferRedeemPack?: boolean;
}
