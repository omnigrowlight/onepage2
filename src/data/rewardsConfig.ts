import type { LoyaltyTier, OmniGrowData, RewardsState } from '../types/omnigrow';
import { COUNTRY_PROFILES } from './countryConfig';

export function computeLoyaltyTier(points: number): LoyaltyTier {
  if (points >= 1000) return 'Gold';
  if (points >= 350) return 'Silver';
  return 'Bronze';
}

export function createDefaultRewardsState(data: OmniGrowData): RewardsState {
  const isSchool = data.settings.sector === 'school';
  const isUg = data.settings.country === 'UG';
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const in60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const in90 = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

  return {
    pointsPerHundred: isUg ? 10 : 10,
    currencyPerPoint: isUg ? 100 : 1,
    promotions: [
      {
        id: 'promo_default_1',
        title: isSchool ? 'Early-Bird Term Discount' : 'Midweek Glow Special',
        code: isSchool ? 'EARLYBIRD10' : 'MIDWEEK15',
        discountType: 'percent',
        value: isSchool ? 10 : 15,
        minSpend: isUg ? 50000 : 250,
        startsAt: today,
        endsAt: in30,
        channel: 'all',
        active: true,
        redemptions: 0,
        usageLimit: 50,
        description: isSchool
          ? 'Save on term tuition when settled before week 2.'
          : 'Discount on Tuesday to Thursday bookings.',
      },
    ],
    coupons: [
      {
        id: 'cpn_default_1',
        code: isSchool ? 'WELCOME5' : 'FIRST10',
        label: isSchool ? 'New family welcome credit' : 'First-visit client discount',
        discountType: 'percent',
        value: isSchool ? 5 : 10,
        minSpend: isUg ? 40000 : 200,
        maxUses: 100,
        usedCount: 0,
        expiresAt: in60,
        active: true,
        applicableTo: isSchool ? 'Term fees & levies' : 'All salon services',
      },
    ],
    vouchers: [
      {
        id: 'vch_default_1',
        code: `VCH-${new Date().getFullYear()}-101`,
        issuedToName: isSchool
          ? isUg
            ? 'Sarah Namukasa'
            : 'Nomsa Ndlovu'
          : 'Naledi Maseko',
        issuedToPhone: isUg ? '+256 772 555 021' : '+27 82 555 0175',
        initialAmount: isUg ? 100000 : 350,
        balance: isUg ? 100000 : 350,
        expiresAt: in90,
        status: 'active',
        issuedAt: today,
        note: isSchool ? 'Prepaid tuition credit voucher' : 'Gift voucher',
      },
    ],
    accounts: [],
    ledger: [],
    agentCatalogEnabled: true,
    agentRequireApproval: true,
    agentAllowCoupons: true,
    agentAllowEwallet: true,
    agentAllowVouchers: true,
    agentOrders: [],
  };
}

export function buildAgentReadyCommerceFeed(data: OmniGrowData, rewards: RewardsState) {
  const isSchool = data.settings.sector === 'school';
  const profile = COUNTRY_PROFILES[data.settings.country];
  const offers = isSchool
    ? data.feePlans.map((fp) => ({
        id: fp.id,
        name: fp.name,
        category: 'Tuition & Fees',
        price: fp.amount,
        currency: profile.currencyCode,
        cadence: fp.cadence ?? 'term',
        description: fp.description ?? '',
      }))
    : data.services.map((s) => ({
        id: s.id,
        name: s.name,
        category: 'Salon Service',
        price: s.price,
        currency: profile.currencyCode,
        durationMinutes: s.durationMinutes,
        depositAmount: s.depositAmount,
      }));

  return {
    schemaVersion: '1.0',
    businessName: data.settings.businessName,
    slug: data.settings.slug,
    sector: data.settings.sector,
    country: data.settings.country,
    currency: profile.currencyCode,
    bookingEndpoint: `/api/agent/${data.settings.slug}/orders`,
    catalogEndpoint: `/api/agent/${data.settings.slug}/catalog`,
    requireApproval: Boolean(rewards.agentRequireApproval),
    offers,
    activePromotions: rewards.promotions
      .filter((p) => p.active)
      .map((p) => ({
        code: p.code,
        title: p.title,
        discountType: p.discountType,
        value: p.value,
        minSpend: p.minSpend,
        validThrough: p.endsAt,
      })),
    activeCoupons: rewards.coupons
      .filter((c) => c.active)
      .map((c) => ({
        code: c.code,
        label: c.label,
        discountType: c.discountType,
        value: c.value,
        minSpend: c.minSpend,
        validThrough: c.expiresAt,
      })),
    acceptedPaymentRails: [
      ...profile.paymentMethods,
      ...(rewards.agentAllowEwallet ? ['ewallet'] : []),
      ...(rewards.agentAllowVouchers ? ['voucher'] : []),
    ],
    generatedAt: new Date().toISOString(),
  };
}
