import type {
  BillingCycle,
  BillingEngineState,
  BillingInvoiceLine,
  GlobalCurrencyCode,
  GlobalCurrencyDef,
  ReservationEngineState,
  ReservationOffering,
  ReservationRecord,
  ReservationResource,
  ReservationSectorId,
  TaxMode,
} from '../types/engines';
import type { CountryCode, Sector } from '../types/omnigrow';

export const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const GLOBAL_CURRENCIES: GlobalCurrencyDef[] = [
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2, region: 'Africa' },
  { code: 'UGX', symbol: 'UGX ', name: 'Ugandan Shilling', decimals: 0, region: 'Africa' },
  { code: 'KES', symbol: 'KES ', name: 'Kenyan Shilling', decimals: 0, region: 'Africa' },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', decimals: 2, region: 'Africa' },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', decimals: 2, region: 'Africa' },
  { code: 'TZS', symbol: 'TZS ', name: 'Tanzanian Shilling', decimals: 0, region: 'Africa' },
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2, region: 'Americas' },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2, region: 'Europe' },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2, region: 'Europe' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', decimals: 2, region: 'Middle East' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2, region: 'Asia' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2, region: 'APAC' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2, region: 'Americas' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2, region: 'Americas' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2, region: 'APAC' },
];

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  one_time: 'One-time',
  weekly: 'Weekly',
  monthly: 'Monthly',
  termly: 'Termly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

export function formatGlobalMoney(amount: number, currency: GlobalCurrencyCode = 'ZAR'): string {
  const def = GLOBAL_CURRENCIES.find((c) => c.code === currency) ?? GLOBAL_CURRENCIES[0];
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${def.symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: def.decimals,
    maximumFractionDigits: def.decimals,
  })}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map((x) => Number(x) || 0);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeDepositAmount(offering: ReservationOffering, partySize = 1): number {
  const total = Math.max(0, offering.price * Math.max(1, partySize));
  if (offering.depositType === 'none') return 0;
  if (offering.depositType === 'fixed') return Math.min(total, offering.depositValue);
  return Math.round(((total * offering.depositValue) / 100) * 100) / 100;
}

export function computeBillingTotals(params: {
  lines: BillingInvoiceLine[];
  taxRatePercent: number;
  taxMode: TaxMode;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
}): {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
} {
  const subtotal = params.lines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
    0
  );
  const discountVal = Math.max(0, Number(params.discountValue) || 0);
  const discountTotal =
    params.discountType === 'percent'
      ? Math.min(subtotal, (subtotal * discountVal) / 100)
      : params.discountType === 'fixed'
      ? Math.min(subtotal, discountVal)
      : 0;
  const taxableSubtotal = params.lines
    .filter((l) => !l.taxExempt)
    .reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  const ratio = subtotal > 0 ? (subtotal - discountTotal) / subtotal : 0;
  const discountedTaxable = Math.max(0, taxableSubtotal * ratio);
  const rate = Math.max(0, Number(params.taxRatePercent) || 0) / 100;
  const taxTotal =
    rate === 0
      ? 0
      : params.taxMode === 'inclusive'
      ? discountedTaxable - discountedTaxable / (1 + rate)
      : discountedTaxable * rate;
  const total =
    params.taxMode === 'inclusive'
      ? Math.max(0, subtotal - discountTotal)
      : Math.max(0, subtotal - discountTotal + taxTotal);
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    discountTotal: Math.round(discountTotal * 100) / 100,
    taxTotal: Math.round(taxTotal * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}

export function buildInstalments(
  total: number,
  count: number,
  startDateIso: string,
  intervalDays = 30
) {
  const safeCount = Math.max(1, Math.min(12, Math.round(count || 1)));
  const each = Math.floor((total / safeCount) * 100) / 100;
  const start = new Date(`${startDateIso || new Date().toISOString().slice(0, 10)}T00:00:00`);
  return Array.from({ length: safeCount }, (_, i) => {
    const due = new Date(start);
    due.setDate(due.getDate() + i * intervalDays);
    const amount = i === safeCount - 1 ? Math.round((total - each * (safeCount - 1)) * 100) / 100 : each;
    return {
      id: `inst_${i + 1}`,
      label: `Instalment ${i + 1} of ${safeCount}`,
      dueDate: due.toISOString().slice(0, 10),
      amount,
      paidAmount: 0,
      status: 'unpaid' as const,
    };
  });
}

export function hasSlotConflict(
  reservations: ReservationRecord[],
  resourceId: string,
  date: string,
  startTime: string,
  endTime: string,
  maxCapacity = 1,
  partySize = 1,
  excludeId?: string
): boolean {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const overlapping = reservations.filter((r) => {
    if (r.id === excludeId) return false;
    if (r.status === 'cancelled' || r.status === 'no_show') return false;
    if (r.resourceId !== resourceId || r.date !== date) return false;
    const rs = timeToMinutes(r.startTime);
    const re = timeToMinutes(r.endTime);
    return start < re && end > rs;
  });
  const usedSeats = overlapping.reduce((sum, r) => sum + Math.max(1, r.partySize || 1), 0);
  return usedSeats + Math.max(1, partySize) > Math.max(1, maxCapacity);
}

export function generateAvailableSlots(params: {
  resource: ReservationResource;
  offering: ReservationOffering;
  date: string;
  existing?: ReservationRecord[];
  reservations?: ReservationRecord[];
  slotStepMinutes?: number;
  partySize?: number;
  allowOverbooking?: boolean;
}): { startTime: string; endTime: string; available: boolean; reason?: string }[] {
  const list = params.existing ?? params.reservations ?? [];
  const step = Math.max(15, params.slotStepMinutes ?? 30);
  const partySize = Math.max(1, params.partySize ?? 1);
  const maxCap = Math.min(
    params.resource.capacity || 1,
    params.offering.capacityPerSlot || params.resource.capacity || 1
  );
  const dateObj = new Date(`${params.date}T00:00:00`);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayName = dayNames[dateObj.getDay()];
  if (!params.resource.workingDays.includes(dayName)) {
    return [];
  }
  const open = timeToMinutes(params.resource.startHour);
  const close = timeToMinutes(params.resource.endHour);
  const duration = Math.max(15, params.offering.durationMinutes + params.offering.bufferMinutes);
  const slots: { startTime: string; endTime: string; available: boolean; reason?: string }[] = [];
  for (let t = open; t + params.offering.durationMinutes <= close; t += step) {
    const startTime = minutesToTime(t);
    const endTime = minutesToTime(t + params.offering.durationMinutes);
    const conflict =
      !params.allowOverbooking &&
      hasSlotConflict(
        list,
        params.resource.id,
        params.date,
        startTime,
        minutesToTime(t + duration),
        maxCap,
        partySize
      );
    slots.push({
      startTime,
      endTime,
      available: !conflict,
      reason: conflict ? 'Booked' : undefined,
    });
  }
  return slots;
}

export interface ReservationSectorPreset {
  id: ReservationSectorId;
  label: string;
  tagline: string;
  description: string;
  resourceLabel: string;
  offeringLabel: string;
  guestLabel: string;
  resources: ReservationResource[];
  offerings: ReservationOffering[];
}

export const RESERVATION_SECTOR_PRESETS: ReservationSectorPreset[] = [
  {
    id: 'salon',
    label: 'Salon & Beauty',
    tagline: 'Chairs, treatment rooms & deposit booking rules',
    description: 'Stylist chairs, treatment rooms, deposits, and buffers.',
    resourceLabel: 'Chair / Room',
    offeringLabel: 'Service',
    guestLabel: 'Client',
    resources: [
      { id: 'rsv_salon_r1', name: 'Chair 1 — Thandi', kind: 'Chair', capacity: 1, location: 'Main floor', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: '08:30', endHour: '17:30', active: true },
      { id: 'rsv_salon_r2', name: 'Chair 2 — Lindiwe', kind: 'Chair', capacity: 1, location: 'Braiding bay', workingDays: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startHour: '09:00', endHour: '18:00', active: true },
    ],
    offerings: [
      { id: 'rsv_salon_o1', name: 'Silk Press & Trim', durationMinutes: 90, bufferMinutes: 15, capacityPerSlot: 1, price: 450, depositType: 'percent', depositValue: 25, resourceKind: 'Chair', description: 'Wash, blow-out, press and trim.', active: true },
      { id: 'rsv_salon_o2', name: 'Knotless Braids', durationMinutes: 180, bufferMinutes: 15, capacityPerSlot: 1, price: 950, depositType: 'percent', depositValue: 25, resourceKind: 'Chair', description: 'Medium waist-length braids.', active: true },
    ],
  },
  {
    id: 'school',
    label: 'School & Campus',
    tagline: 'Campus tours, parent consultations & hall hire',
    description: 'Campus tours, parent meetings, and hall bookings.',
    resourceLabel: 'Room / Venue',
    offeringLabel: 'Session',
    guestLabel: 'Family / Guest',
    resources: [
      { id: 'rsv_school_r1', name: 'Admissions Office', kind: 'Room', capacity: 6, location: 'Admin block', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: '08:00', endHour: '16:00', active: true },
      { id: 'rsv_school_r2', name: 'School Hall', kind: 'Hall', capacity: 120, location: 'Main campus', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startHour: '08:00', endHour: '18:00', active: true },
    ],
    offerings: [
      { id: 'rsv_school_o1', name: 'Admissions Campus Tour', durationMinutes: 45, bufferMinutes: 15, capacityPerSlot: 4, price: 0, depositType: 'none', depositValue: 0, resourceKind: 'Room', description: 'Guided tour with principal or clerk.', active: true },
      { id: 'rsv_school_o2', name: 'Community Hall Hire', durationMinutes: 180, bufferMinutes: 30, capacityPerSlot: 1, price: 1500, depositType: 'percent', depositValue: 50, resourceKind: 'Hall', description: 'Half-day event reservation.', active: true },
    ],
  },
  {
    id: 'clinic',
    label: 'Clinic & Wellness',
    tagline: 'Practitioner rooms & patient appointments',
    description: 'Consultation rooms and practitioner slots.',
    resourceLabel: 'Room / Practitioner',
    offeringLabel: 'Appointment',
    guestLabel: 'Patient',
    resources: [
      { id: 'rsv_clinic_r1', name: 'Room A', kind: 'Room', capacity: 1, location: 'Ground floor', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: '08:00', endHour: '17:00', active: true },
    ],
    offerings: [
      { id: 'rsv_clinic_o1', name: 'Initial Consultation', durationMinutes: 45, bufferMinutes: 15, capacityPerSlot: 1, price: 650, depositType: 'fixed', depositValue: 150, resourceKind: 'Room', description: 'Standard assessment session.', active: true },
    ],
  },
  {
    id: 'consulting',
    label: 'Consulting & Advisory',
    tagline: 'Strategy calls, workshops & boardrooms',
    description: 'Strategy calls and client workshops.',
    resourceLabel: 'Advisor / Room',
    offeringLabel: 'Session',
    guestLabel: 'Client',
    resources: [
      { id: 'rsv_cons_r1', name: 'Boardroom', kind: 'Room', capacity: 10, location: 'Suite 2', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: '09:00', endHour: '17:00', active: true },
    ],
    offerings: [
      { id: 'rsv_cons_o1', name: 'Discovery Session', durationMinutes: 60, bufferMinutes: 15, capacityPerSlot: 1, price: 850, depositType: 'percent', depositValue: 50, resourceKind: 'Room', description: 'One-on-one planning call.', active: true },
    ],
  },
  {
    id: 'hospitality',
    label: 'BnB & Hospitality',
    tagline: 'Rooms, suites, cottages & stay deposits',
    description: 'Guest suites, cottages, check-in/out times, and add-ons.',
    resourceLabel: 'Room / Suite',
    offeringLabel: 'Room Rate / Stay',
    guestLabel: 'Guest',
    resources: [
      { id: 'rsv_hosp_r1', name: 'Garden Suite 1', kind: 'Suite', capacity: 2, location: 'Ground floor', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startHour: '08:00', endHour: '20:00', active: true },
      { id: 'rsv_hosp_r2', name: 'Family Cottage 2', kind: 'Cottage', capacity: 4, location: 'Courtyard', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startHour: '08:00', endHour: '20:00', active: true },
    ],
    offerings: [
      { id: 'rsv_hosp_o1', name: 'Nightly Bed & Breakfast', durationMinutes: 1440, bufferMinutes: 60, capacityPerSlot: 1, price: 1350, depositType: 'percent', depositValue: 50, resourceKind: 'Suite', description: 'Overnight stay including breakfast.', active: true },
    ],
  },
  {
    id: 'venue',
    label: 'Events & Venues',
    tagline: 'Stages, halls, booths & ticketed sessions',
    description: 'Event spaces, exhibitor booths, and capacity-capped sessions.',
    resourceLabel: 'Venue / Stage',
    offeringLabel: 'Ticket / Session',
    guestLabel: 'Attendee',
    resources: [
      { id: 'rsv_venue_r1', name: 'Main Auditorium', kind: 'Venue', capacity: 500, location: 'Hall A', workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startHour: '08:00', endHour: '22:00', active: true },
    ],
    offerings: [
      { id: 'rsv_venue_o1', name: 'General Admission Pass', durationMinutes: 360, bufferMinutes: 30, capacityPerSlot: 100, price: 250, depositType: 'percent', depositValue: 100, resourceKind: 'Venue', description: 'Full-day session entry.', active: true },
    ],
  },
];

export function mapTemplateCategoryToReservationSector(
  category?: string,
  baseSector: Sector = 'salon'
): ReservationSectorId {
  switch (category) {
    case 'bnb':
    case 'hospitality':
      return 'hospitality';
    case 'events_ticketing':
      return 'venue';
    case 'education':
    case 'ngo':
      return 'school';
    case 'health':
      return 'clinic';
    case 'consulting':
    case 'travel':
      return 'consulting';
    case 'beauty':
      return 'salon';
    default:
      return baseSector === 'school' ? 'school' : 'salon';
  }
}

export function createDefaultBillingEngine(
  businessName: string,
  sector: Sector,
  country: CountryCode
): BillingEngineState {
  const isUg = country === 'UG';
  const currency: GlobalCurrencyCode = isUg ? 'UGX' : 'ZAR';
  return {
    config: {
      legalEntityName: businessName || 'OmniGrow Workspace',
      entityCountry: isUg ? 'Uganda' : 'South Africa',
      taxRegistrationLabel: isUg ? 'TIN' : 'VAT No.',
      taxRegistrationNumber: '',
      defaultCurrency: currency,
      activeTaxRegimeId: isUg ? 'ug_vat' : 'za_vat',
      invoicePrefix: 'INV',
      nextInvoiceSeq: 1001,
      paymentTermsDays: 14,
      lateFeeEnabled: false,
      lateFeePercent: 2,
      lateFeeGraceDays: 7,
      paymentInstructions: isUg
        ? 'Pay via MTN MoMo, Airtel Money, or bank transfer. Quote invoice number as reference.'
        : 'Pay via EFT or Yoco/iKhokho link. Quote invoice number as reference.',
      taxRegimes: [
        { id: 'za_vat', label: 'South Africa VAT (15%)', country: 'South Africa', ratePercent: 15, mode: 'inclusive', registrationLabel: 'VAT No.' },
        { id: 'ug_vat', label: 'Uganda VAT (18%)', country: 'Uganda', ratePercent: 18, mode: 'exclusive', registrationLabel: 'TIN' },
        { id: 'exempt', label: 'Tax-exempt / Zero-rated (0%)', country: 'Global', ratePercent: 0, mode: 'exclusive', registrationLabel: 'Tax ID' },
      ],
      discountRules: [
        { id: 'disc_sibling', name: sector === 'school' ? 'Sibling Discount' : 'Loyalty Client', code: 'LOYAL10', type: 'percent', value: 10, active: true },
        { id: 'disc_early', name: 'Early Settlement', code: 'EARLY5', type: 'percent', value: 5, active: true },
      ],
      catalog:
        sector === 'school'
          ? [
              { id: 'cat_1', name: 'Term Tuition (Day)', sku: 'TUIT-DAY', category: 'Tuition', unitPrice: isUg ? 550000 : 2800, billingCycle: 'termly', taxExempt: true, description: 'Standard termly fee' },
              { id: 'cat_2', name: 'School Uniform Pack', sku: 'UNI-01', category: 'Uniforms', unitPrice: isUg ? 95000 : 680, billingCycle: 'one_time', taxExempt: false, description: 'Complete uniform starter set' },
            ]
          : [
              { id: 'cat_s1', name: 'Knotless Braids', sku: 'SVC-BR01', category: 'Services', unitPrice: isUg ? 150000 : 950, billingCycle: 'one_time', taxExempt: false, description: 'Full braiding session' },
              { id: 'cat_s2', name: 'Chair Rental (Monthly)', sku: 'RENT-CH', category: 'Rentals', unitPrice: isUg ? 900000 : 4800, billingCycle: 'monthly', taxExempt: false, description: 'Dedicated chair & mirror' },
            ],
    },
    invoices: [],
  };
}

export function createDefaultReservationEngine(
  sector: Sector,
  country: CountryCode
): ReservationEngineState {
  const preset =
    RESERVATION_SECTOR_PRESETS.find((p) => p.id === (sector === 'school' ? 'school' : 'salon')) ??
    RESERVATION_SECTOR_PRESETS[0];
  return {
    config: {
      activeSector: preset.id,
      defaultCurrency: country === 'UG' ? 'UGX' : 'ZAR',
      timezoneLabel: country === 'UG' ? 'EAT (UTC+3)' : 'SAST (UTC+2)',
      slotStepMinutes: 30,
      cancellationHours: 24,
      allowOverbooking: false,
      autoCreateInvoiceDraft: true,
      resources: preset.resources.map((r) => ({ ...r })),
      offerings: preset.offerings.map((o) => ({ ...o })),
    },
    reservations: [],
  };
}
