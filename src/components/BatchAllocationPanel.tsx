import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Layers, AlertTriangle } from 'lucide-react';
import { executeBatchPaymentAllocations } from '../services/customerLedgerService';
import type {
  ComputedInvoiceBalance,
  CustomerLedgerSnapshot,
  LedgerCurrency,
} from '../types/customerLedger';
import {
  computePaymentBalances,
  formatCents,
  planBatchCreditReconciliation,
} from '../utils/cents';

interface BatchAllocationPanelProps {
  ledgerId: string;
  snapshot: CustomerLedgerSnapshot;
  invoiceBalances: ComputedInvoiceBalance[];
  currency: LedgerCurrency;
  selectedContactId: string;
  todayYmd: string;
  busy: boolean;
  onRunAction: (fn: () => Promise<void>) => Promise<void>;
  onNotify: (msg: string) => void;
}

type BatchScope = 'all_open' | 'overdue' | 'selected';

export const BatchAllocationPanel: React.FC<BatchAllocationPanelProps> = ({
  ledgerId,
  snapshot,
  invoiceBalances,
  currency,
  selectedContactId,
  todayYmd,
  busy,
  onRunAction,
  onNotify,
}) => {
  const [scope, setScope] = useState<BatchScope>('all_open');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  const contactMap = useMemo(
    () => new Map(snapshot.contacts.map((c) => [c.id, c])),
    [snapshot.contacts]
  );

  // Available credit pool per customer (matching active currency)
  const creditByContact = useMemo(() => {
    const map = new Map<string, number>();
    for (const pb of computePaymentBalances(snapshot)) {
      if (pb.unallocatedCents <= 0 || pb.payment.currency !== currency) continue;
      if (selectedContactId && pb.payment.contactId !== selectedContactId) continue;
      map.set(pb.payment.contactId, (map.get(pb.payment.contactId) ?? 0) + pb.unallocatedCents);
    }
    return map;
  }, [snapshot, currency, selectedContactId]);

  // Open invoices whose customer actually has unallocated credit available
  const eligibleInvoices = useMemo(
    () =>
      invoiceBalances
        .filter((b) => {
          if (b.derivedStatus === 'void' || b.balanceDueCents <= 0) return false;
          if (b.invoice.currency !== currency) return false;
          if (selectedContactId && b.invoice.contactId !== selectedContactId) return false;
          return (creditByContact.get(b.invoice.contactId) ?? 0) > 0;
        })
        .sort(
          (a, b) =>
            a.invoice.dueDate.localeCompare(b.invoice.dueDate) ||
            a.invoice.invoiceNumber.localeCompare(b.invoice.invoiceNumber)
        ),
    [invoiceBalances, currency, selectedContactId, creditByContact]
  );

  const selectedSet = useMemo(() => {
    if (scope !== 'selected') return undefined;
    return new Set(pickedIds);
  }, [scope, pickedIds]);

  const plan = useMemo(
    () =>
      planBatchCreditReconciliation(snapshot, {
        todayYmd,
        contactIdFilter: selectedContactId || undefined,
        currencyFilter: currency,
        onlyOverdue: scope === 'overdue',
        selectedInvoiceIds: selectedSet,
      }),
    [snapshot, todayYmd, selectedContactId, currency, scope, selectedSet]
  );

  const togglePick = (id: string) => {
    setPickedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCommitBatch = () => {
    if (plan.allocations.length === 0) return;
    void onRunAction(async () => {
      const res = await executeBatchPaymentAllocations(ledgerId, snapshot, plan);
      setPickedIds([]);
      setShowPreview(false);
      onNotify(
        `Reconciled ${plan.invoiceImpacts.length} invoice(s) across ${plan.affectedCustomerIds.length} customer(s) (${formatCents(res.totalAllocatedCents, currency)} applied).`
      );
    });
  };

  return (
    <div className="rounded-xl border border-[#CBE0DB] bg-[#F4F9F7] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F5C4D] text-white">
              <ArrowRightLeft className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Batch allocation &amp; credit reconciliation
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Match unallocated customer credits FIFO against multiple unpaid invoices in one atomic
            transaction. Credits only apply to the same customer and currency.
          </p>
        </div>

        {/* Scope switcher */}
        <div className="inline-flex shrink-0 rounded-lg border border-[#B7D4CD] bg-white p-0.5 text-xs font-medium">
          {(
            [
              { id: 'all_open', label: 'All open' },
              { id: 'overdue', label: 'Overdue only' },
              { id: 'selected', label: 'Pick invoices' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setScope(item.id);
                if (item.id === 'selected' && pickedIds.length === 0) {
                  setPickedIds(eligibleInvoices.map((e) => e.invoice.id));
                }
              }}
              className={`rounded-md px-2.5 py-1.5 transition cursor-pointer whitespace-nowrap ${
                scope === item.id
                  ? 'bg-[#0F5C4D] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live whole-cents reconciliation summary */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-[#D8E7E3] bg-white px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#64748B]">Ready to apply</p>
          <p className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
            {formatCents(plan.totalAllocatedCents, currency)}
          </p>
        </div>
        <div className="rounded-lg border border-[#D8E7E3] bg-white px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#64748B]">Invoices settled/updated</p>
          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
            {plan.invoiceImpacts.length}{' '}
            <span className="text-[11px] font-normal text-[#64748B]">
              ({plan.affectedCustomerIds.length} cust.)
            </span>
          </p>
        </div>
        <div className="rounded-lg border border-[#D8E7E3] bg-white px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#64748B]">Credits left after</p>
          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
            {formatCents(plan.remainingCreditCents, currency)}
          </p>
        </div>
        <div className="rounded-lg border border-[#D8E7E3] bg-white px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#64748B]">Open due left after</p>
          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
            {formatCents(plan.remainingDueCents, currency)}
          </p>
        </div>
      </div>

      {/* Interactive invoice picker when scope === 'selected' */}
      {scope === 'selected' && (
        <div className="mt-4 rounded-lg border border-[#D8E7E3] bg-white p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#0F172A]">
              Eligible unpaid invoices ({eligibleInvoices.length})
            </span>
            {eligibleInvoices.length > 0 && (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setPickedIds(eligibleInvoices.map((e) => e.invoice.id))}
                  className="font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setPickedIds([])}
                  className="text-[#64748B] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          {eligibleInvoices.length === 0 ? (
            <p className="py-3 text-center text-xs text-[#64748B]">
              No unpaid invoices currently have matching unallocated customer credit in {currency}.
            </p>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {eligibleInvoices.map((bal) => {
                const isOverdue = bal.invoice.dueDate < todayYmd;
                const checked = pickedIds.includes(bal.invoice.id);
                const availCredit = creditByContact.get(bal.invoice.contactId) ?? 0;
                return (
                  <label
                    key={bal.invoice.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs transition ${
                      checked
                        ? 'border-[#0F5C4D] bg-[#EAF3F1]/50'
                        : 'border-[#E4E7EC] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePick(bal.invoice.id)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F5C4D]"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num font-semibold text-[#0F172A]">
                            {bal.invoice.invoiceNumber}
                          </span>
                          <span className="truncate text-[#475569]">
                            {contactMap.get(bal.invoice.contactId)?.name ?? 'Customer'}
                          </span>
                          {isOverdue && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                              Overdue
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B]">
                          Due {bal.invoice.dueDate} · Credit available:{' '}
                          <span className="font-mono-num text-[#0F5C4D]">
                            {formatCents(availCredit, currency)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-num font-semibold text-[#0F172A]">
                      {formatCents(bal.balanceDueCents, currency)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {plan.truncated && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Showing the first {plan.allocations.length} allocation links for one atomic commit. Run
          again afterward to finish remaining items.
        </div>
      )}

      {/* Expandable allocation preview */}
      {showPreview && plan.invoiceImpacts.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-[#D8E7E3] bg-white">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-[#64748B]">
                <th className="px-3 py-2 font-medium">Invoice</th>
                <th className="px-3 py-2 font-medium">Customer</th>
                <th className="px-3 py-2 text-right font-medium">Due before</th>
                <th className="px-3 py-2 text-right font-medium">Credit applied</th>
                <th className="px-3 py-2 text-right font-medium">Due after</th>
                <th className="px-3 py-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {plan.invoiceImpacts.map((imp) => (
                <tr key={imp.invoiceId}>
                  <td className="px-3 py-2 font-mono-num font-medium text-[#0F172A]">
                    {imp.invoiceNumber}
                  </td>
                  <td className="px-3 py-2 text-[#475569]">
                    {contactMap.get(imp.contactId)?.name ?? 'Customer'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[#475569]">
                    {formatCents(imp.prevDueCents, imp.currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num font-semibold text-[#0F5C4D]">
                    -{formatCents(imp.appliedCents, imp.currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[#0F172A]">
                    {formatCents(imp.newDueCents, imp.currency)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        imp.nextStatus === 'paid'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-blue-50 text-blue-800'
                      }`}
                    >
                      {imp.nextStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Action footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#475569]">
          {plan.allocations.length === 0
            ? eligibleInvoices.length === 0
              ? 'No matching unallocated credits and unpaid invoices right now.'
              : 'Select at least one invoice to build a reconciliation batch.'
            : `${plan.allocations.length} allocation link(s) planned across ${plan.invoiceImpacts.length} invoice(s).`}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {plan.invoiceImpacts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B7D4CD] bg-white px-3 py-2 text-xs font-medium text-[#0F5C4D] hover:bg-[#EAF3F1] cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              {showPreview ? 'Hide preview' : 'Preview allocations'}
            </button>
          )}
          <button
            type="button"
            disabled={busy || plan.allocations.length === 0}
            onClick={handleCommitBatch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4A3E] disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {busy
              ? 'Reconciling…'
              : plan.allocations.length > 0
                ? `Reconcile ${plan.invoiceImpacts.length} invoice(s) (${formatCents(plan.totalAllocatedCents, currency)})`
                : 'Reconcile batch'}
          </button>
        </div>
      </div>
    </div>
  );
};
