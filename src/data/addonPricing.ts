import type {
  AddonKey,
  CountryCode,
  OmniGrowData,
  PaymentMethod,
  WalletTransaction,
} from '../types/omnigrow';
import { formatMoney } from './countryConfig';

export interface AddonPlanDef {
  key: AddonKey;
  name: string;
  shortTag: string;
  monthlyPrice: Record<CountryCode, number>;
  usageLabel: Record<CountryCode, string>;
  description: string;
  includedNote: string;
}

export const ADDON_PLANS: AddonPlanDef[] = [
  {
    key: 'papermerge',
    name: 'Papermerge OCR Archive',
    shortTag: 'Document archive',
    monthlyPrice: { ZA: 149, UG: 42000 },
    usageLabel: { ZA: 'R2 / extra OCR page', UG: 'UGX 500 / extra OCR page' },
    description:
      'Searchable PDF filing for legacy learner files, supplier bills, IDs, and signed waivers.',
    includedNote: 'Includes 50 OCR pages/mo & folder tagging.',
  },
  {
    key: 'docuseal',
    name: 'DocuSeal E-Sign Packs',
    shortTag: 'WhatsApp e-sign',
    monthlyPrice: { ZA: 199, UG: 55000 },
    usageLabel: { ZA: 'R5 / completed pack', UG: 'UGX 1,200 / completed pack' },
    description:
      'Send enrolment consent packs, chair leases, and chemical patch-test waivers over WhatsApp.',
    includedNote: 'Multi-signer packs count as 1 document credit.',
  },
  {
    key: 'bookstack',
    name: 'BookStack SOP & Handbook',
    shortTag: 'Team wiki',
    monthlyPrice: { ZA: 99, UG: 28000 },
    usageLabel: { ZA: 'Unlimited team reads', UG: 'Unlimited team reads' },
    description:
      'Keep fee policies, opening checklists, hygiene SOPs, and parent handbooks in one clean wiki.',
    includedNote: 'Role-scoped shelves for staff vs. public guides.',
  },
];

export type UsageActionKey =
  | 'ocr_scan'
  | 'ai_brief'
  | 'ai_action'
  | 'whatsapp_api'
  | 'docuseal_sign'
  | 'esign_completion';

export const USAGE_UNIT_RATES: Record<
  UsageActionKey,
  { label: string; price: Record<CountryCode, number> }
> = {
  ocr_scan: {
    label: 'AI OCR page scan',
    price: { ZA: 2, UG: 500 },
  },
  ai_brief: {
    label: 'AI workspace briefing',
    price: { ZA: 1, UG: 250 },
  },
  ai_action: {
    label: 'AI workspace action',
    price: { ZA: 1, UG: 250 },
  },
  whatsapp_api: {
    label: 'WhatsApp API reminder',
    price: { ZA: 0.9, UG: 250 },
  },
  docuseal_sign: {
    label: 'DocuSeal verified pack',
    price: { ZA: 5, UG: 1200 },
  },
  esign_completion: {
    label: 'E-sign completion credit',
    price: { ZA: 5, UG: 1200 },
  },
};

export interface CreditBundleTier {
  id: string;
  pool: 'whatsapp' | 'docuseal';
  name: string;
  units: number;
  unitLabel: string;
  price: Record<CountryCode, number>;
  savingsLabel?: string;
  savingsNote?: string;
  detail: string;
  note: string;
}

export const CREDIT_BUNDLE_TIERS: CreditBundleTier[] = [
  {
    id: 'wa-starter',
    pool: 'whatsapp',
    name: 'Starter',
    units: 100,
    unitLabel: 'WhatsApp sends',
    price: { ZA: 90, UG: 20000 },
    detail: '100 reminder & confirmation messages',
    note: 'Great for small term-end fee runs.',
  },
  {
    id: 'wa-growth',
    pool: 'whatsapp',
    name: 'Growth',
    units: 500,
    unitLabel: 'WhatsApp sends',
    price: { ZA: 360, UG: 85000 },
    savingsLabel: 'Save 20%',
    savingsNote: 'Save 20% vs Starter',
    detail: '500 reminder & confirmation messages',
    note: 'Covers weekly fee & rebook reminders.',
  },
  {
    id: 'wa-campus',
    pool: 'whatsapp',
    name: 'Campus',
    units: 1500,
    unitLabel: 'WhatsApp sends',
    price: { ZA: 945, UG: 215000 },
    savingsLabel: 'Save 30%',
    savingsNote: 'Save 30% vs Starter',
    detail: '1,500 reminder & confirmation messages',
    note: 'Best unit rate for multi-class schools.',
  },
  {
    id: 'ds-starter',
    pool: 'docuseal',
    name: 'Starter',
    units: 35,
    unitLabel: 'DocuSeal packs',
    price: { ZA: 175, UG: 40000 },
    detail: '35 multi-signer verified packs',
    note: 'Ideal for monthly stylist leases & waivers.',
  },
  {
    id: 'ds-intake',
    pool: 'docuseal',
    name: 'Intake',
    units: 120,
    unitLabel: 'DocuSeal packs',
    price: { ZA: 495, UG: 115000 },
    savingsLabel: 'Save 18%',
    savingsNote: 'Save 18% vs Starter',
    detail: '120 multi-signer verified packs',
    note: 'Built for Term 1 enrolment intakes.',
  },
  {
    id: 'ds-bulk',
    pool: 'docuseal',
    name: 'Bulk',
    units: 350,
    unitLabel: 'DocuSeal packs',
    price: { ZA: 1225, UG: 280000 },
    savingsLabel: 'Save 30%',
    savingsNote: 'Save 30% vs Starter',
    detail: '350 multi-signer verified packs',
    note: 'Multi-campus consent & contract packs.',
  },
];

export const TOPUP_PRESETS: Record<CountryCode, number[]> = {
  ZA: [100, 250, 500, 1000],
  UG: [25000, 60000, 120000, 250000],
};

export function formatWalletMoney(amount: number, country: CountryCode): string {
  return formatMoney(amount, country);
}

export function getEnabledAddons(data: OmniGrowData): Record<AddonKey, boolean> {
  return {
    papermerge: Boolean(data.settings.addons?.papermerge),
    docuseal: Boolean(data.settings.addons?.docuseal),
    bookstack: Boolean(data.settings.addons?.bookstack),
  };
}

function makeTxId(): string {
  return `wtx_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function createTopUpTransaction(
  prev: OmniGrowData,
  amount: number,
  method: PaymentMethod,
  reference?: string
): OmniGrowData {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const currentBalance = prev.settings.walletBalance ?? 0;
  const nextBalance = Math.round((currentBalance + safeAmount) * 100) / 100;
  const tx: WalletTransaction = {
    id: makeTxId(),
    type: 'topup',
    label: 'Cash wallet top-up',
    amount: safeAmount,
    balanceAfter: nextBalance,
    method,
    reference: reference?.trim() || undefined,
    creditPool: 'wallet',
    createdAt: new Date().toISOString(),
  };
  return {
    ...prev,
    settings: {
      ...prev.settings,
      walletBalance: nextBalance,
    },
    walletTransactions: [tx, ...(prev.walletTransactions ?? [])],
  };
}

export function applyBundlePurchase(
  prev: OmniGrowData,
  tier: CreditBundleTier,
  method: PaymentMethod,
  reference?: string
): OmniGrowData {
  const country = prev.settings.country;
  const cost = tier.price[country];
  const currentBalance = prev.settings.walletBalance ?? 0;
  const tx: WalletTransaction = {
    id: makeTxId(),
    type: 'topup',
    label: `${tier.name} ${tier.pool === 'whatsapp' ? 'WhatsApp' : 'DocuSeal'} pack (+${tier.units})`,
    amount: cost,
    balanceAfter: currentBalance,
    method,
    reference: reference?.trim() || undefined,
    creditPool: tier.pool,
    creditUnits: tier.units,
    createdAt: new Date().toISOString(),
  };
  return {
    ...prev,
    settings: {
      ...prev.settings,
      whatsappBundleRemaining:
        tier.pool === 'whatsapp'
          ? (prev.settings.whatsappBundleRemaining ?? 0) + tier.units
          : prev.settings.whatsappBundleRemaining,
      docusealCredits:
        tier.pool === 'docuseal'
          ? (prev.settings.docusealCredits ?? 0) + tier.units
          : prev.settings.docusealCredits ?? 0,
    },
    walletTransactions: [tx, ...(prev.walletTransactions ?? [])],
  };
}

export function applyWalletUsage(
  prev: OmniGrowData,
  action: UsageActionKey,
  labelDetail?: string
): { next: OmniGrowData; cost: number; deducted: boolean } {
  const country = prev.settings.country;
  const rate = USAGE_UNIT_RATES[action];
  const cost = rate.price[country];
  const currentBalance = prev.settings.walletBalance ?? 0;
  if (currentBalance < cost) {
    return { next: prev, cost, deducted: false };
  }
  const nextBalance = Math.max(0, Math.round((currentBalance - cost) * 100) / 100);
  const tx: WalletTransaction = {
    id: makeTxId(),
    type: 'usage',
    label: labelDetail ? `${rate.label}: ${labelDetail}` : rate.label,
    amount: -cost,
    balanceAfter: nextBalance,
    creditPool: 'wallet',
    createdAt: new Date().toISOString(),
  };
  return {
    cost,
    deducted: true,
    next: {
      ...prev,
      settings: {
        ...prev.settings,
        walletBalance: nextBalance,
      },
      walletTransactions: [tx, ...(prev.walletTransactions ?? [])],
    },
  };
}
