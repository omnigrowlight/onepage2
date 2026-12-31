import type { WorkspaceTab } from '../types/omnigrow';
import type {
  SectorTemplate,
  SectorTemplateCategory,
  SectorTemplateInput,
  SectorTemplateRoleConfig,
} from '../types/sectorTemplates';

export interface TemplateModuleCatalogItem {
  id: WorkspaceTab;
  label: string;
  description: string;
  group: 'Core' | 'Front office' | 'Finance' | 'Documents & access' | 'Growth';
  locked?: boolean;
}

export const TEMPLATE_MODULE_CATALOG: TemplateModuleCatalogItem[] = [
  { id: 'checklist', label: 'Launch checklist', description: 'Guided day-one setup tracker.', group: 'Core', locked: true },
  { id: 'wizard', label: 'Role home', description: 'Quick-action dashboard per role.', group: 'Core' },
  { id: 'crm', label: 'CRM pipeline', description: 'Leads, contacts, bookings & workflow stages.', group: 'Core', locked: true },
  { id: 'attendance', label: 'Class attendance', description: 'Daily roll call, roster CSV upload, paper register AI scan & parent alerts.', group: 'Front office' },
  { id: 'config_wizards', label: 'Setup wizards', description: 'Guided setup flows for fees, bookings & catalog.', group: 'Core' },
  { id: 'setup', label: 'Workspace setup', description: 'Business profile, bank details & settings.', group: 'Core', locked: true },

  { id: 'intake', label: 'Intake form designer', description: 'Public booking, registration or enquiry form.', group: 'Front office', locked: true },
  { id: 'reservations', label: 'Reservation engine', description: 'Multi-resource bookings (rooms, tours, venues, slots).', group: 'Front office' },
  { id: 'schedule', label: 'Calendar / diary', description: 'Daily bookings, shifts & availability.', group: 'Front office' },
  { id: 'chairs', label: 'Chairs & renters', description: 'Dedicated stations, commissions & subdomains.', group: 'Front office' },
  { id: 'share', label: 'Share & QR links', description: 'WhatsApp links, printable QR passes & embeds.', group: 'Front office' },
  { id: 'import', label: 'CSV import & export', description: 'Bulk upload contacts, rosters or bookings.', group: 'Front office' },

  { id: 'invoices', label: 'Invoices & AR', description: 'Recurring tuition/fee invoices & part payments.', group: 'Finance' },
  { id: 'billing_engine', label: 'Global billing engine', description: 'Multi-currency invoicing, taxes, tickets & pledges.', group: 'Finance' },
  { id: 'embedded_finance', label: 'Embedded finance (Verto)', description: 'Verto Atlas multi-currency accounts, virtual staff cards & rewards.', group: 'Finance' },
  { id: 'payables', label: 'Bills & AP', description: 'Supplier bills, reimbursements & approvals.', group: 'Finance' },
  { id: 'rewards', label: 'Rewards & eWallet', description: 'Promotions, vouchers, loyalty & order desk.', group: 'Finance' },

  { id: 'docs', label: 'Documents & OCR', description: 'Archive, SOPs, waivers & AI scanning.', group: 'Documents & access' },
  { id: 'kyc', label: 'KYC & VerifyNow', description: 'Embedded ID, biometric liveness, AML/PEP & KYB checks.', group: 'Documents & access' },
  { id: 'contracts', label: 'Contracts & e-sign', description: 'Agreements, permits, waivers & signing links.', group: 'Documents & access' },
  { id: 'card_studio', label: 'Card & ID studio', description: 'ID cards, A4 certificates, e-tickets & lanyard badges with QR verification.', group: 'Documents & access' },
  { id: 'dam', label: 'Asset vault (DAM)', description: 'Role-scoped media, exports & storage quotas.', group: 'Documents & access' },
  { id: 'portals', label: 'Roles & portals', description: 'Self-service portals & role previews.', group: 'Documents & access' },

  { id: 'ai', label: 'AI workbench', description: 'Drafts, document triage & operational briefs.', group: 'Growth' },
  { id: 'site', label: 'Website & domain', description: 'WordPress + WooCommerce studio & hosting.', group: 'Growth' },
  { id: 'integrations', label: 'Integrations & n8n', description: 'Webhooks, WooCommerce sync & event bridges.', group: 'Growth' },
  { id: 'plans', label: 'Plans & wallet', description: 'Subscription tier, add-ons & prepaid balance.', group: 'Growth' },
  { id: 'pitch', label: 'Pitch deck (PDF)', description: 'Shareable partner or donor overview deck.', group: 'Growth' },
  { id: 'devdocs', label: 'Backend docs', description: 'API schema & webhook reference.', group: 'Growth' },
];

export const LOCKED_TEMPLATE_MODULES: WorkspaceTab[] = TEMPLATE_MODULE_CATALOG
  .filter((m) => m.locked)
  .map((m) => m.id);

export function buildModulesSelection(enabledIds: WorkspaceTab[]): Partial<Record<WorkspaceTab, boolean>> {
  const set = new Set<WorkspaceTab>([...LOCKED_TEMPLATE_MODULES, ...enabledIds]);
  const out: Partial<Record<WorkspaceTab, boolean>> = {};
  for (const mod of TEMPLATE_MODULE_CATALOG) {
    out[mod.id] = set.has(mod.id);
  }
  return out;
}

const FULL_TABS: WorkspaceTab[] = TEMPLATE_MODULE_CATALOG.map((m) => m.id);

function makeRole(
  key: SectorTemplateRoleConfig['key'],
  label: string,
  shortLabel: string,
  summary: string,
  allowedTabs: WorkspaceTab[],
  options?: { enabled?: boolean; locked?: boolean; homeTab?: WorkspaceTab }
): SectorTemplateRoleConfig {
  const uniqueTabs = Array.from(new Set<WorkspaceTab>(allowedTabs));
  const homeTab = options?.homeTab && uniqueTabs.includes(options.homeTab)
    ? options.homeTab
    : uniqueTabs.includes('wizard')
      ? 'wizard'
      : uniqueTabs[0] ?? 'checklist';
  return {
    key,
    label,
    shortLabel,
    summary,
    enabled: key === 'owner' ? true : (options?.enabled ?? true),
    locked: key === 'owner',
    homeTab,
    allowedTabs: uniqueTabs,
  };
}

export function buildBuiltInSectorTemplates(): SectorTemplate[] {
  const now = '2026-01-01T00:00:00.000Z';

  return [
    {
      id: 'tpl_travel_tours',
      slug: 'travel-tours',
      name: 'Travel & Tour Agency',
      category: 'travel',
      tagline: 'Itineraries, safari packages, transfers & deposit bookings',
      description:
        'Pre-configured workspace for tour operators, travel agencies, and DMCs managing itineraries, multi-guest deposits, supplier payables, waivers, and WooCommerce package sales.',
      baseSector: 'salon',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Trip / Package',
        customerLabel: 'Traveller',
        offeringLabel: 'Tour / Transfer',
        resourceLabel: 'Vehicle / Guide',
        invoiceLabel: 'Booking Invoice',
        bookingLabel: 'Departure',
      },
      reservationConfig: {
        resourceLabel: 'Vehicle / Guide',
        offeringLabel: 'Tour / Transfer',
        guestLabel: 'Traveller',
        defaultDurationMinutes: 240,
        defaultDepositPercent: 30,
        allowOverbooking: false,
        resources: [
          { name: '4x4 Safari Cruiser A', kind: 'Vehicle', capacity: 7, location: 'Airport Hub' },
          { name: 'Coastal Shuttle Van', kind: 'Vehicle', capacity: 14, location: 'City Depot' },
          { name: 'Senior Tour Guide', kind: 'Guide', capacity: 12, location: 'Regional' },
        ],
        offerings: [
          { name: 'Full-Day City & Cultural Tour', durationMinutes: 480, priceZar: 1450, priceUgx: 320000, depositPercent: 30, description: 'Guided full-day itinerary with lunch stop.' },
          { name: 'Private Airport Transfer', durationMinutes: 90, priceZar: 650, priceUgx: 150000, depositPercent: 50, description: 'Meet-and-greet private sedan or van transfer.' },
          { name: '3-Day Safari Deposit', durationMinutes: 1440, priceZar: 4800, priceUgx: 1100000, depositPercent: 35, description: 'Per-traveller deposit for 3-day lodge & game drive.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'ZA',
        taxLabel: 'VAT',
        invoicePrefix: 'TRV',
        paymentTermsDays: 7,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'TRV-DAY-01', name: 'Full-Day Cultural Tour', category: 'Tours', unitPriceZar: 1450, unitPriceUgx: 320000, billingCycle: 'one_time', description: 'Per adult guest including transfers.' },
          { sku: 'TRV-TRF-01', name: 'Airport Shuttle Transfer', category: 'Transfers', unitPriceZar: 650, unitPriceUgx: 150000, billingCycle: 'one_time', description: 'One-way private airport pickup.' },
          { sku: 'TRV-SAF-03', name: '3-Day Safari Package', category: 'Packages', unitPriceZar: 8900, unitPriceUgx: 2100000, billingCycle: 'one_time', description: 'Accommodation, park fees & guided drives.' },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'share', 'import',
        'billing_engine', 'embedded_finance', 'payables', 'rewards', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'ai', 'site', 'integrations', 'setup', 'config_wizards', 'plans',
      ]),
      roles: [
        makeRole('owner', 'Agency Director', 'Director', 'Full control over tours, pricing, supplier payouts, site & plans.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Reservations Manager', 'Reservations', 'Runs departures, guide assignments, invoices & partner bills.', [
          'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'billing_engine', 'payables', 'rewards', 'docs', 'contracts', 'dam', 'share', 'import', 'site', 'integrations', 'config_wizards',
        ]),
        makeRole('clerk', 'Booking Consultant', 'Consultant', 'Captures enquiries, confirms deposits, issues vouchers & waivers.', [
          'wizard', 'crm', 'intake', 'reservations', 'schedule', 'billing_engine', 'rewards', 'share', 'docs', 'contracts', 'ai',
        ]),
        makeRole('staff', 'Field Guide / Driver', 'Guide', 'Views daily departures, guest manifests & indemnity forms.', [
          'wizard', 'crm', 'reservations', 'schedule', 'docs', 'dam',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_trv_1', title: 'Add vehicles, guides & pickup hubs', description: 'Configure capacity per vehicle or lead guide.', targetTab: 'reservations', enabled: true, order: 1 },
        { id: 'ws_trv_2', title: 'Set tour packages & deposit rules', description: 'Add multi-day safaris, transfers & seasonal pricing.', targetTab: 'billing_engine', enabled: true, order: 2 },
        { id: 'ws_trv_3', title: 'Publish traveller enquiry & waiver form', description: 'Collect passport refs, dietary notes & indemnity consent.', targetTab: 'intake', enabled: true, order: 3 },
        { id: 'ws_trv_4', title: 'Connect WooCommerce package checkout', description: 'Sync tour deposits directly to your website shop.', targetTab: 'integrations', enabled: true, order: 4 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_bnb_guesthouse',
      slug: 'bnb-guesthouse',
      name: 'BnB & Guesthouse',
      category: 'bnb',
      tagline: 'Rooms, suites, check-in schedules & breakfast add-ons',
      description:
        'Built for boutique BnBs, lodges, guesthouses, and short-stay villas managing room inventory, guest deposits, check-in waivers, housekeeping schedules, and direct bookings.',
      baseSector: 'salon',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Stay / Room',
        customerLabel: 'Guest',
        offeringLabel: 'Room Rate / Add-on',
        resourceLabel: 'Room / Suite',
        invoiceLabel: 'Guest Folio',
        bookingLabel: 'Stay',
      },
      reservationConfig: {
        resourceLabel: 'Room / Suite',
        offeringLabel: 'Room Type',
        guestLabel: 'Guest',
        defaultDurationMinutes: 1440,
        defaultDepositPercent: 50,
        allowOverbooking: false,
        resources: [
          { name: 'Garden Suite 1', kind: 'Suite', capacity: 2, location: 'Ground Floor' },
          { name: 'Family Cottage 2', kind: 'Cottage', capacity: 4, location: 'Courtyard' },
          { name: 'Executive King 3', kind: 'Room', capacity: 2, location: 'Upper Deck' },
        ],
        offerings: [
          { name: 'Nightly Bed & Breakfast', durationMinutes: 1440, priceZar: 1350, priceUgx: 310000, depositPercent: 50, description: 'Includes full morning breakfast for 2 guests.' },
          { name: 'Late Check-out Pass (15:00)', durationMinutes: 240, priceZar: 350, priceUgx: 85000, depositPercent: 100, description: 'Extend suite access until 3pm.' },
          { name: 'Private Airport Pickup', durationMinutes: 60, priceZar: 550, priceUgx: 130000, depositPercent: 50, description: 'Direct transfer from airport to guesthouse.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'ZA',
        taxLabel: 'VAT',
        invoicePrefix: 'BNB',
        paymentTermsDays: 1,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'BNB-STD-01', name: 'Standard Room (B&B)', category: 'Rooms', unitPriceZar: 1150, unitPriceUgx: 260000, billingCycle: 'one_time', description: 'Per night including breakfast.' },
          { sku: 'BNB-STE-02', name: 'Garden Suite (B&B)', category: 'Rooms', unitPriceZar: 1650, unitPriceUgx: 390000, billingCycle: 'one_time', description: 'King suite with patio access.' },
          { sku: 'BNB-ADD-BRK', name: 'Extra Guest Breakfast', category: 'Add-ons', unitPriceZar: 185, unitPriceUgx: 42000, billingCycle: 'one_time', description: 'Cooked & continental breakfast.' },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'share', 'import',
        'billing_engine', 'embedded_finance', 'payables', 'rewards', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'site', 'integrations', 'setup', 'config_wizards', 'plans',
      ]),
      roles: [
        makeRole('owner', 'Host / Property Owner', 'Host', 'Full control over rooms, rates, payouts, direct site & policies.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Guesthouse Manager', 'Manager', 'Manages guest stays, folios, supplier bills & staff rosters.', [
          'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'billing_engine', 'payables', 'rewards', 'docs', 'contracts', 'dam', 'share', 'site', 'config_wizards',
        ]),
        makeRole('clerk', 'Front Desk / Reception', 'Reception', 'Handles check-ins, room keys, add-ons & registration cards.', [
          'wizard', 'crm', 'intake', 'reservations', 'schedule', 'billing_engine', 'rewards', 'share', 'docs', 'contracts',
        ]),
        makeRole('staff', 'Housekeeping / Maintenance', 'Housekeeping', 'Sees turnovers, arrival times & room checklists only.', [
          'wizard', 'reservations', 'schedule', 'docs',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_bnb_1', title: 'Configure rooms, cottages & capacities', description: 'Add each suite and max guest occupancy.', targetTab: 'reservations', enabled: true, order: 1 },
        { id: 'ws_bnb_2', title: 'Set nightly rates & breakfast add-ons', description: 'Create room SKUs and seasonal deposit rules.', targetTab: 'billing_engine', enabled: true, order: 2 },
        { id: 'ws_bnb_3', title: 'Set up guest check-in & house rules form', description: 'Collect ID details, ETA & POPIA/DPPA consent.', targetTab: 'contracts', enabled: true, order: 3 },
        { id: 'ws_bnb_4', title: 'Launch direct booking WordPress site', description: 'Avoid OTA commissions with direct WooCommerce booking.', targetTab: 'site', enabled: true, order: 4 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_ngo_nonprofit',
      slug: 'ngo-nonprofit',
      name: 'NGO & Non-Profit',
      category: 'ngo',
      tagline: 'Donors, grant pledges, programs & compliance docs',
      description:
        'Designed for charities, foundations, and community NGOs managing donor CRM, tax-exempt pledges, grant expenses, signed beneficiary consent packs, and board/impact reporting.',
      baseSector: 'school',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Program / Beneficiary',
        customerLabel: 'Donor / Partner',
        offeringLabel: 'Pledge / Grant Tier',
        resourceLabel: 'Field Team / Venue',
        invoiceLabel: 'Pledge Receipt',
        bookingLabel: 'Session / Workshop',
      },
      reservationConfig: {
        resourceLabel: 'Venue / Coordinator',
        offeringLabel: 'Workshop / Visit',
        guestLabel: 'Beneficiary / Partner',
        defaultDurationMinutes: 120,
        defaultDepositPercent: 0,
        allowOverbooking: true,
        resources: [
          { name: 'Community Training Hall', kind: 'Hall', capacity: 80, location: 'Main Centre' },
          { name: 'Mobile Outreach Team', kind: 'Team', capacity: 25, location: 'District Field' },
        ],
        offerings: [
          { name: 'Donor Site Visit', durationMinutes: 90, priceZar: 0, priceUgx: 0, depositPercent: 0, description: 'Hosted walkthrough with program lead.' },
          { name: 'Community Skills Workshop', durationMinutes: 180, priceZar: 0, priceUgx: 0, depositPercent: 0, description: 'Open registration training session.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'UG',
        taxLabel: 'Tax-Exempt',
        invoicePrefix: 'DON',
        paymentTermsDays: 30,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'NGO-DON-MO', name: 'Monthly Impact Supporter', category: 'Donations', unitPriceZar: 350, unitPriceUgx: 85000, billingCycle: 'monthly', taxExempt: true, description: 'Recurring monthly community pledge.' },
          { sku: 'NGO-GRT-01', name: 'Program Sponsorship Pack', category: 'Grants', unitPriceZar: 5000, unitPriceUgx: 1200000, billingCycle: 'one_time', taxExempt: true, description: 'Sponsor one full beneficiary cohort.' },
          { sku: 'NGO-EVN-01', name: 'Fundraiser Table / Ticket', category: 'Fundraising', unitPriceZar: 1200, unitPriceUgx: 280000, billingCycle: 'one_time', taxExempt: true, description: 'Annual gala seat supporting youth programs.' },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'intake', 'reservations', 'share', 'import',
        'invoices', 'billing_engine', 'embedded_finance', 'payables', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'ai', 'site', 'integrations', 'setup', 'config_wizards', 'plans', 'pitch',
      ]),
      roles: [
        makeRole('owner', 'Executive Director', 'Director', 'Full oversight of donors, grants, compliance, board decks & site.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Program & Grants Manager', 'Grants Mgr', 'Tracks grant budgets, supplier bills, approvals & donor pledges.', [
          'checklist', 'wizard', 'crm', 'intake', 'invoices', 'billing_engine', 'payables', 'reservations', 'docs', 'contracts', 'dam', 'portals', 'import', 'share', 'ai', 'pitch', 'config_wizards',
        ]),
        makeRole('clerk', 'Donor Relations Officer', 'Donor Desk', 'Logs pledges, issues tax receipts & manages volunteer intake.', [
          'wizard', 'crm', 'intake', 'invoices', 'billing_engine', 'reservations', 'share', 'docs', 'contracts', 'ai',
        ]),
        makeRole('staff', 'Field Officer / Volunteer', 'Field Team', 'Captures beneficiary intake & views SOPs and consent packs.', [
          'wizard', 'crm', 'intake', 'reservations', 'docs', 'dam',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_ngo_1', title: 'Add donation tiers & grant lines', description: 'Configure tax-exempt pledges and recurring supporters.', targetTab: 'billing_engine', enabled: true, order: 1 },
        { id: 'ws_ngo_2', title: 'Publish beneficiary / volunteer intake form', description: 'Capture consent and regional compliance fields.', targetTab: 'intake', enabled: true, order: 2 },
        { id: 'ws_ngo_3', title: 'Upload compliance & board SOP vault', description: 'Store registrations, audited reports & donor MOUs.', targetTab: 'dam', enabled: true, order: 3 },
        { id: 'ws_ngo_4', title: 'Enable partner bill approvals', description: 'Require director approval on grant disbursements.', targetTab: 'payables', enabled: true, order: 4 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_events_ticketing',
      slug: 'events-ticketing',
      name: 'Events & Ticketing',
      category: 'events_ticketing',
      tagline: 'Venues, ticket tiers, sponsors & QR check-in passes',
      description:
        'Tailored for concerts, conferences, festivals, and workshops selling Early Bird/GA/VIP tickets, managing vendor invoices, sponsor contracts, and QR check-in passes.',
      baseSector: 'salon',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Event / Session',
        customerLabel: 'Attendee / Sponsor',
        offeringLabel: 'Ticket Tier',
        resourceLabel: 'Venue / Stage',
        invoiceLabel: 'Ticket Order',
        bookingLabel: 'Pass / Seat',
      },
      reservationConfig: {
        resourceLabel: 'Venue / Stage',
        offeringLabel: 'Ticket Session',
        guestLabel: 'Attendee',
        defaultDurationMinutes: 180,
        defaultDepositPercent: 100,
        allowOverbooking: false,
        resources: [
          { name: 'Main Auditorium / Stage', kind: 'Venue', capacity: 500, location: 'Hall A' },
          { name: 'VIP Networking Lounge', kind: 'Lounge', capacity: 80, location: 'Mezzanine' },
          { name: 'Exhibitor Booth Bay', kind: 'Booth', capacity: 25, location: 'Foyer' },
        ],
        offerings: [
          { name: 'General Admission Pass', durationMinutes: 360, priceZar: 250, priceUgx: 55000, depositPercent: 100, description: 'Full-day access to main stage sessions.' },
          { name: 'VIP All-Access Ticket', durationMinutes: 360, priceZar: 950, priceUgx: 220000, depositPercent: 100, description: 'Front-row seating, lounge & catering.' },
          { name: 'Exhibitor Booth Booking', durationMinutes: 480, priceZar: 3500, priceUgx: 850000, depositPercent: 50, description: '3x3m vendor stall with power point.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'ZA',
        taxLabel: 'VAT',
        invoicePrefix: 'TKT',
        paymentTermsDays: 1,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'EVT-EB-01', name: 'Early Bird Ticket', category: 'Tickets', unitPriceZar: 180, unitPriceUgx: 40000, billingCycle: 'one_time', description: 'Limited discounted entry pass.' },
          { sku: 'EVT-GA-01', name: 'General Admission Ticket', category: 'Tickets', unitPriceZar: 290, unitPriceUgx: 65000, billingCycle: 'one_time', description: 'Standard single-day event entry.' },
          { sku: 'EVT-VIP-01', name: 'VIP Hospitality Pass', category: 'Tickets', unitPriceZar: 1100, unitPriceUgx: 250000, billingCycle: 'one_time', description: 'Priority entry, lounge & dinner.' },
          { sku: 'EVT-SPN-GLD', name: 'Gold Sponsor Package', category: 'Sponsorship', unitPriceZar: 15000, unitPriceUgx: 3600000, billingCycle: 'one_time', description: 'Stage branding, booth & 10 VIP passes.' },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'share', 'import',
        'billing_engine', 'embedded_finance', 'payables', 'rewards', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'ai', 'site', 'integrations', 'setup', 'config_wizards', 'plans', 'pitch',
      ]),
      roles: [
        makeRole('owner', 'Event Producer', 'Producer', 'Full control over venues, ticket tiers, sponsors, payouts & site.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Ticketing Manager', 'Ticketing', 'Manages capacity, promo codes, sponsor billing & vendor AP.', [
          'checklist', 'wizard', 'crm', 'intake', 'reservations', 'schedule', 'billing_engine', 'payables', 'rewards', 'share', 'import', 'docs', 'contracts', 'dam', 'site', 'integrations', 'config_wizards',
        ]),
        makeRole('clerk', 'Box Office & Check-in', 'Box Office', 'Issues walk-in tickets, validates QR passes & redeems vouchers.', [
          'wizard', 'crm', 'intake', 'reservations', 'schedule', 'rewards', 'share', 'docs',
        ]),
        makeRole('staff', 'Event Crew / Usher', 'Crew', 'Checks guest lists, schedules & venue safety docs.', [
          'wizard', 'reservations', 'schedule', 'docs',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_evt_1', title: 'Add venues, stages & capacity limits', description: 'Prevent overselling with exact seat/booth caps.', targetTab: 'reservations', enabled: true, order: 1 },
        { id: 'ws_evt_2', title: 'Configure ticket tiers & promo codes', description: 'Create Early Bird, GA, VIP & sponsor packages.', targetTab: 'rewards', enabled: true, order: 2 },
        { id: 'ws_evt_3', title: 'Generate QR posters & registration links', description: 'Share mobile tickets and WhatsApp pass links.', targetTab: 'share', enabled: true, order: 3 },
        { id: 'ws_evt_4', title: 'Sync tickets to WooCommerce checkout', description: 'Sell passes directly online with instant callbacks.', targetTab: 'integrations', enabled: true, order: 4 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_school_default',
      slug: 'school-education',
      name: 'School & Crèche',
      category: 'education',
      tagline: 'Admissions, termly tuition, guardians & Moodle bridge',
      description:
        'Standard OmniGrow education setup covering learner pipelines, termly tuition invoicing, fee reminders, POPIA/DPPA compliance docs, and optional Moodle/n8n sync.',
      baseSector: 'school',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Learner',
        customerLabel: 'Guardian',
        offeringLabel: 'Fee Plan',
        resourceLabel: 'Classroom / Hall',
        invoiceLabel: 'Fee Invoice',
        bookingLabel: 'Campus Tour',
      },
      reservationConfig: {
        resourceLabel: 'Room / Venue',
        offeringLabel: 'Session',
        guestLabel: 'Family / Guest',
        defaultDurationMinutes: 45,
        defaultDepositPercent: 0,
        allowOverbooking: false,
        resources: [
          { name: 'Admissions Office', kind: 'Room', capacity: 6, location: 'Admin Block' },
          { name: 'School Hall', kind: 'Hall', capacity: 120, location: 'Main Campus' },
        ],
        offerings: [
          { name: 'Admissions Campus Tour', durationMinutes: 45, priceZar: 0, priceUgx: 0, depositPercent: 0, description: 'Guided tour with admissions clerk.' },
          { name: 'Community Hall Hire', durationMinutes: 180, priceZar: 1500, priceUgx: 350000, depositPercent: 50, description: 'Half-day event hire.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'ZA',
        taxLabel: 'Tax-Exempt',
        invoicePrefix: 'INV',
        paymentTermsDays: 14,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'SCH-TUI-01', name: 'Term Tuition (Day)', category: 'Tuition', unitPriceZar: 2800, unitPriceUgx: 550000, billingCycle: 'termly', taxExempt: true },
          { sku: 'SCH-UNI-01', name: 'School Uniform Pack', category: 'Uniforms', unitPriceZar: 680, unitPriceUgx: 95000, billingCycle: 'one_time', taxExempt: false },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'attendance', 'intake', 'reservations', 'share', 'import',
        'invoices', 'billing_engine', 'embedded_finance', 'payables', 'rewards', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'ai', 'site', 'integrations', 'setup', 'config_wizards', 'plans', 'pitch', 'devdocs',
      ]),
      roles: [
        makeRole('owner', 'Owner / Principal', 'Owner', 'Full access to enrolments, fees, approvals, docs, website & plans.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Bursar / Admin Manager', 'Bursar', 'Manages learners, invoicing, supplier bills, approvals & contracts.', [
          'checklist', 'wizard', 'intake', 'crm', 'attendance', 'invoices', 'billing_engine', 'rewards', 'payables', 'reservations', 'portals', 'import', 'share', 'docs', 'contracts', 'dam', 'ai', 'site', 'integrations', 'setup', 'config_wizards',
        ]),
        makeRole('clerk', 'Admissions Clerk', 'Clerk', 'Captures enquiries, issues invoices, logs receipts & scans paperwork.', [
          'wizard', 'intake', 'crm', 'attendance', 'invoices', 'rewards', 'payables', 'reservations', 'share', 'docs', 'contracts', 'dam', 'ai',
        ]),
        makeRole('staff', 'Teacher / Staff', 'Staff', 'Focused view for class records, enquiries, bookings & approved docs.', [
          'wizard', 'intake', 'crm', 'attendance', 'reservations', 'docs', 'dam',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_sch_1', title: 'Set grades, classes & term dates', description: 'Structure your academic intake and fee cycles.', targetTab: 'setup', enabled: true, order: 1 },
        { id: 'ws_sch_2', title: 'Configure tuition & uniform items', description: 'Build fee plans and recurring term invoices.', targetTab: 'invoices', enabled: true, order: 2 },
        { id: 'ws_sch_3', title: 'Share admissions enrolment link', description: 'Publish QR posters and WhatsApp enrolment links.', targetTab: 'share', enabled: true, order: 3 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_salon_default',
      slug: 'salon-beauty',
      name: 'Hair & Beauty Salon',
      category: 'beauty',
      tagline: 'Appointments, chair rentals, deposits & retail shop',
      description:
        'Standard OmniGrow salon setup with floor diary, stylist chair rent, commission tracking, client consent waivers, rewards, and WooCommerce retail checkout.',
      baseSector: 'salon',
      enabled: true,
      isBuiltIn: true,
      terminology: {
        entityLabel: 'Appointment',
        customerLabel: 'Client',
        offeringLabel: 'Service',
        resourceLabel: 'Chair / Room',
        invoiceLabel: 'Receipt / Folio',
        bookingLabel: 'Booking',
      },
      reservationConfig: {
        resourceLabel: 'Chair / Room',
        offeringLabel: 'Service',
        guestLabel: 'Client',
        defaultDurationMinutes: 90,
        defaultDepositPercent: 25,
        allowOverbooking: false,
        resources: [
          { name: 'Chair 1 — Main Floor', kind: 'Chair', capacity: 1, location: 'Main Floor' },
          { name: 'Chair 2 — Braiding Bay', kind: 'Chair', capacity: 1, location: 'Braiding Bay' },
        ],
        offerings: [
          { name: 'Silk Press & Trim', durationMinutes: 90, priceZar: 450, priceUgx: 90000, depositPercent: 25, description: 'Wash, blow-out, press & trim.' },
          { name: 'Knotless Braids', durationMinutes: 180, priceZar: 950, priceUgx: 150000, depositPercent: 25, description: 'Medium waist-length braids.' },
        ],
      },
      billingConfig: {
        defaultCountry: 'ZA',
        taxLabel: 'VAT',
        invoicePrefix: 'SAL',
        paymentTermsDays: 1,
        lateFeeEnabled: false,
        catalog: [
          { sku: 'SAL-BR01', name: 'Knotless Braids', category: 'Services', unitPriceZar: 950, unitPriceUgx: 150000, billingCycle: 'one_time' },
          { sku: 'SAL-CH01', name: 'Chair Rental (Monthly)', category: 'Rentals', unitPriceZar: 4800, unitPriceUgx: 900000, billingCycle: 'monthly' },
        ],
      },
      enabledModules: buildModulesSelection([
        'checklist', 'wizard', 'crm', 'intake', 'schedule', 'reservations', 'chairs', 'share', 'import',
        'billing_engine', 'embedded_finance', 'payables', 'rewards', 'docs', 'kyc', 'contracts', 'dam', 'portals',
        'ai', 'site', 'integrations', 'setup', 'config_wizards', 'plans', 'pitch', 'devdocs',
      ]),
      roles: [
        makeRole('owner', 'Salon Owner', 'Owner', 'Full access to bookings, chair rent, commissions, bills & site.', FULL_TABS, { homeTab: 'checklist' }),
        makeRole('manager', 'Salon Manager', 'Manager', 'Runs the floor diary, services, chair renters & promotions.', [
          'checklist', 'wizard', 'intake', 'crm', 'schedule', 'reservations', 'chairs', 'billing_engine', 'rewards', 'payables', 'portals', 'import', 'share', 'docs', 'contracts', 'dam', 'ai', 'site', 'integrations', 'setup', 'config_wizards',
        ]),
        makeRole('clerk', 'Front Desk / Reception', 'Reception', 'Books clients, tracks deposits, vouchers & waivers.', [
          'wizard', 'intake', 'crm', 'schedule', 'reservations', 'rewards', 'payables', 'share', 'docs', 'contracts', 'dam', 'ai',
        ]),
        makeRole('staff', 'Stylist / Chair Renter', 'Stylist', 'Own diary, own clients, chair details & consent slips.', [
          'wizard', 'intake', 'crm', 'schedule', 'chairs', 'docs', 'dam',
        ]),
      ],
      wizardSteps: [
        { id: 'ws_sal_1', title: 'Add services, prices & deposits', description: 'Configure durations and booking deposit percentages.', targetTab: 'setup', enabled: true, order: 1 },
        { id: 'ws_sal_2', title: 'Assign stylists & rental chairs', description: 'Set commissions, chair rents & working days.', targetTab: 'chairs', enabled: true, order: 2 },
        { id: 'ws_sal_3', title: 'Publish online booking & QR card', description: 'Share booking link on WhatsApp and Instagram.', targetTab: 'share', enabled: true, order: 3 },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createTemplateDraftFromCategory(category: SectorTemplateCategory): SectorTemplateInput {
  const builtIns = buildBuiltInSectorTemplates();
  const match = builtIns.find((t) => t.category === category);
  if (match) {
    return {
      slug: `${match.slug}-custom`,
      name: `${match.name} (Custom)`,
      category: match.category,
      tagline: match.tagline,
      description: match.description,
      baseSector: match.baseSector,
      enabled: true,
      terminology: { ...match.terminology },
      reservationConfig: {
        ...match.reservationConfig,
        resources: match.reservationConfig.resources.map((r) => ({ ...r })),
        offerings: match.reservationConfig.offerings.map((o) => ({ ...o })),
      },
      billingConfig: {
        ...match.billingConfig,
        catalog: match.billingConfig.catalog.map((c) => ({ ...c })),
      },
      enabledModules: { ...match.enabledModules },
      roles: match.roles.map((r) => ({ ...r, allowedTabs: [...r.allowedTabs] })),
      wizardSteps: match.wizardSteps.map((s) => ({ ...s })),
    };
  }
  const baseSector = category === 'consulting' || category === 'custom' ? 'school' : 'salon';
  return {
    slug: `${category}-template`,
    name: `${category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' ')} Workspace`,
    category,
    tagline: 'Custom sector configuration, modules & roles',
    description: 'Configure your sector terminology, booking setup, billing catalog, active modules, and staff roles.',
    baseSector,
    enabled: true,
    terminology: {
      entityLabel: 'Record',
      customerLabel: 'Customer',
      offeringLabel: 'Offering',
      resourceLabel: 'Resource',
      invoiceLabel: 'Invoice',
      bookingLabel: 'Booking',
    },
    reservationConfig: {
      resourceLabel: 'Resource',
      offeringLabel: 'Service',
      guestLabel: 'Customer',
      defaultDurationMinutes: 60,
      defaultDepositPercent: 25,
      allowOverbooking: false,
      resources: [{ name: 'Primary Resource', kind: 'Room', capacity: 4, location: 'Main Site' }],
      offerings: [{ name: 'Standard Booking', durationMinutes: 60, priceZar: 500, priceUgx: 120000, depositPercent: 25 }],
    },
    billingConfig: {
      defaultCountry: 'ZA',
      taxLabel: 'VAT',
      invoicePrefix: 'INV',
      paymentTermsDays: 14,
      lateFeeEnabled: false,
      catalog: [{ sku: 'STD-001', name: 'Standard Service', category: 'General', unitPriceZar: 500, unitPriceUgx: 120000, billingCycle: 'one_time' }],
    },
    enabledModules: buildModulesSelection([
      'checklist', 'wizard', 'crm', 'intake', 'reservations', 'share', 'import',
      'billing_engine', 'embedded_finance', 'payables', 'docs', 'kyc', 'contracts', 'dam', 'portals', 'setup', 'config_wizards', 'plans',
    ]),
    roles: [
      makeRole('owner', 'Owner / Director', 'Owner', 'Full workspace access and billing control.', FULL_TABS, { homeTab: 'checklist' }),
      makeRole('manager', 'Operations Manager', 'Manager', 'Manages bookings, billing, documents & staff.', [
        'checklist', 'wizard', 'crm', 'intake', 'reservations', 'billing_engine', 'embedded_finance', 'payables', 'docs', 'kyc', 'contracts', 'dam', 'share', 'config_wizards',
      ]),
      makeRole('clerk', 'Coordinator / Clerk', 'Clerk', 'Handles enquiries, bookings & receipts.', [
        'wizard', 'crm', 'intake', 'reservations', 'share', 'docs',
      ]),
      makeRole('staff', 'Field / Team Member', 'Staff', 'Views assigned records, bookings & documents.', [
        'wizard', 'crm', 'reservations', 'docs',
      ]),
    ],
    wizardSteps: [
      { id: 'ws_cst_1', title: 'Configure resources & capacities', description: 'Add rooms, venues, guides or stations.', targetTab: 'reservations', enabled: true, order: 1 },
      { id: 'ws_cst_2', title: 'Set offerings & billing catalog', description: 'Add prices, taxes and deposit rules.', targetTab: 'billing_engine', enabled: true, order: 2 },
      { id: 'ws_cst_3', title: 'Customize intake form & QR link', description: 'Publish your public booking/enquiry form.', targetTab: 'intake', enabled: true, order: 3 },
    ],
  };
}
