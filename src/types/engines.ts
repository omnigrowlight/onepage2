export type GlobalCurrencyCode =
  | 'ZAR'
  | 'UGX'
  | 'KES'
  | 'NGN'
  | 'GHS'
  | 'TZS'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'INR'
  | 'AUD'
  | 'CAD'
  | 'BRL'
  | 'SGD';

export interface GlobalCurrencyDef {
  code: GlobalCurrencyCode;
  symbol: string;
  name: string;
  decimals: number;
  region: string;
}

export type TaxMode = 'exclusive' | 'inclusive';

export interface TaxRegime {
  id: string;
  label: string;
  country: string;
  ratePercent: number;
  mode: TaxMode;
  registrationLabel: string; // e.g. VAT No., GSTIN, EIN, TIN
}

export type BillingCycle =
  | 'one_time'
  | 'weekly'
  | 'monthly'
  | 'termly'
  | 'quarterly'
  | 'annual';

export interface BillingDiscountRule {
  id: string;
  name: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  active: boolean;
}

export interface BillingCatalogItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  unitPrice: number;
  billingCycle: BillingCycle;
  taxExempt: boolean;
  description: string;
}

export interface BillingInvoiceLine {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  taxExempt: boolean;
}

export interface BillingInstalment {
  id: string;
  label: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'unpaid' | 'partial' | 'paid';
}

export type GlobalPaymentMethod =
  | 'bank_transfer'
  | 'card'
  | 'mobile_money'
  | 'cash'
  | 'online_link'
  | 'wire_swift';

export interface BillingEnginePayment {
  id: string;
  amount: number;
  method: GlobalPaymentMethod;
  reference: string;
  paidAt: string;
  note?: string;
}

export type GlobalInvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partial'
  | 'paid'
  | 'overdue'
  | 'void';

export interface BillingEngineInvoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerTaxId?: string;
  customerCountry?: string;
  currency: GlobalCurrencyCode;
  billingCycle: BillingCycle;
  status: GlobalInvoiceStatus;
  issueDate: string;
  dueDate: string;
  taxRegimeLabel: string;
  taxRatePercent: number;
  taxMode: TaxMode;
  discountLabel?: string;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  lines: BillingInvoiceLine[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  instalments: BillingInstalment[];
  payments: BillingEnginePayment[];
  notes?: string;
  sourceReservationId?: string;
  createdAt: string;
}

export interface BillingEngineConfig {
  legalEntityName: string;
  entityCountry: string;
  taxRegistrationLabel: string;
  taxRegistrationNumber: string;
  defaultCurrency: GlobalCurrencyCode;
  activeTaxRegimeId: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  paymentTermsDays: number;
  lateFeeEnabled: boolean;
  lateFeePercent: number;
  lateFeeGraceDays: number;
  paymentInstructions: string;
  taxRegimes: TaxRegime[];
  discountRules: BillingDiscountRule[];
  catalog: BillingCatalogItem[];
}

export interface BillingEngineState {
  config: BillingEngineConfig;
  invoices: BillingEngineInvoice[];
}

export type ReservationSectorId =
  | 'salon'
  | 'school'
  | 'clinic'
  | 'hospitality'
  | 'fitness'
  | 'consulting'
  | 'restaurant'
  | 'venue';

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface ReservationResource {
  id: string;
  name: string;
  kind: string; // e.g. Chair, Room, Doctor, Table, Studio, Hall
  capacity: number;
  location: string;
  workingDays: string[]; // Mon..Sun
  startHour: string; // HH:MM
  endHour: string; // HH:MM
  active: boolean;
}

export interface ReservationOffering {
  id: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  capacityPerSlot: number;
  price: number;
  depositType: 'none' | 'percent' | 'fixed';
  depositValue: number;
  resourceKind: string;
  description: string;
  active: boolean;
}

export interface ReservationRecord {
  id: string;
  reference: string;
  sector: ReservationSectorId;
  resourceId: string;
  resourceName: string;
  offeringId: string;
  offeringName: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  partySize: number;
  bookingMode?: 'single' | 'multi_day' | 'group';
  date: string; // YYYY-MM-DD (start / check-in)
  endDate?: string; // YYYY-MM-DD (end / check-out)
  durationDays?: number;
  groupName?: string;
  guestNames?: string[];
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  currency: GlobalCurrencyCode;
  unitPrice: number;
  totalAmount: number;
  depositRequired: number;
  depositPaid: number;
  status: ReservationStatus;
  notes?: string;
  invoiceId?: string;
  createdAt: string;
}

export interface ReservationEngineConfig {
  activeSector: ReservationSectorId;
  defaultCurrency: GlobalCurrencyCode;
  timezoneLabel: string;
  slotStepMinutes: number;
  cancellationHours: number;
  allowOverbooking: boolean;
  autoCreateInvoiceDraft: boolean;
  resources: ReservationResource[];
  offerings: ReservationOffering[];
}

export type PackageCategory =
  | 'bridal'
  | 'bundle'
  | 'event'
  | 'travel'
  | 'wedding'
  | 'corporate'
  | 'concierge'
  | 'custom';

export interface PackageVendorPartner {
  id: string;
  role: string; // e.g. Travel Agent, Hotel Partner, Chauffeur, Makeup Artist, Caterer
  name: string;
  agencyName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  note?: string;
}

export interface PackageServiceItem {
  id: string;
  chapter: string; // e.g. Flights & Arrival, Accommodation, Glam & Styling, Vendors
  name: string;
  description: string;
  unitLabel: string; // e.g. Per day, Per guest, Quoted by travel agent
  priceUsd: number;
  quoteOnly?: boolean;
  perGuest?: boolean;
  defaultQty?: number;
  vendorId?: string;
}

export interface ConciergePackage {
  id: string;
  slug: string; // URL path for #/package/<slug>
  category: PackageCategory;
  title: string;
  subtitle: string;
  location: string;
  dateLabel: string;
  discountCode: string;
  discountPercent: number;
  defaultCurrency: 'GBP' | 'USD' | 'NGN' | 'ZAR' | 'EUR' | 'KES' | 'UGX';
  organizerWhatsapp?: string;
  heroImageUrl?: string; // optional override; falls back to editorial preset
  active: boolean;
  isDemo?: boolean;
  vendors: PackageVendorPartner[];
  services: PackageServiceItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PackageBookingSubmission {
  id: string;
  packageId: string;
  packageSlug: string;
  packageTitle: string;
  reference: string;
  createdAt: string;
  fullName: string;
  phone: string;
  email: string;
  guests: number;
  arrivalDate: string;
  departureDate: string;
  flightNumber: string;
  hotelPreference: string;
  promoCodeApplied: string | null;
  discountPercent: number;
  currency: 'GBP' | 'USD' | 'NGN' | 'ZAR' | 'EUR' | 'KES' | 'UGX';
  subtotal: number;
  discountAmount: number;
  total: number;
  selectedServices: {
    id: string;
    name: string;
    unitLabel: string;
    qty: number;
    priceUsd: number;
    vendorId?: string;
  }[];
  notes: string;
  status: 'new' | 'confirmed' | 'synced_to_desk';
}

export interface ReservationEngineState {
  config: ReservationEngineConfig;
  reservations: ReservationRecord[];
  packages?: ConciergePackage[];
  packageBookings?: PackageBookingSubmission[];
}
