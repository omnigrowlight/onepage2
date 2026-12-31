import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, CheckCircle2, Clock, Mail, MapPin, MessageCircle, Printer, Ticket, Users, X } from 'lucide-react';
import {
  buildEventTicketInfo,
  buildEventTicketQrPayload,
  generateEventTicketCode,
  normalizeGroupMembers,
} from '../utils/bookingFulfillment';
import { evaluateBookingPayment } from '../utils/membershipActivation';
import { formatMoney } from '../data/countryConfig';
import type { OmniGrowData, SalonBooking, SalonClient } from '../types/omnigrow';

interface EventTicketModalProps {
  data: OmniGrowData;
  booking: SalonBooking;
  client: SalonClient;
  onClose: () => void;
}

export const EventTicketModal: React.FC<EventTicketModalProps> = ({
  data,
  booking,
  client,
  onClose,
}) => {
  const service = data.services.find((s) => s.id === booking.serviceId);
  const ticket = buildEventTicketInfo(booking, data.settings.slug, service);
  const pay = evaluateBookingPayment(booking);
  const members = normalizeGroupMembers(booking);
  const holders =
    members.length > 0
      ? members.map((m, idx) => ({
          id: m.id,
          name: m.fullName,
          role: m.role || (idx === 0 ? 'lead' : 'delegate'),
          code: m.ticketCode || generateEventTicketCode(data.settings.slug, booking.id, idx),
          note: m.dietaryOrNotes,
        }))
      : [
          {
            id: 'lead',
            name: client.fullName,
            role: 'lead' as const,
            code: ticket.ticketCode,
            note: undefined,
          },
        ];

  const [selectedHolderIdx, setSelectedHolderIdx] = useState(0);
  const activeHolder = holders[selectedHolderIdx] ?? holders[0];
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    const payload = buildEventTicketQrPayload(
      data.settings.businessName,
      client,
      booking,
      ticket,
      activeHolder.name,
      activeHolder.code
    );
    QRCode.toDataURL(payload, { width: 220, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [data.settings.businessName, client, booking, ticket, activeHolder.name, activeHolder.code]);

  return (
    <div className="print-sheet-backdrop fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="print-sheet bg-white rounded-2xl border border-[#E4E7EC] max-w-xl w-full overflow-hidden shadow-xl">
        <div className="no-print px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Ticket className="w-4 h-4 text-[#1D4ED8]" />
            Event Ticket &amp; QR Pass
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
              aria-label="Close ticket modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Ticket Visual */}
        <div className="bg-gradient-to-br from-[#1E3A8A] to-[#0F172A] text-white p-6 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#BFDBFE]">
                {data.settings.businessName} · Event Pass
              </p>
              <h2 className="font-display text-2xl font-semibold mt-1">{booking.serviceName}</h2>
              <p className="text-xs text-white/80 mt-0.5">{ticket.seatOrZone || 'General Admission'}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                pay.paidInFull || pay.verified
                  ? 'bg-[#DCFCE7] text-[#166534]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              {pay.paidInFull || pay.verified ? 'VALID PASS' : 'PAYMENT PENDING'}
            </span>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-xs text-white/90">
            <span className="inline-flex items-center gap-1.5 font-mono-num">
              <Calendar className="w-3.5 h-3.5 text-[#93C5FD]" />
              {ticket.eventDate || booking.date}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-num">
              <Clock className="w-3.5 h-3.5 text-[#93C5FD]" />
              {ticket.eventTime || booking.time}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#93C5FD]" />
              {ticket.venue || booking.staffName}
            </span>
          </div>
        </div>

        {/* Group Attendee Switcher */}
        {holders.length > 1 && (
          <div className="no-print px-6 py-3 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#64748B] inline-flex items-center gap-1 mr-1">
              <Users className="w-3.5 h-3.5" />
              Attendee pass ({holders.length}):
            </span>
            {holders.map((h, idx) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setSelectedHolderIdx(idx)}
                className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                  idx === selectedHolderIdx
                    ? 'bg-[#0F5C4D] text-white border-[#0F5C4D] font-semibold'
                    : 'bg-white text-[#334155] border-[#E4E7EC] hover:border-[#0F5C4D]'
                }`}
              >
                {h.name || `Guest ${idx + 1}`}
              </button>
            ))}
          </div>
        )}

        {/* QR & Details */}
        <div className="p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="shrink-0 p-3 bg-white border-2 border-dashed border-[#CBD5E1] rounded-xl text-center">
            {qrUrl ? (
              <img src={qrUrl} alt={`QR pass for ${activeHolder.name}`} className="w-40 h-40" />
            ) : (
              <div className="w-40 h-40 flex items-center justify-center text-xs text-[#64748B]">
                Generating QR...
              </div>
            )}
            <p className="mt-2 font-mono-num text-xs font-bold text-[#0F172A] tracking-wide">
              {activeHolder.code}
            </p>
          </div>

          <dl className="flex-1 w-full divide-y divide-[#E4E7EC] text-xs">
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#64748B]">Pass holder</dt>
              <dd className="font-semibold text-[#0F172A] text-right">{activeHolder.name}</dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#64748B]">Role / Tier</dt>
              <dd className="text-[#0F172A] capitalize text-right">
                {activeHolder.role} · {ticket.tier || booking.serviceName}
              </dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#64748B]">Group / Party size</dt>
              <dd className="font-mono-num text-[#0F172A] text-right">
                {booking.groupName ? `${booking.groupName} · ` : ''}
                {booking.partySize ?? 1} pass(es)
              </dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#64748B]">Amount paid</dt>
              <dd className="font-mono-num font-semibold text-[#0F172A] text-right">
                {formatMoney(pay.paid, data.settings.country)} / {formatMoney(booking.price, data.settings.country)}
              </dd>
            </div>
            {activeHolder.note && (
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Notes / Dietary</dt>
                <dd className="text-[#334155] text-right">{activeHolder.note}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="px-6 py-3 bg-[#F7F8FA] border-t border-[#E4E7EC] text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
          <span>Unique QR pass — scanned once at the door. Show this pass at check-in.</span>
          <span className="font-mono-num">Ref: {booking.id.toUpperCase()}</span>
        </div>
        <div className="no-print px-6 py-3 bg-white border-t border-[#E4E7EC] flex flex-wrap items-center gap-2">
          {(() => {
            const shareText = `Your event ticket for ${booking.serviceName} (${ticket.eventDate || booking.date} ${ticket.eventTime || booking.time} at ${ticket.venue || booking.staffName}). Pass holder: ${activeHolder.name}. Unique ticket code: ${activeHolder.code}. Show this code once at the door.`;
            const digits = (client.phone || '').replace(/\D/g, '');
            const waHref = digits
              ? `https://wa.me/${digits}?text=${encodeURIComponent(shareText)}`
              : `https://wa.me/?text=${encodeURIComponent(shareText)}`;
            const mailHref = `mailto:${encodeURIComponent(client.email || '')}?subject=${encodeURIComponent(`Your QR Ticket: ${booking.serviceName}`)}&body=${encodeURIComponent(shareText)}`;
            return (
              <>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send via WhatsApp
                </a>
                <a
                  href={mailHref}
                  className="px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Send via Email
                </a>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
