import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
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
import {
  isLocalLedgerId,
  localAllocateExistingCredit,
  localCreateContact,
  localCreateCreditPack,
  localCreateManualInvoice,
  localExecuteBatchPaymentAllocations,
  localFetchSnapshot,
  localIssueInvoiceCreditNote,
  localLogUsageCharge,
  localRecordPaymentWithAllocations,
  localRedeemCreditPackSession,
  localRollUpChargesToInvoice,
  localSeedStarterRecords,
  localSyncWorkspaceContacts,
  localVoidLedgerInvoice,
  localWaiveUsageCharge,
} from './localLedgerStore';

const QUERY_LIMIT = 200;

function ledgerDocRef(ledgerId: string) {
  return doc(db, 'ledgers', ledgerId);
}

function subCol(ledgerId: string, subName: string) {
  return collection(db, 'ledgers', ledgerId, subName);
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function randomShortId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`;
}

export async function ensureLedgerRoot(
  ledgerId: string,
  ownerId: string,
  tenantKey: string,
  currency: LedgerCurrency
): Promise<void> {
  if (isLocalLedgerId(ledgerId)) return;
  const path = `ledgers/${ledgerId}`;
  try {
    const ref = ledgerDocRef(ledgerId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId,
        tenantKey: tenantKey.slice(0, 120),
        currency,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLedgerSnapshot(ledgerId: string): Promise<CustomerLedgerSnapshot> {
  if (isLocalLedgerId(ledgerId)) return localFetchSnapshot(ledgerId);
  const basePath = `ledgers/${ledgerId}`;
  try {
    const [
      contactsSnap,
      invoicesSnap,
      linesSnap,
      paymentsSnap,
      allocationsSnap,
      creditNotesSnap,
      usageSnap,
      packsSnap,
      redemptionsSnap,
    ] = await Promise.all([
      getDocs(query(subCol(ledgerId, 'contacts'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'invoices'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'invoice_lines'), limit(QUERY_LIMIT * 2))),
      getDocs(query(subCol(ledgerId, 'payments'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'allocations'), limit(QUERY_LIMIT * 2))),
      getDocs(query(subCol(ledgerId, 'credit_notes'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'usage_charges'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'credit_packs'), limit(QUERY_LIMIT))),
      getDocs(query(subCol(ledgerId, 'pack_redemptions'), limit(QUERY_LIMIT))),
    ]);

    return {
      contacts: contactsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerContact, 'id'>) })),
      invoices: invoicesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerInvoice, 'id'>) })),
      invoiceLines: linesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerInvoiceLine, 'id'>) })),
      payments: paymentsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerPayment, 'id'>) })),
      allocations: allocationsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerAllocation, 'id'>) })),
      creditNotes: creditNotesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerCreditNote, 'id'>) })),
      usageCharges: usageSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UsageCharge, 'id'>) })),
      creditPacks: packsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CreditPack, 'id'>) })),
      packRedemptions: redemptionsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PackRedemption, 'id'>) })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

export async function createLedgerContact(
  ledgerId: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    sourceType: LedgerContactSource;
    externalRef?: string;
  }
): Promise<string> {
  if (isLocalLedgerId(ledgerId)) return localCreateContact(ledgerId, input);
  const name = input.name.trim().slice(0, 160);
  if (!name) throw new Error('Customer name is required.');
  const refKey = input.externalRef?.trim() || `${input.sourceType}_${name}_${input.phone || ''}`;
  const contactId = safeDocId('cnt', refKey);
  const path = `ledgers/${ledgerId}/contacts/${contactId}`;
  try {
    await setDoc(doc(db, path), {
      name,
      phone: (input.phone || '').trim().slice(0, 40),
      email: (input.email || '').trim().slice(0, 160),
      sourceType: input.sourceType,
      externalRef: (input.externalRef || '').trim().slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return contactId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncWorkspaceContactsToLedger(
  ledgerId: string,
  data: OmniGrowData,
  existingContacts: LedgerContact[]
): Promise<number> {
  if (isLocalLedgerId(ledgerId)) return localSyncWorkspaceContacts(ledgerId, data, existingContacts);
  const existingIds = new Set(existingContacts.map((c) => c.id));
  const candidates: Array<{
    id: string;
    name: string;
    phone: string;
    email: string;
    sourceType: LedgerContactSource;
    externalRef: string;
  }> = [];

  for (const learner of data.learners.slice(0, 50)) {
    const ref = `learner:${learner.id}`;
    const id = safeDocId('cnt', ref);
    if (!existingIds.has(id)) {
      candidates.push({
        id,
        name: (learner.payerName ? `${learner.fullName} (${learner.payerName})` : learner.fullName).slice(0, 160),
        phone: (learner.payerPhone || '').slice(0, 40),
        email: (learner.email || '').slice(0, 160),
        sourceType: 'learner',
        externalRef: ref.slice(0, 120),
      });
    }
  }

  for (const client of data.clients.slice(0, 50)) {
    const ref = `client:${client.id}`;
    const id = safeDocId('cnt', ref);
    if (!existingIds.has(id)) {
      candidates.push({
        id,
        name: client.fullName.slice(0, 160),
        phone: (client.phone || '').slice(0, 40),
        email: (client.email || '').slice(0, 160),
        sourceType: 'client',
        externalRef: ref.slice(0, 120),
      });
    }
  }

  if (candidates.length === 0) return 0;

  const basePath = `ledgers/${ledgerId}/contacts`;
  try {
    const batch = writeBatch(db);
    for (const c of candidates.slice(0, 40)) {
      batch.set(doc(db, basePath, c.id), {
        name: c.name,
        phone: c.phone,
        email: c.email,
        sourceType: c.sourceType,
        externalRef: c.externalRef,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return Math.min(candidates.length, 40);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function logUsageCharge(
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
): Promise<string> {
  if (isLocalLedgerId(ledgerId)) return localLogUsageCharge(ledgerId, input);
  const chargeId = randomShortId('chg');
  const qty = Math.max(1, Math.trunc(input.qty));
  const unitAmountCents = Math.max(0, Math.trunc(input.unitAmountCents));
  const amountCents = multiplyCents(unitAmountCents, qty);
  const path = `ledgers/${ledgerId}/usage_charges/${chargeId}`;
  try {
    await setDoc(doc(db, path), {
      contactId: input.contactId,
      serviceName: input.serviceName.trim().slice(0, 120),
      description: input.description.trim().slice(0, 240),
      qty,
      unitAmountCents,
      amountCents,
      currency: input.currency,
      occurredAt: input.occurredAt,
      status: 'unbilled',
      invoiceId: '',
      packId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chargeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function waiveUsageCharge(ledgerId: string, chargeId: string): Promise<void> {
  if (isLocalLedgerId(ledgerId)) {
    localWaiveUsageCharge(ledgerId, chargeId);
    return;
  }
  const path = `ledgers/${ledgerId}/usage_charges/${chargeId}`;
  try {
    await updateDoc(doc(db, path), {
      status: 'waived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rollUpChargesToInvoice(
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
): Promise<{ invoiceId: string; duplicate: boolean; totalCents: number }> {
  if (isLocalLedgerId(ledgerId)) return localRollUpChargesToInvoice(ledgerId, input);
  const unbilled = input.charges.filter(
    (c) => c.contactId === input.contactId && c.status === 'unbilled' && c.currency === input.currency
  );
  if (unbilled.length === 0) {
    throw new Error('Select at least one unbilled charge for this customer and currency.');
  }

  const invoiceId = safeDocId('inv', input.externalKey);
  const invPath = `ledgers/${ledgerId}/invoices/${invoiceId}`;
  const totalCents = unbilled.reduce((sum, c) => sum + Math.trunc(c.amountCents), 0);

  try {
    return await runTransaction(db, async (tx) => {
      const invRef = doc(db, invPath);
      const existingInv = await tx.get(invRef);
      if (existingInv.exists()) {
        const data = existingInv.data() as LedgerInvoice;
        return { invoiceId, duplicate: true, totalCents: data.totalCents };
      }

      // Verify all charges are still unbilled inside transaction
      for (const ch of unbilled) {
        const chSnap = await tx.get(doc(db, 'ledgers', ledgerId, 'usage_charges', ch.id));
        if (!chSnap.exists() || (chSnap.data() as UsageCharge).status !== 'unbilled') {
          throw new Error(`Charge "${ch.description}" is no longer unbilled.`);
        }
      }

      tx.set(invRef, {
        contactId: input.contactId,
        externalKey: input.externalKey.trim().slice(0, 120),
        invoiceNumber: input.invoiceNumber.trim().slice(0, 60),
        currency: input.currency,
        totalCents,
        dueDate: input.dueDate,
        status: 'open',
        notes: input.notes.trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const ch of unbilled) {
        const lineId = randomShortId('ln');
        const lineRef = doc(db, 'ledgers', ledgerId, 'invoice_lines', lineId);
        tx.set(lineRef, {
          invoiceId,
          description: `${ch.serviceName}: ${ch.description} (${ch.occurredAt})`.slice(0, 240),
          qty: Math.trunc(ch.qty),
          unitAmountCents: Math.trunc(ch.unitAmountCents),
          amountCents: Math.trunc(ch.amountCents),
          usageChargeId: ch.id,
          createdAt: serverTimestamp(),
        });

        const chRef = doc(db, 'ledgers', ledgerId, 'usage_charges', ch.id);
        tx.update(chRef, {
          status: 'invoiced',
          invoiceId,
          updatedAt: serverTimestamp(),
        });
      }

      return { invoiceId, duplicate: false, totalCents };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function createManualInvoice(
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
): Promise<{ invoiceId: string; duplicate: boolean; totalCents: number }> {
  if (isLocalLedgerId(ledgerId)) return localCreateManualInvoice(ledgerId, input);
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
    .filter((l) => l.description.length > 0);

  if (validLines.length === 0) {
    throw new Error('Add at least one invoice line item.');
  }

  const invoiceId = safeDocId('inv', input.externalKey);
  const invPath = `ledgers/${ledgerId}/invoices/${invoiceId}`;
  const totalCents = validLines.reduce((sum, l) => sum + l.amountCents, 0);

  try {
    return await runTransaction(db, async (tx) => {
      const invRef = doc(db, invPath);
      const existingInv = await tx.get(invRef);
      if (existingInv.exists()) {
        return {
          invoiceId,
          duplicate: true,
          totalCents: (existingInv.data() as LedgerInvoice).totalCents,
        };
      }

      tx.set(invRef, {
        contactId: input.contactId,
        externalKey: input.externalKey.trim().slice(0, 120),
        invoiceNumber: input.invoiceNumber.trim().slice(0, 60),
        currency: input.currency,
        totalCents,
        dueDate: input.dueDate,
        status: 'open',
        notes: input.notes.trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const line of validLines) {
        tx.set(doc(db, 'ledgers', ledgerId, 'invoice_lines', randomShortId('ln')), {
          invoiceId,
          description: line.description,
          qty: line.qty,
          unitAmountCents: line.unitAmountCents,
          amountCents: line.amountCents,
          usageChargeId: '',
          createdAt: serverTimestamp(),
        });
      }

      return { invoiceId, duplicate: false, totalCents };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function recordPaymentWithAllocations(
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
): Promise<{
  paymentId: string;
  duplicate: boolean;
  allocatedCents: number;
  leftoverCents: number;
}> {
  if (isLocalLedgerId(ledgerId)) return localRecordPaymentWithAllocations(ledgerId, snapshot, input);
  const amountCents = Math.trunc(input.amountCents);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const paymentId = safeDocId('pay', input.idempotencyKey);
  const payPath = `ledgers/${ledgerId}/payments/${paymentId}`;

  const contactBalances = computeInvoiceBalances(snapshot).filter(
    (b) =>
      b.invoice.contactId === input.contactId &&
      b.invoice.currency === input.currency &&
      b.derivedStatus !== 'void' &&
      b.balanceDueCents > 0
  );

  let planned: Array<{ invoiceId: string; amountCents: number }> = [];
  if (input.mode === 'fifo') {
    const fifo = planFifoAllocations(amountCents, contactBalances);
    planned = fifo.allocations.map((a) => ({
      invoiceId: a.invoiceId,
      amountCents: a.amountCents,
    }));
  } else {
    const balMap = new Map(contactBalances.map((b) => [b.invoice.id, b.balanceDueCents]));
    let sum = 0;
    for (const row of input.manualAllocations ?? []) {
      const a = Math.trunc(row.amountCents);
      if (a <= 0) continue;
      const due = balMap.get(row.invoiceId) ?? 0;
      if (a > due) {
        throw new Error('Manual allocation exceeds an invoice balance due.');
      }
      sum += a;
      planned.push({ invoiceId: row.invoiceId, amountCents: a });
    }
    if (sum > amountCents) {
      throw new Error('Total manual allocations cannot exceed the payment amount.');
    }
  }

  const allocatedTotal = planned.reduce((s, p) => s + p.amountCents, 0);
  const leftoverCents = Math.max(0, amountCents - allocatedTotal);

  try {
    return await runTransaction(db, async (tx) => {
      const payRef = doc(db, payPath);
      const existingPay = await tx.get(payRef);
      if (existingPay.exists()) {
        return {
          paymentId,
          duplicate: true,
          allocatedCents: 0,
          leftoverCents: 0,
        };
      }

      // Pre-read affected invoices before writing
      const invSnaps = new Map<string, LedgerInvoice>();
      for (const p of planned) {
        const snap = await tx.get(doc(db, 'ledgers', ledgerId, 'invoices', p.invoiceId));
        if (!snap.exists()) throw new Error('Referenced invoice no longer exists.');
        invSnaps.set(p.invoiceId, { id: snap.id, ...(snap.data() as Omit<LedgerInvoice, 'id'>) });
      }

      tx.set(payRef, {
        contactId: input.contactId,
        idempotencyKey: input.idempotencyKey.trim().slice(0, 120),
        method: input.method,
        currency: input.currency,
        amountCents,
        reference: input.reference.trim().slice(0, 120),
        receivedDate: input.receivedDate,
        createdAt: serverTimestamp(),
      });

      const balanceLookup = new Map(contactBalances.map((b) => [b.invoice.id, b]));
      for (const p of planned) {
        tx.set(doc(db, 'ledgers', ledgerId, 'allocations', randomShortId('alc')), {
          paymentId,
          invoiceId: p.invoiceId,
          amountCents: p.amountCents,
          mode: input.mode,
          createdAt: serverTimestamp(),
        });

        const inv = invSnaps.get(p.invoiceId);
        const prevBal = balanceLookup.get(p.invoiceId);
        if (inv && prevBal) {
          const nextStatus = deriveInvoiceStatus(
            inv,
            prevBal.allocatedCents + p.amountCents,
            prevBal.creditedCents
          );
          if (nextStatus !== inv.status) {
            tx.update(doc(db, 'ledgers', ledgerId, 'invoices', p.invoiceId), {
              status: nextStatus,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      return {
        paymentId,
        duplicate: false,
        allocatedCents: allocatedTotal,
        leftoverCents,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, payPath);
  }
}

export async function allocateExistingUnallocatedCredit(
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
): Promise<{ allocatedCents: number; leftoverCents: number }> {
  if (isLocalLedgerId(ledgerId)) return localAllocateExistingCredit(ledgerId, snapshot, input);
  const contactBalances = computeInvoiceBalances(snapshot).filter(
    (b) =>
      b.invoice.contactId === input.contactId &&
      b.invoice.currency === input.currency &&
      b.derivedStatus !== 'void' &&
      b.balanceDueCents > 0
  );

  let planned: Array<{ invoiceId: string; amountCents: number }> = [];
  let mode: LedgerAllocationMode = 'fifo';
  if (input.invoiceId && input.amountCents) {
    mode = 'manual';
    const target = contactBalances.find((b) => b.invoice.id === input.invoiceId);
    if (!target) throw new Error('Invoice has no remaining balance.');
    const take = Math.min(
      Math.trunc(input.amountCents),
      Math.trunc(input.availableCents),
      target.balanceDueCents
    );
    if (take <= 0) throw new Error('No credit available to allocate.');
    planned = [{ invoiceId: target.invoice.id, amountCents: take }];
  } else {
    const fifo = planFifoAllocations(input.availableCents, contactBalances);
    planned = fifo.allocations.map((a) => ({ invoiceId: a.invoiceId, amountCents: a.amountCents }));
  }

  if (planned.length === 0) {
    throw new Error('No open invoices match this customer credit currency.');
  }

  const basePath = `ledgers/${ledgerId}/allocations`;
  const allocatedTotal = planned.reduce((s, p) => s + p.amountCents, 0);

  try {
    await runTransaction(db, async (tx) => {
      const balMap = new Map(contactBalances.map((b) => [b.invoice.id, b]));
      for (const p of planned) {
        const invRef = doc(db, 'ledgers', ledgerId, 'invoices', p.invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) continue;
        const inv = { id: invSnap.id, ...(invSnap.data() as Omit<LedgerInvoice, 'id'>) };

        tx.set(doc(db, basePath, randomShortId('alc')), {
          paymentId: input.paymentId,
          invoiceId: p.invoiceId,
          amountCents: p.amountCents,
          mode,
          createdAt: serverTimestamp(),
        });

        const prevBal = balMap.get(p.invoiceId);
        if (prevBal) {
          const nextStatus = deriveInvoiceStatus(
            inv,
            prevBal.allocatedCents + p.amountCents,
            prevBal.creditedCents
          );
          if (nextStatus !== inv.status) {
            tx.update(invRef, {
              status: nextStatus,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    });
    return {
      allocatedCents: allocatedTotal,
      leftoverCents: Math.max(0, input.availableCents - allocatedTotal),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

/**
 * Atomically reconciles a batch of unallocated payment credits across multiple
 * unpaid invoices inside a single Firestore transaction.
 */
export async function executeBatchPaymentAllocations(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  plan: BatchReconciliationPlan
): Promise<{
  allocationsCreated: number;
  invoicesUpdated: number;
  totalAllocatedCents: number;
}> {
  if (isLocalLedgerId(ledgerId)) return localExecuteBatchPaymentAllocations(ledgerId, snapshot, plan);
  if (plan.allocations.length === 0) {
    throw new Error('No eligible allocations to process.');
  }

  const basePath = `ledgers/${ledgerId}/allocations`;
  const balanceLookup = new Map(computeInvoiceBalances(snapshot).map((b) => [b.invoice.id, b]));
  const uniqueInvoiceIds = Array.from(new Set(plan.allocations.map((a) => a.invoiceId)));
  const uniquePaymentIds = Array.from(new Set(plan.allocations.map((a) => a.paymentId)));

  const appliedByInvoice = new Map<string, number>();
  for (const a of plan.allocations) {
    appliedByInvoice.set(a.invoiceId, (appliedByInvoice.get(a.invoiceId) ?? 0) + Math.trunc(a.amountCents));
  }

  try {
    return await runTransaction(db, async (tx) => {
      // Pre-read all referenced payments and invoices before any writes
      const validPayments = new Set<string>();
      for (const pid of uniquePaymentIds) {
        const snap = await tx.get(doc(db, 'ledgers', ledgerId, 'payments', pid));
        if (!snap.exists()) {
          throw new Error('One of the source payments could not be found. Please refresh.');
        }
        validPayments.add(pid);
      }

      const invMap = new Map<string, LedgerInvoice>();
      for (const iid of uniqueInvoiceIds) {
        const snap = await tx.get(doc(db, 'ledgers', ledgerId, 'invoices', iid));
        if (!snap.exists()) {
          throw new Error('One of the target invoices could not be found. Please refresh.');
        }
        const inv = { id: snap.id, ...(snap.data() as Omit<LedgerInvoice, 'id'>) };
        if (inv.status === 'void') {
          throw new Error(`Invoice ${inv.invoiceNumber} was voided. Please refresh and retry.`);
        }
        invMap.set(iid, inv);
      }

      // Append immutable allocation links
      for (const a of plan.allocations) {
        const amountCents = Math.trunc(a.amountCents);
        if (amountCents <= 0 || !validPayments.has(a.paymentId) || !invMap.has(a.invoiceId)) {
          continue;
        }
        tx.set(doc(db, basePath, randomShortId('alc')), {
          paymentId: a.paymentId,
          invoiceId: a.invoiceId,
          amountCents,
          mode: 'fifo',
          createdAt: serverTimestamp(),
        });
      }

      // Update affected invoice statuses strictly from integer cents math
      let invoicesUpdated = 0;
      for (const [invoiceId, addedCents] of appliedByInvoice.entries()) {
        const inv = invMap.get(invoiceId);
        const prevBal = balanceLookup.get(invoiceId);
        if (!inv || !prevBal) continue;
        const nextStatus = deriveInvoiceStatus(
          inv,
          prevBal.allocatedCents + addedCents,
          prevBal.creditedCents
        );
        if (nextStatus !== inv.status) {
          tx.update(doc(db, 'ledgers', ledgerId, 'invoices', invoiceId), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
          invoicesUpdated += 1;
        }
      }

      return {
        allocationsCreated: plan.allocations.length,
        invoicesUpdated,
        totalAllocatedCents: plan.totalAllocatedCents,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function issueInvoiceCreditNote(
  ledgerId: string,
  snapshot: CustomerLedgerSnapshot,
  input: {
    invoiceId: string;
    creditNumber: string;
    amountCents: number;
    reason: string;
  }
): Promise<void> {
  if (isLocalLedgerId(ledgerId)) {
    localIssueInvoiceCreditNote(ledgerId, snapshot, input);
    return;
  }
  const bal = computeInvoiceBalances(snapshot).find((b) => b.invoice.id === input.invoiceId);
  if (!bal) throw new Error('Invoice not found.');
  if (bal.derivedStatus === 'void') throw new Error('Cannot credit a voided invoice.');
  const amountCents = Math.trunc(input.amountCents);
  if (amountCents <= 0 || amountCents > bal.balanceDueCents) {
    throw new Error('Credit note amount must be positive and cannot exceed the balance due.');
  }

  const cnId = randomShortId('cn');
  const cnPath = `ledgers/${ledgerId}/credit_notes/${cnId}`;
  try {
    await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'ledgers', ledgerId, 'invoices', input.invoiceId);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Invoice not found.');
      const inv = { id: invSnap.id, ...(invSnap.data() as Omit<LedgerInvoice, 'id'>) };

      tx.set(doc(db, cnPath), {
        invoiceId: input.invoiceId,
        creditNumber: input.creditNumber.trim().slice(0, 60),
        amountCents,
        reason: input.reason.trim().slice(0, 240),
        createdAt: serverTimestamp(),
      });

      const nextStatus = deriveInvoiceStatus(
        inv,
        bal.allocatedCents,
        bal.creditedCents + amountCents
      );
      if (nextStatus !== inv.status) {
        tx.update(invRef, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cnPath);
  }
}

export async function voidLedgerInvoice(ledgerId: string, invoiceId: string): Promise<void> {
  if (isLocalLedgerId(ledgerId)) {
    localVoidLedgerInvoice(ledgerId, invoiceId);
    return;
  }
  const path = `ledgers/${ledgerId}/invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, path), {
      status: 'void',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCreditPack(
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
): Promise<string> {
  if (isLocalLedgerId(ledgerId)) return localCreateCreditPack(ledgerId, input);
  const packId = randomShortId('pck');
  const totalSessions = Math.max(1, Math.trunc(input.totalSessions));
  const priceCents = Math.max(0, Math.trunc(input.priceCents));
  const path = `ledgers/${ledgerId}/credit_packs/${packId}`;
  try {
    await setDoc(doc(db, path), {
      contactId: input.contactId,
      serviceName: input.serviceName.trim().slice(0, 120),
      packLabel: input.packLabel.trim().slice(0, 120),
      totalSessions,
      remainingSessions: totalSessions,
      priceCents,
      currency: input.currency,
      expiresAt: input.expiresAt.trim().slice(0, 10),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return packId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function redeemCreditPackSession(
  ledgerId: string,
  input: {
    packId: string;
    sessionsUsed: number;
    note: string;
    usageChargeId?: string;
    redeemedAt?: string;
  }
): Promise<{ remainingSessions: number }> {
  if (isLocalLedgerId(ledgerId)) return localRedeemCreditPackSession(ledgerId, input);
  const sessionsUsed = Math.max(1, Math.trunc(input.sessionsUsed));
  const packPath = `ledgers/${ledgerId}/credit_packs/${input.packId}`;
  const today = input.redeemedAt || todayYmd();

  try {
    return await runTransaction(db, async (tx) => {
      const packRef = doc(db, packPath);
      const packSnap = await tx.get(packRef);
      if (!packSnap.exists()) throw new Error('Prepaid credit pack not found.');
      const pack = { id: packSnap.id, ...(packSnap.data() as Omit<CreditPack, 'id'>) };

      if (pack.status !== 'active') {
        throw new Error(`This pack is ${pack.status} and cannot be redeemed.`);
      }
      if (isPackExpired(pack, today)) {
        tx.update(packRef, {
          status: 'expired',
          updatedAt: serverTimestamp(),
        });
        throw new Error('This credit pack has expired.');
      }
      if (pack.remainingSessions < sessionsUsed) {
        throw new Error(`Only ${pack.remainingSessions} session(s) remaining in this pack.`);
      }

      const remainingSessions = pack.remainingSessions - sessionsUsed;
      const nextStatus = remainingSessions === 0 ? 'exhausted' : 'active';

      if (input.usageChargeId) {
        const chRef = doc(db, 'ledgers', ledgerId, 'usage_charges', input.usageChargeId);
        const chSnap = await tx.get(chRef);
        if (!chSnap.exists() || (chSnap.data() as UsageCharge).status !== 'unbilled') {
          throw new Error('Selected usage charge is no longer unbilled.');
        }
        tx.update(chRef, {
          status: 'covered_by_pack',
          packId: input.packId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(packRef, {
        remainingSessions,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'ledgers', ledgerId, 'pack_redemptions', randomShortId('rdm')), {
        packId: input.packId,
        contactId: pack.contactId,
        serviceName: pack.serviceName,
        sessionsUsed,
        note: input.note.trim().slice(0, 240),
        usageChargeId: input.usageChargeId || '',
        redeemedAt: today,
        createdAt: serverTimestamp(),
      });

      return { remainingSessions };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, packPath);
  }
}

export async function seedStarterLedgerRecords(
  ledgerId: string,
  currency: LedgerCurrency,
  isSchool: boolean
): Promise<void> {
  if (isLocalLedgerId(ledgerId)) {
    localSeedStarterRecords(ledgerId, currency, isSchool);
    return;
  }
  const basePath = `ledgers/${ledgerId}`;
  const today = todayYmd();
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

  const unitCents = currency === 'UGX' ? 4500000 : 25000;
  const packPriceCents = currency === 'UGX' ? 38000000 : 200000;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, basePath, 'contacts', c1Id), {
      name: isSchool ? 'Thabo Mokoena (Parent)' : 'Amara Ndlovu',
      phone: '+27 82 555 0141',
      email: 'amara@example.com',
      sourceType: isSchool ? 'learner' : 'client',
      externalRef: 'starter_1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'contacts', c2Id), {
      name: isSchool ? 'Grace Okello (Parent)' : 'Lerato Khumalo',
      phone: '+27 83 555 0198',
      email: 'lerato@example.com',
      sourceType: isSchool ? 'learner' : 'client',
      externalRef: 'starter_2',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'credit_packs', packId), {
      contactId: c1Id,
      serviceName: isSchool ? 'Aftercare Session' : 'Salon Visit',
      packLabel: isSchool ? '10 Aftercare Sessions Pack' : '10 Salon Visits Bundle',
      totalSessions: 10,
      remainingSessions: 10,
      priceCents: packPriceCents,
      currency,
      expiresAt: expiresYmd,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'usage_charges', ch1Id), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'usage_charges', ch2Id), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'invoices', invId), {
      contactId: c2Id,
      externalKey: 'starter-inv-1001',
      invoiceNumber: 'LED-1001',
      currency,
      totalCents: unitCents * 2,
      dueDate: due1Ymd,
      status: 'open',
      notes: 'Starter usage invoice showing itemized visits.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, basePath, 'invoice_lines', safeDocId('ln', 'starter_ln_1')), {
      invoiceId: invId,
      description: isSchool ? 'Aftercare Session (x2 visits)' : 'Cleaning Session (x2 visits)',
      qty: 2,
      unitAmountCents: unitCents,
      amountCents: unitCents * 2,
      usageChargeId: '',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}
