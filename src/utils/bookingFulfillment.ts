import { uid } from '../store/storage';
import type {
  BookingGroupMember,
  EventTicketInfo,
  OfferingFulfillmentKind,
  SalonBooking,
  SalonClient,
  SalonService,
  TravelBoardBasis,
  TravelItinerary,
  TravelItineraryDay,
} from '../types/omnigrow';

export interface FulfillmentMeta {
  kind: OfferingFulfillmentKind;
  label: string;
  shortLabel: string;
  outcomeLabel: string;
  description: string;
  badgeClass: string;
}

export const FULFILLMENT_ORDER: OfferingFulfillmentKind[] = [
  'service',
  'product',
  'membership',
  'event',
  'travel_package',
];

export const FULFILLMENT_META: Record<OfferingFulfillmentKind, FulfillmentMeta> = {
  service: {
    kind: 'service',
    label: 'Service / Appointment',
    shortLabel: 'Service',
    outcomeLabel: 'Invoice / Quote / Receipt',
    description: 'Standard booking, invoice, quote, and receipt workflow.',
    badgeClass: 'bg-[#F2F4F7] text-[#334155] border-[#E4E7EC]',
  },
  product: {
    kind: 'product',
    label: 'Product / Order',
    shortLabel: 'Product',
    outcomeLabel: 'Order Invoice & Receipt',
    description: 'Retail or physical item order with invoice, quote, and dispatch receipt.',
    badgeClass: 'bg-[#F2F4F7] text-[#334155] border-[#E4E7EC]',
  },
  membership: {
    kind: 'membership',
    label: 'Membership Plan',
    shortLabel: 'Membership',
    outcomeLabel: 'Certificate + Digital Member ID',
    description: 'Customer pays to join. Once verified, unlocks Certificate, Digital ID, points & discount.',
    badgeClass: 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]',
  },
  event: {
    kind: 'event',
    label: 'Event / Workshop',
    shortLabel: 'Event',
    outcomeLabel: 'Event Ticket & QR Pass',
    description: 'Issues scannable QR event pass(es) per attendee instead of a membership certificate.',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  travel_package: {
    kind: 'travel_package',
    label: 'Travel / Stay / Tour',
    shortLabel: 'Travel',
    outcomeLabel: 'Travel Voucher & Itinerary',
    description: 'RateHawk-style voucher, cancellation terms, board basis, day-by-day itinerary & traveler manifest.',
    badgeClass: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
};

export const BOARD_BASIS_LABELS: Record<TravelBoardBasis, string> = {
  room_only: 'Room only (RO)',
  breakfast: 'Bed & Breakfast (BB)',
  half_board: 'Half Board (HB)',
  full_board: 'Full Board (FB)',
  all_inclusive: 'All Inclusive (AI)',
};

function shortHash(input: string, length = 6): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(length, '0').slice(0, length);
}

/**
 * Infers the fulfillment workflow cleanly when an offering/booking doesn't have
 * an explicit `fulfillmentKind` saved yet.
 */
export function resolveFulfillmentKind(opts: {
  explicit?: OfferingFulfillmentKind;
  service?: SalonService;
  booking?: SalonBooking;
  name?: string;
}): OfferingFulfillmentKind {
  if (opts.explicit) return opts.explicit;
  if (opts.booking?.fulfillmentKind) return opts.booking.fulfillmentKind;
  if (opts.service?.fulfillmentKind) return opts.service.fulfillmentKind;
  const hay = (opts.name ?? opts.booking?.serviceName ?? opts.service?.name ?? '').toLowerCase();
  if (/\b(member|membership|annual club|association fee|subscription tier|vip club)\b/.test(hay)) {
    return 'membership';
  }
  if (/\b(event|ticket|pass|workshop|summit|conference|gala|concert|webinar|seminar|retreat pass)\b/.test(hay)) {
    return 'event';
  }
  if (
    /\b(tour|safari|trip|travel|itinerary|flight|hotel|stay|villa|lodge|package|excursion|transfer|resort|room|night)\b/.test(
      hay
    )
  ) {
    return 'travel_package';
  }
  if (/\b(product|pack|kit|bottle|shirt|uniform|book|merch|box|bundle)\b/.test(hay)) {
    return 'product';
  }
  return 'service';
}

export function isMembershipBooking(
  booking: SalonBooking | undefined,
  services: SalonService[] = []
): boolean {
  if (!booking) return false;
  const svc = services.find((s) => s.id === booking.serviceId);
  return resolveFulfillmentKind({ booking, service: svc }) === 'membership';
}

export function generateEventTicketCode(
  slug: string,
  bookingId: string,
  memberIndex = 0
): string {
  const prefix = (slug || 'EVT').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'EVT';
  const suffix = memberIndex > 0 ? `-G${memberIndex + 1}` : '';
  return `TKT-${prefix}-${shortHash(`${slug}:${bookingId}:${memberIndex}`, 6)}${suffix}`;
}

export function generateVoucherRef(slug: string, bookingId: string): string {
  const prefix = (slug || 'TRV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'TRV';
  return `VCH-${prefix}-${shortHash(`${slug}:${bookingId}:voucher`, 6)}`;
}

export function buildEventTicketInfo(
  booking: SalonBooking,
  slug: string,
  service?: SalonService
): EventTicketInfo {
  if (booking.eventTicket?.ticketCode) return booking.eventTicket;
  return {
    ticketCode: generateEventTicketCode(slug, booking.id, 0),
    tier: booking.serviceName,
    venue: service?.eventVenue || booking.staffName || 'Main Venue',
    eventDate: booking.date,
    eventTime: booking.time,
    seatOrZone: service?.eventZone || 'General Admission',
  };
}

export function buildEventTicketQrPayload(
  businessName: string,
  client: SalonClient,
  booking: SalonBooking,
  ticket: EventTicketInfo,
  attendeeName?: string,
  attendeeCode?: string
): string {
  return [
    `TYPE:EVENT_TICKET`,
    `ORG:${businessName}`,
    `TKT:${attendeeCode || ticket.ticketCode}`,
    `EVENT:${booking.serviceName}`,
    `HOLDER:${attendeeName || client.fullName}`,
    `DATE:${ticket.eventDate || booking.date}`,
    `TIME:${ticket.eventTime || booking.time}`,
    `ZONE:${ticket.seatOrZone || 'GA'}`,
  ].join('|');
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Builds a RateHawk-inspired Travel Itinerary & Voucher summary for a booking,
 * preserving any custom days/policy already saved on the booking or service.
 */
export function buildTravelItinerary(
  booking: SalonBooking,
  slug: string,
  service?: SalonService
): TravelItinerary {
  const existing = booking.itinerary ?? service?.defaultItinerary;
  const daysCount = Math.max(1, booking.durationDays ?? 1);
  const generatedDays: TravelItineraryDay[] =
    existing?.days && existing.days.length > 0
      ? existing.days
      : Array.from({ length: Math.min(daysCount, 7) }, (_, idx) => {
          const dayNum = idx + 1;
          const isFirst = idx === 0;
          const isLast = idx === daysCount - 1;
          return {
            id: `day_${dayNum}`,
            dayNumber: dayNum,
            date: booking.date ? addDays(booking.date, idx) : undefined,
            title: isFirst
              ? 'Arrival & Check-in'
              : isLast && daysCount > 1
              ? 'Checkout & Departure'
              : `Day ${dayNum} — ${booking.serviceName}`,
            location: existing?.propertyOrDestination || booking.staffName,
            activities: isFirst
              ? `Arrive at ${booking.staffName}. Present voucher reference for smooth check-in.`
              : isLast && daysCount > 1
              ? `Breakfast, check-out before ${existing?.checkOutTime || '11:00'}, and onward transfer.`
              : 'Scheduled activities, excursions, or leisure time as confirmed with your host.',
            meals:
              existing?.boardBasis === 'all_inclusive'
                ? 'Breakfast, Lunch & Dinner'
                : existing?.boardBasis === 'full_board'
                ? 'Breakfast, Lunch & Dinner'
                : existing?.boardBasis === 'half_board'
                ? 'Breakfast & Dinner'
                : existing?.boardBasis === 'breakfast'
                ? 'Breakfast included'
                : 'Self-catering / Room only',
            accommodation: isLast && daysCount > 1 ? undefined : booking.staffName,
          };
        });

  return {
    voucherRef: existing?.voucherRef || generateVoucherRef(slug, booking.id),
    supplierRef: existing?.supplierRef || `CNF-${shortHash(booking.id, 6)}`,
    propertyOrDestination: existing?.propertyOrDestination || booking.staffName,
    roomOrPackageType: existing?.roomOrPackageType || booking.serviceName,
    boardBasis: existing?.boardBasis || service?.defaultBoardBasis || 'breakfast',
    checkInTime: existing?.checkInTime || '14:00',
    checkOutTime: existing?.checkOutTime || '11:00',
    cancellationPolicy:
      existing?.cancellationPolicy ||
      service?.cancellationPolicy ||
      'Free cancellation up to 48 hours before arrival. Late changes subject to availability.',
    emergencyContact: existing?.emergencyContact,
    inclusions:
      existing?.inclusions && existing.inclusions.length > 0
        ? existing.inclusions
        : [
            booking.serviceName,
            `${booking.partySize ?? 1} traveler(s) covered`,
            'Confirmed voucher & instant support reference',
          ],
    days: generatedDays,
  };
}

export function normalizeGroupMembers(booking: SalonBooking): BookingGroupMember[] {
  if (booking.groupMembers && booking.groupMembers.length > 0) {
    return booking.groupMembers;
  }
  return (booking.guestNames ?? [])
    .map((name) => name.trim())
    .filter(Boolean)
    .map((fullName, idx) => ({
      id: `mem_${idx + 1}`,
      fullName,
      role: idx === 0 ? 'lead' : 'guest',
    }));
}

export function createEmptyGroupMember(
  role: BookingGroupMember['role'] = 'adult'
): BookingGroupMember {
  return {
    id: uid('gm'),
    fullName: '',
    role,
    email: '',
    phone: '',
    idOrPassport: '',
    dietaryOrNotes: '',
  };
}
