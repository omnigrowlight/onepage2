import type {
  ComputedInvoiceBalance,
  CreditPack,
  CustomerLedgerSnapshot,
  LedgerContact,
  LedgerCurrency,
} from '../types/customerLedger';
import { formatCents, getEffectivePackStatus } from './cents';

export interface AgingBucketSummary {
  key: 'current' | 'days_1_30' | 'days_31_60' | 'days_61_plus';
  label: string;
  count: number;
  amountCents: number;
}

function diffDays(ymdA: string, ymdB: string): number {
  const a = Date.parse(`${ymdA}T00:00:00Z`);
  const b = Date.parse(`${ymdB}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((a - b) / 86_400_000);
}

/**
 * Pure whole-cents AR aging buckets from computed invoice balances.
 */
export function computeAgingBuckets(
  invoiceBalances: ComputedInvoiceBalance[],
  todayYmd: string
): AgingBucketSummary[] {
  const buckets: AgingBucketSummary[] = [
    { key: 'current', label: 'Current', count: 0, amountCents: 0 },
    { key: 'days_1_30', label: '1–30 days', count: 0, amountCents: 0 },
    { key: 'days_31_60', label: '31–60 days', count: 0, amountCents: 0 },
    { key: 'days_61_plus', label: '61+ days', count: 0, amountCents: 0 },
  ];

  for (const item of invoiceBalances) {
    if (item.derivedStatus === 'void' || item.balanceDueCents <= 0) continue;
    const daysPastDue = diffDays(todayYmd, item.invoice.dueDate);
    if (daysPastDue <= 0) {
      buckets[0].count += 1;
      buckets[0].amountCents += item.balanceDueCents;
    } else if (daysPastDue <= 30) {
      buckets[1].count += 1;
      buckets[1].amountCents += item.balanceDueCents;
    } else if (daysPastDue <= 60) {
      buckets[2].count += 1;
      buckets[2].amountCents += item.balanceDueCents;
    } else {
      buckets[3].count += 1;
      buckets[3].amountCents += item.balanceDueCents;
    }
  }
  return buckets;
}

export interface PackAlertInfo {
  kind: 'none' | 'expired' | 'expiring_soon' | 'low_sessions';
  label: string;
  daysLeft?: number;
}

export function getPackAlert(pack: CreditPack, todayYmd: string): PackAlertInfo {
  const status = getEffectivePackStatus(pack, todayYmd);
  if (status === 'expired') {
    return { kind: 'expired', label: 'Expired' };
  }
  if (status === 'exhausted') {
    return { kind: 'none', label: '' };
  }
  if (pack.expiresAt) {
    const daysLeft = diffDays(pack.expiresAt, todayYmd);
    if (daysLeft >= 0 && daysLeft <= 14) {
      return {
        kind: 'expiring_soon',
        label: daysLeft === 0 ? 'Expires today' : `Expires in ${daysLeft}d`,
        daysLeft,
      };
    }
  }
  if (pack.remainingSessions <= 2) {
    return {
      kind: 'low_sessions',
      label: `Low balance (${pack.remainingSessions} left)`,
    };
  }
  return { kind: 'none', label: '' };
}

export interface StatementEntry {
  id: string;
  date: string;
  type: 'invoice' | 'payment' | 'credit_note';
  reference: string;
  description: string;
  debitCents: number;
  creditCents: number;
  runningBalanceCents: number;
}

/**
 * Builds a chronological customer statement with a pure integer running balance.
 */
export function buildCustomerStatement(
  contactId: string,
  snapshot: CustomerLedgerSnapshot
): {
  entries: StatementEntry[];
  closingBalanceCents: number;
  totalBilledCents: number;
  totalPaidCents: number;
  totalCreditedCents: number;
} {
  const raw: Array<Omit<StatementEntry, 'runningBalanceCents'>> = [];

  const invMap = new Map(snapshot.invoices.map((i) => [i.id, i]));

  for (const inv of snapshot.invoices) {
    if (inv.contactId !== contactId || inv.status === 'void') continue;
    const lines = snapshot.invoiceLines.filter((l) => l.invoiceId === inv.id);
    const summary =
      lines.length > 0
        ? lines.map((l) => l.description).slice(0, 2).join('; ') +
          (lines.length > 2 ? ` (+${lines.length - 2} more)` : '')
        : inv.notes || 'Itemized invoice';
    raw.push({
      id: `inv_${inv.id}`,
      date: inv.dueDate,
      type: 'invoice',
      reference: inv.invoiceNumber,
      description: summary,
      debitCents: Math.trunc(inv.totalCents),
      creditCents: 0,
    });
  }

  for (const pay of snapshot.payments) {
    if (pay.contactId !== contactId) continue;
    raw.push({
      id: `pay_${pay.id}`,
      date: pay.receivedDate,
      type: 'payment',
      reference: pay.reference || pay.idempotencyKey,
      description: `Payment (${pay.method.replace('_', ' ')})`,
      debitCents: 0,
      creditCents: Math.trunc(pay.amountCents),
    });
  }

  for (const cn of snapshot.creditNotes) {
    const inv = invMap.get(cn.invoiceId);
    if (!inv || inv.contactId !== contactId) continue;
    raw.push({
      id: `cn_${cn.id}`,
      date: inv.dueDate,
      type: 'credit_note',
      reference: cn.creditNumber,
      description: `Credit note on ${inv.invoiceNumber}: ${cn.reason}`,
      debitCents: 0,
      creditCents: Math.trunc(cn.amountCents),
    });
  }

  raw.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));

  let running = 0;
  let totalBilledCents = 0;
  let totalPaidCents = 0;
  let totalCreditedCents = 0;

  const entries: StatementEntry[] = raw.map((row) => {
    totalBilledCents += row.debitCents;
    if (row.type === 'payment') totalPaidCents += row.creditCents;
    if (row.type === 'credit_note') totalCreditedCents += row.creditCents;
    running += row.debitCents - row.creditCents;
    return {
      ...row,
      runningBalanceCents: running,
    };
  });

  return {
    entries,
    closingBalanceCents: running,
    totalBilledCents,
    totalPaidCents,
    totalCreditedCents,
  };
}

function sanitizeWaPhone(phone: string, fallbackDialCode: string): string {
  const digits = phone.replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && fallbackDialCode) {
    return fallbackDialCode.replace(/\D+/g, '') + digits.slice(1);
  }
  return digits;
}

export function buildWhatsAppInvoiceUrl(
  businessName: string,
  contact: LedgerContact | undefined,
  bal: ComputedInvoiceBalance,
  fallbackDialCode: string
): string {
  const linesText = bal.lines
    .slice(0, 6)
    .map(
      (l) => `• ${l.description} (x${l.qty}): ${formatCents(l.amountCents, bal.invoice.currency)}`
    )
    .join('\n');
  const moreLine = bal.lines.length > 6 ? `\n• …and ${bal.lines.length - 6} more line(s)` : '';
  const msg = [
    `Hi ${contact?.name || 'there'},`,
    `Here is your itemized invoice ${bal.invoice.invoiceNumber} from ${businessName}:`,
    '',
    linesText + moreLine,
    '',
    `Total: ${formatCents(bal.invoice.totalCents, bal.invoice.currency)}`,
    bal.allocatedCents > 0
      ? `Payments applied: -${formatCents(bal.allocatedCents, bal.invoice.currency)}`
      : null,
    bal.creditedCents > 0
      ? `Credits applied: -${formatCents(bal.creditedCents, bal.invoice.currency)}`
      : null,
    `Balance due: ${formatCents(bal.balanceDueCents, bal.invoice.currency)} (due ${bal.invoice.dueDate})`,
  ]
    .filter((x): x is string => x !== null)
    .join('\n');

  const phone = sanitizeWaPhone(contact?.phone || '', fallbackDialCode);
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppStatementUrl(
  businessName: string,
  contact: LedgerContact,
  closingBalanceCents: number,
  currency: LedgerCurrency,
  activeSessions: number,
  fallbackDialCode: string
): string {
  const msg = [
    `Hi ${contact.name},`,
    `Account statement from ${businessName}:`,
    `Closing balance: ${formatCents(closingBalanceCents, currency)}${closingBalanceCents < 0 ? ' (in credit)' : ''}`,
    activeSessions > 0 ? `Prepaid sessions remaining: ${activeSessions}` : null,
    '',
    'Reply here if you need a full PDF copy or payment details.',
  ]
    .filter((x): x is string => x !== null)
    .join('\n');
  const phone = sanitizeWaPhone(contact.phone || '', fallbackDialCode);
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

function csvCell(value: string | number): string {
  let str = String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportLedgerCsv(
  snapshot: CustomerLedgerSnapshot,
  businessName: string
): void {
  const contactMap = new Map(snapshot.contacts.map((c) => [c.id, c.name]));
  const invMap = new Map(snapshot.invoices.map((i) => [i.id, i]));
  const header = [
    'record_type',
    'id_or_key',
    'date',
    'customer',
    'invoice_number',
    'currency',
    'amount_cents',
    'status_or_method',
    'description',
  ];
  const rows: string[] = [header.map(csvCell).join(',')];

  for (const inv of snapshot.invoices) {
    rows.push(
      [
        'invoice',
        inv.externalKey,
        inv.dueDate,
        contactMap.get(inv.contactId) ?? '',
        inv.invoiceNumber,
        inv.currency,
        inv.totalCents,
        inv.status,
        inv.notes,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const line of snapshot.invoiceLines) {
    const inv = invMap.get(line.invoiceId);
    rows.push(
      [
        'invoice_line',
        line.id,
        inv?.dueDate ?? '',
        inv ? contactMap.get(inv.contactId) ?? '' : '',
        inv?.invoiceNumber ?? '',
        inv?.currency ?? '',
        line.amountCents,
        `qty_${line.qty}`,
        line.description,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const pay of snapshot.payments) {
    rows.push(
      [
        'payment',
        pay.idempotencyKey,
        pay.receivedDate,
        contactMap.get(pay.contactId) ?? '',
        '',
        pay.currency,
        pay.amountCents,
        pay.method,
        pay.reference,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const alloc of snapshot.allocations) {
    const inv = invMap.get(alloc.invoiceId);
    rows.push(
      [
        'allocation',
        alloc.id,
        '',
        inv ? contactMap.get(inv.contactId) ?? '' : '',
        inv?.invoiceNumber ?? '',
        inv?.currency ?? '',
        alloc.amountCents,
        alloc.mode,
        `payment:${alloc.paymentId}`,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const cn of snapshot.creditNotes) {
    const inv = invMap.get(cn.invoiceId);
    rows.push(
      [
        'credit_note',
        cn.creditNumber,
        inv?.dueDate ?? '',
        inv ? contactMap.get(inv.contactId) ?? '' : '',
        inv?.invoiceNumber ?? '',
        inv?.currency ?? '',
        cn.amountCents,
        'credited',
        cn.reason,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const ch of snapshot.usageCharges) {
    rows.push(
      [
        'usage_charge',
        ch.id,
        ch.occurredAt,
        contactMap.get(ch.contactId) ?? '',
        ch.invoiceId ? invMap.get(ch.invoiceId)?.invoiceNumber ?? '' : '',
        ch.currency,
        ch.amountCents,
        ch.status,
        `${ch.serviceName}: ${ch.description}`,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  for (const pk of snapshot.creditPacks) {
    rows.push(
      [
        'credit_pack',
        pk.id,
        pk.expiresAt || '',
        contactMap.get(pk.contactId) ?? '',
        '',
        pk.currency,
        pk.priceCents,
        `${pk.remainingSessions}/${pk.totalSessions}_${pk.status}`,
        `${pk.packLabel} (${pk.serviceName})`,
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'omnigrow';
  const ymd = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${slug}-customer-ledger-${ymd}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
