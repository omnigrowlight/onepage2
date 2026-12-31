import type {
  ConciergePackage,
  PackageBookingSubmission,
  PackageCategory,
  PackageServiceItem,
  PackageVendorPartner,
} from '../types/engines';

export type PackageCurrencyCode = 'GBP' | 'USD' | 'NGN' | 'ZAR' | 'EUR' | 'KES' | 'UGX';

export const PACKAGE_CURRENCY_META: Record<
  PackageCurrencyCode,
  { symbol: string; rateFromUsd: number; label: string }
> = {
  GBP: { symbol: '£', rateFromUsd: 0.79, label: 'GBP (£)' },
  USD: { symbol: '$', rateFromUsd: 1, label: 'USD ($)' },
  EUR: { symbol: '€', rateFromUsd: 0.92, label: 'EUR (€)' },
  NGN: { symbol: '₦', rateFromUsd: 1580, label: 'NGN (₦)' },
  ZAR: { symbol: 'R', rateFromUsd: 18.2, label: 'ZAR (R)' },
  KES: { symbol: 'KSh ', rateFromUsd: 129, label: 'KES (KSh)' },
  UGX: { symbol: 'USh ', rateFromUsd: 3700, label: 'UGX (USh)' },
};

// Currencies with working display & payment support (NGN held until naira gateway is active).
export const SUPPORTED_PACKAGE_CURRENCIES: PackageCurrencyCode[] = [
  'ZAR',
  'UGX',
  'USD',
  'GBP',
  'EUR',
  'KES',
];

export const SALON_PACKAGE_CATEGORIES: PackageCategory[] = [
  'bridal',
  'bundle',
  'concierge',
  'custom',
];

export const EVENTS_PACKAGE_CATEGORIES: PackageCategory[] = [
  'event',
  'travel',
  'wedding',
  'corporate',
];

export const PACKAGE_CATEGORY_META: Record<
  PackageCategory,
  { label: string; description: string; defaultChapterHint: string; isEventsModule?: boolean }
> = {
  bridal: {
    label: 'Bridal package',
    description: 'Trial session, wedding-day styling, touch-up kit & bridal party add-ons.',
    defaultChapterHint: 'Bridal trial, wedding-day hair & makeup, party styling',
  },
  bundle: {
    label: 'Multi-session bundle',
    description: 'Prepaid 3-, 5- or 10-session bundles (e.g. Silk Press or blowout pass).',
    defaultChapterHint: 'Prepaid sessions, deep treatments & homecare add-on',
  },
  event: {
    label: 'Event & celebration',
    description: 'Milestone birthdays, galas, and private weekend packages with travel & glam.',
    defaultChapterHint: 'Flights, transfers, hotels, glam, dressers, hair & vendors',
    isEventsModule: true,
  },
  travel: {
    label: 'Travel & group tour',
    description: 'Flight desk, airport pickups, hotels, cars, excursions & local guides.',
    defaultChapterHint: 'Flights, transfers, hotels, fleet & guided activities',
    isEventsModule: true,
  },
  wedding: {
    label: 'Wedding & vendors',
    description: 'Guest travel blocks, bridal glam, tailoring, photography & catering vendors.',
    defaultChapterHint: 'Guest travel, styling, Aso-Ebi, photography & hospitality',
    isEventsModule: true,
  },
  corporate: {
    label: 'Corporate retreat',
    description: 'Executive flights, conference venues, transport, AV vendors & team dining.',
    defaultChapterHint: 'Travel, venue, AV production, transport & catering',
    isEventsModule: true,
  },
  concierge: {
    label: 'VIP concierge',
    description: 'Curated lifestyle, beauty, and private house-call bundles.',
    defaultChapterHint: 'In-studio care, house calls & priority add-ons',
  },
  custom: {
    label: 'Custom package',
    description: 'Build any multi-service bundle with custom promo codes.',
    defaultChapterHint: 'Add any sections, optional partners, and priced or quote-only items',
  },
};

export const PACKAGES_LOCAL_KEY = 'omnigrow_dynamic_packages_v1';
export const PACKAGE_BOOKINGS_LOCAL_KEY = 'omnigrow_dynamic_package_bookings_v1';

export function formatPackageMoney(usdAmount: number, currency: PackageCurrencyCode): string {
  const meta = PACKAGE_CURRENCY_META[currency] ?? PACKAGE_CURRENCY_META.USD;
  const converted = usdAmount * meta.rateFromUsd;
  const rounded =
    currency === 'NGN' || currency === 'UGX'
      ? Math.round(converted / 500) * 500
      : currency === 'KES'
        ? Math.round(converted / 50) * 50
        : Math.round(converted);
  return `${meta.symbol}${rounded.toLocaleString('en-US')}`;
}

export function slugifyPackage(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function makeStarterVendors(category: PackageCategory): PackageVendorPartner[] {
  switch (category) {
    case 'bridal':
      return [
        {
          id: 'vnd-bridal-1',
          role: 'Lead Stylist',
          name: 'Studio lead stylist',
          note: 'Handles bridal trial and wedding-day hair styling.',
        },
        {
          id: 'vnd-bridal-2',
          role: 'Makeup Artist',
          name: 'Optional partner MUA',
          note: 'Bridal & bridesmaid glam coordination.',
        },
      ];
    case 'bundle':
      return [];
    case 'travel':
      return [
        {
          id: 'vnd-travel-1',
          role: 'Travel Agent',
          name: 'To be confirmed',
          agencyName: 'Designated Flight Desk',
          note: 'Handles return flights, group fares, and itinerary changes.',
        },
        {
          id: 'vnd-travel-2',
          role: 'Ground Transport',
          name: 'Fleet Partner',
          note: 'Airport transfers, SUVs, and tour vans with licensed drivers.',
        },
      ];
    case 'corporate':
      return [
        {
          id: 'vnd-corp-1',
          role: 'Travel & Venue Desk',
          name: 'To be confirmed',
          agencyName: 'Corporate Travel Partner',
          note: 'Coordinates executive flights, conference blocks, and transfers.',
        },
        {
          id: 'vnd-corp-2',
          role: 'AV & Event Production',
          name: 'Production Vendor',
          note: 'Staging, microphones, projection, and livestream support.',
        },
      ];
    case 'wedding':
      return [
        {
          id: 'vnd-wed-1',
          role: 'Travel Agent',
          name: 'To be confirmed',
          agencyName: 'Guest Flight & Hotel Desk',
          note: 'Coordinates international guest arrivals and group hotel blocks.',
        },
        {
          id: 'vnd-wed-2',
          role: 'Glam & Styling Lead',
          name: 'Lead Makeup & Styling Team',
          note: 'Coordinates bridal party glam, Gele tying, and Aso-Ebi fittings.',
        },
      ];
    default:
      return [
        {
          id: 'vnd-evt-1',
          role: 'Travel Agent',
          name: 'To be confirmed',
          agencyName: 'Official Travel Partner',
          note: 'Direct flight itineraries and group fare quotes. Quote the package discount code when confirming.',
        },
      ];
  }
}

function makeStarterServices(category: PackageCategory): PackageServiceItem[] {
  if (category === 'travel') {
    return [
      {
        id: 'svc-tr-flight',
        chapter: '01. Flights & Arrival',
        name: 'Return flight ticket booking',
        description: 'Coordinated through our travel agent with flexible dates and group seating where available.',
        unitLabel: 'Quoted by travel agent',
        priceUsd: 0,
        quoteOnly: true,
        perGuest: true,
        defaultQty: 1,
        vendorId: 'vnd-travel-1',
      },
      {
        id: 'svc-tr-pickup',
        chapter: '01. Flights & Arrival',
        name: 'Airport pickup & VIP meet-and-greet',
        description: 'Private driver greeting at arrivals and direct hotel transfer.',
        unitLabel: 'Per arrival transfer',
        priceUsd: 120,
        defaultQty: 1,
        vendorId: 'vnd-travel-2',
      },
      {
        id: 'svc-tr-hotel',
        chapter: '02. Stay & Transport',
        name: 'Curated hotel accommodation',
        description: 'Handpicked hotel stay near key itinerary stops with breakfast included.',
        unitLabel: 'Per room, per night (est.)',
        priceUsd: 220,
        defaultQty: 3,
      },
      {
        id: 'svc-tr-car',
        chapter: '02. Stay & Transport',
        name: 'Chauffeur-driven SUV hire',
        description: 'Air-conditioned SUV and local driver for full-day excursions and transfers.',
        unitLabel: 'Per day',
        priceUsd: 175,
        defaultQty: 2,
        vendorId: 'vnd-travel-2',
      },
      {
        id: 'svc-tr-tour',
        chapter: '03. Experiences & Guides',
        name: 'Private guided day excursion',
        description: 'Dedicated local guide, curated stops, and restaurant reservations.',
        unitLabel: 'Per guest',
        priceUsd: 95,
        perGuest: true,
      },
    ];
  }

  if (category === 'corporate') {
    return [
      {
        id: 'svc-co-flight',
        chapter: '01. Travel & Transfers',
        name: 'Delegate flight booking',
        description: 'Centralized ticket booking and invoice consolidation via our corporate travel desk.',
        unitLabel: 'Quoted by travel agent',
        priceUsd: 0,
        quoteOnly: true,
        perGuest: true,
        defaultQty: 1,
        vendorId: 'vnd-corp-1',
      },
      {
        id: 'svc-co-hotel',
        chapter: '01. Travel & Transfers',
        name: 'Executive hotel room block',
        description: 'Discounted delegate rooms with Wi-Fi and breakfast.',
        unitLabel: 'Per room, per night',
        priceUsd: 210,
        defaultQty: 2,
      },
      {
        id: 'svc-co-av',
        chapter: '02. Venue & Vendors',
        name: 'Conference AV & livestream vendor',
        description: 'Sound, wireless mics, screens, and technical operator.',
        unitLabel: 'Per event day',
        priceUsd: 480,
        defaultQty: 1,
        vendorId: 'vnd-corp-2',
      },
      {
        id: 'svc-co-dining',
        chapter: '02. Venue & Vendors',
        name: 'Private team dinner & catering',
        description: 'Set menu banquet with dietary options and beverage package.',
        unitLabel: 'Per guest',
        priceUsd: 85,
        perGuest: true,
      },
    ];
  }

  // Event / Wedding / Concierge / Custom default curated multi-vendor set
  return [
    {
      id: 'flight_booking',
      chapter: '01. Flights & Arrival',
      name: 'Flight ticket booking & group fare coordination',
      description: 'Return flights coordinated through our designated travel agent with flexible arrival windows.',
      unitLabel: 'Quoted by travel agent',
      priceUsd: 0,
      quoteOnly: true,
      perGuest: true,
      defaultQty: 1,
      vendorId: category === 'wedding' ? 'vnd-wed-1' : 'vnd-evt-1',
    },
    {
      id: 'vip_airport_pickup',
      chapter: '01. Flights & Arrival',
      name: 'Airport pickup & fast-track meet and greet',
      description: 'Personal greeter at arrivals, luggage assistance, and private hotel transfer.',
      unitLabel: 'Per arrival transfer',
      priceUsd: 140,
      defaultQty: 1,
    },
    {
      id: 'airport_return',
      chapter: '01. Flights & Arrival',
      name: 'Return airport drop-off transfer',
      description: 'Scheduled private departure transfer timed for international check-in.',
      unitLabel: 'Per departure transfer',
      priceUsd: 110,
    },
    {
      id: 'hotel_luxury',
      chapter: '02. Stay & Private Mobility',
      name: 'Hotel booking (preferred venue area)',
      description: 'Curated 5-star and boutique hotel stays reserved near the celebration venues with breakfast.',
      unitLabel: 'Per room, per night (est.)',
      priceUsd: 260,
      defaultQty: 3,
    },
    {
      id: 'car_suv',
      chapter: '02. Stay & Private Mobility',
      name: 'Chauffeur-driven SUV hire',
      description: 'Air-conditioned executive SUV with experienced local driver for full-day travel.',
      unitLabel: 'Per day',
      priceUsd: 185,
      defaultQty: 3,
    },
    {
      id: 'car_sedan',
      chapter: '02. Stay & Private Mobility',
      name: 'Executive sedan with driver',
      description: 'Comfortable saloon car and dedicated driver for solo guests or couples.',
      unitLabel: 'Per day',
      priceUsd: 120,
    },
    {
      id: 'security_escort',
      chapter: '02. Stay & Private Mobility',
      name: 'Dedicated security escort vehicle',
      description: 'Discreet, licensed escort arrangement available on request for evening transfers.',
      unitLabel: 'Per day',
      priceUsd: 160,
    },
    {
      id: 'makeup_event',
      chapter: '03. Glam, Style & Vendors',
      name: 'Makeup artist (event glam)',
      description: 'In-room editorial makeup application matched to skin tone, lighting, and outfit.',
      unitLabel: 'Per guest',
      priceUsd: 110,
      perGuest: true,
      defaultQty: 1,
    },
    {
      id: 'personal_dresser',
      chapter: '03. Glam, Style & Vendors',
      name: 'Personal dresser & Gele tying',
      description: 'Styling assistance with traditional attire, Gele tying, steaming, and final portrait checks.',
      unitLabel: 'Per guest',
      priceUsd: 85,
      perGuest: true,
      defaultQty: 1,
    },
    {
      id: 'tailoring_fitting',
      chapter: '03. Glam, Style & Vendors',
      name: 'Tailoring & express alterations',
      description: 'On-call tailor for hem adjustments, fitted silhouettes, and pressing delivered to your room.',
      unitLabel: 'Per outfit',
      priceUsd: 75,
    },
    {
      id: 'hairdresser',
      chapter: '03. Glam, Style & Vendors',
      name: 'Hairdresser (wig install, braids or blowout)',
      description: 'Experienced stylist visiting your hotel suite for wig installs, silk press, or updo prep.',
      unitLabel: 'Per guest',
      priceUsd: 105,
      perGuest: true,
    },
    {
      id: 'nails_spa',
      chapter: '03. Glam, Style & Vendors',
      name: 'Manicure, pedicure & spa prep',
      description: 'Gel mani-pedi and soothing facial or massage arranged in-room or at a partner spa.',
      unitLabel: 'Per guest',
      priceUsd: 90,
      perGuest: true,
    },
    {
      id: 'sim_wifi',
      chapter: '04. Guest Extras & Care',
      name: 'Local SIM / eSIM & pocket Wi-Fi kit',
      description: 'Pre-activated data line and portable hotspot delivered on airport arrival.',
      unitLabel: 'Per kit',
      priceUsd: 45,
    },
    {
      id: 'welcome_hamper',
      chapter: '04. Guest Extras & Care',
      name: 'Welcome hamper & room setup',
      description: 'Chilled refreshments, local treats, event schedule card, and concierge contacts.',
      unitLabel: 'Per room',
      priceUsd: 65,
    },
    {
      id: 'guest_photo',
      chapter: '04. Guest Extras & Care',
      name: 'Private portrait & reel session',
      description: '45-minute hotel suite or garden portrait shoot before the main event.',
      unitLabel: 'Per session',
      priceUsd: 150,
    },
  ];
}

export function buildPackageFromTemplate(input: {
  category: PackageCategory;
  title: string;
  slug?: string;
  subtitle?: string;
  location?: string;
  dateLabel?: string;
  discountCode?: string;
  discountPercent?: number;
  defaultCurrency?: PackageCurrencyCode;
  organizerWhatsapp?: string;
}): ConciergePackage {
  const now = new Date().toISOString();
  const slug = slugifyPackage(input.slug || input.title) || `pkg-${Date.now().toString(36)}`;
  const code = (input.discountCode || slug.replace(/-/g, '').slice(0, 10)).toUpperCase();
  return {
    id: `pkg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    slug,
    category: input.category,
    title: input.title.trim(),
    subtitle:
      input.subtitle?.trim() ||
      'Everything your guests need in one coordinated booking link — travel, transport, stays, and trusted vendors.',
    location: input.location?.trim() || 'Location to be confirmed',
    dateLabel: input.dateLabel?.trim() || 'Dates to be confirmed',
    discountCode: code,
    discountPercent: Math.max(0, Math.min(75, input.discountPercent ?? 10)),
    defaultCurrency: input.defaultCurrency ?? 'GBP',
    organizerWhatsapp: input.organizerWhatsapp?.trim() || '',
    active: false, // New packages start as Draft until reviewed and switched Live.
    vendors: makeStarterVendors(input.category),
    services:
      input.category === 'bridal'
        ? [
            {
              id: 'svc-bridal-trial',
              chapter: '01. Bridal prep',
              name: 'Bridal hair trial',
              description: 'Consultation, pinning test & style sign-off 4–6 weeks before the day.',
              unitLabel: 'Per bride',
              priceUsd: 45,
            },
            {
              id: 'svc-bridal-day',
              chapter: '02. Wedding day',
              name: 'Wedding-day styling & touch-up kit',
              description: 'Full bridal styling with veil/headpiece placement and mini touch-up kit.',
              unitLabel: 'Per bride',
              priceUsd: 120,
            },
            {
              id: 'svc-bridal-party',
              chapter: '02. Wedding day',
              name: 'Bridesmaid styling',
              description: 'Coordinated blowout, updo or soft waves for bridal party members.',
              unitLabel: 'Per guest',
              priceUsd: 40,
              perGuest: true,
            },
          ]
        : input.category === 'bundle'
        ? [
            {
              id: 'svc-bundle-5',
              chapter: '01. Included sessions',
              name: '5-session Silk Press & Trim bundle',
              description: 'Prepaid 5-visit bundle valid for 6 months from first booking.',
              unitLabel: 'Bundle of 5',
              priceUsd: 110,
            },
            {
              id: 'svc-bundle-mask',
              chapter: '02. Optional add-on',
              name: 'Deep hydration treatment add-on',
              description: 'Steam conditioning treatment added to any visit in your bundle.',
              unitLabel: 'Per session',
              priceUsd: 15,
            },
          ]
        : makeStarterServices(input.category),
    createdAt: now,
    updatedAt: now,
  };
}

// New accounts start with NO demo travel/event packages.
export function createStarterPackages(): ConciergePackage[] {
  return [];
}

export function createSalonStarterPackages(currency: PackageCurrencyCode = 'ZAR'): ConciergePackage[] {
  const bridal = buildPackageFromTemplate({
    category: 'bridal',
    title: 'Bridal hair & glam package',
    slug: 'bridal-package',
    subtitle: 'Includes bridal trial, wedding-day styling, touch-up kit, and optional bridesmaid add-ons.',
    location: 'In-studio or venue call-out',
    dateLabel: 'Custom wedding date',
    discountCode: 'BRIDE10',
    discountPercent: 10,
    defaultCurrency: currency,
  });
  const bundle = buildPackageFromTemplate({
    category: 'bundle',
    title: '5-session Silk Press bundle',
    slug: '5-session-bundle',
    subtitle: 'Save on five prepaid visits — valid for 6 months from your first appointment.',
    location: 'In-studio',
    dateLabel: 'Valid 6 months',
    discountCode: '',
    discountPercent: 0,
    defaultCurrency: currency,
  });
  return [bridal, bundle];
}

// Opt-in sample data for Events module demos only.
export function createDemoEventPackages(): ConciergePackage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pkg-bunmi50-starter',
      slug: 'bunmi50',
      category: 'event',
      isDemo: true,
      title: "Demo: Bunmi Olabode's 50th Birthday Concierge",
      subtitle:
        'Sample travel & event package showing flights, airport meet-and-greet, chauffeur cars, hotels, and glam vendors in one shareable link. (Demo data — naira payments not yet enabled.)',
      location: 'Demo event location',
      dateLabel: 'January 2027 (Demo)',
      discountCode: 'BUNMI50',
      discountPercent: 10,
      defaultCurrency: 'GBP',
      active: false,
      vendors: makeStarterVendors('event'),
      services: makeStarterServices('event'),
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function syncPackagesToLocalRegistry(packages: ConciergePackage[]): void {
  try {
    localStorage.setItem(PACKAGES_LOCAL_KEY, JSON.stringify(packages));
  } catch {
    // ignore storage errors
  }
}

export function loadPackagesFromLocalRegistry(): ConciergePackage[] {
  try {
    const raw = localStorage.getItem(PACKAGES_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePackageBookingLocally(sub: PackageBookingSubmission): void {
  try {
    const existing = loadPackageBookingsLocally();
    const next = [sub, ...existing.filter((x) => x.reference !== sub.reference)].slice(0, 200);
    localStorage.setItem(PACKAGE_BOOKINGS_LOCAL_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadPackageBookingsLocally(): PackageBookingSubmission[] {
  try {
    const raw = localStorage.getItem(PACKAGE_BOOKINGS_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function findPackageBySlug(
  slug: string,
  workspacePackages?: ConciergePackage[]
): ConciergePackage | undefined {
  const target = slug.toLowerCase().trim();
  const fromWorkspace = (workspacePackages ?? []).find(
    (p) => p.slug.toLowerCase() === target
  );
  if (fromWorkspace) return fromWorkspace;
  const fromLocal = loadPackagesFromLocalRegistry().find(
    (p) => p.slug.toLowerCase() === target
  );
  return fromLocal;
}
