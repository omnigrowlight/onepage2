import type {
  CreditPack,
  CustomerLedgerSnapshot,
  LedgerAllocation,
  LedgerAllocationMode,
  LedgerContact,
  LedgerContactSource,
  LedgerCreditNote,
  LedgerCurrency,
  LedgerInvoice,
  LedgerInvoiceLine,
  LedgerPayment,
  LedgerPaymentMethod,
  PackRedemption,
  UsageCharge,
} from '../types/customerLedger';
import type { OmniGrowData } from '../types/omnigrow';
import {
  computeInvoiceBalances,
  deriveInvoiceStatus,
  isPackExpired,
  multiplyCents,
  planFifoAllocations,
  safeDocId,
  type BatchReconciliationPlan,
} from '../utils/cents';

const STORAGE_PREFIX = 'omnigrow_local_ledger_v1_';

export function isLocalLedgerId(ledgerId: string): boolean {
  return ledgerId.startsWith('local_');
}

export function buildLocalLedgerId(tenantKey: string): string {
  return `local_${safeDocId('ws', tenantKey || 'workspace')}`;
}

function emptySnapshot(): CustomerLedgerSnapshot {
  return {
    contacts: [],
    invoices: [],
    invoiceLines: [],
    payments: [],
    allocations: [],
    creditNotes: [],
    usageCharges: [],
    creditPacks: [],
    packRedemptions: [],
  };
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowIso(): string {
  return new Date().toISOString();
}

function randomShortId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`;
}

function storageKey(ledgerId: string): string {
  return `${STORAGE_PREFIX}${ledgerId}`;
}

function readLocal(ledgerId: string): CustomerLedgerSnapshot {
  try {
    const raw = localStorage.getItem(storageKey(ledgerId));
    if (!raw) return emptySnapshot();
    const parsed = JSON.parse(raw) as Partial<CustomerLedgerSnapshot>;
    return {
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      invoiceLines: Array.isArray(parsed.invoiceLines) ? parsed.invoiceLines : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      allocations: Array.isArray(parsed.allocations) ? parsed.allocations : [],
      creditNotes: Array.isArray(parsed.creditNotes) ? parsed.creditNotes : [],
      usageCharges: Array.isArray(parsed.usageCharges) ? parsed.usageCharges : [],
      creditPacks: Array.isArray(parsed.creditPacks) ? parsed.creditPacks : [],
      packRedemptions: Array.isArray(parsed.packRedemptions) ? parsed.packRedemptions : [],
    };
  } catch {
    return emptySnapshot();
  }
}

function writeLocal(ledgerId: string, snap: CustomerLedgerSnapshot): void {
  try {
    localStorage.setItem(storageKey(ledgerId), JSON.stringify(snap));
  } catch {
    throw new Error('Could not save ledger changes to browser storage.');
  }
}

export function localFetchSnapshot(ledgerId: string): CustomerLedgerSnapshot {
  return readLocal(ledgerId);
}

export function localCreateContact(
  ledgerId: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    sourceType: LedgerContactSource;
    externalRef?: string;
  }
): string {
  const name = input.name.trim().slice(0, 160);
  if (!name) throw new Error('Customer name is required.');
  const snap = readLocal(ledgerId);
  const refKey = input.externalRef?.trim() || `${input.sourceType}_${name}_${input.phone || ''}`;
  const id = safeDocId('cnt', refKey);
  const ts = nowIso();
  const idx = snap.contacts.findIndex((c) => c.id === id);
  const rec: LedgerContact = {
    id,
    name,
    phone: (input.phone ?? '').trim().slice(0, 40),
    email: (input.email ?? '').trim().slice(0, 160),
    sourceType: input.sourceType,
    externalRef: (input.externalRef ?? '').trim().slice(0, 120),
    createdAt: idx >= 0 ? snap.contacts[idx].createdAt : ts,
    updatedAt: ts,
  };
  if (idx >= 0) {
    snap.contacts[idx] = rec;
  } else {
    snap.contacts.unshift(rec);
  }
  writeLocal(ledgerId, snap);
  return id;
}

export function localSyncWorkspaceContacts(
  ledgerId: string,
  data: OmniGrowData,
  existingContacts: LedgerContact[]
): number {
  const snap = readLocal(ledgerId);
  const existingIds = new Set([...existingContacts, ...snap.contacts].map((c) => c.id));
  const ts = nowIso();
  let added = 0;

  for (const learner of data.learners.slice(0, 50)) {
    const ref = `learner:${learner.id}`;
    const id = safeDocId('cnt', ref);
    if (!existingIds.has(id)) {
      snap.contacts.push({
        id,
        name: (learner.payerName ? `${learner.fullName} (${learner.payerName})` : learner.fullName).slice(0, 160),
        phone: (learner.payerPhone || '').slice(0, 40),
        email: (learner.email || '').slice(0, 160),
        sourceType: 'learner',
        externalRef: ref.slice(0, 120),
        createdAt: ts,
        updatedAt: ts,
      });
      existingIds.add(id);
      added += 1;
    }
  }

  for (const client of data.clients.slice(0, 50)) {
    const ref = `client:${client.id}`;
    const id = safeDocId('cnt', ref);
    if (!existingIds.has(id)) {
      snap.contacts.push({
        id,
        name: client.fullName.slice(0, 160),
        phone: (client.phone || '').slice(0, 40),
        email: (client.email || '').slice(0, 160),
        sourceType: 'client',
        externalRef: ref.slice(0, 120),
        createdAt: ts,
        updatedAt: ts,
      });
      existingIds.add(id);
      added += 1;
    }
  }

  if (added > 0) writeLocal(ledgerId, snap);
  return added;
}

export function localLogUsageCharge(
  ledgerId: string,
  input: {
    contactId: string;
    serviceName: string;
    description: string;
    qty: number;
    unitAmountCents: number;
    currency: LedgerCurrency;
    occurredAt: string;
  }
): string {
  const qty = Math.max(1, Math.trunc(input.qty));
  const unitAmountCents = Math.max(0, Math.trunc(input.unitAmountCents));
  const amountCents = multiplyCents(unitAmountCents, qty);
  const chargeId = randomShortId('chg');
  const ts = nowIso();
  const snap = readLocal(ledgerId);
  const rec: UsageCharge = {
    id: chargeId,
    contactId: input.contactId,
    serviceName: input.serviceName.trim().slice(0, 120) || 'Service',
    description: input.description.trim().slice(0, 240) || input.serviceName.trim().slice(0, 240) || 'Usage charge',
    qty,
    unitAmountCents,
    amountCents,
    currency: input.currency,
    occurredAt: input.occurredAt || todayYmd(),
    status: 'unbilled',
    invoiceId: '',
    packId: '',
    createdAt: ts,
    updatedAt: ts,
  };
  snap.usageCharges.unshift(rec);
  writeLocal(ledgerId, snap);
  return chargeId;
}

export function localWaiveUsageCharge(ledgerId: string, chargeId: string): void {
  const snap = readLocal(ledgerId);
  const target = snap.usageCharges.find((c) => c.id === chargeId);
  if (!target) throw new Error('Usage charge not found.');
  if (target.status !== 'unbilled') throw new Error('Only unbilled charges can be waived.');
  target.status = 'waived';
  target.updatedAt = nowIso();
  writeLocal(ledgerId, snap);
}

export function localRollUpChargesToInvoice(
  ledgerId: string,
  input: {
    contactId: string;
    charges: UsageCharge[];
    externalKey: string;
    invoiceNumber: string;
    currency: LedgerCurrency;
    dueDate: string;
    notes: string;
  }
): { invoiceId: string; duplicate: boolean; totalCents: number } {
  const requestedIds = new Set(
    input.charges
      .filter((c) => c.contactId === input.contactId && c.status === 'unbilled' && c.currency === input.currency)
      .map((c) => c.id)
  );
  if (requestedIds.size === 0) {
    throw new Error('Select at least one unbilled charge for this customer and currency.');
  }
  const invoiceId = safeDocId('inv', input.externalKey);
  const snap = readLocal(ledgerId);
  if (snap.invoices.some((i) => i.id === invoiceId)) {
    return { invoiceId, duplicate: true, totalCents: 0 };
  }
  const liveUnbilled = snap.usageCharges.filter(
    (c) =>
      requestedIds.has(c.id) &&
      c.contactId === input.contactId &&
      c.status === 'unbilled' &&
      c.currency === input.currency
  );
  if (liveUnbilled.length === 0) {
    throw new Error('Selected charges have already been billed or waived.');
  }
  const ts = nowIso();
  const totalCents = liveUnbilled.reduce((sum, c) => sum + Math.trunc(c.amountCents), 0);
  const inv: LedgerInvoice = {
    id: invoiceId,
    contactId: input.contactId,
    externalKey: input.externalKey.trim().slice(0, 120),
    invoiceNumber: input.invoiceNumber.trim().slice(0, 60) || 'LED-INV',
    currency: input.currency,
    totalCents,
    dueDate: input.dueDate || todayYmd(),
    status: 'open',
    notes: input.notes.trim().slice(0, 500),
    createdAt: ts,
    updatedAt: ts,
  };
  snap.invoices.unshift(inv);

  for (const liveCh of liveUnbilled) {
    const ln: LedgerInvoiceLine = {
      id: randomShortId('ln'),
      invoiceId,
      description: `${liveCh.serviceName}: ${liveCh.description}`.slice(0, 240),
      qty: Math.max(1, Math.trunc(liveCh.qty)),
      unitAmountCents: Math.max(0, Math.trunc(liveCh.unitAmountCents)),
      amountCents: Math.max(0, Math.trunc(liveCh.amountCents)),
      usageChargeId: liveCh.id,
      createdAt: ts,
    };
    snap.invoiceLines.push(ln);
    liveCh.status = 'invoiced';
    liveCh.invoiceId = invoiceId;
    liveCh.updatedAt = ts;
  }

  writeLocal(ledgerId, snap);
  return { invoiceId, duplicate: false, totalCents };
}

export function localCreateManualInvoice(
  ledgerId: string,
  input: {
    contactId: string;
    externalKey: string;
    invoiceNumber: string;
    currency: LedgerCurrency;
    dueDate: string;
    notes: string;
    lines: Array<{ description: string; qty: number; unitAmountCents: number }>;
  }
): { invoiceId: string; duplicate: boolean; totalCents: number } {
  const validLines = input.lines
    .map((l) => {
      const qty = Math.max(1, Math.trunc(l.qty));
      const unitAmountCents = Math.max(0, Math.trunc(l.unitAmountCents));
      return {
        description: l.description.trim().slice(0, 240),
        qty,
        unitAmountCents,
        amountCents: multiplyCents(unitAmountCents, qty),
      };
    })
    .filter((l) => l.description.length > 0 && l.amountCents >= 0);

  if (validLines.length === 0) {
    throw new Error('Add at least one invoice line item.');
  }

  const invoiceId = safeDocId('inv', input.externalKey);
  const snap = readLocal(ledgerId);
  if (snap.invoices.some((i) => i.id === invoiceId)) {
    return { invoiceId, duplicate: true, totalCents: 0 };
  }
  const ts = nowIso();
  const totalCents = validLines.reduce((sum, l) => sum + l.amountCents, 0);
  snap.invoices.unshift({
    id: invoiceId,
    contactId: input.contactId,
    externalKey: input.externalKey.trim().slice(0, 120),
    invoiceNumber: input.invoiceNumber.trim().slice(0, 60) || 'LED-INV',
    currency: input.currency,
    totalCents,
    dueDate: input.dueDate || todayYmd(),
    status: 'open',
    notes: input.notes.trim().slice(0, 500),
    createdAt: ts,
    updatedAt: ts,
  });
  for (const l of validLines) {
    snap.invoiceLines.push({
      id: randomShortId('ln'),
      invoiceId,
      description: l.description,
      qty: l.qty,
      unitAmountCents: l.unitAmountCents,
      amountCents: l.amountCents,
      usageChargeId: '',
      createdAt: ts,
    });
  }
  writeLocal(ledgerId, snap);
  return { invoiceId, duplicate: false, totalCents };
}

export function localRecordPaymentWithAllocations(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  input: {
    contactId: string;
    idempotencyKey: string;
    method: LedgerPaymentMethod;
    currency: LedgerCurrency;
    amountCents: number;
    reference: string;
    receivedDate: string;
    mode: LedgerAllocationMode;
    manualAllocations?: Array<{ invoiceId: string; amountCents: number }>;
  }
): {
  paymentId: string;
  duplicate: boolean;
  allocatedCents: number;
  leftoverCents: number;
} {
  const amountCents = Math.trunc(input.amountCents);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const paymentId = safeDocId('pay', input.idempotencyKey);
  const snap = readLocal(ledgerId);
  if (snap.payments.some((p) => p.id === paymentId)) {
    return { paymentId, duplicate: true, allocatedCents: 0, leftoverCents: 0 };
  }

  const contactBalances = computeInvoiceBalances(snapshot).filter(
    (b) =>
      b.invoice.contactId === input.contactId &&
      b.invoice.currency === input.currency &&
      b.derivedStatus !== 'void' &&
      b.balanceDueCents > 0
  );

  let planned: Array<{ invoiceId: string; amountCents: number }> = [];
  if (input.mode === 'fifo') {
    planned = planFifoAllocations(amountCents, contactBalances).allocations.map((a) => ({
      invoiceId: a.invoiceId,
      amountCents: a.amountCents,
    }));
  } else {
    const balMap = new Map(contactBalances.map((b) => [b.invoice.id, b.balanceDueCents]));
    let sum = 0;
    for (const row of input.manualAllocations ?? []) {
      const a = Math.trunc(row.amountCents);
      if (a <= 0) continue;
      if (a > (balMap.get(row.invoiceId) ?? 0)) {
        throw new Error('Manual allocation exceeds an invoice balance due.');
      }
      sum += a;
      planned.push({ invoiceId: row.invoiceId, amountCents: a });
    }
    if (sum > amountCents) {
      throw new Error('Total manual allocations cannot exceed the payment amount.');
    }
  }

  const ts = nowIso();
  const allocatedTotal = planned.reduce((s, p) => s + p.amountCents, 0);
  const pay: LedgerPayment = {
    id: paymentId,
    contactId: input.contactId,
    idempotencyKey: input.idempotencyKey.trim().slice(0, 120),
    method: input.method,
    currency: input.currency,
    amountCents,
    reference: input.reference.trim().slice(0, 120),
    receivedDate: input.receivedDate || todayYmd(),
    createdAt: ts,
  };
  snap.payments.unshift(pay);

  const balanceLookup = new Map(contactBalances.map((b) => [b.invoice.id, b]));
  for (const p of planned) {
    const alc: LedgerAllocation = {
      id: randomShortId('alc'),
      paymentId,
      invoiceId: p.invoiceId,
      amountCents: p.amountCents,
      mode: input.mode,
      createdAt: ts,
    };
    snap.allocations.push(alc);

    const inv = snap.invoices.find((i) => i.id === p.invoiceId);
    const prevBal = balanceLookup.get(p.invoiceId);
    if (inv && prevBal) {
      inv.status = deriveInvoiceStatus(
        inv,
        prevBal.allocatedCents + p.amountCents,
        prevBal.creditedCents
      );
      inv.updatedAt = ts;
    }
  }

  writeLocal(ledgerId, snap);
  return {
    paymentId,
    duplicate: false,
    allocatedCents: allocatedTotal,
    leftoverCents: Math.max(0, amountCents - allocatedTotal),
  };
}

export function localAllocateExistingCredit(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  input: {
    paymentId: string;
    availableCents: number;
    contactId: string;
    currency: LedgerCurrency;
    invoiceId?: string;
    amountCents?: number;
  }
): { allocatedCents: number; leftoverCents: number } {
  const available = Math.trunc(input.availableCents);
  if (available <= 0) throw new Error('No unallocated credit left on this payment.');
  const snap = readLocal(ledgerId);
  const contactBalances = computeInvoiceBalances(snapshot).filter(
    (b) =>
      b.invoice.contactId === input.contactId &&
      b.invoice.currency === input.currency &&
      b.derivedStatus !== 'void' &&
      b.balanceDueCents > 0
  );

  let planned: Array<{ invoiceId: string; amountCents: number }> = [];
  if (input.invoiceId) {
    const target = contactBalances.find((b) => b.invoice.id === input.invoiceId);
    if (!target) throw new Error('Invoice not eligible for allocation.');
    const apply = Math.min(available, target.balanceDueCents, Math.trunc(input.amountCents ?? available));
    if (apply <= 0) throw new Error('Allocation amount must be greater than zero.');
    planned = [{ invoiceId: target.invoice.id, amountCents: apply }];
  } else {
    planned = planFifoAllocations(available, contactBalances).allocations.map((a) => ({
      invoiceId: a.invoiceId,
      amountCents: a.amountCents,
    }));
  }

  if (planned.length === 0) {
    throw new Error('No open invoices found to allocate credit against.');
  }

  const ts = nowIso();
  const balanceLookup = new Map(contactBalances.map((b) => [b.invoice.id, b]));
  let allocated = 0;
  for (const p of planned) {
    snap.allocations.push({
      id: randomShortId('alc'),
      paymentId: input.paymentId,
      invoiceId: p.invoiceId,
      amountCents: p.amountCents,
      mode: input.invoiceId ? 'manual' : 'fifo',
      createdAt: ts,
    });
    allocated += p.amountCents;
    const inv = snap.invoices.find((i) => i.id === p.invoiceId);
    const prevBal = balanceLookup.get(p.invoiceId);
    if (inv && prevBal) {
      inv.status = deriveInvoiceStatus(
        inv,
        prevBal.allocatedCents + p.amountCents,
        prevBal.creditedCents
      );
      inv.updatedAt = ts;
    }
  }

  writeLocal(ledgerId, snap);
  return { allocatedCents: allocated, leftoverCents: Math.max(0, available - allocated) };
}

export function localExecuteBatchPaymentAllocations(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  plan: BatchReconciliationPlan
): {
  allocationsCreated: number;
  invoicesUpdated: number;
  totalAllocatedCents: number;
} {
  if (plan.allocations.length === 0) {
    throw new Error('No eligible allocations to process.');
  }
  const snap = readLocal(ledgerId);
  const balanceLookup = new Map(computeInvoiceBalances(snapshot).map((b) => [b.invoice.id, b]));
  const addedPerInvoice = new Map<string, number>();
  const ts = nowIso();
  let totalAllocatedCents = 0;

  for (const item of plan.allocations) {
    snap.allocations.push({
      id: randomShortId('alc'),
      paymentId: item.paymentId,
      invoiceId: item.invoiceId,
      amountCents: Math.trunc(item.amountCents),
      mode: 'fifo',
      createdAt: ts,
    });
    totalAllocatedCents += Math.trunc(item.amountCents);
    addedPerInvoice.set(
      item.invoiceId,
      (addedPerInvoice.get(item.invoiceId) ?? 0) + Math.trunc(item.amountCents)
    );
  }

  let invoicesUpdated = 0;
  for (const [invoiceId, added] of addedPerInvoice.entries()) {
    const inv = snap.invoices.find((i) => i.id === invoiceId);
    const prevBal = balanceLookup.get(invoiceId);
    if (inv && prevBal) {
      const nextStatus = deriveInvoiceStatus(
        inv,
        prevBal.allocatedCents + added,
        prevBal.creditedCents
      );
      if (nextStatus !== inv.status) {
        inv.status = nextStatus;
        inv.updatedAt = ts;
        invoicesUpdated += 1;
      }
    }
  }

  writeLocal(ledgerId, snap);
  return {
    allocationsCreated: plan.allocations.length,
    invoicesUpdated,
    totalAllocatedCents,
  };
}

export function localIssueInvoiceCreditNote(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  input: {
    invoiceId: string;
    creditNumber: string;
    amountCents: number;
    reason: string;
  }
): void {
  const bal = computeInvoiceBalances(snapshot).find((b) => b.invoice.id === input.invoiceId);
  if (!bal) throw new Error('Invoice not found.');
  if (bal.derivedStatus === 'void') throw new Error('Cannot credit a voided invoice.');
  const amountCents = Math.trunc(input.amountCents);
  if (amountCents <= 0 || amountCents > bal.balanceDueCents) {
    throw new Error('Credit note amount must be between 0.01 and the remaining invoice balance.');
  }
  const snap = readLocal(ledgerId);
  const ts = nowIso();
  const cn: LedgerCreditNote = {
    id: randomShortId('crn'),
    invoiceId: input.invoiceId,
    creditNumber: input.creditNumber.trim().slice(0, 60) || 'CRN-1',
    amountCents,
    reason: input.reason.trim().slice(0, 240) || 'Billing adjustment',
    createdAt: ts,
  };
  snap.creditNotes.push(cn);
  const inv = snap.invoices.find((i) => i.id === input.invoiceId);
  if (inv) {
    inv.status = deriveInvoiceStatus(
      inv,
      bal.allocatedCents,
      bal.creditedCents + amountCents
    );
    inv.updatedAt = ts;
  }
  writeLocal(ledgerId, snap);
}

export function localVoidLedgerInvoice(ledgerId: string, invoiceId: string): void {
  const snap = readLocal(ledgerId);
  const inv = snap.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error('Invoice not found.');
  inv.status = 'void';
  inv.updatedAt = nowIso();
  writeLocal(ledgerId, snap);
}

export function localCreateCreditPack(
  ledgerId: string,
  input: {
    contactId: string;
    serviceName: string;
    packLabel: string;
    totalSessions: number;
    priceCents: number;
    currency: LedgerCurrency;
    expiresAt: string;
  }
): string {
  const packId = randomShortId('pck');
  const totalSessions = Math.max(1, Math.trunc(input.totalSessions));
  const priceCents = Math.max(0, Math.trunc(input.priceCents));
  const ts = nowIso();
  const snap = readLocal(ledgerId);
  const pack: CreditPack = {
    id: packId,
    contactId: input.contactId,
    serviceName: input.serviceName.trim().slice(0, 120) || 'Service',
    packLabel: input.packLabel.trim().slice(0, 120) || `${totalSessions}x Pack`,
    totalSessions,
    remainingSessions: totalSessions,
    priceCents,
    currency: input.currency,
    expiresAt: input.expiresAt.trim().slice(0, 10),
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
  };
  snap.creditPacks.unshift(pack);
  writeLocal(ledgerId, snap);
  return packId;
}

export function localRedeemCreditPackSession(
  ledgerId: string,
  input: {
    packId: string;
    sessionsUsed: number;
    note: string;
    usageChargeId?: string;
    redeemedAt?: string;
  }
): { remainingSessions: number } {
  const sessionsUsed = Math.max(1, Math.trunc(input.sessionsUsed));
  const today = input.redeemedAt || todayYmd();
  const ts = nowIso();
  const snap = readLocal(ledgerId);
  const pack = snap.creditPacks.find((p) => p.id === input.packId);
  if (!pack) throw new Error('Prepaid pack not found.');
  if (pack.status !== 'active') throw new Error('This session pack is no longer active.');
  if (isPackExpired(pack, today)) {
    pack.status = 'expired';
    pack.updatedAt = ts;
    writeLocal(ledgerId, snap);
    throw new Error('This session pack has expired.');
  }
  if (pack.remainingSessions < sessionsUsed) {
    throw new Error('Not enough remaining sessions in this pack.');
  }
  pack.remainingSessions -= sessionsUsed;
  if (pack.remainingSessions === 0) pack.status = 'exhausted';
  pack.updatedAt = ts;

  const redemption: PackRedemption = {
    id: randomShortId('red'),
    packId: pack.id,
    contactId: pack.contactId,
    serviceName: pack.serviceName,
    sessionsUsed,
    note: input.note.trim().slice(0, 240) || 'Session redeemed',
    usageChargeId: (input.usageChargeId ?? '').trim(),
    redeemedAt: today,
    createdAt: ts,
  };
  snap.packRedemptions.unshift(redemption);

  if (input.usageChargeId) {
    const ch = snap.usageCharges.find((c) => c.id === input.usageChargeId);
    if (ch && ch.status === 'unbilled') {
      ch.status = 'covered_by_pack';
      ch.packId = pack.id;
      ch.updatedAt = ts;
    }
  }

  writeLocal(ledgerId, snap);
  return { remainingSessions: pack.remainingSessions };
}

export function localSeedStarterRecords(
  ledgerId: string,
  currency: LedgerCurrency,
  isSchool: boolean
): void {
  const snap = readLocal(ledgerId);
  const today = todayYmd();
  const ts = nowIso();
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 90);
  const expiresYmd = futureDate.toISOString().slice(0, 10);

  const due1 = new Date();
  due1.setDate(due1.getDate() + 14);
  const due1Ymd = due1.toISOString().slice(0, 10);

  const c1Id = safeDocId('cnt', 'starter_customer_1');
  const c2Id = safeDocId('cnt', 'starter_customer_2');
  const packId = safeDocId('pck', 'starter_bundle_1');
  const invId = safeDocId('inv', 'starter_inv_1001');
  const ch1Id = safeDocId('chg', 'starter_chg_1');
  const ch2Id = safeDocId('chg', 'starter_chg_2');
  const lnId = safeDocId('ln', 'starter_ln_1');

  const unitCents = currency === 'UGX' ? 4500000 : 25000;
  const packPriceCents = currency === 'UGX' ? 38000000 : 200000;

  if (!snap.contacts.some((c) => c.id === c1Id)) {
    snap.contacts.push({
      id: c1Id,
      name: isSchool ? 'Thabo Mokoena (Parent)' : 'Amara Ndlovu',
      phone: '+27 82 555 0141',
      email: 'amara@example.com',
      sourceType: isSchool ? 'learner' : 'client',
      externalRef: 'starter_1',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.contacts.some((c) => c.id === c2Id)) {
    snap.contacts.push({
      id: c2Id,
      name: isSchool ? 'Grace Okello (Parent)' : 'Lerato Khumalo',
      phone: '+27 83 555 0198',
      email: 'lerato@example.com',
      sourceType: isSchool ? 'learner' : 'client',
      externalRef: 'starter_2',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.creditPacks.some((p) => p.id === packId)) {
    snap.creditPacks.unshift({
      id: packId,
      contactId: c1Id,
      serviceName: isSchool ? 'Aftercare Session' : 'Salon Visit',
      packLabel: isSchool ? '10 Aftercare Sessions Pack' : '10 Salon Visits Bundle',
      totalSessions: 10,
      remainingSessions: 10,
      priceCents: packPriceCents,
      currency,
      expiresAt: expiresYmd,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.usageCharges.some((c) => c.id === ch1Id)) {
    snap.usageCharges.unshift({
      id: ch1Id,
      contactId: c2Id,
      serviceName: isSchool ? 'Extra Tutoring' : 'Deep Conditioning Add-on',
      description: isSchool ? 'Maths revision hour' : 'Keratin treatment add-on',
      qty: 1,
      unitAmountCents: unitCents,
      amountCents: unitCents,
      currency,
      occurredAt: today,
      status: 'unbilled',
      invoiceId: '',
      packId: '',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.usageCharges.some((c) => c.id === ch2Id)) {
    snap.usageCharges.unshift({
      id: ch2Id,
      contactId: c2Id,
      serviceName: isSchool ? 'Aftercare Session' : 'Salon Visit',
      description: isSchool ? 'Late pickup afternoon care' : 'Wash & style express visit',
      qty: 2,
      unitAmountCents: unitCents,
      amountCents: unitCents * 2,
      currency,
      occurredAt: today,
      status: 'unbilled',
      invoiceId: '',
      packId: '',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.invoices.some((i) => i.id === invId)) {
    snap.invoices.unshift({
      id: invId,
      contactId: c2Id,
      externalKey: 'starter-inv-1001',
      invoiceNumber: 'LED-1001',
      currency,
      totalCents: unitCents * 2,
      dueDate: due1Ymd,
      status: 'open',
      notes: 'Starter usage invoice showing itemized visits.',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (!snap.invoiceLines.some((l) => l.id === lnId)) {
    snap.invoiceLines.push({
      id: lnId,
      invoiceId: invId,
      description: isSchool ? 'Aftercare Session (x2 visits)' : 'Cleaning Session (x2 visits)',
      qty: 2,
      unitAmountCents: unitCents,
      amountCents: unitCents * 2,
      usageChargeId: '',
      createdAt: ts,
    });
  }
  writeLocal(ledgerId, snap);
}
