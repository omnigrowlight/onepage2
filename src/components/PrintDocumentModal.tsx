import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { COUNTRY_PROFILES, PAYMENT_METHOD_LABELS, formatMoney } from '../data/countryConfig';
import { getInvoiceBalance, getInvoiceCreditTotal, getInvoicePaidTotal } from '../store/storage';
import type {
  Invoice,
  OmniGrowData,
  PaymentRecord,
  SalonBooking,
} from '../types/omnigrow';

export type PrintDocumentTarget =
  | { type: 'invoice'; invoice: Invoice }
  | { type: 'school_receipt'; invoice: Invoice; payment: PaymentRecord }
  | { type: 'family_statement'; guardianId?: string; payerName: string; payerPhone: string }
  | { type: 'salon_receipt'; booking: SalonBooking; payment?: PaymentRecord };

interface PrintDocumentModalProps {
  data: OmniGrowData;
  target: PrintDocumentTarget | null;
  onClose: () => void;
}

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  data,
  target,
  onClose,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const isSchool = settings.sector === 'school';

  const [payQrUrl, setPayQrUrl] = useState<string>('');
  const qrPayload =
    target && settings.payments.bankName && settings.payments.accountNumber
      ? target.type === 'invoice'
        ? `PAY|${settings.businessName}|${settings.payments.bankName}|${settings.payments.accountNumber}|REF:${target.invoice.invoiceNumber}|DUE:${getInvoiceBalance(target.invoice)}`
        : `PAY|${settings.businessName}|${settings.payments.bankName}|${settings.payments.accountNumber}`
      : '';

  useEffect(() => {
    if (!qrPayload) {
      setPayQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(qrPayload, { width: 120, margin: 1, color: { dark: '#0F172A', light: '#FFFFFF' } })
      .then((u) => {
        if (active) setPayQrUrl(u);
      })
      .catch(() => {
        if (active) setPayQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  if (!target) return null;

  const handlePrint = () => {
    window.print();
  };

  const renderHeader = (docTitle: string, docRef: string, dateText: string) => (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-[#0F172A]">
      <div className="space-y-1">
        <p className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          {settings.businessName}
        </p>
        <p className="text-xs text-[#475569] font-mono-num">
          WhatsApp: {settings.whatsappNumber}
          {isSchool && settings.schoolExternalId ? ` · ${settings.country === 'UG' ? 'EMIS' : 'School Code'}: ${settings.schoolExternalId}` : ''}
        </p>
        {isSchool && (
          <p className="text-xs text-[#64748B]">
            {profile.label} · {profile.currencyCode}
          </p>
        )}
      </div>
      <div className="sm:text-right space-y-1">
        <p className="font-display text-lg font-semibold text-[#0F5C4D]">{docTitle}</p>
        <p className="font-mono-num text-xs text-[#0F172A]">{docRef}</p>
        <p className="font-mono-num text-xs text-[#64748B]">Issued {dateText}</p>
      </div>
    </div>
  );

  const renderPaymentDetails = () => (
    <div className="pt-6 border-t border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#475569]">
      <div className="space-y-1">
        <p className="font-semibold text-[#0F172A]">Direct payment details</p>
        {settings.payments.bankName ? (
          <>
            <p>Bank: {settings.payments.bankName}</p>
            <p>Account name: {settings.payments.accountName || settings.businessName}</p>
            <p className="font-mono-num">Account no.: {settings.payments.accountNumber || '—'}</p>
            {settings.payments.branchOrSwift && (
              <p className="font-mono-num">Branch / SWIFT: {settings.payments.branchOrSwift}</p>
            )}
          </>
        ) : (
          <p>Pay by cash at reception or request EFT details on WhatsApp.</p>
        )}
        {settings.country === 'UG' && settings.payments.mobileMoneyNumber && (
          <p className="font-mono-num pt-1">
            Mobile Money: {settings.payments.mobileMoneyNumber}
          </p>
        )}
      </div>
      <div className="space-y-2 sm:text-right flex flex-col sm:items-end">
        <p className="font-semibold text-[#0F172A]">Account note</p>
        <p>Payments settle directly into {settings.businessName}’s own account.</p>
        {isSchool && <p className="text-[#64748B]">{profile.privacyShort}</p>}
        {payQrUrl && target.type === 'invoice' && (
          <div className="pt-2 flex flex-col sm:items-end items-start gap-1">
            <img src={payQrUrl} alt="Pay by Bank QR reference" className="w-20 h-20 border border-[#E4E7EC] rounded" />
            <span className="text-[10px] text-[#64748B]">Pay by Bank QR ref</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="print-sheet-backdrop fixed inset-0 z-[60] bg-[#0F172A]/40 flex items-start justify-center overflow-y-auto p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-xl border border-[#E4E7EC] shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Non-printing action bar */}
        <div className="no-print px-6 py-3.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#475569]">Print preview (A4 ready)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#E4E7EC] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="print-sheet p-8 sm:p-10 space-y-6 text-sm text-[#0F172A]">
          {/* SCHOOL INVOICE */}
          {target.type === 'invoice' && (() => {
            const inv = target.invoice;
            const learner = data.learners.find((l) => l.id === inv.learnerId);
            const paid = getInvoicePaidTotal(inv);
            const bal = getInvoiceBalance(inv);
            return (
              <>
                {renderHeader('Fee Invoice', inv.invoiceNumber, inv.createdAt)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">Billed to (fee payer)</p>
                    <p className="font-semibold">{inv.payerName}</p>
                    {inv.payerPhone && <p className="font-mono-num text-xs text-[#475569]">{inv.payerPhone}</p>}
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="text-xs font-medium text-[#64748B]">Learner &amp; billing period</p>
                    <p className="font-semibold">{learner?.fullName ?? 'Learner'}</p>
                    <p className="text-xs text-[#475569]">
                      {inv.term} {inv.year} ({inv.cadence === 'month' ? 'Monthly' : 'Termly'}) · Due{' '}
                      <span className="font-mono-num">{inv.dueDate}</span>
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#0F172A] text-left text-xs text-[#475569]">
                      <th className="py-2.5">Description</th>
                      <th className="py-2.5 text-right">Amount ({profile.currencyCode})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    <tr>
                      <td className="py-3">{inv.description}</td>
                      <td className="py-3 text-right font-mono-num">{formatMoney(inv.amountDue, settings.country)}</td>
                    </tr>
                    {(inv.creditNotes ?? []).map((cn) => (
                      <tr key={cn.id} className="text-xs text-[#475569]">
                        <td className="py-2">
                          Credit note · {cn.date} · {cn.creditNumber} ({cn.reason})
                        </td>
                        <td className="py-2 text-right font-mono-num text-[#0F5C4D]">
                          − {formatMoney(cn.amount, settings.country)}
                        </td>
                      </tr>
                    ))}
                    {inv.payments.map((p) => (
                      <tr key={p.id} className="text-xs text-[#475569]">
                        <td className="py-2">
                          Payment received · {p.date} · {PAYMENT_METHOD_LABELS[p.method]} ({p.reference})
                        </td>
                        <td className="py-2 text-right font-mono-num text-[#15803D]">
                          − {formatMoney(p.amount, settings.country)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {getInvoiceCreditTotal(inv) > 0 && (
                      <tr className="border-t border-[#E4E7EC] text-xs text-[#475569]">
                        <td className="pt-2.5 text-right pr-4">Credits applied</td>
                        <td className="pt-2.5 text-right font-mono-num text-[#0F5C4D]">
                          − {formatMoney(getInvoiceCreditTotal(inv), settings.country)}
                        </td>
                      </tr>
                    )}
                    <tr className="border-t border-[#E4E7EC] text-xs text-[#475569]">
                      <td className="pt-3 text-right pr-4">Total paid to date</td>
                      <td className="pt-3 text-right font-mono-num">{formatMoney(paid, settings.country)}</td>
                    </tr>
                    <tr className="font-semibold text-base">
                      <td className="pt-1.5 text-right pr-4">Balance due</td>
                      <td className="pt-1.5 text-right font-mono-num">{formatMoney(bal, settings.country)}</td>
                    </tr>
                  </tfoot>
                </table>
                {renderPaymentDetails()}
              </>
            );
          })()}

          {/* SCHOOL PAYMENT RECEIPT */}
          {target.type === 'school_receipt' && (() => {
            const { invoice: inv, payment: p } = target;
            const learner = data.learners.find((l) => l.id === inv.learnerId);
            const bal = getInvoiceBalance(inv);
            return (
              <>
                {renderHeader('Payment Receipt', p.reference, p.date)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">Received from</p>
                    <p className="font-semibold">{inv.payerName}</p>
                    {inv.payerPhone && <p className="font-mono-num text-xs text-[#475569]">{inv.payerPhone}</p>}
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="text-xs font-medium text-[#64748B]">For learner &amp; invoice</p>
                    <p className="font-semibold">{learner?.fullName ?? 'Learner'}</p>
                    <p className="font-mono-num text-xs text-[#475569]">{inv.invoiceNumber} · {inv.term}</p>
                  </div>
                </div>

                <div className="border border-[#E4E7EC] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#64748B]">Amount received ({PAYMENT_METHOD_LABELS[p.method]})</p>
                    <p className="font-mono-num text-2xl font-semibold text-[#15803D]">
                      {formatMoney(p.amount, settings.country)}
                    </p>
                    {p.note && <p className="text-xs text-[#475569]">{p.note}</p>}
                  </div>
                  <div className="sm:text-right space-y-1">
                    <p className="text-xs text-[#64748B]">Remaining invoice balance</p>
                    <p className="font-mono-num text-lg font-semibold text-[#0F172A]">
                      {formatMoney(bal, settings.country)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#475569]">
                  Thank you for your payment. Keep this receipt for your records.
                </p>
                {renderPaymentDetails()}
              </>
            );
          })()}

          {/* GUARDIAN / FAMILY STATEMENT */}
          {target.type === 'family_statement' && (() => {
            const matchingLearners = target.guardianId
              ? data.learners.filter((l) => l.guardianIds.includes(target.guardianId!))
              : data.learners.filter((l) => l.payerName.toLowerCase() === target.payerName.toLowerCase());
            const learnerIds = new Set(matchingLearners.map((l) => l.id));
            const matchingInvoices = data.invoices.filter(
              (i) => learnerIds.has(i.learnerId) || i.payerName.toLowerCase() === target.payerName.toLowerCase()
            );
            const totalBilled = matchingInvoices.reduce((s, i) => s + i.amountDue, 0);
            const totalCredited = matchingInvoices.reduce((s, i) => s + getInvoiceCreditTotal(i), 0);
            const totalPaid = matchingInvoices.reduce((s, i) => s + getInvoicePaidTotal(i), 0);
            const totalBalance = matchingInvoices.reduce((s, i) => s + getInvoiceBalance(i), 0);

            return (
              <>
                {renderHeader('Family Fee Statement', `STMT-${settings.currentYear}`, new Date().toISOString().slice(0, 10))}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">Statement for</p>
                    <p className="font-semibold">{target.payerName}</p>
                    {target.payerPhone && <p className="font-mono-num text-xs text-[#475569]">{target.payerPhone}</p>}
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="text-xs font-medium text-[#64748B]">Linked learner(s)</p>
                    <p className="text-sm text-[#0F172A]">
                      {matchingLearners.map((l) => l.fullName).join(', ') || '—'}
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#0F172A] text-left text-xs text-[#475569]">
                      <th className="py-2">Invoice</th>
                      <th className="py-2">Learner &amp; period</th>
                      <th className="py-2 text-right">Billed</th>
                      <th className="py-2 text-right">Paid</th>
                      <th className="py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {matchingInvoices.map((inv) => {
                      const l = data.learners.find((x) => x.id === inv.learnerId);
                      const p = getInvoicePaidTotal(inv);
                      const b = getInvoiceBalance(inv);
                      return (
                        <tr key={inv.id}>
                          <td className="py-2.5 font-mono-num text-xs">{inv.invoiceNumber}</td>
                          <td className="py-2.5 text-xs">
                            <span className="font-medium text-[#0F172A]">{l?.fullName}</span>
                            <span className="text-[#64748B]"> · {inv.term} {inv.year}</span>
                          </td>
                          <td className="py-2.5 text-right font-mono-num text-xs">{formatMoney(inv.amountDue, settings.country)}</td>
                          <td className="py-2.5 text-right font-mono-num text-xs text-[#15803D]">{formatMoney(p, settings.country)}</td>
                          <td className="py-2.5 text-right font-mono-num text-xs font-medium">{formatMoney(b, settings.country)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    {totalCredited > 0 && (
                      <tr className="border-t border-[#E4E7EC] text-xs text-[#475569]">
                        <td colSpan={4} className="pt-2.5 text-right pr-4">Total credits applied</td>
                        <td className="pt-2.5 text-right font-mono-num text-[#0F5C4D]">
                          − {formatMoney(totalCredited, settings.country)}
                        </td>
                      </tr>
                    )}
                    <tr className="border-t border-[#0F172A] font-semibold">
                      <td colSpan={2} className="pt-3 text-right pr-4">Totals</td>
                      <td className="pt-3 text-right font-mono-num">{formatMoney(totalBilled, settings.country)}</td>
                      <td className="pt-3 text-right font-mono-num text-[#15803D]">{formatMoney(totalPaid, settings.country)}</td>
                      <td className="pt-3 text-right font-mono-num">{formatMoney(totalBalance, settings.country)}</td>
                    </tr>
                  </tfoot>
                </table>
                {renderPaymentDetails()}
              </>
            );
          })()}

          {/* SALON BOOKING RECEIPT */}
          {target.type === 'salon_receipt' && (() => {
            const b = target.booking;
            const client = data.clients.find((c) => c.id === b.clientId);
            const paid = b.payments.reduce((s, p) => s + p.amount, 0);
            const bal = Math.max(0, b.price - paid);
            const ref = target.payment?.reference ?? `BK-${b.id.slice(-5).toUpperCase()}`;
            return (
              <>
                {renderHeader('Appointment Receipt', ref, target.payment?.date ?? b.date)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">Client</p>
                    <p className="font-semibold">{client?.fullName ?? 'Client'}</p>
                    {client?.phone && <p className="font-mono-num text-xs text-[#475569]">{client.phone}</p>}
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="text-xs font-medium text-[#64748B]">Appointment</p>
                    <p className="font-semibold">{b.serviceName}</p>
                    <p className="font-mono-num text-xs text-[#475569]">{b.date} · {b.time} · {b.staffName}</p>
                  </div>
                </div>

                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#0F172A] text-left text-xs text-[#475569]">
                      <th className="py-2">Item</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    <tr>
                      <td className="py-2.5">{b.serviceName} with {b.staffName}</td>
                      <td className="py-2.5 text-right font-mono-num">{formatMoney(b.price, settings.country)}</td>
                    </tr>
                    {b.payments.map((p) => (
                      <tr key={p.id} className="text-xs text-[#475569]">
                        <td className="py-2">Payment · {p.date} · {PAYMENT_METHOD_LABELS[p.method]} ({p.reference})</td>
                        <td className="py-2 text-right font-mono-num text-[#15803D]">− {formatMoney(p.amount, settings.country)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#E4E7EC] text-xs text-[#475569]">
                      <td className="pt-3 text-right pr-4">Total paid</td>
                      <td className="pt-3 text-right font-mono-num">{formatMoney(paid, settings.country)}</td>
                    </tr>
                    <tr className="font-semibold text-base">
                      <td className="pt-1 text-right pr-4">Balance remaining</td>
                      <td className="pt-1 text-right font-mono-num">{formatMoney(bal, settings.country)}</td>
                    </tr>
                  </tfoot>
                </table>
                {renderPaymentDetails()}
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
