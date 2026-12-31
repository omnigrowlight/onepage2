import React from 'react';
import { Printer, X } from 'lucide-react';
import type {
  ComputedInvoiceBalance,
  CustomerLedgerSnapshot,
  LedgerContact,
  LedgerCurrency,
} from '../types/customerLedger';
import { formatCents, getEffectivePackStatus } from '../utils/cents';
import { buildCustomerStatement } from '../utils/ledgerOutputs';

export type LedgerPrintTarget =
  | { kind: 'invoice'; balance: ComputedInvoiceBalance }
  | { kind: 'statement'; contact: LedgerContact };

interface LedgerPrintModalProps {
  target: LedgerPrintTarget;
  businessName: string;
  currency: LedgerCurrency;
  snapshot: CustomerLedgerSnapshot;
  onClose: () => void;
}

export const LedgerPrintModal: React.FC<LedgerPrintModalProps> = ({
  target,
  businessName,
  currency,
  snapshot,
  onClose,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="print-sheet-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8">
      <div className="print-sheet w-full max-w-3xl rounded-xl border border-[#E4E7EC] bg-white p-6 shadow-xl sm:p-8">
        {/* Controls (hidden on print) */}
        <div className="no-print mb-6 flex items-center justify-between border-b border-[#E4E7EC] pb-4">
          <p className="text-sm font-semibold text-[#0F172A]">
            {target.kind === 'invoice' ? 'Print itemized invoice' : 'Print customer statement'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C4D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B4A3E]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D0D5DD] p-2 text-[#475569] hover:bg-[#F8FAFC]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {target.kind === 'invoice' ? (
          (() => {
            const bal = target.balance;
            const inv = bal.invoice;
            const contact = snapshot.contacts.find((c) => c.id === inv.contactId);
            const allocs = snapshot.allocations.filter((a) => a.invoiceId === inv.id);
            const credits = snapshot.creditNotes.filter((cn) => cn.invoiceId === inv.id);

            return (
              <div className="space-y-6 text-[#0F172A]">
                <div className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-5 sm:flex-row">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5C4D]">
                      Itemized Invoice
                    </p>
                    <h2 className="font-display mt-1 text-2xl font-semibold">{businessName}</h2>
                    <p className="mt-1 text-xs text-[#64748B]">Issued {today}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-mono-num text-lg font-semibold">{inv.invoiceNumber}</p>
                    <p className="text-xs text-[#64748B]">Due date: {inv.dueDate}</p>
                    <p className="mt-1 font-mono-num text-[11px] text-[#64748B]">
                      Ref key: {inv.externalKey}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#64748B]">Billed to</p>
                  <p className="mt-0.5 text-sm font-semibold">{contact?.name ?? 'Customer'}</p>
                  {(contact?.phone || contact?.email) && (
                    <p className="text-xs text-[#475569]">
                      {[contact?.phone, contact?.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-y border-[#E4E7EC] bg-[#F8FAFC] text-[#475569]">
                        <th className="px-3 py-2 font-semibold">What was used</th>
                        <th className="px-3 py-2 text-center font-semibold">Qty</th>
                        <th className="px-3 py-2 text-right font-semibold">Unit price</th>
                        <th className="px-3 py-2 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {bal.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-3 py-2.5 text-[#0F172A]">{line.description}</td>
                          <td className="px-3 py-2.5 text-center font-mono-num">{line.qty}</td>
                          <td className="px-3 py-2.5 text-right font-mono-num text-[#475569]">
                            {formatCents(line.unitAmountCents, inv.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-num font-medium">
                            {formatCents(line.amountCents, inv.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <div className="w-full max-w-xs space-y-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] p-4 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#475569]">Invoice total</span>
                      <span className="font-mono-num font-semibold">
                        {formatCents(inv.totalCents, inv.currency)}
                      </span>
                    </div>
                    {allocs.map((a) => (
                      <div key={a.id} className="flex justify-between text-[#475569]">
                        <span>Payment ({a.mode.toUpperCase()})</span>
                        <span className="font-mono-num">
                          -{formatCents(a.amountCents, inv.currency)}
                        </span>
                      </div>
                    ))}
                    {credits.map((cn) => (
                      <div key={cn.id} className="flex justify-between text-[#475569]">
                        <span>{cn.creditNumber}: {cn.reason}</span>
                        <span className="font-mono-num">
                          -{formatCents(cn.amountCents, inv.currency)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-[#CBD5E1] pt-2 text-sm font-semibold">
                      <span>Balance due</span>
                      <span className="font-mono-num text-[#0F5C4D]">
                        {formatCents(bal.balanceDueCents, inv.currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {inv.notes && (
                  <p className="border-t border-[#E4E7EC] pt-3 text-xs text-[#64748B]">
                    Notes: {inv.notes}
                  </p>
                )}
              </div>
            );
          })()
        ) : (
          (() => {
            const stmt = buildCustomerStatement(target.contact.id, snapshot);
            const activePacks = snapshot.creditPacks.filter(
              (p) =>
                p.contactId === target.contact.id &&
                getEffectivePackStatus(p, today) === 'active'
            );

            return (
              <div className="space-y-6 text-[#0F172A]">
                <div className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-5 sm:flex-row">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5C4D]">
                      Account Statement
                    </p>
                    <h2 className="font-display mt-1 text-2xl font-semibold">{businessName}</h2>
                    <p className="mt-1 text-xs text-[#64748B]">Generated {today}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-sm font-semibold">{target.contact.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {[target.contact.phone, target.contact.email].filter(Boolean).join(' · ') ||
                        target.contact.sourceType}
                    </p>
                    <p className="mt-2 font-mono-num text-base font-semibold text-[#0F5C4D]">
                      Balance: {formatCents(stmt.closingBalanceCents, currency)}
                    </p>
                  </div>
                </div>

                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-y border-[#E4E7EC] bg-[#F8FAFC] text-[#475569]">
                      <th className="px-2.5 py-2 font-semibold">Date</th>
                      <th className="px-2.5 py-2 font-semibold">Ref</th>
                      <th className="px-2.5 py-2 font-semibold">Description</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Charge</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Payment / Credit</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {stmt.entries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-2.5 py-5 text-center text-[#64748B]">
                          No transactions recorded for this customer yet.
                        </td>
                      </tr>
                    ) : (
                      stmt.entries.map((row) => (
                        <tr key={row.id}>
                          <td className="px-2.5 py-2 font-mono-num">{row.date}</td>
                          <td className="px-2.5 py-2 font-mono-num text-[#475569]">
                            {row.reference}
                          </td>
                          <td className="px-2.5 py-2">{row.description}</td>
                          <td className="px-2.5 py-2 text-right font-mono-num">
                            {row.debitCents > 0 ? formatCents(row.debitCents, currency) : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono-num text-[#0F5C4D]">
                            {row.creditCents > 0 ? formatCents(row.creditCents, currency) : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono-num font-semibold">
                            {formatCents(row.runningBalanceCents, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {activePacks.length > 0 && (
                  <div className="rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] p-4">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Active prepaid session packs
                    </p>
                    <div className="mt-2 space-y-1 text-xs text-[#334155]">
                      {activePacks.map((p) => (
                        <div key={p.id} className="flex justify-between">
                          <span>
                            {p.packLabel} ({p.serviceName})
                            {p.expiresAt ? ` · Expires ${p.expiresAt}` : ''}
                          </span>
                          <span className="font-mono-num font-semibold text-[#0F5C4D]">
                            {p.remainingSessions} / {p.totalSessions} left
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
