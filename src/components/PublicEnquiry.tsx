import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { dateRangesOverlap } from '../data/sectorCopy';
import { doesFieldApplyToSelection } from '../utils/availability';

interface PublicService {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  depositAmount: number;
}

interface PublicResource {
  id: string;
  name: string;
  role: string;
  chairLabel?: string;
  workingDays?: string[];
}

interface PublicBookingOcc {
  staffId?: string;
  serviceId?: string;
  date: string;
  endDate?: string;
  time?: string;
  stage?: string;
  holdStatus?: string;
  source?: string;
  hasPayment?: boolean;
  blocksCalendar?: boolean;
}

interface PublicReservationOcc {
  resourceId?: string;
  resourceName?: string;
  date: string;
  endDate?: string;
  status?: string;
}

interface PublicQuestion {
  id: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  options?: string[];
  sensitive?: boolean;
  serviceIds?: string[];
  staffIds?: string[];
  sourceFormId?: string;
}

interface PublicSitePayload {
  settings: {
    businessName: string;
    slug: string;
    sector: string;
    country: 'ZA' | 'UG';
    whatsappNumber?: string;
    requireDeposit?: boolean;
    defaultDepositPercent?: number;
    calendarHoldPolicy?: 'approved_or_paid' | 'immediate';
    intakeCustomFields?: PublicQuestion[];
    sectorTemplateTerminology?: {
      offeringLabel?: string;
      resourceLabel?: string;
      customerLabel?: string;
      bookingLabel?: string;
    };
  };
  services: PublicService[];
  staff: PublicResource[];
  bookings: PublicBookingOcc[];
  attachedForms?: Array<{
    id: string;
    title: string;
    serviceIds?: string[];
    staffIds?: string[];
    fields: Array<{
      id: string;
      label: string;
      type: string;
      required: boolean;
      sensitive?: boolean;
      options?: string[];
    }>;
  }>;
  reservationEngine?: { reservations: PublicReservationOcc[] };
}

interface ConfirmationPayload {
  reference: string;
  holdStatus: 'pending_request' | 'held';
  roomName: string;
  serviceName: string;
  nights: number;
  totalAmount: number;
  depositRequired: number;
  currency: string;
  whatsappNumber?: string;
}

function money(amount: number, country: 'ZA' | 'UG'): string {
  const sym = country === 'UG' ? 'UGX ' : 'R';
  return `${sym}${Math.round(amount).toLocaleString('en-US')}`;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function nightsBetween(start: string, end: string): number {
  if (!start || !end || end <= start) return 1;
  return Math.max(1, Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000));
}

export function PublicEnquiry({ slug, onExit }: { slug: string; onExit?: () => void }) {
  const cleanSlug = decodeURIComponent(slug || '').trim();
  const field = 'mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-normal text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]';
  const today = new Date().toLocaleDateString('en-CA');

  const [site, setSite] = useState<PublicSitePayload | null>(null);
  const [siteNotFound, setSiteNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkIn, setCheckIn] = useState(addDays(today, 1));
  const [checkOut, setCheckOut] = useState(addDays(today, 2));
  const [guests, setGuests] = useState(2);
  const [serviceId, setServiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [arrival, setArrival] = useState('');
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationPayload | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSiteNotFound(false);
    if (!cleanSlug) {
      setSiteNotFound(true);
      setLoading(false);
      return;
    }
    fetch(`/api/public/site/${encodeURIComponent(cleanSlug)}`)
      .then((r) => {
        if (r.status === 404) {
          if (active) setSiteNotFound(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((payload: PublicSitePayload | null) => {
        if (!active) return;
        if (!payload) {
          return;
        }
        setSite(payload);
        if (payload.services?.[0]) setServiceId(payload.services[0].id);
      })
      .catch(() => {
        // Leave fallback messaging when network is temporarily unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cleanSlug]);

  const country: 'ZA' | 'UG' = site?.settings.country === 'UG' ? 'UG' : 'ZA';
  const holdPolicy = site?.settings.calendarHoldPolicy ?? 'approved_or_paid';
  const resourceLabel = site?.settings.sectorTemplateTerminology?.resourceLabel || 'Room / Option';
  const offeringLabel = site?.settings.sectorTemplateTerminology?.offeringLabel || 'Rate / Package';
  const nights = useMemo(() => nightsBetween(checkIn, checkOut), [checkIn, checkOut]);

  const roomStatuses = useMemo(() => {
    const rooms = site?.staff ?? [];
    const bookings = site?.bookings ?? [];
    const reservations = site?.reservationEngine?.reservations ?? [];
    return rooms.map((room) => {
      const heldConflict = bookings.some((b) => {
        if (b.staffId !== room.id) return false;
        if (b.blocksCalendar === false) return false;
        return dateRangesOverlap(b.date, b.endDate, checkIn, checkOut);
      });
      const resConflict = reservations.some((r) => {
        if (r.status === 'cancelled' || r.status === 'no_show') return false;
        const matchesRoom =
          (r.resourceId && r.resourceId === room.id) ||
          (!r.resourceId && r.resourceName && r.resourceName.toLowerCase() === room.name.toLowerCase());
        if (!matchesRoom) return false;
        return dateRangesOverlap(r.date, r.endDate, checkIn, checkOut);
      });
      const pendingRequestCount = bookings.filter((b) => {
        if (b.staffId !== room.id || b.blocksCalendar !== false) return false;
        if (b.stage === 'rebook') return false;
        return dateRangesOverlap(b.date, b.endDate, checkIn, checkOut);
      }).length;
      return {
        room,
        available: !heldConflict && !resConflict,
        pendingRequestCount,
      };
    });
  }, [site, checkIn, checkOut]);

  useEffect(() => {
    if (roomStatuses.length === 0) return;
    const current = roomStatuses.find((r) => r.room.id === staffId);
    if (!current || !current.available) {
      const firstOpen = roomStatuses.find((r) => r.available);
      setStaffId(firstOpen ? firstOpen.room.id : '');
    }
  }, [roomStatuses, staffId]);

  const selectedService = site?.services.find((s) => s.id === serviceId) ?? site?.services[0];
  const selectedRoom = roomStatuses.find((r) => r.room.id === staffId);

  const estimatedTotal = useMemo(() => {
    if (!selectedService) return 0;
    return Math.round(selectedService.price * nights * 100) / 100;
  }, [selectedService, nights]);

  const estimatedDeposit = useMemo(() => {
    if (!site?.settings.requireDeposit || !selectedService) return 0;
    if (selectedService.price > 0 && selectedService.depositAmount > 0 && selectedService.depositAmount <= selectedService.price) {
      return Math.round(estimatedTotal * (selectedService.depositAmount / selectedService.price));
    }
    if ((site.settings.defaultDepositPercent ?? 0) > 0) {
      return Math.round((estimatedTotal * (site.settings.defaultDepositPercent ?? 0)) / 100);
    }
    return selectedService.depositAmount;
  }, [site, selectedService, estimatedTotal]);

  const extraQuestions: PublicQuestion[] = useMemo(() => {
    const wsFields = (site?.settings.intakeCustomFields ?? []).filter((f) => f.type !== 'file');
    const attachedFields = (site?.attachedForms ?? []).flatMap((tf) =>
      tf.fields
        .filter((f) => f.type !== 'file')
        .map((f) => ({
          id: `tf_${tf.id}_${f.id}`,
          label: f.label,
          type: f.type,
          required: f.required,
          options: f.options,
          sensitive: f.sensitive,
          serviceIds: tf.serviceIds,
          staffIds: tf.staffIds,
          sourceFormId: tf.id,
        }))
    );
    return [...wsFields, ...attachedFields].filter((q) =>
      doesFieldApplyToSelection(q, selectedService?.id, selectedRoom?.room.id)
    );
  }, [site, selectedService?.id, selectedRoom?.room.id]);

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg('');
    if ((site?.staff.length ?? 0) > 0 && !staffId) {
      setErrorMsg(`No ${resourceLabel.toLowerCase()} is free for those dates. Please pick different dates.`);
      return;
    }
    if (!consent) {
      setErrorMsg('Please confirm consent before submitting.');
      return;
    }
    for (const q of extraQuestions) {
      if (!q.required) continue;
      if (q.type === 'checkbox' && answers[q.id] !== 'Yes') {
        setErrorMsg(`Please tick "${q.label}".`);
        return;
      }
      if (q.type !== 'checkbox' && !(answers[q.id] ?? '').trim()) {
        setErrorMsg(`Please complete "${q.label}".`);
        return;
      }
    }

    setState('sending');
    const custom_answers = extraQuestions
      .map((q) => ({
        fieldId: q.id,
        label: q.label,
        value: (answers[q.id] ?? '').trim(),
        sensitive: Boolean(q.sensitive),
        ...(q.sourceFormId ? { sourceFormId: q.sourceFormId } : {}),
      }))
      .filter((a) => a.value);

    try {
      const res = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: cleanSlug,
          full_name: fullName,
          phone,
          email,
          check_in: checkIn,
          check_out: checkOut,
          guests,
          arrival,
          service_id: selectedService?.id,
          staff_id: staffId || undefined,
          rate_name: selectedService?.name,
          notes,
          consent: true,
          custom_answers,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<ConfirmationPayload> & { error?: string };
      if (!res.ok) {
        setErrorMsg(payload.error || 'Your request could not be sent. Please try again.');
        setState('failed');
        // Refresh occupancy if there was a live conflict
        if (res.status === 409) {
          fetch(`/api/public/site/${encodeURIComponent(cleanSlug)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((fresh) => { if (fresh) setSite(fresh); })
            .catch(() => {});
        }
        return;
      }
      setConfirmation({
        reference: payload.reference || 'REQ',
        holdStatus: payload.holdStatus === 'held' ? 'held' : 'pending_request',
        roomName: payload.roomName || selectedRoom?.room.name || '',
        serviceName: payload.serviceName || selectedService?.name || 'Booking request',
        nights: payload.nights || nights,
        totalAmount: typeof payload.totalAmount === 'number' ? payload.totalAmount : estimatedTotal,
        depositRequired: typeof payload.depositRequired === 'number' ? payload.depositRequired : estimatedDeposit,
        currency: payload.currency || (country === 'UG' ? 'UGX' : 'ZAR'),
        whatsappNumber: payload.whatsappNumber || site?.settings.whatsappNumber,
      });
      setState('sent');
    } catch {
      setErrorMsg('Your request was not sent. Please try again or contact us on WhatsApp.');
      setState('failed');
    }
  };

  const waHref = useMemo(() => {
    const num = (confirmation?.whatsappNumber || site?.settings.whatsappNumber || '').replace(/\D/g, '').replace(/^0/, country === 'UG' ? '256' : '27');
    if (!num || !confirmation) return '';
    const msg = `Hi ${site?.settings.businessName || ''}, my booking request ${confirmation.reference} for ${confirmation.roomName || confirmation.serviceName} (${checkIn} to ${checkOut}) has been sent.`;
    return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
  }, [confirmation, site, country, checkIn, checkOut]);

  return (
    <main className="min-h-screen bg-[#F7F8FA] px-4 py-10">
      <div className="max-w-2xl mx-auto bg-white border border-[#E4E7EC] rounded-2xl p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#0F5C4D]">
              {site?.settings.businessName || (siteNotFound ? 'Unavailable link' : 'Check availability')}
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-semibold text-[#0F172A]">
              {siteNotFound
                ? 'Business not found'
                : 'Check live availability & request a booking'}
            </h1>
            {!siteNotFound && (
              <p className="text-xs text-[#475569]">
                {holdPolicy === 'approved_or_paid'
                  ? 'Live calendar owned by our booking engine. Your request does not block the dates until approved or a deposit is paid.'
                  : 'Live calendar owned by our booking engine. Submitting a request holds the selected dates.'}
              </p>
            )}
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E4E7EC] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back to sign in
            </button>
          )}
        </div>

        {loading && (
          <div className="py-6 flex items-center gap-2 text-sm text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Checking live availability…
          </div>
        )}

        {!loading && siteNotFound && (
          <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-3 text-sm text-[#92400E]">
            <p className="text-xs leading-relaxed">
              We could not find an active business workspace for{' '}
              <strong className="font-mono">{cleanSlug || '(empty link)'}</strong>.
              If you were previewing a local demo workspace, return to the app to sign in or pick an active tenant workspace.
            </p>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Back to OmniGrow
              </button>
            )}
          </div>
        )}

        {!loading && !siteNotFound && state === 'sent' && confirmation ? (
          <div className="space-y-4 pt-2" role="status">
            <div className="p-4 rounded-xl bg-[#EAF3F1] border border-[#C6DDD7] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
              <div className="text-sm text-[#0F172A] space-y-1">
                <p className="font-semibold">
                  Booking request received · <span className="font-mono">{confirmation.reference}</span>
                </p>
                <p className="text-xs text-[#475569]">
                  {confirmation.holdStatus === 'pending_request'
                    ? 'Dates stay open until our team approves your request or receives your deposit.'
                    : 'Your selected dates are now held pending confirmation.'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm border border-[#E4E7EC] rounded-xl p-4">
              <div>
                <dt className="text-xs text-[#64748B]">Dates</dt>
                <dd className="font-mono text-xs font-medium text-[#0F172A] mt-0.5">
                  {checkIn} → {checkOut} ({confirmation.nights}n)
                </dd>
              </div>
              {confirmation.roomName && (
                <div>
                  <dt className="text-xs text-[#64748B]">{resourceLabel}</dt>
                  <dd className="font-medium text-[#0F172A] mt-0.5">{confirmation.roomName}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-[#64748B]">{offeringLabel}</dt>
                <dd className="font-medium text-[#0F172A] mt-0.5">{confirmation.serviceName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Estimated total</dt>
                <dd className="font-mono font-semibold text-[#0F172A] mt-0.5">
                  {money(confirmation.totalAmount, country)}
                </dd>
              </div>
              {confirmation.depositRequired > 0 && (
                <div className="col-span-2 pt-2 border-t border-[#F1F5F9]">
                  <dt className="text-xs text-[#64748B]">Deposit to confirm &amp; hold</dt>
                  <dd className="font-mono font-semibold text-[#0F5C4D] mt-0.5">
                    {money(confirmation.depositRequired, country)} · Ref: {confirmation.reference}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap gap-2">
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 rounded-lg bg-[#0F5C4D] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Confirm on WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setState('idle');
                  setConfirmation(null);
                }}
                className="px-4 py-2.5 rounded-lg border border-[#D0D5DD] text-xs font-semibold text-[#0F172A] cursor-pointer"
              >
                Make another request
              </button>
            </div>
          </div>
        ) : !loading && !siteNotFound ? (
          <form onSubmit={send} className="space-y-5 text-sm text-[#0F172A]">
            {/* 1. Dates & Guests */}
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                1. Dates &amp; guests
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-semibold">
                <label className="block text-xs">
                  Check-in
                  <input
                    className={field}
                    type="date"
                    min={today}
                    value={checkIn}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCheckIn(next);
                      if (checkOut <= next) setCheckOut(addDays(next, 1));
                    }}
                    required
                  />
                </label>
                <label className="block text-xs">
                  Check-out
                  <input
                    className={field}
                    type="date"
                    min={addDays(checkIn || today, 1)}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    required
                  />
                </label>
                <label className="block text-xs">
                  Guests
                  <input
                    className={field}
                    type="number"
                    min={1}
                    max={50}
                    value={guests}
                    onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                  />
                </label>
              </div>
            </section>

            {/* 2. Live Room / Resource & Rate selection */}
            {((site?.staff.length ?? 0) > 0 || (site?.services.length ?? 0) > 0) && (
              <section className="space-y-3 pt-4 border-t border-[#E4E7EC]">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  2. Live {resourceLabel.toLowerCase()} availability ({nights} night{nights === 1 ? '' : 's'})
                </p>

                {roomStatuses.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {roomStatuses.map(({ room, available, pendingRequestCount }) => {
                      const active = staffId === room.id;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          disabled={!available}
                          onClick={() => setStaffId(room.id)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            !available
                              ? 'bg-[#F7F8FA] border-[#E4E7EC] text-[#94A3B8] cursor-not-allowed'
                              : active
                              ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F172A] cursor-pointer'
                              : 'bg-white border-[#D0D5DD] hover:border-[#0F5C4D] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs">{room.name}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                available
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-[#FEE2E2] text-[#B91C1C]'
                              }`}
                            >
                              {available ? 'Available' : 'Booked'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64748B] mt-1">
                            {room.chairLabel || room.role || resourceLabel}
                            {available && pendingRequestCount > 0
                              ? ` · ${pendingRequestCount} unpaid request${pendingRequestCount === 1 ? '' : 's'} (still open)`
                              : ''}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(site?.services.length ?? 0) > 0 && (
                  <label className="block text-xs font-semibold">
                    {offeringLabel}
                    <select
                      className={field}
                      value={serviceId}
                      onChange={(e) => setServiceId(e.target.value)}
                    >
                      {site!.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {money(s.price, country)} / night
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedService && (
                  <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#475569]">
                      {money(selectedService.price, country)} × {nights} night{nights === 1 ? '' : 's'}
                    </span>
                    <div className="text-right font-mono">
                      <span className="font-semibold text-[#0F172A]">
                        Total {money(estimatedTotal, country)}
                      </span>
                      {estimatedDeposit > 0 && (
                        <span className="block text-[11px] text-[#0F5C4D]">
                          Deposit to hold: {money(estimatedDeposit, country)}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 3. Scoped extra questions for this room/service */}
            {extraQuestions.length > 0 && (
              <section className="space-y-3 pt-4 border-t border-[#E4E7EC]">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  3. Additional details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {extraQuestions.map((q) => (
                    <label
                      key={q.id}
                      className={`block text-xs font-semibold ${q.type === 'textarea' ? 'sm:col-span-2' : ''}`}
                    >
                      {q.type !== 'checkbox' && (
                        <>
                          {q.label}
                          {q.required ? '' : ' (optional)'}
                        </>
                      )}
                      {q.type === 'textarea' ? (
                        <textarea
                          className={field}
                          rows={2}
                          required={q.required}
                          placeholder={q.placeholder}
                          value={answers[q.id] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        />
                      ) : q.type === 'select' ? (
                        <select
                          className={field}
                          required={q.required}
                          value={answers[q.id] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        >
                          <option value="">Choose one</option>
                          {(q.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : q.type === 'checkbox' ? (
                        <span className="flex items-center gap-2 font-normal pt-2">
                          <input
                            type="checkbox"
                            className="accent-[#0F5C4D]"
                            checked={answers[q.id] === 'Yes'}
                            onChange={(e) =>
                              setAnswers((prev) => ({ ...prev, [q.id]: e.target.checked ? 'Yes' : '' }))
                            }
                          />
                          <span>{q.label}{q.required ? ' *' : ''}</span>
                        </span>
                      ) : (
                        <input
                          className={field}
                          type={q.type === 'number' || q.type === 'date' ? q.type : 'text'}
                          required={q.required}
                          placeholder={q.placeholder}
                          value={answers[q.id] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        />
                      )}
                    </label>
                  ))}
                </div>
              </section>
            )}

            {/* 4. Guest details & submit */}
            <section className="space-y-3 pt-4 border-t border-[#E4E7EC]">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                {extraQuestions.length > 0 ? '4.' : '3.'} Your details
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-semibold text-xs">
                <label className="block">
                  Full name
                  <input className={field} autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </label>
                <label className="block">
                  WhatsApp number
                  <input className={field} type="tel" minLength={7} required value={phone} onChange={(e) => setPhone(e.target.value)} />
                </label>
                <label className="block">
                  Email (optional)
                  <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
                <label className="block">
                  Estimated arrival (optional)
                  <input className={field} type="text" placeholder="e.g. 14:00" value={arrival} onChange={(e) => setArrival(e.target.value)} />
                </label>
                <label className="block sm:col-span-2">
                  Notes (optional)
                  <textarea className={field} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </label>
              </div>
              <label className="flex gap-2 text-xs font-normal text-[#475569]">
                <input type="checkbox" className="accent-[#0F5C4D] mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                I consent to my details being stored under {country === 'UG' ? 'Uganda DPPA' : 'POPIA'} for this booking request.
              </label>
            </section>

            {errorMsg && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {errorMsg}
              </p>
            )}

            <button
              className="w-full py-2.5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              disabled={state === 'sending' || (roomStatuses.length > 0 && !staffId)}
            >
              {state === 'sending'
                ? 'Sending request…'
                : estimatedDeposit > 0
                ? `Request booking · Deposit ${money(estimatedDeposit, country)}`
                : selectedService
                ? `Request booking · ${money(estimatedTotal, country)}`
                : 'Request booking'}
            </button>
          </form>
        ) : null}
      </div>

      {cleanSlug && (
        <div className="max-w-2xl mx-auto mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[#64748B]">
          <a href={`#/portal/customer?tenant=${encodeURIComponent(cleanSlug)}`} className="hover:text-[#0F5C4D]">
            Customer portal
          </a>
          <a href={`#/checkout/${encodeURIComponent(cleanSlug)}`} className="hover:text-[#0F5C4D]">
            Express checkout
          </a>
          <a href={`#/members/${encodeURIComponent(cleanSlug)}`} className="hover:text-[#0F5C4D]">
            Member directory
          </a>
          <a href={`#/site/${encodeURIComponent(cleanSlug)}`} className="hover:text-[#0F5C4D]">
            Public website
          </a>
        </div>
      )}
    </main>
  );
}
