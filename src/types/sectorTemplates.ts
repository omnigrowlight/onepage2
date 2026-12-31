import type { CountryCode, Sector, StaffRoleKey, WorkspaceTab } from './omnigrow';

export type SectorTemplateCategory =
  | 'travel'
  | 'bnb'
  | 'ngo'
  | 'events_ticketing'
  | 'education'
  | 'beauty'
  | 'hospitality'
  | 'health'
  | 'consulting'
  | 'custom';

export interface SectorTemplateTerminology {
  entityLabel: string;
  customerLabel: string;
  offeringLabel: string;
  resourceLabel: string;
  invoiceLabel: string;
  bookingLabel: string;
}

export interface SectorTemplateSetupStep {
  id: string;
  title: string;
  description: string;
  targetTab: WorkspaceTab;
  enabled: boolean;
  order: number;
}

export interface SectorTemplateCatalogItem {
  sku: string;
  name: string;
  category: string;
  unitPriceZar: number;
  unitPriceUgx: number;
  billingCycle: 'one_time' | 'monthly' | 'termly' | 'annual';
  taxExempt?: boolean;
  description?: string;
}

export interface SectorTemplateResourceSeed {
  name: string;
  kind: string;
  capacity: number;
  location?: string;
}

export interface SectorTemplateOfferingSeed {
  name: string;
  durationMinutes: number;
  priceZar: number;
  priceUgx: number;
  depositPercent: number;
  description?: string;
}

export interface SectorTemplateReservationConfig {
  resourceLabel: string;
  offeringLabel: string;
  guestLabel: string;
  defaultDurationMinutes: number;
  defaultDepositPercent: number;
  allowOverbooking: boolean;
  resources: SectorTemplateResourceSeed[];
  offerings: SectorTemplateOfferingSeed[];
}

export interface SectorTemplateBillingConfig {
  defaultCountry: CountryCode;
  taxLabel: string;
  invoicePrefix: string;
  paymentTermsDays: number;
  lateFeeEnabled: boolean;
  catalog: SectorTemplateCatalogItem[];
}

export interface SectorTemplateRoleConfig {
  key: StaffRoleKey;
  enabled: boolean;
  locked?: boolean;
  label: string;
  shortLabel: string;
  summary: string;
  homeTab: WorkspaceTab;
  allowedTabs: WorkspaceTab[];
}

export interface SectorTemplate {
  id: string;
  slug: string;
  name: string;
  category: SectorTemplateCategory;
  tagline: string;
  description: string;
  baseSector: Sector;
  enabled: boolean;
  isBuiltIn?: boolean;
  terminology: SectorTemplateTerminology;
  reservationConfig: SectorTemplateReservationConfig;
  billingConfig: SectorTemplateBillingConfig;
  enabledModules: Partial<Record<WorkspaceTab, boolean>>;
  roles: SectorTemplateRoleConfig[];
  wizardSteps: SectorTemplateSetupStep[];
  usageCount?: number;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export type SectorTemplateInput = Omit<
  SectorTemplate,
  'id' | 'isBuiltIn' | 'usageCount' | 'createdAt' | 'updatedAt' | 'updatedBy'
>;

export interface ApplySectorTemplateInput {
  templateId: string;
  mode: 'access_only' | 'full_setup';
}

export const SECTOR_TEMPLATE_CATEGORIES: Array<{
  id: SectorTemplateCategory;
  label: string;
  shortLabel: string;
  description: string;
  baseSector: Sector;
}> = [
  {
    id: 'travel',
    label: 'Travel & Tours',
    shortLabel: 'Travel',
    description: 'Itineraries, tour packages, guides, transfers & deposits.',
    baseSector: 'salon',
  },
  {
    id: 'bnb',
    label: 'BnB & Guesthouse',
    shortLabel: 'BnB',
    description: 'Rooms, suites, check-in schedules, add-ons & host portal.',
    baseSector: 'salon',
  },
  {
    id: 'ngo',
    label: 'NGO & Non-Profit',
    shortLabel: 'NGO',
    description: 'Donors, grants, programs, compliance docs & impact tracking.',
    baseSector: 'school',
  },
  {
    id: 'events_ticketing',
    label: 'Events & Ticketing',
    shortLabel: 'Events',
    description: 'Venues, ticket tiers, sponsors, QR passes & box office.',
    baseSector: 'salon',
  },
  {
    id: 'education',
    label: 'School & Education',
    shortLabel: 'School',
    description: 'Enrolments, tuition billing, guardians & Moodle integration.',
    baseSector: 'school',
  },
  {
    id: 'beauty',
    label: 'Salon & Beauty',
    shortLabel: 'Salon',
    description: 'Appointments, stylists, chair rentals, deposits & retail.',
    baseSector: 'salon',
  },
  {
    id: 'hospitality',
    label: 'Hospitality & Dining',
    shortLabel: 'Hospitality',
    description: 'Tables, reservations, private dining & supplier payables.',
    baseSector: 'salon',
  },
  {
    id: 'health',
    label: 'Clinic & Wellness',
    shortLabel: 'Health',
    description: 'Practitioners, consultations, consent forms & patient billing.',
    baseSector: 'salon',
  },
  {
    id: 'consulting',
    label: 'Consulting & Agency',
    shortLabel: 'Consulting',
    description: 'Discovery sessions, retainers, contracts & client portal.',
    baseSector: 'school',
  },
  {
    id: 'custom',
    label: 'Custom Sector',
    shortLabel: 'Custom',
    description: 'Start from a blank template and configure every rule yourself.',
    baseSector: 'school',
  },
];
