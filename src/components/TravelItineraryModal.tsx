import React from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Printer,
  ShieldCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  BOARD_BASIS_LABELS,
  buildTravelItinerary,
  normalizeGroupMembers,
} from '../utils/bookingFulfillment';
import { evaluateBookingPayment } from '../utils/membershipActivation';
import { formatMoney } from '../data/countryConfig';
import type { OmniGrowData, SalonBooking, SalonClient } from '../types/omnigrow';

interface TravelItineraryModalProps {
  data: OmniGrowData;
  booking: SalonBooking;
  client: SalonClient;
  onClose: () => void;
}

export const TravelItineraryModal: React.FC<TravelItineraryModalProps> = ({
  data,
  booking,
  client,
  onClose,
}) => {
  const service = data.services.find((s) => s.id === booking.serviceId);
  const itinerary = buildTravelItinerary(booking, data.settings.slug, service);
  const pay = evaluateBookingPayment(booking);
  const members = normalizeGroupMembers(booking);
  const boardLabel = itinerary.boardBasis ? BOARD_BASIS_LABELS[itinerary.boardBasis] : 'Standard';

  return (
    <div className="print-sheet-backdrop fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto">
      <div className="print-sheet bg-white rounded-2xl border border-[#E4E7EC] max-w-3xl w-full my-6 overflow-hidden shadow-xl">
        {/* Toolbar */}
        <div className="no-print px-6 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F7F8FA]">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Compass className="w-4 h-4 text-[#0F5C4D]" />
            Travel Voucher &amp; Itinerary
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
              aria-label="Close itinerary modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* RateHawk-inspired Voucher Header */}
        <div className="p-6 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#0F5C4D] font-semibold">
              {data.settings.businessName} · Confirmed Travel Voucher
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#0F172A]">
              {itinerary.propertyOrDestination || booking.staffName}
            </h2>
            <p className="text-sm text-[#475569]">{itinerary.roomOrPackageType || booking.serviceName}</p>
          </div>
          <div className="sm:text-right space-y-1 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border ${
                pay.paidInFull || pay.verified
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]'
                  : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pay.paidInFull || pay.verified ? 'Confirmed & Paid' : 'Pending Verification'}
            </span>
            <p className="text-xs font-mono-num text-[#0F172A] font-semibold pt-1">
              Voucher: {itinerary.voucherRef}
            </p>
            {itinerary.supplierRef && (
              <p className="text-[11px] font-mono-num text-[#64748B]">
                Supplier Conf: {itinerary.supplierRef}
              </p>
            )}
          </div>
        </div>

        {/* Key Stay / Trip Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC] border-b border-[#E4E7EC] bg-[#F7F8FA]/60 text-xs">
          <div className="p-4 space-y-0.5">
            <p className="text-[#64748B] inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Check-in
            </p>
            <p className="font-mono-num text-sm font-semibold text-[#0F172A]">{booking.date}</p>
            <p className="text-[11px] text-[#64748B]">From {itinerary.checkInTime || '14:00'}</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="text-[#64748B] inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> Check-out
            </p>
            <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
              {booking.endDate || booking.date}
            </p>
            <p className="text-[11px] text-[#64748B]">Until {itinerary.checkOutTime || '11:00'}</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="text-[#64748B] inline-flex items-center gap-1">
              <Utensils className="w-3 h-3" /> Board Basis
            </p>
            <p className="font-semibold text-[#0F172A]">{boardLabel}</p>
            <p className="text-[11px] text-[#64748B]">
              {booking.durationDays ?? 1} day(s) / night(s)
            </p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="text-[#64748B] inline-flex items-center gap-1">
              <Users className="w-3 h-3" /> Party / Total
            </p>
            <p className="font-semibold text-[#0F172A]">{booking.partySize ?? 1} traveler(s)</p>
            <p className="font-mono-num text-[11px] text-[#0F5C4D] font-medium">
              {formatMoney(booking.price, data.settings.country)}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Cancellation Policy Banner */}
          {itinerary.cancellationPolicy && (
            <div className="p-3.5 rounded-xl bg-[#EAF3F1] border border-[#C6DDD7] flex items-start gap-2.5 text-xs text-[#0F5C4D]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Cancellation &amp; change policy</p>
                <p className="text-[#0B4A3E] mt-0.5">{itinerary.cancellationPolicy}</p>
              </div>
            </div>
          )}

          {/* Traveler / Group Manifest */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Traveler manifest {booking.groupName ? `· ${booking.groupName}` : ''}
            </h3>
            <div className="border border-[#E4E7EC] rounded-xl overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[480px]">
                <thead className="bg-[#F7F8FA] text-left text-[#64748B]">
                  <tr className="border-b border-[#E4E7EC]">
                    <th className="py-2.5 px-3 font-medium">Traveler name</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium">ID / Passport</th>
                    <th className="py-2.5 px-3 font-medium">Contact</th>
                    <th className="py-2.5 px-3 font-medium">Dietary / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {members.length > 0 ? (
                    members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{m.fullName}</td>
                        <td className="py-2.5 px-3 capitalize text-[#475569]">{m.role || 'guest'}</td>
                        <td className="py-2.5 px-3 font-mono-num text-[#334155]">
                          {m.idOrPassport || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          {m.phone || m.email || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          {m.dietaryOrNotes || '—'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-[#0F172A]">
                        {client.fullName}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">Lead</td>
                      <td className="py-2.5 px-3 font-mono-num text-[#64748B]">—</td>
                      <td className="py-2.5 px-3 text-[#475569]">
                        {client.phone || client.email || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">{booking.notes || '—'}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Inclusions */}
          {itinerary.inclusions && itinerary.inclusions.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                Included in this booking
              </h3>
              <ul className="grid sm:grid-cols-2 gap-1.5 text-xs text-[#334155]">
                {itinerary.inclusions.map((inc, i) => (
                  <li key={i} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Day-by-Day Itinerary */}
          {itinerary.days && itinerary.days.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                Day-by-day itinerary
              </h3>
              <div className="space-y-3">
                {itinerary.days.map((day) => (
                  <div
                    key={day.id}
                    className="flex gap-3 p-3.5 rounded-xl border border-[#E4E7EC] bg-white"
                  >
                    <div className="w-12 h-12 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] flex flex-col items-center justify-center shrink-0">
                      <span className="text-[10px] uppercase font-medium leading-none">Day</span>
                      <span className="font-mono-num text-base font-bold leading-tight">
                        {day.dayNumber}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#0F172A]">{day.title}</p>
                        {day.date && (
                          <span className="font-mono-num text-[11px] text-[#64748B]">
                            {day.date}
                          </span>
                        )}
                      </div>
                      <p className="text-[#475569]">{day.activities}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-[11px] text-[#64748B]">
                        {day.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {day.location}
                          </span>
                        )}
                        {day.meals && (
                          <span className="inline-flex items-center gap-1">
                            <Utensils className="w-3 h-3" /> {day.meals}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="px-6 py-3 bg-[#F7F8FA] border-t border-[#E4E7EC] text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
          <span>
            Present voucher <strong className="font-mono-num text-[#0F172A]">{itinerary.voucherRef}</strong> at check-in.
          </span>
          <span>
            Booked by {client.fullName} · Paid {formatMoney(pay.paid, data.settings.country)} of{' '}
            {formatMoney(booking.price, data.settings.country)}
          </span>
        </div>
      </div>
    </div>
  );
};
