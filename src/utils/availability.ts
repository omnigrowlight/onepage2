import { dateRangesOverlap } from '../data/sectorCopy';
import type { CountryCode, IntakeCustomField, OmniGrowData, SalonBooking, WorkspaceSettings } from '../types/omnigrow';

export type CalendarHoldPolicy = 'approved_or_paid' | 'immediate';

export const ONLINE_HOLD_MINUTES = 15;

export const PUBLIC_HOLIDAYS_BY_COUNTRY: Record<CountryCode, Record<string, string>> = {
  ZA: {
    '2026-01-01': "New Year's Day",
    '2026-03-21': 'Human Rights Day',
    '2026-04-03': 'Good Friday',
    '2026-04-06': 'Family Day',
    '2026-04-27': 'Freedom Day',
    '2026-05-01': "Workers' Day",
    '2026-06-16': 'Youth Day',
    '2026-08-09': "National Women's Day",
    '2026-08-10': "National Women's Day (observed)",
    '2026-09-24': 'Heritage Day',
    '2026-12-16': 'Day of Reconciliation',
    '2026-12-25': 'Christmas Day',
    '2026-12-26': 'Day of Goodwill',
    '2027-01-01': "New Year's Day",
    '2027-03-21': 'Human Rights Day',
    '2027-03-22': 'Human Rights Day (observed)',
    '2027-03-26': 'Good Friday',
    '2027-03-29': 'Family Day',
    '2027-04-27': 'Freedom Day',
    '2027-05-01': "Workers' Day",
    '2027-06-16': 'Youth Day',
    '2027-08-09': "National Women's Day",
    '2027-09-24': 'Heritage Day',
    '2027-12-16': 'Day of Reconciliation',
    '2027-12-25': 'Christmas Day',
    '2027-12-26': 'Day of Goodwill',
    '2027-12-27': 'Day of Goodwill (observed)',
  },
  UG: {
    '2026-01-01': "New Year's Day",
    '2026-01-26': 'NRM Liberation Day',
    '2026-02-16': 'Archbishop Janani Luwum Day',
    '2026-03-08': "International Women's Day",
    '2026-04-03': 'Good Friday',
    '2026-04-06': 'Easter Monday',
    '2026-05-01': 'Labour Day',
    '2026-06-03': "Martyrs' Day",
    '2026-06-09': "National Heroes' Day",
    '2026-10-09': 'Independence Day',
    '2026-12-25': 'Christmas Day',
    '2026-12-26': 'Boxing Day',
    '2027-01-01': "New Year's Day",
    '2027-01-26': 'NRM Liberation Day',
    '2027-02-16': 'Archbishop Janani Luwum Day',
    '2027-03-08': "International Women's Day",
    '2027-03-26': 'Good Friday',
    '2027-03-29': 'Easter Monday',
    '2027-05-01': 'Labour Day',
    '2027-06-03': "Martyrs' Day",
    '2027-06-09': "National Heroes' Day",
    '2027-10-09': 'Independence Day',
    '2027-12-25': 'Christmas Day',
    '2027-12-26': 'Boxing Day',
  },
};

export function getPublicHoliday(country: CountryCode, dateIso: string): string | null {
  return PUBLIC_HOLIDAYS_BY_COUNTRY[country]?.[dateIso] ?? null;
}

export function isHolidayClosed(
  settings: Pick<WorkspaceSettings, 'country' | 'holidayOverrides'>,
  dateIso: string
): { closed: boolean; holidayName: string | null; overridden: boolean } {
  const holidayName = getPublicHoliday(settings.country, dateIso);
  if (!holidayName) return { closed: false, holidayName: null, overridden: false };
  const overridden = Boolean((settings.holidayOverrides ?? []).includes(dateIso));
  return { closed: !overridden, holidayName, overridden };
}

export interface DayAvailability {
  date: string; // YYYY-MM-DD
  dayShort: string; // Mon, Tue, etc.
  dayNum: string; // 29, 30
  monthShort: string; // Dec
  isBooked: boolean;
  isClosed?: boolean;
  closedReason?: string;
  bookingCount: number;
  summary?: string;
}

export function addDaysIso(startIso: string, days: number): string {
  const parts = startIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return startIso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

const FRIENDLY_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FRIENDLY_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatFriendlyDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return `${FRIENDLY_WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${FRIENDLY_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Returns true if a booking holds the room/slot on the calendar.
 * - Expired unpaid online-payment holds release automatically.
 * - Under the recommended 'approved_or_paid' policy, unapproved unpaid public
 *   requests stay visible in the pipeline without blocking live availability.
 */
export function bookingBlocksCalendar(
  booking: Pick<
    SalonBooking,
    'stage' | 'depositStatus' | 'payments' | 'source' | 'holdStatus' | 'holdExpiresAt'
  > & {
    hasPayment?: boolean;
  },
  policy: CalendarHoldPolicy = 'approved_or_paid'
): boolean {
  if (booking.stage === 'rebook') return false;
  const isPaid =
    booking.depositStatus === 'paid' ||
    booking.hasPayment === true ||
    (Array.isArray(booking.payments) && booking.payments.length > 0);
  const isApprovedStage = booking.stage === 'confirmed' || booking.stage === 'visited';
  if (!isPaid && !isApprovedStage && booking.holdExpiresAt) {
    const expiresMs = Date.parse(booking.holdExpiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
      return false;
    }
    if (Number.isFinite(expiresMs) && expiresMs > Date.now()) {
      return true;
    }
  }
  if (policy === 'immediate') return true;
  const isPendingPublicRequest =
    booking.holdStatus === 'pending_request' ||
    (booking.source === 'web_intake' && booking.holdStatus !== 'held');
  if (isPendingPublicRequest && !isApprovedStage && !isPaid) {
    return false;
  }
  return true;
}

/**
 * Checks whether an extra question (or attached form) applies to the selected
 * offering/service and resource/room. Empty/undefined scoping means "all".
 */
export function doesFieldApplyToSelection(
  scope: Pick<IntakeCustomField, 'serviceIds' | 'staffIds'>,
  serviceId?: string,
  staffId?: string
): boolean {
  const sIds = Array.isArray(scope.serviceIds) ? scope.serviceIds.filter(Boolean) : [];
  const rIds = Array.isArray(scope.staffIds) ? scope.staffIds.filter(Boolean) : [];
  if (sIds.length > 0 && (!serviceId || !sIds.includes(serviceId))) return false;
  if (rIds.length > 0 && (!staffId || !rIds.includes(staffId))) return false;
  return true;
}

/**
 * Checks whether a single date overlaps any active holding booking
 * for the given resource/staff ID or name.
 */
export function getBookingsOnDate(
  data: OmniGrowData,
  dateIso: string,
  staffId?: string,
  staffName?: string
): SalonBooking[] {
  const policy: CalendarHoldPolicy = data.settings.calendarHoldPolicy ?? 'approved_or_paid';
  return (data.bookings ?? []).filter((b) => {
    if (!bookingBlocksCalendar(b, policy)) return false;
    if (staffId && b.staffId !== staffId) return false;
    if (!staffId && staffName && (b.staffName ?? '').toLowerCase() !== staffName.toLowerCase()) {
      return false;
    }
    return dateRangesOverlap(dateIso, dateIso, b.date, b.endDate);
  });
}

/**
 * Returns live day-by-day availability starting from startIso for `numDays` days.
 * Combines core data.bookings and reservationEngine.reservations (when present).
 */
export function computeAvailabilityStrip(
  data: OmniGrowData,
  startIso: string,
  numDays: number,
  staffId?: string,
  staffName?: string
): DayAvailability[] {
  const out: DayAvailability[] = [];
  const allStaff = data.staff ?? [];
  const matchingStaff = staffId
    ? allStaff.filter((s) => s.id === staffId)
    : staffName
      ? allStaff.filter((s) => s.name.toLowerCase() === staffName.toLowerCase())
      : allStaff;

  for (let i = 0; i < numDays; i++) {
    const date = addDaysIso(startIso, i);
    const [y, m, day] = date.split('-').map(Number);
    const dObj = new Date(Date.UTC(y, m - 1, day));
    const dayShort = dObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const dayNum = String(day);
    const monthShort = dObj.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });

    const holiday = isHolidayClosed(data.settings, date);
    if (holiday.closed) {
      out.push({
        date,
        dayShort,
        dayNum,
        monthShort,
        isBooked: true,
        isClosed: true,
        closedReason: holiday.holidayName
          ? `Closed: ${holiday.holidayName}`
          : 'Closed: public holiday',
        bookingCount: 0,
      });
      continue;
    }

    const workingStaffOnDay = matchingStaff.filter((s) => {
      if (!s.workingDays || s.workingDays.length === 0) return true;
      return s.workingDays.some((wd) => wd.slice(0, 3).toLowerCase() === dayShort.toLowerCase());
    });

    if (matchingStaff.length > 0 && workingStaffOnDay.length === 0) {
      out.push({
        date,
        dayShort,
        dayNum,
        monthShort,
        isBooked: true,
        isClosed: true,
        closedReason: 'Closed',
        bookingCount: 0,
      });
      continue;
    }

    const totalResources = Math.max(1, workingStaffOnDay.length || matchingStaff.length);
    const matchedBookings = getBookingsOnDate(data, date, staffId, staffName);
    const matchedReservations = (data.reservationEngine?.reservations ?? []).filter((r) => {
      if (r.status === 'cancelled' || r.status === 'no_show') return false;
      if (staffId && r.resourceId && r.resourceId !== staffId) return false;
      if (!staffId && staffName && (r.resourceName ?? '').toLowerCase() !== staffName.toLowerCase()) {
        return false;
      }
      return dateRangesOverlap(date, date, r.date, r.endDate);
    });

    const totalCount = matchedBookings.length + matchedReservations.length;
    const isBooked = staffId || staffName ? totalCount > 0 : totalCount >= totalResources;

    out.push({
      date,
      dayShort,
      dayNum,
      monthShort,
      isBooked,
      isClosed: false,
      bookingCount: totalCount,
      summary: matchedBookings[0]?.serviceName || matchedReservations[0]?.offeringName,
    });
  }

  return out;
}
