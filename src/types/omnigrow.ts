import type { CardStudioState } from './cardStudio';
import type { BillingEngineState, ReservationEngineState } from './engines';

export type Sector = 'school' | 'salon';
export type CountryCode = 'ZA' | 'UG';
export type PlanTier = 'free' | 'pilot' | 'salon' | 'school';

export type SchoolStage = 'applied' | 'enrolled' | 'invoiced' | 'paid';
export type SalonStage = 'booked' | 'confirmed' | 'visited' | 'rebook';

export type PaymentMethod =
  | 'cash'
  | 'eft'
  | 'mobile_money'
  | 'yoco'
  | 'ikhokho'
  | 'card_pos'
  | 'snapscan'
  | 'verto_card'
  | 'other_pos';
export type InvoiceStatus = 'draft' | 'sent' | 'part_paid' | 'paid';
export type DepositStatus = 'none' | 'requested' | 'paid';

export interface GradeClass {
  id: string;
  grade: string;
  className: string;
  capacity?: number;
}

export type FeeCadence = 'term' | 'month';

export type LocalPaymentMode =
  | 'mobile_money'
  | 'instant_eft'
  | 'cash_on_delivery'
  | 'deposit_balance'
  | 'lay_by'
  | 'instalments'
  | 'group_savings'
  | 'card';

export type LocalDeliveryMode =
  | 'pickup_point'
  | 'map_pin'
  | 'landmark'
  | 'spaza_shop'
  | 'taxi_bus_parcel'
  | 'motorbike_rider'
  | 'onsite_visit'
  | 'house_call';

export interface PickupLocation {
  id: string;
  label: string;
  landmark?: string;
  fee: number;
}

export interface WorkspaceDeliverySettings {
  pickupLocations?: PickupLocation[];
  defaultPinDeliveryFee?: number;
  mobileMoneyInstructions?: string;
  districtBusEnabled?: boolean;
  defaultDistrictBusFee?: number;
  districtBusNotes?: string;
  spoiledGoodsPolicy?: string;
}

export type ProductCategory =
  | 'service'
  | 'hair_products'
  | 'fashion'
  | 'vitamins'
  | 'oranges'
  | 'honey'
  | 'mushrooms';

export interface HairProductDetails {
  hairType?: string;
  size?: string;
  shade?: string;
  batchNumber?: string;
  expiryDate?: string;
}

export interface FashionVariantStock {
  id: string;
  size: string;
  colour: string;
  stock: number;
}

export interface FashionProductDetails {
  sizeChart?: string;
  colour?: string;
  variants?: FashionVariantStock[];
  madeToOrderDepositPercent?: number;
  exchangePolicy?: string;
}

export interface VitaminProductDetails {
  ingredients?: string;
  dosageLabel?: string;
  warnings?: string;
  expiryDate?: string;
  supplierDetails?: string;
  disclaimerConfirmed?: boolean;
  disclaimerText?: string;
  reviewStatus?: 'pending_review' | 'approved' | 'rejected';
  reviewerNote?: string;
}

export interface OrangeProductDetails {
  sellingUnit?: 'kg' | 'bag' | 'crate';
  grade?: string;
  harvestSeason?: string;
  allowPreOrder?: boolean;
  expectedHarvestDate?: string;
  minWholesaleQty?: number;
}

export interface HoneyBottleVariant {
  id: string;
  size: string;
  stock: number;
  price?: number;
}

export interface HoneyProductDetails {
  bottleSize?: string;
  batchNumber?: string;
  bottlingDate?: string;
  certificationStatus?: 'unbs_check_needed' | 'unbs_certified' | 'pending_lab' | 'exempt_note';
  certificationNote?: string;
  unbsCheckedConfirmed?: boolean;
  variants?: HoneyBottleVariant[];
}

export interface MushroomProductDetails {
  form?: 'fresh' | 'dried';
  harvestDay?: string;
  orderCutoff?: string;
  sameDayDelivery?: boolean;
  sameDayPickup?: boolean;
  shelfLifeNote?: string;
}

export interface SalonItemExtras {
  hairLengthOrSize?: string;
  addOns?: string;
  bufferMinutes?: number;
}

/** Per-product or per-service local payment & fulfillment rules. */
export interface ItemCommerceConfig {
  priceMode?: 'fixed' | 'from' | 'quote';
  cancellationTerms?: string;
  whatsappMessageTemplate?: string;
  businessTypeProfile?: 'salons' | 'caterers' | 'tradespeople' | 'coaches' | 'events' | 'sellers' | 'farmers';
  salonExtras?: SalonItemExtras;
  category?: ProductCategory;
  hairDetails?: HairProductDetails;
  fashionDetails?: FashionProductDetails;
  vitaminDetails?: VitaminProductDetails;
  orangeDetails?: OrangeProductDetails;
  honeyDetails?: HoneyProductDetails;
  mushroomDetails?: MushroomProductDetails;
  enableDistrictBusDelivery?: boolean;
  districtBusFee?: number;
  districtBusRouteHint?: string;
  allowBulkQuote?: boolean;
  allowDeposit?: boolean;
  depositPercent?: number; // optional % override (5-95)
  allowLayBy?: boolean;
  layByDepositPercent?: number; // default 25% (10-90)
  layByTermDays?: number; // e.g. 30, 60, or 90 days
  allowMobileMoney?: boolean;
  allowCashOnDelivery?: boolean;
  enablePickup?: boolean;
  pickupFee?: number;
  pickupInstructions?: string;
  enablePinDelivery?: boolean;
  pinDeliveryFee?: number;
  deliveryNoteHint?: string;
  // Extensible metadata for future selling-unit & country-rule phases
  unitLabel?: 'item' | 'sachet' | 'scoop' | 'bundle' | 'crate' | 'bale' | 'kg' | 'bag';
  enabledPaymentModes?: LocalPaymentMode[];
  enabledDeliveryModes?: LocalDeliveryMode[];
  requireDeliveryProof?: boolean;
}

export interface FeePlan {
  id: string;
  name: string; // e.g., "Day", "Boarding", "Standard Tuition", "Full-day Crèche"
  amount: number; // per term or per month
  cadence?: FeeCadence; // defaults to 'term' for backward compatibility
  description?: string;
  commerce?: ItemCommerceConfig;
}

export interface Guardian {
  id: string;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  relationship: string; // Mother, Father, Guardian, Sponsor
  email?: string;
  portalAccessCode?: string;
  portalInviteSentAt?: string;
  portalInviteChannel?: 'whatsapp' | 'email' | 'link';
  createdAt: string;
}

export interface Learner {
  id: string;
  fullName: string;
  externalId?: string; // LIN or Learner No. (optional so day 1 isn't blocked)
  dateOfBirth?: string;
  stage: SchoolStage;
  guardianIds: string[];
  payerGuardianId?: string;
  payerName: string;
  payerPhone: string;
  consentCaptured: boolean;
  consentLaw: 'POPIA' | 'Uganda DPPA';
  consentTimestamp?: string;
  notes?: string;
  email?: string;
  address?: string;
  emergencyContact?: string;
  customFields?: Record<string, string>;
  attachedDocRefs?: string[];
  createdAt: string;
}

export interface Enrolment {
  id: string;
  learnerId: string;
  year: number;
  term: string;
  gradeClassId: string;
  gradeLabel: string;
  feePlanId: string;
  feePlanName: string;
  feeAmount: number;
  status: 'active' | 'pending' | 'archived';
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  date: string;
  recordedAt: string;
  note?: string;
  posProvider?: string;
  terminalRef?: string;
  vertoCardId?: string;
  vertoCardLast4?: string;
  vertoTxRef?: string;
}

export interface CreditNote {
  id: string;
  creditNumber: string;
  amount: number;
  reason: string;
  date: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  learnerId: string;
  enrolmentId: string;
  payerName: string;
  payerPhone: string;
  description: string;
  term: string; // e.g. "Term 1" or "January"
  cadence?: FeeCadence;
  year: number;
  amountDue: number;
  dueDate: string; // YYYY-MM-DD
  status: InvoiceStatus;
  payments: PaymentRecord[];
  creditNotes?: CreditNote[];
  createdAt: string;
  sentAt?: string;
}

export type ReminderTrigger =
  | 'upcoming_3d'
  | 'overdue_1d'
  | 'overdue_14d'
  | 'overdue_30d'
  | 'manual';

export type ReminderDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'replied'
  | 'failed';

export interface FeeReminderTemplate {
  id: string;
  name: string;
  trigger: ReminderTrigger;
  daysOffset: number; // e.g. -3 for 3 days before due, +1 for 1 day overdue, +14, +30
  active: boolean;
  body: string;
}

export interface FeeReminderLog {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  learnerName: string;
  payerName: string;
  payerPhone: string;
  templateId: string;
  templateName: string;
  trigger: ReminderTrigger;
  messagePreview: string;
  status: ReminderDeliveryStatus;
  channel: 'whatsapp_link' | 'whatsapp_api_queue';
  createdAt: string;
  updatedAt: string;
  errorNote?: string;
}

export type OfferingFulfillmentKind =
  | 'service'
  | 'product'
  | 'membership'
  | 'event'
  | 'travel_package';

export type TravelBoardBasis =
  | 'room_only'
  | 'breakfast'
  | 'half_board'
  | 'full_board'
  | 'all_inclusive';

export interface TravelItineraryDay {
  id: string;
  dayNumber: number;
  date?: string;
  title: string;
  location?: string;
  activities: string;
  meals?: string;
  accommodation?: string;
}

export interface TravelItinerary {
  voucherRef?: string;
  supplierRef?: string;
  propertyOrDestination?: string;
  roomOrPackageType?: string;
  boardBasis?: TravelBoardBasis;
  checkInTime?: string;
  checkOutTime?: string;
  cancellationPolicy?: string;
  emergencyContact?: string;
  inclusions?: string[];
  days?: TravelItineraryDay[];
}

export interface BookingGroupMember {
  id: string;
  fullName: string;
  role?: 'lead' | 'adult' | 'child' | 'infant' | 'delegate' | 'guest';
  email?: string;
  phone?: string;
  idOrPassport?: string;
  dietaryOrNotes?: string;
  ticketCode?: string;
}

export interface EventTicketInfo {
  ticketCode: string;
  tier?: string;
  venue?: string;
  eventDate?: string;
  eventTime?: string;
  seatOrZone?: string;
  checkedInAt?: string;
}

export interface ServicePriceOption {
  id: string;
  label: string;
  priceDelta: number;
  kind?: 'option' | 'add_on';
}

export interface SalonService {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  depositAmount: number;
  fulfillmentKind?: OfferingFulfillmentKind;
  membershipDurationMonths?: number;
  eventVenue?: string;
  eventZone?: string;
  defaultBoardBasis?: TravelBoardBasis;
  cancellationPolicy?: string;
  defaultItinerary?: TravelItinerary;
  commerce?: ItemCommerceConfig;
  description?: string;
  photoUrl?: string;
  category?: string;
  archived?: boolean;
  isDraft?: boolean;
  bufferMinutes?: number;
  staffIds?: string[];
  serviceLocation?: 'salon' | 'house_call' | 'both';
  fulfillmentMode?: 'appointment' | 'pickup' | 'delivery' | 'qr_ticket';
  paymentTiming?: 'full' | 'deposit' | 'pay_later';
  paymentRouting?: 'direct' | 'split';
  priceOptions?: ServicePriceOption[];
  productUnit?: string;
  productStock?: number;
  productBatch?: string;
  productExpiry?: string;
  productVariants?: string;
  eventDate?: string;
  eventCapacity?: number;
  eventSalesStart?: string;
  eventSalesEnd?: string;
  packageSessions?: number;
  packageBillingCycle?: 'once' | 'monthly' | 'quarterly' | 'annual';
  packageExpiryDays?: number;
  refundPolicy?: string;
  exchangePolicy?: string;
}

export interface StylistTransferEvent {
  date: string;
  fromSalon: string;
  toSalon: string;
  clientsMoved: number;
  note?: string;
}

export interface SalonStaff {
  id: string;
  name: string;
  role: string;
  commissionRate?: number; // per-staff override (0-100) for commission stylists
  arrangement?: 'commission' | 'chair_renter';
  chairLabel?: string; // e.g. "Chair 1"
  workingDays?: string[]; // e.g. ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  startHour?: string; // e.g. '08:30'
  endHour?: string; // e.g. '17:30'
  rentAmount?: number; // rent charged per week or month for chair renters
  rentCadence?: 'week' | 'month';
  paymentHandle?: string; // stylist's direct deposit / EFT / WhatsApp reference
  clientOwner?: 'salon' | 'stylist';
  subdomainSlug?: string; // e.g. 'thandi' -> thandi.salon.omnigrow365.com
  customDomain?: string;
  brandDisplayName?: string;
  bio?: string;
  phone?: string;
  independentAccess?: boolean;
  // Direct-to-platform chair renter onboarding, email, POS & data portability
  billingPayer?: 'platform_direct' | 'salon_owner';
  platformPlanId?: 'chair_solo' | 'chair_pro';
  loginEmail?: string;
  businessEmail?: string;
  emailStatus?: 'not_set' | 'dns_pending' | 'active';
  preferredPos?: string;
  posMerchantRef?: string;
  hostSalonName?: string;
  hostStatus?: 'active_at_salon' | 'solo_independent' | 'leaving_notice' | 'transferred';
  transferHistory?: StylistTransferEvent[];
}

export interface ChairRentPayment {
  id: string;
  staffId: string;
  staffName: string;
  chairLabel: string;
  amount: number;
  periodLabel: string;
  method: PaymentMethod;
  reference: string;
  date: string;
}

export interface StaffPayout {
  id: string;
  staffId: string;
  staffName: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  date: string;
  note?: string;
}

export type ApproverRole = 'Front desk / Clerk' | 'Bursar / Manager' | 'Owner';
export type BillStatus = 'pending_approval' | 'approved' | 'part_paid' | 'paid' | 'rejected';

export interface PayableBill {
  id: string;
  billNumber: string;
  supplierName: string;
  supplierInvoiceRef?: string;
  category: string; // e.g. Stationery, Utilities, Venue & staging, Maintenance, Software
  description: string;
  amount: number;
  taxAmount?: number;
  dueDate: string;
  status: BillStatus;
  capturedBy: ApproverRole;
  approvedBy?: ApproverRole;
  approvedAt?: string;
  rejectedBy?: ApproverRole;
  rejectedAt?: string;
  rejectionNote?: string;
  sourceDocRef?: string; // e.g. DOC-104 from OCR scanner
  isDirectExpense?: boolean;
  payments: PaymentRecord[];
  createdAt: string;
}

export interface IntegrationEvent {
  id: string; // unique idempotency ID
  eventType:
    | 'learner.enrolled'
    | 'learner.class_assigned'
    | 'learner.left'
    | 'invoice.overdue_draft'
    | 'payment.confirmed'
    | 'woo.order_paid'
    | 'wp.enquiry_received'
    | 'shopify.order_synced'
    | 'shopify.customer_synced';
  summary: string;
  targetAction: string;
  payload: Record<string, string | number | boolean | undefined>;
  status: 'queued' | 'exported';
  createdAt: string;
}

export type ProvisionStepStatus = 'pending' | 'ready' | 'done';

export interface DnsRecordItem {
  id: string;
  type: 'A' | 'CNAME' | 'TXT' | 'MX';
  host: string;
  value: string;
  note: string;
}

export interface SiteLaunchConfig {
  searchQuery: string;
  selectedDomain: string;
  domainReserved: boolean;
  tldPriceYearly: number;
  enhanceOrgId: string;
  enhanceWebsiteId: string;
  enhanceAppId: string;
  serverIp: string;
  phpVersion: '8.2' | '8.3';
  sslEnabled: boolean;
  includePortalSubdomain: boolean;
  includeMoodleSubdomain: boolean;
  hostingCreated: boolean;
  dnsRecords: DnsRecordItem[];
  themeId: string;
  wpAdminUser: string;
  wpAdminEmail: string;
  plugins: {
    omnigrowConnector: boolean;
    woocommerce: boolean;
    seo: boolean;
    cache: boolean;
  };
  wordpressInstalled: boolean;
  lastRunAt?: string;
  // Default free subdomain, existing external website, or paid upfront vanity domain + hosting
  domainMode?: 'subdomain' | 'vanity_domain' | 'existing_site';
  freeSubdomain?: string;
  hostingCycle?: 'annual' | 'monthly';
  hostingFeeYearly?: number;
  hostingFeeMonthly?: number;
  upfrontPaymentRequired?: boolean;
  upfrontPaymentStatus?: 'not_required' | 'pending_upfront' | 'paid';
  upfrontAmountPaid?: number;
  upfrontPaymentMethod?: PaymentMethod;
  upfrontPaymentRef?: string;
  upfrontPaidAt?: string;
  upfrontExpenseBillId?: string;
  // Connected custom domains & subdomains (Shopify-style CNAME / A records)
  customDomains?: CustomDomainEntry[];
  transferRequested?: boolean;
  transferDomain?: string;
}

export type CustomDomainTarget = 'site' | 'intake' | 'portal' | 'wordpress';
export type CustomDomainStatus = 'pending' | 'verified' | 'mismatch' | 'error';

export interface CustomDomainCheckDetail {
  type: 'CNAME' | 'A' | 'TXT';
  host: string;
  expected: string;
  observed: string;
  status: 'verified' | 'mismatch' | 'pending';
  required: boolean;
}

export interface CustomDomainEntry {
  id: string;
  hostname: string;
  isSubdomain: boolean;
  target: CustomDomainTarget;
  verifyToken: string;
  status: CustomDomainStatus;
  lastCheckedAt?: string;
  lastMessage?: string;
  resolvedCnames?: string[];
  resolvedIps?: string[];
  resolvedWwwCnames?: string[];
  cnameChain?: string[];
  cnameMatched?: boolean;
  ipMatched?: boolean;
  txtMatched?: boolean;
  wwwCnameMatched?: boolean;
  checks?: CustomDomainCheckDetail[];
  createdAt: string;
}

export type DocTool = 'Papermerge' | 'DocuSeal' | 'BookStack' | 'Pydio Cells';
export type DocStatus = 'to_scan' | 'ocr_indexed' | 'awaiting_signature' | 'signed_archived';

export interface DigitisedDocRecord {
  id: string;
  referenceCode: string;
  title: string;
  category: string;
  linkedName: string;
  linkedPhone?: string;
  linkedBillNumber?: string;
  sourceFormat: 'Paper scan (OCR)' | 'PDF upload' | 'Phone photo' | 'E-sign form';
  recommendedTool: DocTool;
  status: DocStatus;
  retentionNote: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  previewDataUrl?: string;
  extractedSummary?: string;
  version?: number;
  expiryDate?: string;
  folder?: string;
  linkedContractRef?: string;
  accessScope?: 'staff_restricted' | 'public';
  notes?: string;
  updatedAt?: string;
  createdAt: string;
}

export type ContractStatus =
  | 'draft'
  | 'under_review'
  | 'awaiting_signature'
  | 'active'
  | 'expired'
  | 'terminated';

export type ContractBillingCycle = 'once_off' | 'monthly' | 'termly' | 'annual';

export type ContractCategory =
  | 'enrolment_agreement'
  | 'consent_agreement'
  | 'staff_employment'
  | 'chair_lease'
  | 'stylist_commission'
  | 'supplier_sla'
  | 'facility_hire'
  | 'event_booking'
  | 'payment_plan'
  | 'custom';

export interface ContractAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  note?: string;
}

export interface ContractRecord {
  id: string;
  referenceCode: string;
  title: string;
  category: ContractCategory;
  status: ContractStatus;
  counterpartyName: string;
  counterpartyRole: string;
  counterpartyPhone?: string;
  counterpartyEmail?: string;
  value: number;
  billingCycle: ContractBillingCycle;
  depositAmount?: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  noticePeriodDays: number;
  ownerName: string;
  bodyText: string;
  signedAt?: string;
  signedByName?: string;
  signedFileName?: string;
  signedFileMime?: string;
  signedFileDataUrl?: string;
  linkedDocRef?: string;
  tags: string[];
  auditTrail: ContractAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DamAccessLevel =
  | 'public_link'
  | 'portal_users'
  | 'staff_only'
  | 'owner_bursar';

export type DamCollection =
  | 'ug_emis'
  | 'sa_sams'
  | 'brand_media'
  | 'lesson_lookbook'
  | 'compliance_forms'
  | 'invoices_receipts';

export type DamStoragePlan =
  | 'starter_500mb'
  | 'growth_5gb'
  | 'pro_25gb'
  | 'enterprise_100gb';

export interface DamAsset {
  id: string;
  code: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  collection: DamCollection;
  accessLevel: DamAccessLevel;
  consentVerified: boolean;
  version: number;
  tags: string[];
  uploadedBy: string;
  uploadedAt: string;
  previewDataUrl?: string;
  shareExpiresAt?: string;
  columnsPreview?: string[];
  csvSampleText?: string;
  sourceTemplateKey?: string;
  showOnIntakeForm?: boolean;
  useAsContractTemplate?: boolean;
}



export type CivicrmMembershipStatus =
  | 'pending'
  | 'new'
  | 'current'
  | 'grace'
  | 'expired'
  | 'cancelled';

export type MembershipBillingInterval = 'monthly' | 'annual' | 'lifetime';

export interface MembershipTier {
  id: string;
  name: string;
  description?: string;
  billingInterval: MembershipBillingInterval;
  monthlyFee: number;
  annualFee: number;
  durationMonths: number; // 1 = monthly, 12 = annual, 0 = lifetime
  autoIssueCertificate: boolean;
  certificatePrefix?: string;
  graceDays: number;
  discountPercent: number;
  welcomePoints: number;
  checkoutUrl?: string;
  promoCode?: string;
  syncToBookings: boolean;
  linkedServiceId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MemberProfile {
  status: 'pending_payment' | 'active';
  civicrmStatus?: CivicrmMembershipStatus;
  memberNumber: string;
  certificateNumber: string;
  category: string;
  tierId?: string;
  planId?: string;
  durationMonths?: number; // 0 = lifetime
  graceDays?: number; // default 30 days after end date
  joinDate?: string; // first date member ever joined
  startDate?: string; // current term start date
  renewals?: number;
  sourceFormId?: string;
  sourceSubmissionId?: string;
  sourceBookingId?: string;
  linkedInvoiceId?: string;
  linkedInvoiceNumber?: string;
  paidAmount: number;
  activatedAt?: string;
  expiresAt?: string;
  pointsAwarded: number;
  discountPercent: number;
  discountCode: string;
  welcomeEmailTo?: string;
  welcomeEmailQueuedAt?: string;
  welcomeEmailSubject?: string;
  welcomeEmailBody?: string;
}

export interface SalonClient {
  id: string;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  notes?: string;
  email?: string;
  address?: string;
  emergencyContact?: string;
  customFields?: Record<string, string>;
  attachedDocRefs?: string[];
  ownerStaffId?: string; // private owner stylist when clientOwner === 'stylist'
  membership?: MemberProfile;
  portalAccessCode?: string;
  portalInviteSentAt?: string;
  portalInviteChannel?: 'whatsapp' | 'email' | 'link';
  createdAt: string;
}

export interface BookingCustomAnswer {
  fieldId: string;
  label: string;
  value: string;
  sensitive?: boolean;
  docRef?: string;
  sourceFormId?: string;
}

export interface SalonBooking {
  id: string;
  clientId: string;
  serviceId: string;
  serviceName: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD (start / check-in date)
  endDate?: string; // YYYY-MM-DD (check-out / end date for multi-day bookings)
  durationDays?: number; // nights or days count
  bookingMode?: 'single' | 'multi_day' | 'group';
  partySize?: number; // guest / attendee count for group bookings
  groupName?: string; // optional group or family label
  guestNames?: string[]; // optional list of companion names (legacy & quick summary)
  groupMembers?: BookingGroupMember[]; // structured per-member capture for groups, travel & events
  fulfillmentKind?: OfferingFulfillmentKind; // controls post-payment artifact (certificate vs ticket vs itinerary vs invoice)
  itinerary?: TravelItinerary; // RateHawk-style travel voucher & day-by-day itinerary
  eventTicket?: EventTicketInfo; // event ticket metadata when fulfillmentKind === 'event'
  unitPrice?: number; // base rate before days/party multiplier
  pricingBasis?: 'per_booking' | 'per_day' | 'per_person' | 'per_person_per_day';
  time: string; // HH:MM
  price: number;
  depositRequired: number;
  depositStatus: DepositStatus;
  stage: SalonStage;
  payments: PaymentRecord[];
  confirmationSentAt?: string;
  notes?: string;
  customAnswers?: BookingCustomAnswer[];
  attachedDocRefs?: string[];
  source?: 'staff' | 'web_intake' | 'form' | 'onepage_checkout';
  holdStatus?: 'pending_request' | 'held';
  holdExpiresAt?: string; // ISO timestamp for temporary online-payment slot holds (e.g. 15 min)
  approvedAt?: string;
  localFulfillment?: {
    paymentPlan?: 'full' | 'deposit' | 'lay_by';
    layByDueDate?: string;
    momoPhone?: string;
    deliveryMode?: 'none' | 'pickup' | 'pin';
    deliveryFee?: number;
    pickupPointLabel?: string;
    mapPinUrl?: string;
    landmark?: string;
    recipientName?: string;
    recipientPhone?: string;
  };
  createdAt: string;
}

export interface PaystackSplitSettings {
  businessName: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  subaccountCode?: string;
  verificationStatus?: 'not_started' | 'pending_verification' | 'verified';
  verifiedAccountName?: string;
  commissionPercent: number;
  categoryCommissionRates?: Partial<Record<'hair_products' | 'fashion' | 'vitamins', number>>;
  commissionRefundPolicy?: 'refund_with_order' | 'keep_commission' | 'case_by_case';
  returnsPolicy?: string;
  gatewayFeePercent: number;
  gatewayFeeFixed: number;
  feeBearer: 'salon' | 'customer' | 'omnigrow';
  depositsOnly: boolean;
  identityCheckConfirmed?: boolean;
  sellerTermsAccepted?: boolean;
  writtenPaystackApprovalConfirmed?: boolean;
  updatedAt?: string;
}

export interface FlutterwaveSplitSettings {
  businessName: string;
  payoutChannel: 'bank_account' | 'mobile_money';
  bankCode: string;
  bankName: string;
  accountNumber: string;
  mobileMoneyNumber?: string;
  subaccountId?: string;
  verificationStatus?: 'not_started' | 'pending_verification' | 'verified';
  commissionPercent: number;
  gatewayFeePercent: number;
  feeBearer: 'seller' | 'customer' | 'omnigrow';
  eventPayoutSchedule?: 'after_event' | 'staged';
  spoiledGoodsPolicy?: string;
  returnsPolicy?: string;
  splitsConfirmedWithFlutterwave?: boolean;
  mobileMoneySplitConfirmed?: boolean;
  eventHoldApprovalConfirmed?: boolean;
  sellerTermsAccepted?: boolean;
  updatedAt?: string;
}

export interface DirectPaymentSettings {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branchOrSwift: string;
  mobileMoneyNumber: string;
  mobileMoneyProvider: string;
  /** 'direct' = customer pays seller directly (0% fee); 'omnigrow_split' = Paystack split (ZA); 'flutterwave_split' = Flutterwave split (UG). */
  collectionMode?: 'direct' | 'omnigrow_split' | 'flutterwave_split';
  paystackSplit?: PaystackSplitSettings;
  flutterwaveSplit?: FlutterwaveSplitSettings;
  gatewayStatus: {
    yoco: boolean;
    payfast: boolean;
    pawapay: boolean;
    onegate?: boolean;
  };
}

export type ModuleKey =
  | 'stats'
  | 'addbox'
  | 'board'
  | 'forms'
  | 'comm'
  | 'tasks';

export type FeatureKey = 'pay' | 'remind';
export type RolePresetName = 'Owner' | 'Front desk' | 'Bursar / cashier';

export interface WorkspaceTask {
  id: string;
  text: string;
  done: boolean;
}

export interface ModuleLayoutConfig {
  activePreset: RolePresetName | 'Custom';
  enabled: Record<ModuleKey | FeatureKey, boolean>;
  order: ModuleKey[];
  collapsed: Partial<Record<ModuleKey, boolean>>;
}

export interface IntakeOptionalFields {
  dob: boolean;
  externalId: boolean;
  notes: boolean;
  preferredTime: boolean;
  email?: boolean;
  address?: boolean;
  emergencyContact?: boolean;
  documentUpload?: boolean;
}

export type IntakeCustomFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'file';

export interface IntakeCustomField {
  id: string;
  label: string;
  type: IntakeCustomFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  docCategory?: string;
  aiScanEnabled?: boolean;
  sensitive?: boolean;
  /** Limit this question to specific services/packages. Empty/omitted = all. */
  serviceIds?: string[];
  /** Limit this question to specific rooms/resources/staff. Empty/omitted = all. */
  staffIds?: string[];
}

export interface IntakeFormConfig {
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  enableAiUpload?: boolean;
}

export interface WorkspaceSettings {
  slug: string;
  sector: Sector;
  businessName: string;
  whatsappNumber: string;
  country: CountryCode;
  // School-specific
  schoolExternalId?: string; // EMIS number / School code (optional)
  schoolCategory?: 'independent' | 'creche' | 'fee_public';
  currentYear: number;
  currentTerm: string;
  // Salon-specific
  requireDeposit: boolean;
  defaultDepositPercent: number;
  commissionRate: number; // 0-100 for salon staff commission calculation
  // Payments & local delivery / pickup points
  payments: DirectPaymentSettings;
  delivery?: WorkspaceDeliverySettings;
  // Billing / Pilot
  plan: PlanTier;
  pilotEndsAt?: string;
  freeCap: number;
  whatsappBundleRemaining: number;
  // Modular CRM layout & optional intake questions
  modules: ModuleLayoutConfig;
  intakeOptionalFields: IntakeOptionalFields;
  intakeCustomFields?: IntakeCustomField[];
  intakeFormConfig?: IntakeFormConfig;
  // Booking workflow ownership
  /** 'engine' opens the booking engine (default); any other string is a TenantForm ID. */
  newBookingTarget?: 'engine' | string;
  /** Default 'approved_or_paid' so unpaid public requests do not block the calendar. */
  calendarHoldPolicy?: 'approved_or_paid' | 'immediate';
  /** Workspace-level toggle controlling public Member Directory (#/members/:slug) for both Membership Tiers and Membership Forms. */
  memberDirectoryEnabled?: boolean;
  /** Default business operating hours (HH:MM). Slots finishing after closeHour are hidden. */
  openHour?: string;
  closeHour?: string;
  /** ISO dates (YYYY-MM-DD) where the business explicitly overrides a public holiday closure to stay open. */
  holidayOverrides?: string[];
  // Checklist & backup tracking
  sharedLinkAt?: string;
  setupReviewedAt?: string;
  lastBackupAt?: string;
  // Optional paid add-ons & prepaid usage wallet
  addons?: {
    papermerge: boolean;
    docuseal: boolean;
    bookstack: boolean;
  };
  walletBalance?: number;
  docusealCredits?: number;
  activeRole?: StaffRoleKey;
  enabledAppModules?: Partial<Record<WorkspaceTab, boolean>>;
  // Sector template overrides (from Super Admin Sector Templates)
  sectorTemplateId?: string;
  sectorTemplateName?: string;
  sectorTemplateCategory?: string;
  sectorTemplateTerminology?: {
    entityLabel: string;
    customerLabel: string;
    offeringLabel: string;
    resourceLabel: string;
    invoiceLabel: string;
    bookingLabel: string;
  };
  enabledRoles?: Partial<Record<StaffRoleKey, boolean>>;
  roleOverrides?: Partial<
    Record<
      StaffRoleKey,
      {
        label?: string;
        shortLabel?: string;
        summary?: string;
        allowedTabs?: WorkspaceTab[];
        homeTab?: WorkspaceTab;
      }
    >
  >;
  templateWizardSteps?: Array<{
    id: string;
    title: string;
    description: string;
    targetTab: WorkspaceTab;
    enabled: boolean;
    order: number;
  }>;
  // Onboarding / business profile
  businessEmail?: string;
  launchGoal?: 'crm_only' | 'site_and_crm' | 'full_suite';
  estimatedSize?: 'starter' | 'small' | 'growth' | 'campus';
  damStoragePlan?: DamStoragePlan;
  // Everyday WhatsApp & CRM preferences
  whatsappMode?: 'number' | 'cloud_api';
  whatsappQuickReplies?: WhatsAppQuickReply[];
  pinnedCrmIds?: string[];
}

export interface WhatsAppQuickReply {
  id: string;
  label: string;
  text: string;
}

export interface OmniGrowData {
  settings: WorkspaceSettings;
  // Shared
  tasks: WorkspaceTask[];
  // School state
  grades: GradeClass[];
  feePlans: FeePlan[];
  guardians: Guardian[];
  learners: Learner[];
  enrolments: Enrolment[];
  invoices: Invoice[];
  // Salon state
  services: SalonService[];
  staff: SalonStaff[];
  clients: SalonClient[];
  bookings: SalonBooking[];
  staffPayouts?: StaffPayout[];
  chairRentPayments?: ChairRentPayment[];
  // Accounts Payable & Integration outbox
  bills?: PayableBill[];
  integrationEvents?: IntegrationEvent[];
  siteLaunch?: SiteLaunchConfig;
  docs?: DigitisedDocRecord[];
  contracts?: ContractRecord[];
  damAssets?: DamAsset[];
  reminderTemplates?: FeeReminderTemplate[];
  reminderLogs?: FeeReminderLog[];
  walletTransactions?: WalletTransaction[];
  billingEngine?: BillingEngineState;
  reservationEngine?: ReservationEngineState;
  rewards?: RewardsState;
  membershipTiers?: MembershipTier[];
  attendanceRecords?: AttendanceRegisterSession[];
  cardStudio?: CardStudioState;
  expenseBudgets?: Record<string, number>;
  openingCashBalance?: number;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceEntry {
  learnerId: string;
  learnerName: string;
  status: AttendanceStatus;
  arrivalTime?: string;
  note?: string;
  notifiedParent?: boolean;
}

export interface AttendanceRegisterSession {
  id: string;
  date: string; // YYYY-MM-DD
  gradeClassId: string;
  gradeLabel: string;
  term: string;
  year: number;
  recordedBy: string;
  source: 'manual' | 'csv_import' | 'paper_scan';
  sourceDocRef?: string;
  entries: AttendanceEntry[];
  createdAt: string;
  updatedAt: string;
}

export type PromotionDiscountType = 'percent' | 'fixed' | 'bogo';
export type PromotionChannel = 'all' | 'online_booking' | 'pos' | 'whatsapp' | 'ai_agent';

export interface PromotionCampaign {
  id: string;
  title: string;
  code: string;
  discountType: PromotionDiscountType;
  value: number;
  minSpend: number;
  startsAt: string;
  endsAt: string;
  channel: PromotionChannel;
  active: boolean;
  redemptions: number;
  usageLimit: number;
  description: string;
}

export interface CouponRecord {
  id: string;
  code: string;
  label: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSpend: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  applicableTo: string;
}

export interface VoucherRecord {
  id: string;
  code: string;
  issuedToName: string;
  issuedToPhone: string;
  initialAmount: number;
  balance: number;
  expiresAt: string;
  status: 'active' | 'redeemed' | 'expired';
  issuedAt: string;
  note?: string;
}

export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold';

export interface LoyaltyAccount {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  pointsBalance: number;
  lifetimePoints: number;
  ewalletBalance: number;
  tier: LoyaltyTier;
  updatedAt: string;
}

export interface RewardLedgerEntry {
  id: string;
  type:
    | 'points_earn'
    | 'points_redeem'
    | 'ewallet_topup'
    | 'ewallet_spend'
    | 'coupon_redeem'
    | 'voucher_issue'
    | 'voucher_redeem';
  customerName: string;
  label: string;
  amount: number;
  unit: 'points' | 'currency';
  method?: PaymentMethod;
  reference?: string;
  createdAt: string;
}

export type AgentOrderStatus = 'pending_review' | 'confirmed' | 'rejected';

export interface AgentOrderRecord {
  id: string;
  orderRef: string;
  agentSource: string;
  customerName: string;
  customerPhone: string;
  itemId?: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  promoCode?: string;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod | 'ewallet' | 'voucher';
  preferredDate?: string;
  preferredTime?: string;
  notes?: string;
  status: AgentOrderStatus;
  convertedRef?: string;
  createdAt: string;
}

export interface RewardsState {
  pointsPerHundred: number; // points earned per 100 ZAR or 10,000 UGX
  currencyPerPoint: number; // monetary value of 1 point when redeemed
  promotions: PromotionCampaign[];
  coupons: CouponRecord[];
  vouchers: VoucherRecord[];
  accounts: LoyaltyAccount[];
  ledger: RewardLedgerEntry[];
  agentCatalogEnabled: boolean;
  agentRequireApproval?: boolean;
  agentAllowCoupons?: boolean;
  agentAllowEwallet?: boolean;
  agentAllowVouchers?: boolean;
  agentOrders?: AgentOrderRecord[];
}

export type AddonKey = 'papermerge' | 'docuseal' | 'bookstack';

export interface WalletTransaction {
  id: string;
  type: 'topup' | 'usage';
  label: string;
  amount: number; // positive for topup, negative for usage
  balanceAfter: number;
  method?: PaymentMethod;
  reference?: string;
  creditPool?: 'wallet' | 'whatsapp' | 'docuseal';
  creditUnits?: number;
  createdAt: string;
}

export interface CountryProfile {
  code: CountryCode;
  label: string;
  currencyCode: string;
  currencySymbol: string;
  phonePlaceholder: string;
  phoneCountryCode: string;
  schoolIdLabel: string;
  learnerIdLabel: string;
  learnerIdHint: string;
  exportFormatLabel: string;
  privacyLaw: 'POPIA' | 'Uganda DPPA';
  privacyShort: string;
  privacyNotice: string;
  terms: string[];
  defaultGrades: { grade: string; className: string }[];
  defaultFeePlans: { name: string; amount: number; description: string }[];
  paymentMethods: PaymentMethod[];
  gatewayLabels: { key: 'yoco' | 'payfast' | 'onegate' | 'pawapay'; name: string; note: string }[];
  guidanceNote: string;
}

export type StaffRoleKey = 'owner' | 'manager' | 'clerk' | 'staff';
export type PortalKind = 'parent' | 'client' | 'customer' | 'stylist';

export type WorkspaceTab =
  | 'checklist'
  | 'wizard'
  | 'crm'
  | 'attendance'
  | 'intake'
  | 'invoices'
  | 'customer_ledger'
  | 'billing_engine'
  | 'embedded_finance'
  | 'rewards'
  | 'payables'
  | 'finance_intel'
  | 'schedule'
  | 'reservations'
  | 'memberships'
  | 'chairs'
  | 'portals'
  | 'import'
  | 'share'
  | 'docs'
  | 'kyc'
  | 'contracts'
  | 'card_studio'
  | 'dam'
  | 'ai'
  | 'site'
  | 'integrations'
  | 'setup'
  | 'config_wizards'
  | 'plans'
  | 'pitch'
  | 'devdocs';
