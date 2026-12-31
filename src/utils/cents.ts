import {
  LEDGER_CURRENCY_SYMBOLS,
  type ComputedInvoiceBalance,
  type ComputedPaymentBalance,
  type CreditPack,
  type CustomerLedgerSnapshot,
  type LedgerCurrency,
  type LedgerInvoice,
  type LedgerInvoiceStatus,
} from '../types/customerLedger';

/**
 * Parses a decimal money string (e.g. "125.5", "40", "1,200.05") strictly into
 * whole integer cents WITHOUT floating-point arithmetic.
 * Returns null if invalid or negative.
 */
export function parseCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[,\s]/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const whole = Number.parseInt(wholePart, 10);
  const frac = Number.parseInt(paddedFrac, 10);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) return null;
  const total = whole * 100 + frac;
  if (!Number.isSafeInteger(total) || total < 0) return null;
  return total;
}

/**
 * Formats integer cents as a human-readable currency string using pure integer math.
 */
export function formatCents(cents: number, currency: LedgerCurrency = 'ZAR'): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const groupedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = LEDGER_CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const fracStr = frac.toString().padStart(2, '0');
  return `${negative ? '-' : ''}${symbol}${groupedWhole}.${fracStr}`;
}

/**
 * Deterministic whole-cents line total (integer multiply only).
 */
export function multiplyCents(unitAmountCents: number, qty: number): number {
  const u = Math.max(0, Math.trunc(unitAmountCents));
  const q = Math.max(1, Math.trunc(qty));
  const prod = u * q;
  if (!Number.isSafeInteger(prod)) {
    throw new Error('Amount exceeds safe integer cents limit.');
  }
  return prod;
}

/**
 * Sanitizes any external/idempotency key into a safe Firestore document ID
 * matching ^[a-zA-Z0-9_\-]+$ with deterministic collision resistance.
 */
export function safeDocId(prefix: string, rawKey: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const normalized = rawKey.trim().toLowerCase();
  const slug = normalized
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  // Deterministic 32-bit FNV-1a hash suffix prevents collisions after sanitization
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${cleanPrefix}_${slug || 'key'}_${hex}`.slice(0, 120);
}

/**
 * Validates whether a Firestore-safe document ID fits ^[a-zA-Z0-9_\-]+$ and max length 128.
 */
export function isSafeFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

/**
 * Builds the deterministic ledger root ID for a signed-in Firebase owner + OmniGrow tenant key.
 */
export function buildLedgerId(ownerUid: string, tenantKey: string): string {
  return safeDocId('ldg', `${ownerUid}_${tenantKey}`);
}

export function deriveInvoiceStatus(
  invoice: LedgerInvoice,
  allocatedCents: number,
  creditedCents: number
): LedgerInvoiceStatus {
  if (invoice.status === 'void') return 'void';
  const netDue = Math.max(0, invoice.totalCents - allocatedCents - creditedCents);
  if (invoice.totalCents > 0 && creditedCents >= invoice.totalCents) return 'credited';
  if (netDue === 0 && invoice.totalCents > 0) return 'paid';
  if (netDue === 0 && invoice.totalCents === 0) return 'paid';
  if (allocatedCents > 0 || creditedCents > 0) return 'partial';
  return 'open';
}

export function computeInvoiceBalances(
  snapshot: CustomerLedgerSnapshot
): ComputedInvoiceBalance[] {
  const linesByInvoice = new Map<string, typeof snapshot.invoiceLines>();
  for (const line of snapshot.invoiceLines) {
    const arr = linesByInvoice.get(line.invoiceId) ?? [];
    arr.push(line);
    linesByInvoice.set(line.invoiceId, arr);
  }

  const allocByInvoice = new Map<string, number>();
  for (const alloc of snapshot.allocations) {
    allocByInvoice.set(alloc.invoiceId, (allocByInvoice.get(alloc.invoiceId) ?? 0) + alloc.amountCents);
  }

  const creditByInvoice = new Map<string, number>();
  for (const cn of snapshot.creditNotes) {
    creditByInvoice.set(cn.invoiceId, (creditByInvoice.get(cn.invoiceId) ?? 0) + cn.amountCents);
  }

  return snapshot.invoices
    .map((invoice) => {
      const allocatedCents = allocByInvoice.get(invoice.id) ?? 0;
      const creditedCents = creditByInvoice.get(invoice.id) ?? 0;
      const balanceDueCents =
        invoice.status === 'void'
          ? 0
          : Math.max(0, invoice.totalCents - allocatedCents - creditedCents);
      return {
        invoice,
        lines: linesByInvoice.get(invoice.id) ?? [],
        allocatedCents,
        creditedCents,
        balanceDueCents,
        derivedStatus: deriveInvoiceStatus(invoice, allocatedCents, creditedCents),
      };
    })
    .sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate) || a.invoice.invoiceNumber.localeCompare(b.invoice.invoiceNumber));
}

export function computePaymentBalances(
  snapshot: CustomerLedgerSnapshot
): ComputedPaymentBalance[] {
  const allocByPayment = new Map<string, number>();
  for (const alloc of snapshot.allocations) {
    allocByPayment.set(alloc.paymentId, (allocByPayment.get(alloc.paymentId) ?? 0) + alloc.amountCents);
  }
  return snapshot.payments
    .map((payment) => {
      const allocatedCents = allocByPayment.get(payment.id) ?? 0;
      return {
        payment,
        allocatedCents,
        unallocatedCents: Math.max(0, payment.amountCents - allocatedCents),
      };
    })
    .sort((a, b) => b.payment.receivedDate.localeCompare(a.payment.receivedDate));
}

export interface FifoAllocationPlanItem {
  invoiceId: string;
  invoiceNumber: string;
  amountCents: number;
}

/**
 * Pure FIFO allocation planner: distributes integer cents across oldest open invoices
 * (earliest dueDate first) and returns leftover unallocated credit cents.
 */
export function planFifoAllocations(
  amountCents: number,
  openInvoices: ComputedInvoiceBalance[]
): { allocations: FifoAllocationPlanItem[]; leftoverCents: number } {
  let remaining = Math.max(0, Math.trunc(amountCents));
  const sorted = [...openInvoices]
    .filter((item) => item.derivedStatus !== 'void' && item.balanceDueCents > 0)
    .sort(
      (a, b) =>
        a.invoice.dueDate.localeCompare(b.invoice.dueDate) ||
        a.invoice.invoiceNumber.localeCompare(b.invoice.invoiceNumber)
    );

  const allocations: FifoAllocationPlanItem[] = [];
  for (const item of sorted) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, item.balanceDueCents);
    if (take > 0) {
      allocations.push({
        invoiceId: item.invoice.id,
        invoiceNumber: item.invoice.invoiceNumber,
        amountCents: take,
      });
      remaining -= take;
    }
  }
  return { allocations, leftoverCents: remaining };
}

export function isPackExpired(pack: CreditPack, todayYmd: string): boolean {
  if (!pack.expiresAt) return false;
  return pack.expiresAt < todayYmd;
}

export function getEffectivePackStatus(pack: CreditPack, todayYmd: string): CreditPack['status'] {
  if (pack.remainingSessions <= 0) return 'exhausted';
  if (isPackExpired(pack, todayYmd)) return 'expired';
  return 'active';
}

export function randomIdempotencyKey(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export interface BatchAllocationItem {
  contactId: string;
  currency: LedgerCurrency;
  paymentId: string;
  paymentRef: string;
  invoiceId: string;
  invoiceNumber: string;
  dueDate: string;
  amountCents: number;
}

export interface BatchInvoiceImpact {
  invoiceId: string;
  invoiceNumber: string;
  contactId: string;
  currency: LedgerCurrency;
  prevDueCents: number;
  appliedCents: number;
  newDueCents: number;
  nextStatus: LedgerInvoiceStatus;
}

export interface BatchReconciliationPlan {
  allocations: BatchAllocationItem[];
  invoiceImpacts: BatchInvoiceImpact[];
  totalAllocatedCents: number;
  remainingCreditCents: number;
  remainingDueCents: number;
  affectedCustomerIds: string[];
  truncated: boolean;
}

/**
 * Pure FIFO batch credit reconciler across multiple customers and unpaid invoices.
 * Strictly pairs unallocated payment credits with open invoices of the exact same
 * customer and currency using integer cents only.
 */
export function planBatchCreditReconciliation(
  snapshot: CustomerLedgerSnapshot,
  options: {
    todayYmd: string;
    contactIdFilter?: string;
    currencyFilter?: LedgerCurrency;
    onlyOverdue?: boolean;
    selectedInvoiceIds?: Set<string>;
    maxAllocations?: number;
  }
): BatchReconciliationPlan {
  const maxAlloc = options.maxAllocations ?? 150;
  const invBalances = computeInvoiceBalances(snapshot);
  const payBalances = computePaymentBalances(snapshot);

  const openInvoices = invBalances
    .filter((b) => {
      if (b.derivedStatus === 'void' || b.balanceDueCents <= 0) return false;
      if (options.contactIdFilter && b.invoice.contactId !== options.contactIdFilter) return false;
      if (options.currencyFilter && b.invoice.currency !== options.currencyFilter) return false;
      if (options.onlyOverdue && b.invoice.dueDate >= options.todayYmd) return false;
      if (options.selectedInvoiceIds && !options.selectedInvoiceIds.has(b.invoice.id)) return false;
      return true;
    })
    .sort(
      (a, b) =>
        a.invoice.dueDate.localeCompare(b.invoice.dueDate) ||
        a.invoice.invoiceNumber.localeCompare(b.invoice.invoiceNumber)
    );

  // Oldest received payment credits first (FIFO)
  const availableCredits = payBalances
    .filter((p) => {
      if (p.unallocatedCents <= 0) return false;
      if (options.contactIdFilter && p.payment.contactId !== options.contactIdFilter) return false;
      if (options.currencyFilter && p.payment.currency !== options.currencyFilter) return false;
      return true;
    })
    .sort(
      (a, b) =>
        a.payment.receivedDate.localeCompare(b.payment.receivedDate) ||
        a.payment.idempotencyKey.localeCompare(b.payment.idempotencyKey)
    )
    .map((p) => ({
      ...p,
      remainingCents: Math.trunc(p.unallocatedCents),
    }));

  const totalCreditPoolBefore = availableCredits.reduce((s, p) => s + p.remainingCents, 0);
  const totalDueBefore = openInvoices.reduce((s, b) => s + Math.trunc(b.balanceDueCents), 0);

  const allocations: BatchAllocationItem[] = [];
  const appliedByInvoice = new Map<string, number>();
  const affectedCustomerSet = new Set<string>();
  let truncated = false;

  for (const invBal of openInvoices) {
    let invNeed = Math.trunc(invBal.balanceDueCents);
    if (invNeed <= 0) continue;

    for (const credit of availableCredits) {
      if (invNeed <= 0) break;
      if (credit.remainingCents <= 0) continue;
      if (credit.payment.contactId !== invBal.invoice.contactId) continue;
      if (credit.payment.currency !== invBal.invoice.currency) continue;

      if (allocations.length >= maxAlloc) {
        truncated = true;
        break;
      }

      const take = Math.min(invNeed, credit.remainingCents);
      if (take > 0) {
        allocations.push({
          contactId: invBal.invoice.contactId,
          currency: invBal.invoice.currency,
          paymentId: credit.payment.id,
          paymentRef: credit.payment.reference || credit.payment.idempotencyKey,
          invoiceId: invBal.invoice.id,
          invoiceNumber: invBal.invoice.invoiceNumber,
          dueDate: invBal.invoice.dueDate,
          amountCents: take,
        });
        invNeed -= take;
        credit.remainingCents -= take;
        appliedByInvoice.set(
          invBal.invoice.id,
          (appliedByInvoice.get(invBal.invoice.id) ?? 0) + take
        );
        affectedCustomerSet.add(invBal.invoice.contactId);
      }
    }
    if (truncated) break;
  }

  const invoiceImpacts: BatchInvoiceImpact[] = [];
  for (const invBal of openInvoices) {
    const applied = appliedByInvoice.get(invBal.invoice.id) ?? 0;
    if (applied <= 0) continue;
    const newDue = Math.max(0, invBal.balanceDueCents - applied);
    invoiceImpacts.push({
      invoiceId: invBal.invoice.id,
      invoiceNumber: invBal.invoice.invoiceNumber,
      contactId: invBal.invoice.contactId,
      currency: invBal.invoice.currency,
      prevDueCents: invBal.balanceDueCents,
      appliedCents: applied,
      newDueCents: newDue,
      nextStatus: deriveInvoiceStatus(
        invBal.invoice,
        invBal.allocatedCents + applied,
        invBal.creditedCents
      ),
    });
  }

  const totalAllocatedCents = allocations.reduce((s, a) => s + a.amountCents, 0);

  return {
    allocations,
    invoiceImpacts,
    totalAllocatedCents,
    remainingCreditCents: Math.max(0, totalCreditPoolBefore - totalAllocatedCents),
    remainingDueCents: Math.max(0, totalDueBefore - totalAllocatedCents),
    affectedCustomerIds: Array.from(affectedCustomerSet),
    truncated,
  };
}
