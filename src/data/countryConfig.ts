import type {
  CountryCode,
  CountryProfile,
  PaymentMethod,
  SalonService,
  SalonStaff,
  SalonStage,
  SchoolStage,
} from '../types/omnigrow';

export const COUNTRY_PROFILES: Record<CountryCode, CountryProfile> = {
  ZA: {
    code: 'ZA',
    label: 'South Africa',
    currencyCode: 'ZAR',
    currencySymbol: 'R',
    phonePlaceholder: '+27 82 555 0100',
    phoneCountryCode: '27',
    schoolIdLabel: 'EMIS / School Code',
    learnerIdLabel: 'Learner No. / SA-SAMS ID',
    learnerIdHint: 'Optional — leave blank if not yet assigned',
    exportFormatLabel: 'SA-SAMS',
    privacyLaw: 'POPIA',
    privacyShort: 'POPIA',
    privacyNotice:
      'By submitting this form, you consent to this organisation storing and processing your contact and enrolment/booking details in line with the Protection of Personal Information Act (POPIA).',
    terms: ['Term 1', 'Term 2', 'Term 3', 'Term 4'],
    defaultGrades: [
      { grade: 'Grade R', className: 'Grade R' },
      { grade: 'Grade 1', className: 'Grade 1A' },
      { grade: 'Grade 2', className: 'Grade 2A' },
      { grade: 'Grade 3', className: 'Grade 3A' },
      { grade: 'Grade 4', className: 'Grade 4A' },
      { grade: 'Grade 5', className: 'Grade 5A' },
      { grade: 'Grade 6', className: 'Grade 6A' },
      { grade: 'Grade 7', className: 'Grade 7A' },
    ],
    defaultFeePlans: [
      { name: 'Day Scholar', amount: 2800, description: 'Standard term tuition' },
      { name: 'Aftercare + Day', amount: 3600, description: 'Tuition including daily aftercare' },
      { name: 'Full Boarding', amount: 6400, description: 'Tuition, hostel & meals' },
    ],
    paymentMethods: ['eft', 'cash', 'yoco', 'ikhokho', 'snapscan', 'card_pos', 'other_pos'],
    gatewayLabels: [
      { key: 'yoco', name: 'Yoco', note: 'Card machine & online payment link' },
      { key: 'payfast', name: 'PayFast', note: 'Instant EFT & card checkout' },
      { key: 'onegate', name: 'OneGate (v2)', note: 'Cards, Instant EFT, QR, Apple & Google Pay' },
      { key: 'pawapay', name: 'pawaPay', note: 'Cross-border Mobile Money' },
    ],
    guidanceNote:
      'Direct EFT, Cash, Yoco, iKhokho, and SnapScan payments settle straight into your own South African bank account with 0% OmniGrow fee.',
  },
  UG: {
    code: 'UG',
    label: 'Uganda',
    currencyCode: 'UGX',
    currencySymbol: 'UGX ',
    phonePlaceholder: '+256 772 555 010',
    phoneCountryCode: '256',
    schoolIdLabel: 'EMIS Number',
    learnerIdLabel: 'LIN (Learner ID Number)',
    learnerIdHint: 'Optional — leave blank if awaiting EMIS allocation',
    exportFormatLabel: 'EMIS',
    privacyLaw: 'Uganda DPPA',
    privacyShort: 'DPPA',
    privacyNotice:
      'By submitting this form, you consent to this organisation storing and processing your contact and enrolment/booking details in line with the Uganda Data Protection and Privacy Act (DPPA).',
    terms: ['Term 1', 'Term 2', 'Term 3'],
    defaultGrades: [
      { grade: 'Baby Class', className: 'Baby Class' },
      { grade: 'Middle Class', className: 'Middle Class' },
      { grade: 'Top Class', className: 'Top Class' },
      { grade: 'P1', className: 'P1 East' },
      { grade: 'P2', className: 'P2 East' },
      { grade: 'P3', className: 'P3 North' },
      { grade: 'P4', className: 'P4 West' },
      { grade: 'P5', className: 'P5 East' },
      { grade: 'P6', className: 'P6 East' },
      { grade: 'P7', className: 'P7 Candidate' },
      { grade: 'S1', className: 'S1 North' },
    ],
    defaultFeePlans: [
      { name: 'Day Scholar', amount: 550000, description: 'Tuition + lunch per term' },
      { name: 'Boarding', amount: 980000, description: 'Full boarding term fee' },
      { name: 'Nursery Full-day', amount: 420000, description: 'Early years full-day care' },
    ],
    paymentMethods: ['mobile_money', 'cash', 'eft', 'card_pos', 'other_pos'],
    gatewayLabels: [
      { key: 'pawapay', name: 'pawaPay', note: 'MTN MoMo & Airtel Money collections' },
      { key: 'yoco', name: 'Yoco', note: 'Card machine (ZA / regional)' },
      { key: 'payfast', name: 'PayFast', note: 'Online card & EFT' },
    ],
    guidanceNote:
      'MTN MoMo, Airtel Money, Cash, and bank deposits go directly to your Ugandan school or salon account with 0% platform cut.',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  eft: 'Bank / EFT',
  mobile_money: 'Mobile Money',
  yoco: 'Yoco',
  ikhokho: 'iKhokho',
  card_pos: 'Card POS',
  snapscan: 'SnapScan',
  verto_card: 'Verto virtual card',
  other_pos: 'Other POS',
};

export const POS_PROVIDER_OPTIONS: string[] = [
  'Yoco',
  'iKhokho',
  'OneGate',
  'SnapScan',
  'FNB Speedpoint',
  'Standard Bank POS',
  'MTN Mobile Money',
  'Airtel Money',
  'FlexiPay / Merchant Code',
  'Other',
];

export const SCHOOL_STAGES: { id: SchoolStage; label: string; color: string; description: string }[] = [
  { id: 'applied', label: 'Applied', color: 'bg-amber-50 text-amber-800 border-amber-200', description: 'New intake enquiry awaiting review' },
  { id: 'enrolled', label: 'Enrolled', color: 'bg-blue-50 text-blue-800 border-blue-200', description: 'Confirmed seat & class assigned' },
  { id: 'invoiced', label: 'Invoiced', color: 'bg-purple-50 text-purple-800 border-purple-200', description: 'Fee invoice sent or part-paid' },
  { id: 'paid', label: 'Paid', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', description: 'Fees settled in full for current term' },
];

export const SALON_STAGES: { id: SalonStage; label: string; color: string; description: string }[] = [
  { id: 'booked', label: 'Booked', color: 'bg-amber-50 text-amber-800 border-amber-200', description: 'Slot requested or deposit pending' },
  { id: 'confirmed', label: 'Confirmed', color: 'bg-blue-50 text-blue-800 border-blue-200', description: 'Deposit paid or slot confirmed' },
  { id: 'visited', label: 'Visited', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', description: 'Service completed & logged' },
  { id: 'rebook', label: 'Rebook', color: 'bg-purple-50 text-purple-800 border-purple-200', description: 'Due for follow-up booking' },
];

export const DEFAULT_SALON_SERVICES: Omit<SalonService, 'id'>[] = [
  { name: 'Silk Press & Trim', durationMinutes: 90, price: 450, depositAmount: 120, fulfillmentKind: 'service', serviceLocation: 'salon' },
  { name: 'Knotless Braids', durationMinutes: 240, price: 950, depositAmount: 250, fulfillmentKind: 'service', serviceLocation: 'salon' },
  { name: 'Gel Manicure', durationMinutes: 60, price: 280, depositAmount: 80, fulfillmentKind: 'service', serviceLocation: 'salon' },
  { name: 'Barber Fade & Lineup', durationMinutes: 45, price: 180, depositAmount: 50, fulfillmentKind: 'service', serviceLocation: 'salon' },
];

export const DEFAULT_SALON_STAFF: Omit<SalonStaff, 'id'>[] = [
  { name: 'Thandi Dlamini', role: 'Lead Stylist', commissionRate: 45 },
  { name: 'Lindiwe Khumalo', role: 'Braiding Specialist', commissionRate: 40 },
  { name: 'Kabelo Mokoena', role: 'Barber & Nails', commissionRate: 35 },
];

export function formatMoney(amount: number, country: CountryCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (country === 'UG') {
    return `UGX ${Math.round(safe).toLocaleString('en-US')}`;
  }
  const hasCents = Math.abs(safe % 1) > 0.004;
  return `R${safe.toLocaleString('en-ZA', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  })}`;
}

export function normalizePhone(raw: string, countryDialCode = '27'): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith(countryDialCode)) return digits;
  if (digits.startsWith('0')) return `${countryDialCode}${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(
  phone: string,
  message: string,
  countryOrDial: CountryCode | string = 'ZA'
): string {
  const dial =
    countryOrDial === 'ZA' || countryOrDial === 'UG'
      ? COUNTRY_PROFILES[countryOrDial].phoneCountryCode
      : (countryOrDial || '27').replace(/\D/g, '') || '27';
  const normalized = normalizePhone(phone, dial);
  const encoded = encodeURIComponent(message || '');
  if (!normalized) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function slugifyBusinessName(name: string): string {
  return (
    (name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'workspace'
  );
}

export const SAMPLE_CSV_TEMPLATES: Record<'ZA_SCHOOL' | 'UG_SCHOOL' | 'SALON', string> = {
  ZA_SCHOOL: [
    'Learner_No,Learner_Name,Class,Fee_Plan,Guardian_Name,Guardian_Phone,Fee_Payer_Name,Fee_Payer_Phone,Term_Fee_ZAR,Notes',
    'SA-2026-101,Amahle Ndlovu,Grade 2A,Day Scholar,Nomsa Ndlovu,+27 82 555 0114,Nomsa Ndlovu,+27 82 555 0114,2800,Sibling discount reviewed',
    'SA-2026-102,Sipho Ndlovu,Grade 4A,Aftercare + Day,Nomsa Ndlovu,+27 82 555 0114,David Ndlovu,+27 83 555 0198,3600,Aftercare Mon-Fri',
    'SA-2026-103,Liam van der Merwe,Grade 5A,Day Scholar,Annelize van der Merwe,+27 72 555 0161,Annelize van der Merwe,+27 72 555 0161,2800,Prefers EFT statements',
  ].join('\n'),
  UG_SCHOOL: [
    'LIN,Learner_Name,Class,Day_Or_Boarding,Guardian_Name,Guardian_Phone,Fee_Payer_Name,Fee_Payer_Phone,Term_Fee_UGX,Notes',
    'LIN-UG-901,Amina Nalubega,P4 West,Boarding,Sarah Namukasa,+256 772 555 021,Sarah Namukasa,+256 772 555 021,980000,Boarding trunk checked',
    'LIN-UG-902,Daniel Ssemwogerere,P2 East,Day Scholar,Sarah Namukasa,+256 772 555 021,Joseph Ssemwogerere,+256 772 555 099,550000,Uses school bus route B',
    'LIN-UG-903,Samuel Okello,P5 East,Day Scholar,Peter Okello,+256 701 555 044,Peter Okello,+256 701 555 044,550000,Paid via MTN MoMo',
  ].join('\n'),
  SALON: [
    'Client_Name,Phone,Preferred_Service,Stylist,Notes',
    'Naledi Maseko,+27 82 555 0175,Knotless Braids,Lindiwe Khumalo,Prefers Saturday morning',
    'Zanele Nkosi,+27 71 555 0133,Gel Manicure,Kabelo Mokoena,Neutral shades only',
    'Palesa Molefe,+27 76 555 0154,Silk Press & Trim,Thandi Dlamini,Sensitive scalp',
  ].join('\n'),
};
