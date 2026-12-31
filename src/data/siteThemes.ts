import type { CountryCode, DnsRecordItem, Sector, SiteLaunchConfig } from '../types/omnigrow';
import type { SectorTemplateCategory, SectorTemplateTerminology } from '../types/sectorTemplates';

export interface StarterTheme {
  id: string;
  slug: string;
  name: string;
  sector: Sector;
  category: SectorTemplateCategory;
  wpSlug: string;
  tagline: string;
  description: string;
  accentHex: string;
  surfaceHex: string;
  textHex: string;
  ctaLabel: string;
  secondaryCtaLabel: string;
  heroKicker: string;
  heroHeading: string;
  heroSubheading: string;
  pages: string[];
  isOnePage?: boolean;
  tierLabel?: string;
  upgradePriceZar?: number;
  upgradePriceUgx?: number;
  sampleProducts: {
    name: string;
    priceZar: number;
    priceUgx: number;
    category: string;
    kind?: 'service' | 'product' | 'voucher' | 'rental';
    ctaLabel?: string;
    note?: string;
  }[];
}

export interface SectorCopyPack {
  category: SectorTemplateCategory;
  sectorLabel: string;
  badgeText: string;
  navOfferingsLabel: string;
  navDirectoryLabel: string;
  navShopLabel: string;
  navContactLabel: string;
  portalLabel: string;
  glanceTitle: string;
  shopHeading: string;
  shopSubheading: string;
  enquiryHeading: string;
  enquirySubheading: string;
  nameFieldLabel: string;
  referenceFieldLabel: string;
  trustItems: Array<{ title: string; detail: string }>;
  aboutHeading: string;
  aboutBody: string;
  galleryHeading: string;
  footerTagline: string;
  whatsappGreeting: string;
  defaultGlanceItems: Array<{ id: string; title: string; meta: string; priceZar: number; priceUgx: number }>;
  sampleGalleryCaptions: string[];
  pluginStatusText: string;
}

export const STARTER_THEMES: StarterTheme[] = [
  // Education / School
  {
    id: 'school-clarity',
    slug: 'omnigrow-academy-clarity',
    name: 'Academy Clarity',
    sector: 'school',
    category: 'education',
    wpSlug: 'omnigrow-academy-clarity',
    tagline: 'Clean admissions, fees & uniform store',
    description: 'Portal-aligned WordPress theme with admissions CTA, fee overview, and WooCommerce uniform shop.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F7F8FA',
    textHex: '#0F172A',
    ctaLabel: 'Apply for Enrolment',
    secondaryCtaLabel: 'View Fees',
    heroKicker: 'Admissions open for next term',
    heroHeading: 'Admissions open for the new academic term',
    heroSubheading: 'Complete your learner enquiry online, review term fees, and order school essentials in minutes.',
    pages: ['Home', 'Admissions', 'Fees & Plans', 'Shop', 'Contact'],
    sampleProducts: [
      { name: 'School Blazer (Senior)', priceZar: 680, priceUgx: 95000, category: 'Uniforms' },
      { name: 'Application Fee', priceZar: 250, priceUgx: 50000, category: 'Admissions' },
      { name: 'Term Stationery Pack', priceZar: 420, priceUgx: 65000, category: 'Supplies' },
    ],
  },
  {
    id: 'school-warm',
    slug: 'omnigrow-foundations-warm',
    name: 'Foundations Warm',
    sector: 'school',
    category: 'education',
    wpSlug: 'omnigrow-foundations-warm',
    tagline: 'Friendly crèche & primary school look',
    description: 'Welcoming layout built for early-years centres, primary schools, and parent handbooks.',
    accentHex: '#1D4ED8',
    surfaceHex: '#F2F6FC',
    textHex: '#0F172A',
    ctaLabel: 'Book a Campus Tour',
    secondaryCtaLabel: 'Explore Classes',
    heroKicker: 'Early years & primary campus',
    heroHeading: 'Where young learners build lasting confidence',
    heroSubheading: 'Explore our classes, aftercare hours, and straightforward fee plans designed for busy families.',
    pages: ['Home', 'Classes', 'Fees', 'Uniform Store', 'Contact'],
    sampleProducts: [
      { name: 'PE Sports Kit', priceZar: 390, priceUgx: 58000, category: 'Uniforms' },
      { name: 'Aftercare Registration', priceZar: 300, priceUgx: 45000, category: 'Admissions' },
      { name: 'Reading Bag Set', priceZar: 180, priceUgx: 28000, category: 'Supplies' },
    ],
  },

  // Salon & Beauty
  {
    id: 'salon-onepage',
    slug: 'omnigrow-salon-onepage',
    name: 'One-Page Booking',
    sector: 'salon',
    category: 'beauty',
    wpSlug: 'omnigrow-salon-onepage',
    isOnePage: true,
    tierLabel: 'Default · Free',
    upgradePriceZar: 0,
    upgradePriceUgx: 0,
    tagline: 'Services, prices, stylists & Book button on one page',
    description: 'Everything a salon needs in one shareable link: service menu with clear prices, stylist highlights, deposit option, and a Book button synced straight to WhatsApp.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F7F8FA',
    textHex: '#0F172A',
    ctaLabel: 'Book & pay deposit',
    secondaryCtaLabel: 'See services',
    heroKicker: 'Online booking open',
    heroHeading: 'Book your next hair appointment online.',
    heroSubheading: 'Browse services and prices, pick your stylist, and confirm your appointment with a quick deposit.',
    pages: ['One-page booking'],
    sampleProducts: [
      { name: 'Knotless Braids', priceZar: 950, priceUgx: 150000, category: 'Braids', kind: 'service', ctaLabel: 'Book & pay deposit' },
      { name: 'Silk Press & Trim', priceZar: 450, priceUgx: 90000, category: 'Styling', kind: 'service', ctaLabel: 'Book & pay deposit' },
      { name: 'Deep Treatment & Mask', priceZar: 320, priceUgx: 65000, category: 'Treatment', kind: 'service', ctaLabel: 'Book & pay deposit' },
    ],
  },
  {
    id: 'salon-atelier',
    slug: 'omnigrow-studio-atelier',
    name: 'Studio Atelier',
    sector: 'salon',
    category: 'beauty',
    wpSlug: 'omnigrow-studio-atelier',
    tierLabel: '5-page upgrade',
    upgradePriceZar: 199,
    upgradePriceUgx: 58000,
    tagline: 'Editorial 5-page booking & retail storefront',
    description: 'Minimalist multi-page salon storefront with service menu, stylist highlights, deposit checkout, and haircare shop.',
    accentHex: '#0F5C4D',
    surfaceHex: '#FAF9F7',
    textHex: '#0F172A',
    ctaLabel: 'Book Appointment',
    secondaryCtaLabel: 'View Services',
    heroKicker: 'Online booking available',
    heroHeading: 'Precision hair & beauty care on your schedule',
    heroSubheading: 'Reserve your chair online, pay deposits directly, and shop stylist-approved home care.',
    pages: ['Home', 'Services', 'Stylists', 'Shop', 'Book Now'],
    sampleProducts: [
      { name: 'Silk Press & Trim', priceZar: 450, priceUgx: 90000, category: 'Styling', kind: 'service', ctaLabel: 'Book now' },
      { name: 'Sulfate-Free Moisture Shampoo', priceZar: 260, priceUgx: 48000, category: 'Haircare', kind: 'product', ctaLabel: 'Add to cart' },
      { name: 'Satin Bonnet & Care Kit', priceZar: 190, priceUgx: 32000, category: 'Accessories', kind: 'product', ctaLabel: 'Add to cart' },
    ],
  },
  {
    id: 'salon-luxe',
    slug: 'omnigrow-chair-glow',
    name: 'Chair & Glow',
    sector: 'salon',
    category: 'beauty',
    wpSlug: 'omnigrow-chair-glow',
    tierLabel: '5-page upgrade',
    upgradePriceZar: 199,
    upgradePriceUgx: 58000,
    tagline: 'Multi-chair & independent stylist 5-page showcase',
    description: 'Ideal for chair-rental collectives where each stylist lists services and sells retail products.',
    accentHex: '#9A3412',
    surfaceHex: '#FCFBF9',
    textHex: '#0F172A',
    ctaLabel: 'Choose a Stylist',
    secondaryCtaLabel: 'Browse Menu',
    heroKicker: 'Independent stylists & chairs',
    heroHeading: 'Your favourite stylists, one effortless booking desk',
    heroSubheading: 'Browse real working days, confirm with a deposit, and pick up salon essentials.',
    pages: ['Home', 'Menu', 'Our Chairs', 'Shop', 'Contact'],
    sampleProducts: [
      { name: 'Braiding Edge Control', priceZar: 145, priceUgx: 26000, category: 'Styling', kind: 'product', ctaLabel: 'Add to cart' },
      { name: 'Gift Voucher', priceZar: 500, priceUgx: 100000, category: 'Vouchers', kind: 'voucher', ctaLabel: 'Buy voucher' },
      { name: 'Weekly Chair Rent Slot', priceZar: 1200, priceUgx: 250000, category: 'Rentals', kind: 'rental', ctaLabel: 'Request chair' },
    ],
  },

  // BnB & Guesthouse
  {
    id: 'bnb-hearth',
    slug: 'omnigrow-lodge-hearth',
    name: 'Lodge & Hearth',
    sector: 'salon',
    category: 'bnb',
    wpSlug: 'omnigrow-lodge-hearth',
    tagline: 'Direct room bookings, suites & breakfast add-ons',
    description: 'Commission-free WordPress & WooCommerce theme built for boutique BnBs, lodges, cottages, and guesthouses.',
    accentHex: '#6B4423',
    surfaceHex: '#FAF6F1',
    textHex: '#1F1612',
    ctaLabel: 'Check Availability',
    secondaryCtaLabel: 'View Rooms',
    heroKicker: 'Direct booking · Best rate guaranteed',
    heroHeading: 'Unwind in comfort, book your stay directly',
    heroSubheading: 'Reserve spacious suites, add breakfast or airport transfers, and avoid third-party OTA commissions.',
    pages: ['Home', 'Rooms & Suites', 'Add-ons', 'Gallery', 'Contact'],
    sampleProducts: [
      { name: 'Garden Suite (Nightly B&B)', priceZar: 1650, priceUgx: 390000, category: 'Rooms' },
      { name: 'Extra Guest Breakfast', priceZar: 185, priceUgx: 42000, category: 'Add-ons' },
      { name: 'Airport Shuttle Transfer', priceZar: 550, priceUgx: 130000, category: 'Transfers' },
    ],
  },
  {
    id: 'bnb-courtyard',
    slug: 'omnigrow-courtyard-suites',
    name: 'Courtyard Suites',
    sector: 'salon',
    category: 'bnb',
    wpSlug: 'omnigrow-courtyard-suites',
    tagline: 'Clean coastal villa & serviced apartment feel',
    description: 'Bright, photo-forward hospitality theme highlighting rooms, amenities, local guides, and direct deposits.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F3F7F6',
    textHex: '#0F172A',
    ctaLabel: 'Reserve a Suite',
    secondaryCtaLabel: 'See Rates',
    heroKicker: 'Boutique stay & self-catering',
    heroHeading: 'Your calm home base for work or weekend escapes',
    heroSubheading: 'Fast Wi-Fi, flexible check-in, curated local experiences, and instant WhatsApp concierge support.',
    pages: ['Home', 'Suites', 'Experiences', 'Shop & Vouchers', 'Directions'],
    sampleProducts: [
      { name: 'Executive King Stay', priceZar: 1350, priceUgx: 310000, category: 'Rooms' },
      { name: 'Late Check-Out Pass (15:00)', priceZar: 350, priceUgx: 85000, category: 'Add-ons' },
      { name: 'Weekend Getaway Voucher', priceZar: 2800, priceUgx: 650000, category: 'Vouchers' },
    ],
  },

  // Travel & Tours
  {
    id: 'travel-horizon',
    slug: 'omnigrow-safari-horizon',
    name: 'Safari Horizon',
    sector: 'salon',
    category: 'travel',
    wpSlug: 'omnigrow-safari-horizon',
    tagline: 'Tour packages, safaris, transfers & deposits',
    description: 'Built for tour operators, travel agencies, and DMCs selling day trips, safaris, and airport shuttles.',
    accentHex: '#B45309',
    surfaceHex: '#FDF8F2',
    textHex: '#23180F',
    ctaLabel: 'Plan Your Trip',
    secondaryCtaLabel: 'Explore Tours',
    heroKicker: 'Guided adventures & private transfers',
    heroHeading: 'Unforgettable journeys curated by local experts',
    heroSubheading: 'Browse itineraries, lock in seats with flexible deposits, and receive instant departure updates on WhatsApp.',
    pages: ['Home', 'Tour Packages', 'Transfers', 'Gallery', 'Enquire'],
    sampleProducts: [
      { name: 'Full-Day Cultural Tour', priceZar: 1450, priceUgx: 320000, category: 'Tours' },
      { name: 'Private Airport Transfer', priceZar: 650, priceUgx: 150000, category: 'Transfers' },
      { name: '3-Day Safari Deposit', priceZar: 4800, priceUgx: 1100000, category: 'Packages' },
    ],
  },
  {
    id: 'travel-wayfarer',
    slug: 'omnigrow-wayfarer-tours',
    name: 'Wayfarer Tours',
    sector: 'salon',
    category: 'travel',
    wpSlug: 'omnigrow-wayfarer-tours',
    tagline: 'Modern coastal excursions & corporate shuttles',
    description: 'Crisp travel storefront designed for high-resolution destination photos and quick itinerary enquiries.',
    accentHex: '#1D4ED8',
    surfaceHex: '#F2F6FC',
    textHex: '#0F172A',
    ctaLabel: 'Book Departure',
    secondaryCtaLabel: 'View Packages',
    heroKicker: 'Small-group & custom itineraries',
    heroHeading: 'Seamless travel planning from pickup to return',
    heroSubheading: 'Transparent per-person rates, experienced field guides, and secure online booking deposits.',
    pages: ['Home', 'Itineraries', 'Fleet & Guides', 'Shop', 'Contact'],
    sampleProducts: [
      { name: 'Coastal Day Excursion', priceZar: 980, priceUgx: 220000, category: 'Tours' },
      { name: 'Group Shuttle Hire', priceZar: 3200, priceUgx: 750000, category: 'Transfers' },
      { name: 'Travel Gift Voucher', priceZar: 1500, priceUgx: 350000, category: 'Vouchers' },
    ],
  },

  // Events & Ticketing
  {
    id: 'events-stage',
    slug: 'omnigrow-stage-pass',
    name: 'Stage & Pass',
    sector: 'salon',
    category: 'events_ticketing',
    wpSlug: 'omnigrow-stage-pass',
    tagline: 'Concerts, festivals, VIP passes & sponsors',
    description: 'High-impact event & box-office theme with ticket tiers, speaker/artist highlights, and sponsor inquiries.',
    accentHex: '#BE123C',
    surfaceHex: '#FFF5F6',
    textHex: '#111827',
    ctaLabel: 'Get Tickets',
    secondaryCtaLabel: 'View Lineup',
    heroKicker: 'Tickets selling fast · QR entry',
    heroHeading: 'Secure your seat for our flagship live experience',
    heroSubheading: 'Choose Early Bird, General Admission, or VIP Hospitality passes with instant digital ticket confirmation.',
    pages: ['Home', 'Tickets', 'Lineup & Venue', 'Sponsors', 'Contact'],
    sampleProducts: [
      { name: 'Early Bird Ticket', priceZar: 180, priceUgx: 40000, category: 'Tickets' },
      { name: 'General Admission Pass', priceZar: 290, priceUgx: 65000, category: 'Tickets' },
      { name: 'VIP Hospitality Pass', priceZar: 1100, priceUgx: 250000, category: 'VIP' },
    ],
  },
  {
    id: 'events-summit',
    slug: 'omnigrow-summit-house',
    name: 'Summit House',
    sector: 'salon',
    category: 'events_ticketing',
    wpSlug: 'omnigrow-summit-house',
    tagline: 'Conferences, workshops & exhibitor booth sales',
    description: 'Clean executive layout for business summits, trade shows, training workshops, and sponsor packages.',
    accentHex: '#111827',
    surfaceHex: '#F8FAFC',
    textHex: '#090D16',
    ctaLabel: 'Register Now',
    secondaryCtaLabel: 'Sponsor Deck',
    heroKicker: 'Annual conference & expo',
    heroHeading: 'Connect leaders, ideas, and partners on one stage',
    heroSubheading: 'Register delegates online, reserve exhibitor booths, and streamline check-in with QR passes.',
    pages: ['Home', 'Agenda', 'Passes', 'Exhibitors', 'Contact'],
    sampleProducts: [
      { name: 'Delegate Pass', priceZar: 750, priceUgx: 180000, category: 'Tickets' },
      { name: 'Exhibitor Booth (3x3m)', priceZar: 3500, priceUgx: 850000, category: 'Booths' },
      { name: 'Gold Sponsor Package', priceZar: 15000, priceUgx: 3600000, category: 'Sponsorship' },
    ],
  },

  // NGO & Non-Profit
  {
    id: 'ngo-commons',
    slug: 'omnigrow-impact-commons',
    name: 'Impact Commons',
    sector: 'school',
    category: 'ngo',
    wpSlug: 'omnigrow-impact-commons',
    tagline: 'Donations, grant pledges, programs & impact stories',
    description: 'Trust-focused theme for charities, community NGOs, and foundations collecting recurring pledges and partner enquiries.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F3F7F6',
    textHex: '#0F172A',
    ctaLabel: 'Donate / Pledge',
    secondaryCtaLabel: 'Our Programs',
    heroKicker: 'Registered community non-profit',
    heroHeading: 'Building lasting community impact together',
    heroSubheading: 'Support verified local initiatives through monthly pledges, grant sponsorships, or volunteer participation.',
    pages: ['Home', 'Programs', 'Impact', 'Donate', 'Contact'],
    sampleProducts: [
      { name: 'Monthly Impact Supporter', priceZar: 350, priceUgx: 85000, category: 'Donations' },
      { name: 'Program Sponsorship Pack', priceZar: 5000, priceUgx: 1200000, category: 'Grants' },
      { name: 'Annual Gala Seat', priceZar: 1200, priceUgx: 280000, category: 'Fundraising' },
    ],
  },
  {
    id: 'ngo-steward',
    slug: 'omnigrow-steward-foundation',
    name: 'Steward Foundation',
    sector: 'school',
    category: 'ngo',
    wpSlug: 'omnigrow-steward-foundation',
    tagline: 'Warm advocacy & donor reporting layout',
    description: 'Editorial non-profit showcase highlighting transparency, beneficiary stories, and tax-exempt giving.',
    accentHex: '#B45309',
    surfaceHex: '#FDF8F2',
    textHex: '#23180F',
    ctaLabel: 'Support Our Mission',
    secondaryCtaLabel: 'Partner With Us',
    heroKicker: 'Transparent · Tax-exempt giving',
    heroHeading: 'Every pledge fuels measurable local progress',
    heroSubheading: 'Explore our active field programs, view governance commitments, and join our donor community.',
    pages: ['Home', 'About', 'Reports', 'Support', 'Contact'],
    sampleProducts: [
      { name: 'Sponsor a Workshop', priceZar: 1500, priceUgx: 350000, category: 'Donations' },
      { name: 'Community Starter Kit', priceZar: 650, priceUgx: 150000, category: 'Support' },
      { name: 'Corporate Partner Tier', priceZar: 10000, priceUgx: 2400000, category: 'Partnerships' },
    ],
  },

  // Hospitality & Dining
  {
    id: 'hospitality-vine',
    slug: 'omnigrow-table-vine',
    name: 'Table & Vine',
    sector: 'salon',
    category: 'hospitality',
    wpSlug: 'omnigrow-table-vine',
    tagline: 'Restaurant reservations, menus & private dining',
    description: 'Warm dining theme for restaurants, cafés, caterers, and lounges with table bookings and vouchers.',
    accentHex: '#6B4423',
    surfaceHex: '#FAF6F1',
    textHex: '#1F1612',
    ctaLabel: 'Reserve a Table',
    secondaryCtaLabel: 'View Menu',
    heroKicker: 'Seasonal kitchen & private events',
    heroHeading: 'Thoughtful plates, warm hospitality, every evening',
    heroSubheading: 'Book your table online, inquire about private dining rooms, or send a digital dining voucher.',
    pages: ['Home', 'Menu', 'Private Dining', 'Gift Shop', 'Hours & Map'],
    sampleProducts: [
      { name: 'Chef’s Tasting Voucher', priceZar: 950, priceUgx: 220000, category: 'Vouchers' },
      { name: 'Artisan Coffee Beans (500g)', priceZar: 210, priceUgx: 48000, category: 'Pantry' },
      { name: 'Private Table Deposit', priceZar: 500, priceUgx: 120000, category: 'Bookings' },
    ],
  },
  {
    id: 'hospitality-bistro',
    slug: 'omnigrow-bistro-craft',
    name: 'Bistro Craft',
    sector: 'salon',
    category: 'hospitality',
    wpSlug: 'omnigrow-bistro-craft',
    tagline: 'Modern eatery, catering & takeaway orders',
    description: 'Clean photo-led storefront for bakeries, bistros, and catering teams selling platters online.',
    accentHex: '#111827',
    surfaceHex: '#F8FAFC',
    textHex: '#090D16',
    ctaLabel: 'Order or Book',
    secondaryCtaLabel: 'Catering Menu',
    heroKicker: 'Dine-in · Catering · Takeaways',
    heroHeading: 'Crafted daily for gatherings big and small',
    heroSubheading: 'Order celebration platters, reserve a booth, or schedule office catering directly online.',
    pages: ['Home', 'Order Online', 'Catering', 'Gallery', 'Contact'],
    sampleProducts: [
      { name: 'Breakfast Platter (Serves 8)', priceZar: 680, priceUgx: 160000, category: 'Catering' },
      { name: 'Artisan Pastry Box', priceZar: 320, priceUgx: 75000, category: 'Bakery' },
      { name: 'Dining Gift Card', priceZar: 400, priceUgx: 95000, category: 'Vouchers' },
    ],
  },

  // Health / Clinic & Wellness
  {
    id: 'health-calm',
    slug: 'omnigrow-calm-clinic',
    name: 'Calm Clinic',
    sector: 'salon',
    category: 'health',
    wpSlug: 'omnigrow-calm-clinic',
    tagline: 'Practitioners, consultations & patient intake',
    description: 'Reassuring healthcare & wellness theme built for clinics, physios, therapists, and dental practices.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F3F7F6',
    textHex: '#0F172A',
    ctaLabel: 'Book Consultation',
    secondaryCtaLabel: 'Our Services',
    heroKicker: 'Compassionate care · Easy booking',
    heroHeading: 'Modern care centred around every patient',
    heroSubheading: 'Schedule appointments online, complete digital consent forms before arrival, and manage follow-ups with ease.',
    pages: ['Home', 'Treatments', 'Practitioners', 'Wellness Shop', 'Contact'],
    sampleProducts: [
      { name: 'Initial Consultation Deposit', priceZar: 450, priceUgx: 110000, category: 'Bookings' },
      { name: 'Wellness Care Pack', priceZar: 380, priceUgx: 90000, category: 'Shop' },
      { name: 'Recovery Therapy Voucher', priceZar: 650, priceUgx: 150000, category: 'Vouchers' },
    ],
  },
  {
    id: 'health-studio',
    slug: 'omnigrow-care-studio',
    name: 'Care Studio',
    sector: 'salon',
    category: 'health',
    wpSlug: 'omnigrow-care-studio',
    tagline: 'Serene wellness spa & holistic practice',
    description: 'Soft, airy theme ideal for wellness studios, nutritionists, and holistic therapy centres.',
    accentHex: '#1D4ED8',
    surfaceHex: '#F2F6FC',
    textHex: '#0F172A',
    ctaLabel: 'Schedule Session',
    secondaryCtaLabel: 'View Rates',
    heroKicker: 'Private consultations & wellness plans',
    heroHeading: 'Restorative care designed for everyday balance',
    heroSubheading: 'Book in-person or virtual sessions, pick your practitioner, and browse trusted wellness essentials.',
    pages: ['Home', 'Programs', 'Team', 'Store', 'Contact'],
    sampleProducts: [
      { name: 'Wellness Assessment', priceZar: 550, priceUgx: 130000, category: 'Sessions' },
      { name: 'Supplement Starter Bundle', priceZar: 490, priceUgx: 115000, category: 'Wellness' },
      { name: 'Gift of Wellness Card', priceZar: 750, priceUgx: 175000, category: 'Vouchers' },
    ],
  },

  // Consulting & Agency
  {
    id: 'consulting-apex',
    slug: 'omnigrow-apex-advisory',
    name: 'Apex Advisory',
    sector: 'school',
    category: 'consulting',
    wpSlug: 'omnigrow-apex-advisory',
    tagline: 'Retainers, discovery calls & client onboarding',
    description: 'Executive WordPress theme for consultancies, accounting firms, coaches, and creative agencies.',
    accentHex: '#111827',
    surfaceHex: '#F8FAFC',
    textHex: '#090D16',
    ctaLabel: 'Book Discovery Call',
    secondaryCtaLabel: 'Our Services',
    heroKicker: 'Advisory · Strategy · Execution',
    heroHeading: 'Clear strategy and measurable growth for ambitious teams',
    heroSubheading: 'Explore advisory retainers, download client resources, and book a scoping call directly into our calendar.',
    pages: ['Home', 'Services', 'Case Studies', 'Resources', 'Contact'],
    sampleProducts: [
      { name: 'Strategy Audit Session', priceZar: 2500, priceUgx: 580000, category: 'Advisory' },
      { name: 'Monthly Growth Retainer', priceZar: 9500, priceUgx: 2200000, category: 'Retainers' },
      { name: 'Playbook & Templates Pack', priceZar: 650, priceUgx: 150000, category: 'Digital' },
    ],
  },
  {
    id: 'consulting-brief',
    slug: 'omnigrow-studio-brief',
    name: 'Studio Brief',
    sector: 'school',
    category: 'consulting',
    wpSlug: 'omnigrow-studio-brief',
    tagline: 'Boutique agency & portfolio storefront',
    description: 'Editorial serif-ready theme for design studios, legal practices, and specialist consultants.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F3F7F6',
    textHex: '#0F172A',
    ctaLabel: 'Start a Project',
    secondaryCtaLabel: 'View Packages',
    heroKicker: 'Client portal & fast onboarding',
    heroHeading: 'Focused expertise tailored to your business goals',
    heroSubheading: 'From one-off diagnostics to ongoing retainers, onboard smoothly with digital contracts and clear invoicing.',
    pages: ['Home', 'Expertise', 'Packages', 'Insights', 'Contact'],
    sampleProducts: [
      { name: 'Discovery Workshop', priceZar: 1800, priceUgx: 420000, category: 'Workshops' },
      { name: 'Brand & Ops Blueprint', priceZar: 6500, priceUgx: 1500000, category: 'Packages' },
      { name: 'Office Hours Pass (2 hr)', priceZar: 1200, priceUgx: 280000, category: 'Advisory' },
    ],
  },

  // Custom Sector
  {
    id: 'custom-modern',
    slug: 'omnigrow-custom-commerce',
    name: 'Modern Commerce',
    sector: 'school',
    category: 'custom',
    wpSlug: 'omnigrow-custom-commerce',
    tagline: 'Flexible business & WooCommerce starter',
    description: 'Clean general-purpose starter ready for any sector with full customization of copy, colors, sections, and images.',
    accentHex: '#0F5C4D',
    surfaceHex: '#F7F8FA',
    textHex: '#0F172A',
    ctaLabel: 'Get Started',
    secondaryCtaLabel: 'Explore Offerings',
    heroKicker: 'Online enquiries & direct checkout',
    heroHeading: 'Welcome to your tailored online storefront',
    heroSubheading: 'Showcase your offerings, capture qualified enquiries directly into your CRM, and sell products or vouchers online.',
    pages: ['Home', 'Offerings', 'Shop', 'About', 'Contact'],
    sampleProducts: [
      { name: 'Standard Service Package', priceZar: 500, priceUgx: 120000, category: 'Services' },
      { name: 'Booking Deposit', priceZar: 250, priceUgx: 60000, category: 'Bookings' },
      { name: 'Gift Voucher', priceZar: 750, priceUgx: 180000, category: 'Vouchers' },
    ],
  },
];

export const TLD_OPTIONS: {
  tld: string;
  label: string;
  price: Record<CountryCode, number>;
}[] = [
  { tld: '.co.za', label: 'South Africa business', price: { ZA: 99, UG: 25000 } },
  { tld: '.org.za', label: 'School / NPO', price: { ZA: 99, UG: 25000 } },
  { tld: '.ac.ug', label: 'Uganda education', price: { ZA: 240, UG: 85000 } },
  { tld: '.co.ug', label: 'Uganda business', price: { ZA: 240, UG: 85000 } },
  { tld: '.com', label: 'International', price: { ZA: 249, UG: 58000 } },
];

export function resolveSectorCategory(
  sector: Sector,
  explicitCategory?: string | null
): SectorTemplateCategory {
  const valid: SectorTemplateCategory[] = [
    'travel',
    'bnb',
    'ngo',
    'events_ticketing',
    'education',
    'beauty',
    'hospitality',
    'health',
    'consulting',
    'custom',
  ];
  if (explicitCategory && valid.includes(explicitCategory as SectorTemplateCategory)) {
    return explicitCategory as SectorTemplateCategory;
  }
  return sector === 'school' ? 'education' : 'beauty';
}

export function getThemesForSector(
  sector: Sector,
  category?: string | null
): StarterTheme[] {
  const resolved = resolveSectorCategory(sector, category);
  const byCategory = STARTER_THEMES.filter((t) => t.category === resolved);
  if (byCategory.length > 0) return byCategory;
  const bySector = STARTER_THEMES.filter((t) => t.sector === sector);
  return bySector.length > 0 ? bySector : [STARTER_THEMES[0]];
}

export function getAllStarterThemes(): StarterTheme[] {
  return STARTER_THEMES;
}

export function getSectorCopyPack(
  sector: Sector,
  category?: string | null,
  terminology?: Partial<SectorTemplateTerminology>
): SectorCopyPack {
  const resolved = resolveSectorCategory(sector, category);
  const offeringWord = terminology?.offeringLabel || 'Offerings';
  const customerWord = terminology?.customerLabel || 'Customer';

  switch (resolved) {
    case 'bnb':
      return {
        category: 'bnb',
        sectorLabel: 'BnB & Guesthouse',
        badgeText: 'Direct booking open',
        navOfferingsLabel: 'Rooms & Rates',
        navDirectoryLabel: 'Suites',
        navShopLabel: 'Add-ons & Vouchers',
        navContactLabel: 'Location & Check-in',
        portalLabel: 'Guest portal',
        glanceTitle: 'Suites & nightly rates',
        shopHeading: 'Stay add-ons & gift vouchers',
        shopSubheading: 'Enhance your visit with breakfast upgrades, transfers, or late check-out.',
        enquiryHeading: 'Request a room reservation',
        enquirySubheading: 'Share your preferred check-in dates and guest count. We confirm availability fast on WhatsApp.',
        nameFieldLabel: 'Guest full name',
        referenceFieldLabel: 'Check-in / check-out dates & room type',
        trustItems: [
          { title: 'Best direct rate', detail: 'Zero third-party booking commissions.' },
          { title: 'Flexible check-in', detail: 'Instant WhatsApp host arrival updates.' },
          { title: 'Secure deposits', detail: 'Pay by card, EFT, or Mobile Money.' },
        ],
        aboutHeading: 'Thoughtful comfort, warm local hosting',
        aboutBody: 'Whether you are visiting for business or a quiet weekend getaway, our suites offer serene interiors, hearty morning breakfasts, and attentive personal service.',
        galleryHeading: 'Rooms, courtyard & guest spaces',
        footerTagline: 'Direct bookings & guest concierge',
        whatsappGreeting: 'Hello! I saw your website and would like to check room availability.',
        defaultGlanceItems: [
          { id: 'bnb-1', title: 'Standard Room (B&B)', meta: '2 guests · Breakfast included', priceZar: 1150, priceUgx: 260000 },
          { id: 'bnb-2', title: 'Garden Suite (B&B)', meta: '2 guests · Patio & lounge', priceZar: 1650, priceUgx: 390000 },
          { id: 'bnb-3', title: 'Family Cottage', meta: '4 guests · Self-catering', priceZar: 2200, priceUgx: 520000 },
        ],
        sampleGalleryCaptions: ['Garden Suite interior', 'Morning breakfast patio', 'Courtyard & pool area'],
        pluginStatusText: 'Direct room reservations open',
      };
    case 'travel':
      return {
        category: 'travel',
        sectorLabel: 'Travel & Tours',
        badgeText: 'Tours & transfers open',
        navOfferingsLabel: 'Tours',
        navDirectoryLabel: 'Guides & Fleet',
        navShopLabel: 'Packages',
        navContactLabel: 'Plan a Trip',
        portalLabel: 'Traveller portal',
        glanceTitle: 'Popular tours & transfers',
        shopHeading: 'Packages, deposits & vouchers',
        shopSubheading: 'Reserve your departure slot online with instant deposit confirmation.',
        enquiryHeading: 'Request a custom itinerary',
        enquirySubheading: 'Tell us your travel dates, group size, and must-see stops. Our guides reply directly on WhatsApp.',
        nameFieldLabel: 'Traveller full name',
        referenceFieldLabel: 'Preferred tour, dates & group size',
        trustItems: [
          { title: 'Local expert guides', detail: 'Curated routes and trusted transfers.' },
          { title: 'Flexible deposits', detail: 'Lock in seats and settle balance before departure.' },
          { title: 'Live trip support', detail: 'Real-time updates via WhatsApp.' },
        ],
        aboutHeading: 'Local insight behind every itinerary',
        aboutBody: 'We craft small-group tours, airport transfers, and multi-day safari escapes backed by reliable vehicles, experienced guides, and responsive guest care.',
        galleryHeading: 'Destinations & recent departures',
        footerTagline: 'Curated tours, safaris & transfers',
        whatsappGreeting: 'Hi! I saw your website and would like to enquire about a tour package.',
        defaultGlanceItems: [
          { id: 'trv-1', title: 'Full-Day Cultural Tour', meta: '8 hours · Lunch stop included', priceZar: 1450, priceUgx: 320000 },
          { id: 'trv-2', title: 'Private Airport Transfer', meta: 'Meet & greet · One way', priceZar: 650, priceUgx: 150000 },
          { id: 'trv-3', title: '3-Day Safari Deposit', meta: 'Per traveller · Guided drives', priceZar: 4800, priceUgx: 1100000 },
        ],
        sampleGalleryCaptions: ['Safari game drive', 'City heritage route', 'Private shuttle fleet'],
        pluginStatusText: 'Online tour bookings & deposits open',
      };
    case 'events_ticketing':
      return {
        category: 'events_ticketing',
        sectorLabel: 'Events & Ticketing',
        badgeText: 'Tickets on sale now',
        navOfferingsLabel: 'Tickets',
        navDirectoryLabel: 'Venue & Lineup',
        navShopLabel: 'Box Office',
        navContactLabel: 'Sponsors',
        portalLabel: 'Attendee portal',
        glanceTitle: 'Ticket tiers & passes',
        shopHeading: 'Online box office & sponsor packs',
        shopSubheading: 'Purchase passes securely and receive digital QR confirmation.',
        enquiryHeading: 'Reserve group tickets or sponsor a stage',
        enquirySubheading: 'Need bulk passes, an exhibitor booth, or VIP table hosting? Send your request below.',
        nameFieldLabel: 'Attendee / sponsor name',
        referenceFieldLabel: 'Ticket tier, quantity or booth interest',
        trustItems: [
          { title: 'Instant QR passes', detail: 'Fast mobile check-in at the gate.' },
          { title: 'Verified checkout', detail: 'Pay safely via card, EFT, or Mobile Money.' },
          { title: 'Sponsor concierge', detail: 'Direct support for exhibitors & VIP guests.' },
        ],
        aboutHeading: 'Built for unforgettable live moments',
        aboutBody: 'From flagship conferences to intimate concerts and community festivals, we bring venues, talent, and audiences together with smooth online ticketing.',
        galleryHeading: 'Venue highlights & past editions',
        footerTagline: 'Live events, tickets & sponsor partnerships',
        whatsappGreeting: 'Hi! I saw your event site and have a question about tickets.',
        defaultGlanceItems: [
          { id: 'evt-1', title: 'Early Bird Ticket', meta: 'Limited allocation · Full day', priceZar: 180, priceUgx: 40000 },
          { id: 'evt-2', title: 'General Admission', meta: 'Main stage & expo access', priceZar: 290, priceUgx: 65000 },
          { id: 'evt-3', title: 'VIP Hospitality Pass', meta: 'Priority lounge & seating', priceZar: 1100, priceUgx: 250000 },
        ],
        sampleGalleryCaptions: ['Main stage atmosphere', 'VIP networking lounge', 'Exhibitor hall'],
        pluginStatusText: 'Online tickets & sponsor requests open',
      };
    case 'ngo':
      return {
        category: 'ngo',
        sectorLabel: 'NGO & Non-Profit',
        badgeText: 'Pledges & partnerships open',
        navOfferingsLabel: 'Programs',
        navDirectoryLabel: 'Impact',
        navShopLabel: 'Donate',
        navContactLabel: 'Get Involved',
        portalLabel: 'Donor portal',
        glanceTitle: 'Ways to support',
        shopHeading: 'Donations, grants & sponsorship tiers',
        shopSubheading: 'Every contribution directly supports verified local initiatives.',
        enquiryHeading: 'Partner or volunteer with us',
        enquirySubheading: 'Connect with our team regarding corporate grants, community visits, or volunteer cohorts.',
        nameFieldLabel: 'Your full name / organisation',
        referenceFieldLabel: 'Program, grant tier or volunteer interest',
        trustItems: [
          { title: 'Transparent reporting', detail: 'Clear receipts and annual impact briefs.' },
          { title: 'Tax-exempt giving', detail: 'Structured pledges and sponsor packs.' },
          { title: 'Community led', detail: 'Direct local delivery and consent safeguards.' },
        ],
        aboutHeading: 'Accountable, community-first stewardship',
        aboutBody: 'We work hand in hand with local educators, youth leaders, and families to deliver sustainable programs backed by measurable outcomes and full governance transparency.',
        galleryHeading: 'Field programs & community stories',
        footerTagline: 'Verified non-profit programs & donor care',
        whatsappGreeting: 'Hello! I saw your website and would like to learn about supporting your programs.',
        defaultGlanceItems: [
          { id: 'ngo-1', title: 'Monthly Impact Supporter', meta: 'Recurring pledge · Tax-exempt', priceZar: 350, priceUgx: 85000 },
          { id: 'ngo-2', title: 'Sponsor a Workshop', meta: 'Full beneficiary cohort', priceZar: 1500, priceUgx: 350000 },
          { id: 'ngo-3', title: 'Program Sponsorship Pack', meta: 'Quarterly impact report', priceZar: 5000, priceUgx: 1200000 },
        ],
        sampleGalleryCaptions: ['Community workshop', 'Volunteer outreach day', 'Beneficiary milestone'],
        pluginStatusText: 'Donations & partner enquiries open',
      };
    case 'hospitality':
      return {
        category: 'hospitality',
        sectorLabel: 'Hospitality & Dining',
        badgeText: 'Reservations open',
        navOfferingsLabel: 'Menu',
        navDirectoryLabel: 'Private Dining',
        navShopLabel: 'Order & Vouchers',
        navContactLabel: 'Hours & Location',
        portalLabel: 'Guest portal',
        glanceTitle: 'Signature dishes & packages',
        shopHeading: 'Pantry, platters & gift cards',
        shopSubheading: 'Order celebration platters, takeaway favourites, or digital dining vouchers.',
        enquiryHeading: 'Reserve a table or event',
        enquirySubheading: 'Share your date, party size, and any dietary requirements for fast confirmation.',
        nameFieldLabel: 'Guest name',
        referenceFieldLabel: 'Date, time & party size',
        trustItems: [
          { title: 'Fresh seasonal menus', detail: 'Locally sourced ingredients daily.' },
          { title: 'Private dining ready', detail: 'Group menus and celebration setups.' },
          { title: 'Easy deposits', detail: 'Confirm group bookings online.' },
        ],
        aboutHeading: 'Crafted around great food and good company',
        aboutBody: 'From morning coffee and artisanal pastries to lively evening dinners and private events, our kitchen celebrates bold local flavours served with warmth.',
        galleryHeading: 'From our kitchen & dining room',
        footerTagline: 'Reservations, catering & gift vouchers',
        whatsappGreeting: 'Hi! I would like to reserve a table or ask about catering.',
        defaultGlanceItems: [
          { id: 'hos-1', title: 'Chef’s Tasting Menu', meta: 'Per guest · Seasonal 4-course', priceZar: 495, priceUgx: 115000 },
          { id: 'hos-2', title: 'Breakfast Platter', meta: 'Serves 8 · Fresh baked', priceZar: 680, priceUgx: 160000 },
          { id: 'hos-3', title: 'Private Table Deposit', meta: 'Groups of 6+', priceZar: 500, priceUgx: 120000 },
        ],
        sampleGalleryCaptions: ['Signature plated dish', 'Warm dining interior', 'Catering spread'],
        pluginStatusText: 'Table bookings & catering open',
      };
    case 'health':
      return {
        category: 'health',
        sectorLabel: 'Clinic & Wellness',
        badgeText: 'Accepting appointments',
        navOfferingsLabel: 'Treatments',
        navDirectoryLabel: 'Practitioners',
        navShopLabel: 'Wellness Shop',
        navContactLabel: 'Clinic Info',
        portalLabel: 'Patient portal',
        glanceTitle: 'Consultations & treatments',
        shopHeading: 'Wellness essentials & vouchers',
        shopSubheading: 'Practitioner-approved care products and consultation deposits.',
        enquiryHeading: 'Request an appointment',
        enquirySubheading: 'Submit your details with privacy consent and our reception team will confirm your time slot.',
        nameFieldLabel: 'Patient full name',
        referenceFieldLabel: 'Treatment or practitioner preference',
        trustItems: [
          { title: 'Qualified practitioners', detail: 'Evidence-based personal care plans.' },
          { title: 'Digital consent', detail: 'Private, compliant pre-visit intake.' },
          { title: 'Smooth follow-ups', detail: 'SMS and WhatsApp appointment reminders.' },
        ],
        aboutHeading: 'Calm, attentive care at every step',
        aboutBody: 'We combine modern clinical standards with unhurried consultations so every patient leaves with clarity, confidence, and a practical wellness plan.',
        galleryHeading: 'Our practice & treatment rooms',
        footerTagline: 'Private appointments & patient care',
        whatsappGreeting: 'Hello! I would like to book a consultation.',
        defaultGlanceItems: [
          { id: 'hlt-1', title: 'Initial Consultation', meta: '60 min · Full assessment', priceZar: 650, priceUgx: 150000 },
          { id: 'hlt-2', title: 'Follow-up Session', meta: '30 min · Progress review', priceZar: 380, priceUgx: 90000 },
          { id: 'hlt-3', title: 'Wellness Care Plan', meta: 'Tailored program', priceZar: 1200, priceUgx: 280000 },
        ],
        sampleGalleryCaptions: ['Reception & lounge', 'Treatment suite', 'Wellness essentials'],
        pluginStatusText: 'Online consultations open',
      };
    case 'consulting':
      return {
        category: 'consulting',
        sectorLabel: 'Consulting & Agency',
        badgeText: 'Taking new clients',
        navOfferingsLabel: 'Services',
        navDirectoryLabel: 'Work',
        navShopLabel: 'Packages',
        navContactLabel: 'Book a Call',
        portalLabel: 'Client portal',
        glanceTitle: 'Advisory packages & retainers',
        shopHeading: 'Workshops, audits & digital resources',
        shopSubheading: 'Purchase fixed-scope audits or book scoping deposits online.',
        enquiryHeading: 'Start a project conversation',
        enquirySubheading: 'Outline your goals and timeline and our lead consultant will respond within one business day.',
        nameFieldLabel: 'Your name & company',
        referenceFieldLabel: 'Service area or project scope',
        trustItems: [
          { title: 'Clear scope & fees', detail: 'Fixed packages and transparent retainers.' },
          { title: 'Senior-led delivery', detail: 'Hands-on collaboration from kickoff to launch.' },
          { title: 'Digital onboarding', detail: 'Contracts, e-sign, and invoicing in one place.' },
        ],
        aboutHeading: 'Practical expertise that drives outcomes',
        aboutBody: 'We partner with founders, executives, and growing teams to simplify operations, sharpen positioning, and execute high-impact initiatives on schedule.',
        galleryHeading: 'Selected work & workshops',
        footerTagline: 'Advisory, strategy & client delivery',
        whatsappGreeting: 'Hi! I would like to book a discovery call.',
        defaultGlanceItems: [
          { id: 'con-1', title: 'Discovery Workshop', meta: '2 hours · Action roadmap', priceZar: 1800, priceUgx: 420000 },
          { id: 'con-2', title: 'Strategy Audit', meta: 'Fixed-scope diagnostic', priceZar: 4500, priceUgx: 1050000 },
          { id: 'con-3', title: 'Monthly Retainer', meta: 'Ongoing advisory support', priceZar: 9500, priceUgx: 2200000 },
        ],
        sampleGalleryCaptions: ['Executive strategy session', 'Client workshop', 'Project showcase'],
        pluginStatusText: 'Client enquiries & discovery calls open',
      };
    case 'education':
      return {
        category: 'education',
        sectorLabel: 'School & Education',
        badgeText: 'Admissions open',
        navOfferingsLabel: 'Fees & Plans',
        navDirectoryLabel: 'Classes',
        navShopLabel: 'School Shop',
        navContactLabel: 'Contact',
        portalLabel: 'Parent portal',
        glanceTitle: 'Term fees at a glance',
        shopHeading: 'Uniform & stationery store',
        shopSubheading: 'Order application packs, uniforms, and term supplies directly online.',
        enquiryHeading: 'Submit an enrolment enquiry',
        enquirySubheading: 'Complete this form to register your interest. Our admissions desk follows up on WhatsApp.',
        nameFieldLabel: 'Learner & guardian name',
        referenceFieldLabel: 'Preferred grade / fee plan',
        trustItems: [
          { title: 'Transparent term fees', detail: 'Synced directly with admissions and billing.' },
          { title: 'Direct EFT & Mobile Money', detail: 'Payments settle straight into your school account.' },
          { title: 'POPIA / DPPA ready', detail: 'Consent captured cleanly on every enquiry.' },
        ],
        aboutHeading: 'Partnering with families for lasting excellence',
        aboutBody: 'We combine structured academics, attentive educators, and clear parent communication so every learner thrives from day one.',
        galleryHeading: 'Campus life & classrooms',
        footerTagline: 'Admissions, term fees & parent updates',
        whatsappGreeting: 'Hello! I saw your website and would like admissions details.',
        defaultGlanceItems: [
          { id: 'edu-1', title: 'Day Tuition Plan', meta: 'Per term · Core curriculum', priceZar: 2800, priceUgx: 550000 },
          { id: 'edu-2', title: 'Aftercare Add-on', meta: 'Monthly option', priceZar: 750, priceUgx: 150000 },
          { id: 'edu-3', title: 'Uniform Starter Pack', meta: 'Once-off kit', priceZar: 680, priceUgx: 95000 },
        ],
        sampleGalleryCaptions: ['Modern classrooms', 'Outdoor play & sports', 'Campus community'],
        pluginStatusText: 'Admissions & fee queries open',
      };
    case 'beauty':
      return {
        category: 'beauty',
        sectorLabel: 'Salon & Beauty',
        badgeText: 'Online booking',
        navOfferingsLabel: 'Services',
        navDirectoryLabel: 'Stylists',
        navShopLabel: 'Shop',
        navContactLabel: 'Contact',
        portalLabel: 'Client portal',
        glanceTitle: 'Popular services',
        shopHeading: 'Haircare, treatments & vouchers',
        shopSubheading: 'Reserve your slot with a deposit or shop stylist-approved essentials.',
        enquiryHeading: 'Reserve your appointment',
        enquirySubheading: 'Send your booking request and our reception team will confirm your slot on WhatsApp.',
        nameFieldLabel: 'Your full name',
        referenceFieldLabel: 'Service or stylist preference',
        trustItems: [
          { title: 'Instant WhatsApp updates', detail: 'Fast confirmations and appointment reminders.' },
          { title: 'Direct deposits & card pay', detail: 'Hold your chair seamlessly online.' },
          { title: 'Approved home care', detail: 'Pick up stylist-trusted products in studio.' },
        ],
        aboutHeading: 'Craft, care, and confidence in every chair',
        aboutBody: 'Our stylists specialise in healthy haircare, protective styling, and precision finishes tailored to your schedule and personal look.',
        galleryHeading: 'Latest looks from our chairs',
        footerTagline: 'Appointments, stylists & haircare store',
        whatsappGreeting: 'Hi! I saw your website and would like to book an appointment.',
        defaultGlanceItems: [
          { id: 'sal-1', title: 'Silk Press & Trim', meta: '90 min · Wash & blow-out', priceZar: 450, priceUgx: 90000 },
          { id: 'sal-2', title: 'Knotless Braids', meta: '180 min · Waist length', priceZar: 950, priceUgx: 150000 },
          { id: 'sal-3', title: 'Treatment & Mask', meta: '45 min · Deep repair', priceZar: 320, priceUgx: 65000 },
        ],
        sampleGalleryCaptions: ['Signature styling finish', 'Braiding studio bay', 'Home-care shelf'],
        pluginStatusText: 'Online bookings open',
      };
    default:
      return {
        category: 'custom',
        sectorLabel: 'Business Storefront',
        badgeText: 'Open for enquiries',
        navOfferingsLabel: offeringWord,
        navDirectoryLabel: 'About',
        navShopLabel: 'Shop',
        navContactLabel: 'Contact',
        portalLabel: `${customerWord} portal`,
        glanceTitle: `Popular ${offeringWord.toLowerCase()}`,
        shopHeading: 'Featured products & packages',
        shopSubheading: 'Browse our latest offerings, vouchers, and direct online checkout options.',
        enquiryHeading: 'Send an enquiry',
        enquirySubheading: 'Share what you need and our team will follow up directly on WhatsApp or email.',
        nameFieldLabel: `${customerWord} full name`,
        referenceFieldLabel: `${offeringWord} or reference`,
        trustItems: [
          { title: 'Fast WhatsApp replies', detail: 'Direct communication with our team.' },
          { title: 'Flexible payment options', detail: 'Pay online via EFT, card, or Mobile Money.' },
          { title: 'Privacy compliant', detail: 'Consent captured cleanly on every enquiry.' },
        ],
        aboutHeading: 'Built around clear service and lasting trust',
        aboutBody: 'We make it simple to explore our offerings, submit enquiries, and complete payments online from any device.',
        galleryHeading: 'Highlights & showcase',
        footerTagline: 'Direct enquiries & online store',
        whatsappGreeting: 'Hello! I saw your website and would like to get in touch.',
        defaultGlanceItems: [
          { id: 'cst-1', title: 'Standard Package', meta: 'Flexible scheduling', priceZar: 500, priceUgx: 120000 },
          { id: 'cst-2', title: 'Consultation / Deposit', meta: 'Confirms your booking', priceZar: 250, priceUgx: 60000 },
          { id: 'cst-3', title: 'Gift Voucher', meta: 'Redeemable online', priceZar: 750, priceUgx: 180000 },
        ],
        sampleGalleryCaptions: ['Featured showcase', 'Customer experience', 'Our workspace'],
        pluginStatusText: 'Online enquiries open',
      };
  }
}

export function getTldPrice(tld: string, country: CountryCode): number {
  const found = TLD_OPTIONS.find((t) => t.tld === tld);
  return found ? found.price[country] : country === 'UG' ? 58000 : 199;
}

export function buildDefaultDnsRecords(
  domain: string,
  serverIp = '',
  includePortal = true,
  includeMoodle = false,
  subdomainRoot = ''
): DnsRecordItem[] {
  const root = subdomainRoot.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  // A free address needs one record for itself only, never changes to the platform's main domain.
  const host = domain.trim().toLowerCase();
  if (root && host.endsWith(`.${root}`)) {
    return [{
      id: 'dns-a-sub',
      type: 'A',
      host: host.slice(0, -(root.length + 1)),
      value: serverIp || '(Configure server IP in Enhance settings)',
      note: `Only needed if ${root} has no * record`,
    }];
  }
  const records: DnsRecordItem[] = [
    {
      id: 'dns-a-root',
      type: 'A',
      host: '@',
      value: serverIp || '(Configure server IP in Enhance settings)',
      note: 'Points root domain to Enhance web server',
    },
    {
      id: 'dns-cname-www',
      type: 'CNAME',
      host: 'www',
      value: domain,
      note: 'Redirects www traffic to primary site',
    },
  ];
  if (includePortal) {
    records.push({
      id: 'dns-cname-portal',
      type: 'CNAME',
      host: 'portal',
      value: root ? `crm.${root}` : domain,
      note: 'Customer / guest self-service portal',
    });
  }
  if (includeMoodle) {
    records.push({
      id: 'dns-cname-learn',
      type: 'CNAME',
      host: 'learn',
      value: root ? `lms.${root}` : domain,
      note: 'Moodle LMS subdomain',
    });
  }
  return records;
}

export function createDefaultSiteLaunch(
  slug: string,
  sector: Sector,
  country: CountryCode,
  sectorTemplateCategory?: string | null
): SiteLaunchConfig {
  const resolvedCategory = resolveSectorCategory(sector, sectorTemplateCategory);
  const isEducation = resolvedCategory === 'education';
  const defaultTld = country === 'UG' ? (isEducation ? '.ac.ug' : '.co.ug') : '.co.za';
  const cleanSlug = slug || 'workspace';
  const freeSubdomain = `${cleanSlug}.omnigrow365.com`;
  const selectedDomain = freeSubdomain;
  const theme = getThemesForSector(sector, resolvedCategory)[0];
  return {
    searchQuery: cleanSlug,
    selectedDomain,
    domainReserved: false,
    tldPriceYearly: getTldPrice(defaultTld, country),
    enhanceOrgId: 'org_pending',
    enhanceWebsiteId: 'site_pending',
    enhanceAppId: 'app_wp_pending',
    serverIp: '',
    phpVersion: '8.3',
    sslEnabled: true,
    includePortalSubdomain: true,
    includeMoodleSubdomain: isEducation,
    hostingCreated: false,
    dnsRecords: buildDefaultDnsRecords(selectedDomain, '', true, isEducation),
    themeId: theme.id,
    wpAdminUser: `${cleanSlug.replace(/-/g, '')}_admin`.slice(0, 20),
    wpAdminEmail: `admin@${selectedDomain}`,
    plugins: {
      omnigrowConnector: true,
      woocommerce: true,
      seo: true,
      cache: true,
    },
    wordpressInstalled: false,
    domainMode: 'subdomain',
    freeSubdomain,
    hostingCycle: 'annual',
    hostingFeeYearly: country === 'UG' ? 450000 : 1490,
    hostingFeeMonthly: country === 'UG' ? 45000 : 149,
    upfrontPaymentRequired: false,
    upfrontPaymentStatus: 'not_required',
  };
}

export function buildWpCliScript(
  cfg: SiteLaunchConfig,
  theme: StarterTheme,
  businessName: string,
  sectorLabel: string
): string {
  const host =
    cfg.domainMode === 'vanity_domain'
      ? cfg.selectedDomain
      : cfg.freeSubdomain || `${cfg.searchQuery}.omnigrow365.com`;
  const plugins = [
    cfg.plugins.woocommerce ? 'woocommerce' : '',
    cfg.plugins.seo ? 'wordpress-seo' : '',
    cfg.plugins.cache ? 'litespeed-cache' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const safeName = businessName.replace(/["`$\\]/g, '');
  const safeSector = sectorLabel.replace(/["`$\\]/g, '');
  return [
    `#!/usr/bin/env bash`,
    `# OmniGrow WP-CLI provisioning blueprint for ${safeName}`,
    `set -euo pipefail`,
    `wp core download --locale=en_ZA --skip-content`,
    `wp core install --url="https://${host}" --title="${safeName}" --admin_user="${cfg.wpAdminUser}" --admin_email="${cfg.wpAdminEmail}" --skip-email`,
    `wp theme install /tmp/${theme.wpSlug}.zip --activate`,
    plugins ? `wp plugin install ${plugins} --activate` : `# No extra repo plugins selected`,
    `wp option update omnigrow_sector "${safeSector}"`,
    `wp rewrite structure '/%postname%/' --hard`,
  ].join('\n');
}

export interface EnhanceProvisionPayload {
  businessName: string;
  sector: string;
  domain: string;
  domainMode: 'subdomain' | 'vanity_domain' | 'existing_site';
  phpVersion: '8.2' | '8.3';
  sslEnabled: boolean;
  themeSlug: string;
  adminUser: string;
  adminEmail: string;
  plugins: SiteLaunchConfig['plugins'];
  subdomains: { portal: string | null; moodle: string | null };
  steps: { step: number; name: string; method: string; endpoint: string }[];
}

export function buildEnhanceProvisionPayload(
  cfg: SiteLaunchConfig,
  theme: StarterTheme,
  businessName: string,
  sector: string
): EnhanceProvisionPayload {
  const host =
    cfg.domainMode === 'vanity_domain' || cfg.domainMode === 'existing_site'
      ? cfg.selectedDomain
      : cfg.freeSubdomain || `${cfg.searchQuery}.omnigrow365.com`;
  return {
    businessName,
    sector,
    domain: host,
    domainMode: cfg.domainMode ?? 'subdomain',
    phpVersion: cfg.phpVersion,
    sslEnabled: cfg.sslEnabled,
    themeSlug: theme.wpSlug,
    adminUser: cfg.wpAdminUser,
    adminEmail: cfg.wpAdminEmail,
    plugins: cfg.plugins,
    subdomains: {
      portal: cfg.includePortalSubdomain ? `portal.${host}` : null,
      moodle: sector === 'education' && cfg.includeMoodleSubdomain ? `learn.${host}` : null,
    },
    steps: [
      {
        step: 1,
        name: 'Create Enhance website',
        method: 'POST',
        endpoint: `/orgs/${cfg.enhanceOrgId || '{orgId}'}/websites`,
      },
      {
        step: 2,
        name: 'Install WordPress core app (NewWebsiteApp: app="wordpress")',
        method: 'POST',
        endpoint: `/orgs/${cfg.enhanceOrgId || '{orgId}'}/websites/${cfg.enhanceWebsiteId || '{websiteId}'}/apps`,
      },
      {
        step: 3,
        name: 'Install WordPress.org plugins (pluginName only)',
        method: 'POST',
        endpoint: `/orgs/${cfg.enhanceOrgId || '{orgId}'}/websites/${cfg.enhanceWebsiteId || '{websiteId}'}/apps/{appId}/wordpress/plugins`,
      },
      {
        step: 4,
        name: 'Upload custom theme ZIP & seed pages via WP-CLI or wp-admin',
        method: 'EXEC',
        endpoint: `wp theme install /tmp/${theme.wpSlug}.zip --activate`,
      },
    ],
  };
}
