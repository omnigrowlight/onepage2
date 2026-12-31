import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  RefreshCw,
  Ticket,
  XCircle,
} from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import { computeBillingTotals, createDefaultBillingEngine } from '../data/enginesConfig';
import { todayIso, uid } from '../store/storage';
import type { BillingEngineInvoice } from '../types/engines';
import type { OmniGrowData, SalonBooking, SalonClient } from '../types/omnigrow';
import {
  activateMembershipForClient,
  verifyBookingPaymentAndActivate,
} from '../utils/membershipActivation';
import { getAuthToken } from '../utils/saasApi';

type ApprovalFilter = 'all' | 'checkout' | 'memberships' | 'events' | 'forms';

interface ApprovalsProps {
  tenantId?: string;
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify?: (msg: string) => void;
}

interface DoneNotice {
  title: string;
  phone: string;
  status: string;
  ticketUrl?: string;
  memberNumber?: string;
  invoiceNumber?: string;
}

function appendPaidInvoice(
  prev: OmniGrowData,
  opts: {
    client: SalonClient | undefined;
    customerName: string;
    customerPhone: string;
    description: string;
    amount: number;
    reference: string;
    sourceKey: string;
    nowIso: string;
    nowDate: string;
  }
): { nextBilling: NonNullable<OmniGrowData['billingEngine']>; invoiceNumber: string; invoiceId: string } {
  const billing =
    prev.billingEngine ??
    createDefaultBillingEngine(
      prev.settings.businessName,
      prev.settings.sector,
      prev.settings.country
    );
  const existing = billing.invoices.find((inv) => inv.notes?.includes(opts.sourceKey));
  if (existing) {
    return { nextBilling: billing, invoiceNumber: existing.invoiceNumber, invoiceId: existing.id };
  }
  const regime =
    billing.config.taxRegimes.find((r) => r.id === billing.config.activeTaxRegimeId) ??
    billing.config.taxRegimes[0] ?? {
      id: 'default-zero',
      label: 'No Tax',
      ratePercent: 0,
      mode: 'exclusive' as const,
    };
  const invoiceId = uid('ginv');
  const invoiceNumber = `${billing.config.invoicePrefix}${billing.config.nextInvoiceSeq}`;
  const line = {
    id: uid('ln'),
    description: opts.description,
    qty: 1,
    unitPrice: opts.amount,
    taxExempt: regime.ratePercent === 0,
  };
  const totals = computeBillingTotals({
    lines: [line],
    taxRatePercent: regime.ratePercent,
    taxMode: regime.mode,
  });
  const newInvoice: BillingEngineInvoice = {
    id: invoiceId,
    invoiceNumber,
    customerName: opts.customerName,
    customerEmail: opts.client?.email,
    customerPhone: opts.customerPhone,
    currency: billing.config.defaultCurrency,
    billingCycle: 'one_time',
    status: 'paid',
    issueDate: opts.nowDate,
    dueDate: opts.nowDate,
    taxRegimeLabel: regime.label,
    taxRatePercent: regime.ratePercent,
    taxMode: regime.mode,
    lines: [line],
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    total: totals.total,
    amountPaid: totals.total,
    balanceDue: 0,
    instalments: [],
    payments:
      totals.total > 0
        ? [
            {
              id: uid('bpay'),
              amount: totals.total,
              method: 'bank_transfer',
              reference: opts.reference,
              paidAt: opts.nowIso,
              note: 'Approved via unified Approvals inbox',
            },
          ]
        : [],
    notes: `Auto-logged on payment approval (${opts.sourceKey}).`,
    createdAt: opts.nowIso,
  };
  return {
    nextBilling: {
      ...billing,
      config: { ...billing.config, nextInvoiceSeq: billing.config.nextInvoiceSeq + 1 },
      invoices: [newInvoice, ...billing.invoices],
    },
    invoiceNumber,
    invoiceId,
  };
}

export function Approvals({ tenantId, data, onUpdateData, onNotify }: ApprovalsProps) {
  const [formData, setFormData] = useState<any>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<ApprovalFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState<DoneNotice | null>(null);

  const country = data.settings.country;
  const waPrefix = country === 'UG' ? '256' : '27';

  const loadForms = useCallback(() => {
    if (!tenantId) {
      setFormData(null);
      return;
    }
    const token = getAuthToken();
    if (!token) return;
    fetch(`/api/forms/${tenantId}`, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setFormData(d);
        setMsg('');
      })
      .catch(() => setMsg('Could not refresh form & event ticket approvals.'));
  }, [tenantId]);

  useEffect(() => {
    setFormData(null);
    setDone(null);
    loadForms();
  }, [loadForms]);

  // 1. Pending form & event ticket submissions (server-backed)
  const pendingSubmissions: any[] = useMemo(
    () =>
      formData?.canReview
        ? (formData.submissions ?? []).filter(
            (s: any) =>
              s.status === 'Pending' ||
              (s.ticket && !s.ticket.number && s.status !== 'Rejected') ||
              (s.member && !s.member.number && s.status !== 'Rejected')
          )
        : [],
    [formData]
  );

  // 2. Pending memberships inside workspace clients
  const pendingMemberships = useMemo(
    () =>
      (data.clients ?? []).filter(
        (c) =>
          c.membership &&
          (c.membership.status === 'pending_payment' || c.membership.civicrmStatus === 'pending')
      ),
    [data.clients]
  );

  const membershipBookingIds = useMemo(
    () =>
      new Set(
        pendingMemberships
          .map((c) => c.membership?.sourceBookingId)
          .filter((id): id is string => Boolean(id))
      ),
    [pendingMemberships]
  );

  // 3. Pending One-Page Checkout & online booking requests
  const pendingBookings: SalonBooking[] = useMemo(
    () =>
      (data.bookings ?? []).filter(
        (b) =>
          (b.source === 'onepage_checkout' || b.holdStatus === 'pending_request') &&
          b.depositStatus !== 'paid' &&
          !membershipBookingIds.has(b.id)
      ),
    [data.bookings, membershipBookingIds]
  );

  const totalCount =
    pendingSubmissions.length + pendingMemberships.length + pendingBookings.length;

  const eventCount = pendingSubmissions.filter((s) => Boolean(s.ticket)).length;
  const formSubCount = pendingSubmissions.filter((s) => !s.ticket).length;

  if (!msg && !done && totalCount === 0) return null;

  const approveSubmission = async (s: any) => {
    if (!tenantId) return;
    setBusyId(`sub:${s.id}`);
    setMsg('');
    const paymentRef = (refs[s.id] || s.paidRef || `APR-${Date.now().toString().slice(-6)}`).trim();
    try {
      const token = getAuthToken();
      const res = await fetch(
        `/api/forms/${tenantId}/submissions/${s.id}/approve-and-issue`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ note: notes[s.id] ?? '', paymentRef }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(payload?.error || 'Could not approve submission.');
        return;
      }

      // Log paid invoice in workspace billing engine in the same click
      let invNumber: string | undefined;
      const amount = Math.max(0, Number(s.total) || Number(s.ticket?.price) || Number(s.member?.fee) || 0);
      if (amount > 0) {
        onUpdateData((prev) => {
          const nowIso = new Date().toISOString();
          const nowDate = todayIso(0);
          const matchedClient = prev.clients.find(
            (c) =>
              c.phone.replace(/\D/g, '').slice(-10) ===
              String(s.phone ?? '').replace(/\D/g, '').slice(-10)
          );
          const { nextBilling, invoiceNumber } = appendPaidInvoice(prev, {
            client: matchedClient,
            customerName: s.name || 'Customer',
            customerPhone: s.phone || '',
            description: s.ticket
              ? `${s.formTitle} — ${s.ticket.type}`
              : s.member
              ? `${s.formTitle} — ${s.member.name}`
              : s.formTitle,
            amount,
            reference: paymentRef,
            sourceKey: `sub:${s.id}`,
            nowIso,
            nowDate,
          });
          invNumber = invoiceNumber;
          return { ...prev, billingEngine: nextBilling };
        });
      }

      setDone({
        title: `${s.name} — ${s.ticket ? `${s.formTitle} QR ticket` : s.member ? `${s.formTitle} membership` : s.formTitle}`,
        phone: String(s.phone ?? ''),
        status: 'Approved & issued',
        ticketUrl: payload.ticketUrl,
        memberNumber: payload.memberNumber,
        invoiceNumber: invNumber,
      });
      onNotify?.(
        payload.ticketUrl
          ? `Approved ${s.name} and issued real QR ticket.`
          : payload.memberNumber
          ? `Approved ${s.name} and activated member ${payload.memberNumber}.`
          : `Approved ${s.name}.`
      );
      loadForms();
    } catch {
      setMsg('Network error while approving. Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const rejectSubmission = async (s: any) => {
    if (!tenantId) return;
    const reason = (notes[s.id] ?? '').trim();
    if (!reason) {
      setMsg('Add a reason before rejecting.');
      return;
    }
    setBusyId(`sub:${s.id}`);
    setMsg('');
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/forms/${tenantId}/submissions/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'Rejected', note: reason }),
      });
      if (!res.ok) {
        setMsg('Could not reject submission. Try again.');
        return;
      }
      setDone({ title: `${s.name} — ${s.formTitle}`, phone: String(s.phone ?? ''), status: 'Rejected' });
      loadForms();
    } catch {
      setMsg('Network error while rejecting.');
    } finally {
      setBusyId(null);
    }
  };

  const approveMembershipClient = (client: SalonClient) => {
    const m = client.membership;
    if (!m) return;
    const key = `mem:${client.id}`;
    const reference = (refs[key] || `APR-${Date.now().toString().slice(-6)}`).trim();
    const nowIso = new Date().toISOString();
    const nowDate = todayIso(0);
    let invNumber: string | undefined;
    let memberNum: string | undefined;

    onUpdateData((prev) => {
      const linkedBooking = m.sourceBookingId
        ? prev.bookings.find((b) => b.id === m.sourceBookingId)
        : undefined;
      const tier = (prev.membershipTiers ?? []).find((t) => t.id === m.tierId);
      const amount =
        linkedBooking?.price ??
        (m.durationMonths === 1 ? tier?.monthlyFee : tier?.annualFee || tier?.monthlyFee) ??
        0;

      const { nextBilling, invoiceNumber, invoiceId } = appendPaidInvoice(prev, {
        client,
        customerName: client.fullName,
        customerPhone: client.phone,
        description: `${m.category || 'Membership'} activation`,
        amount: Math.max(0, Number(amount) || 0),
        reference,
        sourceKey: linkedBooking ? `bk:${linkedBooking.id}` : key,
        nowIso,
        nowDate,
      });
      invNumber = invoiceNumber;

      const nextBookings: SalonBooking[] = linkedBooking
        ? prev.bookings.map((b) =>
            b.id === linkedBooking.id
              ? {
                  ...b,
                  depositStatus: 'paid',
                  holdStatus: 'held',
                  seenByApp: true,
                  payments: [
                    ...b.payments.filter((p) => p.amount > 0),
                    {
                      id: uid('pay'),
                      amount: Math.max(0, b.price),
                      method: 'eft',
                      reference,
                      date: nowDate,
                      recordedAt: nowIso,
                    },
                  ],
                }
              : b
          )
        : prev.bookings;

      const nextClients = prev.clients.map((c) =>
        c.id === client.id && c.membership
          ? {
              ...c,
              membership: {
                ...c.membership,
                linkedInvoiceId: invoiceId,
                linkedInvoiceNumber: invoiceNumber,
              },
            }
          : c
      );

      let nextState: OmniGrowData = {
        ...prev,
        clients: nextClients,
        bookings: nextBookings,
        billingEngine: nextBilling,
      };

      const targetBooking = linkedBooking
        ? nextState.bookings.find((b) => b.id === linkedBooking.id)
        : undefined;
      if (targetBooking) {
        const res = verifyBookingPaymentAndActivate(nextState, client.id, targetBooking.id, 'eft', reference);
        nextState = res.nextData;
      } else {
        const res = activateMembershipForClient(nextState, client.id, undefined);
        nextState = res.nextData;
      }
      memberNum = nextState.clients.find((c) => c.id === client.id)?.membership?.memberNumber;
      return nextState;
    });

    setDone({
      title: `${client.fullName} — ${m.category || 'Membership'}`,
      phone: client.phone,
      status: 'Approved & activated',
      memberNumber: memberNum || m.memberNumber,
      invoiceNumber: invNumber,
    });
    onNotify?.(`Approved ${client.fullName}: card, certificate & invoice logged.`);
  };

  const approveBooking = (b: SalonBooking) => {
    const client = data.clients.find((c) => c.id === b.clientId);
    const key = `bk:${b.id}`;
    const reference = (refs[key] || `APR-${Date.now().toString().slice(-6)}`).trim();
    const nowIso = new Date().toISOString();
    const nowDate = todayIso(0);
    let invNumber: string | undefined;

    onUpdateData((prev) => {
      const { nextBilling, invoiceNumber } = appendPaidInvoice(prev, {
        client,
        customerName: client?.fullName || 'Customer',
        customerPhone: client?.phone || '',
        description: b.serviceName || 'Checkout order',
        amount: Math.max(0, Number(b.price) || 0),
        reference,
        sourceKey: key,
        nowIso,
        nowDate,
      });
      invNumber = invoiceNumber;

      const nextBookings: SalonBooking[] = prev.bookings.map((row) =>
        row.id !== b.id
          ? row
          : {
              ...row,
              depositStatus: 'paid',
              holdStatus: 'held',
              seenByApp: true,
              payments: [
                ...row.payments.filter((p) => p.amount > 0),
                {
                  id: uid('pay'),
                  amount: Math.max(0, Number(row.price) || 0),
                  method: 'eft',
                  reference,
                  date: nowDate,
                  recordedAt: nowIso,
                },
              ],
            }
      );
      return { ...prev, bookings: nextBookings, billingEngine: nextBilling };
    });

    setDone({
      title: `${client?.fullName || 'Customer'} — ${b.serviceName}`,
      phone: client?.phone || '',
      status: 'Approved & invoiced',
      invoiceNumber: invNumber,
    });
    onNotify?.(`Approved order for ${client?.fullName || 'customer'} and logged paid invoice.`);
  };

  const rejectBooking = (b: SalonBooking) => {
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.filter((row) => row.id !== b.id),
    }));
    onNotify?.(`Dismissed pending order ${b.serviceName}.`);
  };

  const showCheckout = filter === 'all' || filter === 'checkout';
  const showMemberships = filter === 'all' || filter === 'memberships';
  const showEvents = filter === 'all' || filter === 'events';
  const showForms = filter === 'all' || filter === 'forms';

  const waHref = done?.phone
    ? `https://wa.me/${done.phone.replace(/\D/g, '').replace(/^0/, waPrefix)}?text=${encodeURIComponent(
        `Hi! Your ${done.title} is ${done.status.toLowerCase()}.${done.memberNumber ? ` Member #: ${done.memberNumber}.` : ''}${done.ticketUrl ? ` Ticket: ${window.location.origin}${done.ticketUrl}` : ''}`
      )}`
    : '';

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-2xl p-5 mb-5 space-y-4 text-sm text-[#0F172A]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            Approvals inbox
            <span className="font-mono-num text-xs px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-semibold">
              {totalCount}
            </span>
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            One-click approve logs a paid invoice, activates member cards &amp; certificates, and issues real QR tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={loadForms}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D0D5DD] bg-white hover:border-[#0F5C4D] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {(
          [
            ['all', `All (${totalCount})`],
            ['checkout', `Checkout & bookings (${pendingBookings.length})`],
            ['memberships', `Memberships (${pendingMemberships.length})`],
            ['events', `Event tickets (${eventCount})`],
            ['forms', `Forms (${formSubCount})`],
          ] as Array<[ApprovalFilter, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
              filter === k
                ? 'bg-[#0F5C4D] text-white'
                : 'bg-[#F2F4F7] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <p role="alert" className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      {done && (
        <div className="rounded-xl bg-[#EAF3F1]/70 border border-[#C6DDD7] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#0F172A]">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <span>
              <strong>{done.title}:</strong> {done.status}
              {done.memberNumber ? ` · #${done.memberNumber}` : ''}
              {done.invoiceNumber ? ` · Invoice ${done.invoiceNumber}` : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {done.ticketUrl && (
              <a
                href={done.ticketUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#0F5C4D] hover:underline inline-flex items-center gap-1"
              >
                Open QR ticket
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {waHref && (
              <a href={waHref} target="_blank" rel="noreferrer" className="font-semibold text-[#0F5C4D] hover:underline">
                Notify on WhatsApp
              </a>
            )}
          </div>
        </div>
      )}

      <div className="divide-y divide-[#E4E7EC]">
        {/* Pending Memberships */}
        {showMemberships &&
          pendingMemberships.map((client) => {
            const m = client.membership!;
            const key = `mem:${client.id}`;
            return (
              <div key={key} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D] text-[10px]">
                      <Award className="w-3 h-3" />
                      Membership
                    </span>
                    {client.fullName} — {m.category || 'Member'}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {client.phone} · Joined {m.joinDate || todayIso(0)} · Card &amp; certificate waiting for approval
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    className="w-36 px-2.5 py-1.5 text-xs border border-[#D0D5DD] rounded-lg font-mono"
                    placeholder="Payment ref"
                    value={refs[key] ?? ''}
                    onChange={(e) => setRefs((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => approveMembershipClient(client)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white cursor-pointer"
                  >
                    Approve, activate &amp; invoice
                  </button>
                </div>
              </div>
            );
          })}

        {/* Pending Checkout & Online Bookings */}
        {showCheckout &&
          pendingBookings.map((b) => {
            const client = data.clients.find((c) => c.id === b.clientId);
            const key = `bk:${b.id}`;
            return (
              <div key={key} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[10px]">
                      <CreditCard className="w-3 h-3" />
                      {b.source === 'onepage_checkout' ? 'Checkout' : 'Booking'}
                    </span>
                    {client?.fullName || 'Customer'} — {b.serviceName}
                  </p>
                  <p className="text-[11px] text-[#64748B] font-mono-num">
                    {formatMoney(b.price, country)} · {b.date} · {client?.phone || 'No phone'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    className="w-36 px-2.5 py-1.5 text-xs border border-[#D0D5DD] rounded-lg font-mono"
                    placeholder="Payment ref"
                    value={refs[key] ?? ''}
                    onChange={(e) => setRefs((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => approveBooking(b)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white cursor-pointer"
                  >
                    Approve &amp; invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectBooking(b)}
                    className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    aria-label="Dismiss pending order"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

        {/* Pending Event Tickets & Custom Form Submissions */}
        {pendingSubmissions
          .filter((s) => (s.ticket ? showEvents : showForms))
          .map((s) => {
            const busy = busyId === `sub:${s.id}`;
            return (
              <details key={`sub:${s.id}`} className="py-3.5" open={Boolean(s.ticket)}>
                <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0F172A]">
                  <span className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                        s.ticket
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {s.ticket ? <Ticket className="w-3 h-3" /> : null}
                      {s.ticket ? 'Event ticket' : s.member ? 'Membership form' : 'Form'}
                    </span>
                    {s.name} — {s.formTitle}
                    {s.ticket?.type ? ` (${s.ticket.type})` : ''}
                  </span>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {s.createdAt?.slice(0, 10)}
                    {s.total ? ` · ${formatMoney(Number(s.total), country)}` : ''}
                  </span>
                </summary>
                <div className="pt-2.5 space-y-2 text-xs text-[#475569]">
                  <p>{s.phone}</p>
                  {(s.answers ?? []).map((a: any, i: number) => (
                    <p key={i}>
                      <span className="font-medium text-[#0F172A]">{a.label}:</span> {a.value || 'No answer'}
                    </p>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      className="w-36 px-2.5 py-1.5 border border-[#D0D5DD] rounded-lg font-mono text-xs"
                      placeholder={s.paidRef || 'Payment ref'}
                      value={refs[s.id] ?? ''}
                      onChange={(e) => setRefs((prev) => ({ ...prev, [s.id]: e.target.value }))}
                    />
                    <input
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-[#D0D5DD] rounded-lg text-xs"
                      aria-label="Decision note"
                      placeholder="Note (required to reject)"
                      value={notes[s.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => approveSubmission(s)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white cursor-pointer disabled:opacity-60"
                    >
                      {s.ticket
                        ? 'Approve, issue QR & invoice'
                        : s.member
                        ? 'Approve, activate & invoice'
                        : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => rejectSubmission(s)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D0D5DD] bg-white hover:border-[#B91C1C] hover:text-[#B91C1C] cursor-pointer disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </details>
            );
          })}
      </div>
    </section>
  );
}
