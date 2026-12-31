import type { CountryCode, Sector } from '../types/omnigrow';
import { formatMoney } from './countryConfig';

export type SizeBand = 'starter' | 'small' | 'growth' | 'campus';
export type LaunchGoal = 'crm_only' | 'site_and_crm' | 'full_suite';

export const LAUNCH_GOALS: {
  id: LaunchGoal;
  label: string;
  desc: string;
  needsSite: boolean;
}[] = [
  {
    id: 'crm_only',
    label: 'Intake form + CRM first',
    desc: 'Start collecting enquiries, fee records, or bookings immediately on your free subdomain.',
    needsSite: false,
  },
  {
    id: 'site_and_crm',
    label: 'Website + CRM workspace',
    desc: 'Pair a portal-aligned WordPress site and enquiry forms with your live CRM pipeline.',
    needsSite: true,
  },
  {
    id: 'full_suite',
    label: 'Full suite (Docs, AI, Woo & Bills)',
    desc: 'Enable OCR archives, e-sign contracts, WooCommerce orders, approvals, and automation.',
    needsSite: true,
  },
];

export const SCHOOL_PRICE_BANDS: {
  id: SizeBand;
  label: string;
  range: string;
  maxLearners: number;
  monthly: Record<CountryCode, number>;
}[] = [
  {
    id: 'starter',
    label: 'Starter',
    range: 'Up to 30 learners',
    maxLearners: 30,
    monthly: { ZA: 0, UG: 0 },
  },
  {
    id: 'small',
    label: 'Small School',
    range: '31–150 learners',
    maxLearners: 150,
    monthly: { ZA: 499, UG: 150000 },
  },
  {
    id: 'growth',
    label: 'Growth',
    range: '151–400 learners',
    maxLearners: 400,
    monthly: { ZA: 899, UG: 270000 },
  },
  {
    id: 'campus',
    label: 'Campus',
    range: '400+ learners',
    maxLearners: 99999,
    monthly: { ZA: 1499, UG: 450000 },
  },
];

export const SALON_PRICING = {
  baseChairs: 2,
  baseMonthly: { ZA: 199, UG: 75000 } as Record<CountryCode, number>,
  extraChairMonthly: { ZA: 50, UG: 18000 } as Record<CountryCode, number>,
};

export const SETUP_PACK_PRICES: Record<Sector, Record<CountryCode, number>> = {
  school: { ZA: 2500, UG: 650000 },
  salon: { ZA: 1200, UG: 350000 },
};

export const DIGITISATION_PACK_PRICES: Record<CountryCode, number> = {
  ZA: 1500,
  UG: 380000,
};

export const DOMAIN_SETUP_FEE: Record<CountryCode, number> = {
  ZA: 350,
  UG: 95000,
};

export const HOSTING_FEES = {
  monthly: { ZA: 149, UG: 45000 } as Record<CountryCode, number>,
  annual: { ZA: 1490, UG: 450000 } as Record<CountryCode, number>,
};

export const CHAIR_ASSISTED_ONBOARD_PRICE: Record<CountryCode, number> = {
  ZA: 299,
  UG: 85000,
};

export const EMAIL_ADDON_PRICE: Record<CountryCode, number> = {
  ZA: 49,
  UG: 15000,
};

export const CHAIR_RENTER_PLANS: {
  id: 'chair_solo' | 'chair_pro';
  label: string;
  tagline: string;
  monthly: Record<CountryCode, number>;
  features: string[];
}[] = [
  {
    id: 'chair_solo',
    label: 'Chair Solo',
    tagline: 'Independent booking page & client book',
    monthly: { ZA: 99, UG: 30000 },
    features: [
      'Own subdomain & WhatsApp booking link',
      '100% stylist-owned client list',
      'Direct deposits (0% platform cut)',
      'Full client export when moving salons',
    ],
  },
  {
    id: 'chair_pro',
    label: 'Chair Pro',
    tagline: 'Custom domain, POS notes & digital waivers',
    monthly: { ZA: 179, UG: 55000 },
    features: [
      'Everything in Chair Solo',
      'Custom domain & branded email ready',
      'Patch-test & consent waiver archive',
      'Automated WhatsApp rebook reminders',
    ],
  },
];

export function inferSchoolBand(learnerCount: number): SizeBand {
  if (learnerCount <= 30) return 'starter';
  if (learnerCount <= 150) return 'small';
  if (learnerCount <= 400) return 'growth';
  return 'campus';
}

export function getSchoolMonthlyPrice(band: SizeBand, country: CountryCode): number {
  const found = SCHOOL_PRICE_BANDS.find((b) => b.id === band) ?? SCHOOL_PRICE_BANDS[1];
  return found.monthly[country];
}

export function getSalonMonthlyPrice(chairs: number, country: CountryCode): number {
  const safeChairs = Math.max(SALON_PRICING.baseChairs, Math.round(chairs || 0));
  const extra = Math.max(0, safeChairs - SALON_PRICING.baseChairs);
  return SALON_PRICING.baseMonthly[country] + extra * SALON_PRICING.extraChairMonthly[country];
}

export function calculateVanityUpfrontTotal(
  tldPriceYearly: number,
  country: CountryCode,
  cycle: 'annual' | 'monthly'
): {
  domainPrice: number;
  domainYearly: number;
  setupFee: number;
  hostingFee: number;
  total: number;
} {
  const domainPrice = Math.max(0, Number(tldPriceYearly) || 0);
  const setupFee = DOMAIN_SETUP_FEE[country];
  const hostingFee = cycle === 'annual' ? HOSTING_FEES.annual[country] : HOSTING_FEES.monthly[country];
  return {
    domainPrice,
    domainYearly: domainPrice,
    setupFee,
    hostingFee,
    total: domainPrice + setupFee + hostingFee,
  };
}

export function getPlanComparisonRows(
  sector: Sector,
  country: CountryCode
): { feature: string; free: string; pilot: string; paid: string }[] {
  const isSchool = sector === 'school';
  return [
    {
      feature: isSchool ? 'Learners & families' : 'Clients & bookings',
      free: 'Up to 30 records',
      pilot: 'Unlimited (90 days)',
      paid: isSchool ? 'By school size band' : 'Unlimited per chair',
    },
    {
      feature: 'Direct payment logging',
      free: 'Included (0% fee)',
      pilot: 'Included (0% fee)',
      paid: 'Included (0% fee)',
    },
    {
      feature: 'Subdomain & intake form',
      free: 'slug.omnigrow365.com',
      pilot: 'Included + WP theme',
      paid: 'Custom domain option',
    },
    {
      feature: 'Staff roles & portals',
      free: '1 owner',
      pilot: 'All 4 roles + portals',
      paid: 'All 4 roles + portals',
    },
    {
      feature: 'OCR, e-sign & SOP add-ons',
      free: 'Wallet pay-as-you-go',
      pilot: 'Trial credits included',
      paid: 'Prepaid bundles & add-ons',
    },
    {
      feature: 'Onboarding & setup pack',
      free: 'Self-serve',
      pilot: 'Guided setup call',
      paid: formatMoney(SETUP_PACK_PRICES[sector][country], country),
    },
  ];
}
