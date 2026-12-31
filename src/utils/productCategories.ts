import type {
  ProductCategory,
  VitaminProductDetails,
} from '../types/omnigrow';

export interface ProductCategoryMeta {
  id: ProductCategory;
  label: string;
  rolloutOrder: number;
  rolloutLabel: string;
  mainRisk: string;
  suggestedCommissionPercent: number;
  guidance: string;
}

export const PRODUCT_CATEGORY_META: Record<ProductCategory, ProductCategoryMeta> = {
  service: {
    id: 'service',
    label: 'Service / booking',
    rolloutOrder: 0,
    rolloutLabel: 'Active now',
    mainRisk: 'No-shows and late cancellations',
    suggestedCommissionPercent: 5,
    guidance: 'Collect a booking deposit upfront to lock in slots.',
  },
  hair_products: {
    id: 'hair_products',
    label: 'Hair products',
    rolloutOrder: 1,
    rolloutLabel: 'Rollout 1 · Sell first',
    mainRisk: 'Fakes and reactions',
    suggestedCommissionPercent: 8,
    guidance: 'Launch first alongside salon bookings. List hair type, size, shade, batch, and expiry date.',
  },
  fashion: {
    id: 'fashion',
    label: 'Fashion',
    rolloutOrder: 2,
    rolloutLabel: 'Rollout 2 · After variants',
    mainRisk: 'Returns and wrong sizes',
    suggestedCommissionPercent: 10,
    guidance: 'Include size chart, colour, stock per variant, made-to-order deposits, and clear exchange terms.',
  },
  vitamins: {
    id: 'vitamins',
    label: 'Vitamins & supplements',
    rolloutOrder: 3,
    rolloutLabel: 'Rollout 3 · Review before live',
    mainRisk: 'Regulation and health claims',
    suggestedCommissionPercent: 12,
    guidance:
      'Hold until a regulatory adviser and your payment provider approve. No cure/treatment claims; review every listing before it goes live.',
  },
  oranges: {
    id: 'oranges',
    label: 'Oranges / citrus',
    rolloutOrder: 4,
    rolloutLabel: 'Farm produce',
    mainRisk: 'Spoilage in transit and grade disputes',
    suggestedCommissionPercent: 5,
    guidance: 'List unit (kg, bag, or crate), grade, harvest season, pre-order option, and minimum wholesale quantity.',
  },
  honey: {
    id: 'honey',
    label: 'Honey',
    rolloutOrder: 5,
    rolloutLabel: 'Farm produce · Check UNBS',
    mainRisk: 'Quality standards and uncertified batches',
    suggestedCommissionPercent: 6,
    guidance: 'Check whether this honey needs UNBS certification before sale in Uganda. List bottle size, batch, bottling date, and stock per size.',
  },
  mushrooms: {
    id: 'mushrooms',
    label: 'Mushrooms',
    rolloutOrder: 6,
    rolloutLabel: 'Farm produce · Perishable',
    mainRisk: 'Very short shelf life and missed delivery',
    suggestedCommissionPercent: 6,
    guidance: 'List fresh or dried, harvest day, order cut-off time, same-day pickup/delivery, and shelf life.',
  },
};

export const RETAIL_CATEGORY_ORDER: Array<'hair_products' | 'fashion' | 'vitamins'> = [
  'hair_products',
  'fashion',
  'vitamins',
];

export const FARM_PRODUCE_CATEGORIES: Array<'oranges' | 'honey' | 'mushrooms'> = [
  'oranges',
  'honey',
  'mushrooms',
];

export function isFarmProduceCategory(cat?: ProductCategory): boolean {
  return cat === 'oranges' || cat === 'honey' || cat === 'mushrooms';
}

export const DEFAULT_RETURNS_POLICY_TEXT =
  'Defective, damaged, or wrong items may be returned or exchanged under applicable South African consumer law. Contact the seller with your order reference within 7 days of delivery for size exchanges or eligible online purchase returns.';

export const DEFAULT_SPOILED_GOODS_POLICY_TEXT =
  'Report spoiled, damaged, or short-weight produce with a photo on WhatsApp within 24 hours of pickup or delivery (same day for fresh mushrooms) for a replacement batch, store credit, or refund. Uncollected same-day perishables may not be refundable.';

const PROHIBITED_CLAIM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'cure / cures', regex: /\bcure[sd]?\b/i },
  { label: 'treat / treats disease', regex: /\btreat(s|ing|ment)?\b/i },
  { label: 'heal / heals', regex: /\bheal(s|ing)?\b/i },
  { label: 'prevent disease', regex: /\bprevent(s|ing)?\s+(disease|illness|cancer|diabetes|hiv|covid|infection)/i },
  { label: 'diagnose', regex: /\bdiagnos(e|es|ing|is)\b/i },
  { label: 'guaranteed results', regex: /\b100%\s+guaranteed\b|\bguaranteed\s+cure\b/i },
  { label: 'clinical / medicinal claim', regex: /\b(cancer|diabetes|hiv|hypertension|arthritis|asthma|depression)\b/i },
];

export function findProhibitedHealthClaims(texts: Array<string | undefined>): string[] {
  const combined = texts.filter(Boolean).join(' ');
  if (!combined.trim()) return [];
  const hits: string[] = [];
  for (const rule of PROHIBITED_CLAIM_PATTERNS) {
    if (rule.regex.test(combined)) {
      hits.push(rule.label);
    }
  }
  return hits;
}

export function getVitaminReadinessIssues(
  itemName: string,
  details?: VitaminProductDetails
): string[] {
  const issues: string[] = [];
  if (!details?.ingredients?.trim()) issues.push('Missing ingredients list');
  if (!details?.dosageLabel?.trim()) issues.push('Missing dosage as labelled');
  if (!details?.warnings?.trim()) issues.push('Missing warnings');
  if (!details?.expiryDate?.trim()) issues.push('Missing expiry date');
  if (!details?.supplierDetails?.trim()) issues.push('Missing supplier details');
  if (!details?.disclaimerConfirmed) issues.push('Label disclaimer not confirmed');
  const claims = findProhibitedHealthClaims([
    itemName,
    details?.ingredients,
    details?.dosageLabel,
    details?.warnings,
    details?.supplierDetails,
  ]);
  if (claims.length > 0) {
    issues.push(`Potential health claim flagged: ${claims.join(', ')}`);
  }
  return issues;
}

export function formatCommissionRefundPolicy(
  policy?: 'refund_with_order' | 'keep_commission' | 'case_by_case'
): string {
  if (policy === 'keep_commission') return 'Commission kept on refunded orders (per seller agreement)';
  if (policy === 'case_by_case') return 'Commission refund decided case by case';
  return 'Commission refunded with order refunds';
}

export function formatEventPayoutSchedule(schedule?: 'after_event' | 'staged'): string {
  if (schedule === 'staged') {
    return 'Organiser paid in stages (partial hold kept for refunds — confirm provider approval)';
  }
  return 'Organiser paid after the event so funds cover refunds (requires provider approval)';
}
