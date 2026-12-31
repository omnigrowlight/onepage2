import type { Sector, WorkspaceSettings, WorkspaceTab } from '../types/omnigrow';

export type ModuleGroup =
  | 'Core'
  | 'Front office'
  | 'Finance'
  | 'Documents & access'
  | 'Growth';

export type ModulePresetId = 'essentials' | 'operations' | 'full';

export interface AppModuleDef {
  id: WorkspaceTab;
  label: string;
  description: string;
  group: ModuleGroup;
  locked?: boolean;
  sectors: Sector[];
  presets: ModulePresetId[];
}

export interface ModulePresetDef {
  id: ModulePresetId;
  label: string;
  description: string;
}

export const MODULE_PRESETS: ModulePresetDef[] = [
  {
    id: 'essentials',
    label: 'Essentials',
    description: 'Core day-one setup: intake form, CRM pipeline, billing/bookings, share links, and ledger.',
  },
  {
    id: 'operations',
    label: 'Operations',
    description: 'Adds AP bills, multi-currency billing, documents/OCR, KYC, ID cards, embedded finance, and portals.',
  },
  {
    id: 'full',
    label: 'Full suite',
    description: 'Every module enabled including AI workbench, website studio, integrations, pitch deck, and API docs.',
  },
];

const ALL_MODULES: AppModuleDef[] = [
  {
    id: 'checklist',
    label: 'Launch checklist',
    description: 'Guided setup tracker for day-one readiness.',
    group: 'Core',
    locked: true,
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'wizard',
    label: 'Role home',
    description: 'Quick-action home tailored to the active staff role.',
    group: 'Core',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'crm',
    label: 'CRM pipeline',
    description: 'Linked learners/guardians or salon clients across workflow stages.',
    group: 'Core',
    locked: true,
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'attendance',
    label: 'Class attendance',
    description: 'Daily roll call, roster CSV uploads, paper register AI scanning, and parent absence alerts.',
    group: 'Front office',
    sectors: ['school'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'intake',
    label: 'Intake form designer',
    description: 'Public enrolment or booking form with custom fields.',
    group: 'Front office',
    locked: true,
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'schedule',
    label: 'Appointments',
    description: 'Daily salon diary, working days, and confirmations.',
    group: 'Front office',
    sectors: ['salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'reservations',
    label: 'Reservation engine',
    description: 'Multi-resource bookings for halls, consultations, chairs, or events.',
    group: 'Front office',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'memberships',
    label: 'Membership tiers',
    description: 'Configurable monthly & annual plans, automatic certificates, and booking & invoice sync.',
    group: 'Front office',
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'chairs',
    label: 'Chairs & renters',
    description: 'Chair rent tracking, commissions, and stylist subdomains.',
    group: 'Front office',
    sectors: ['salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'share',
    label: 'Share & QR links',
    description: 'WhatsApp links, printable QR posters, and embed snippets.',
    group: 'Front office',
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'import',
    label: 'CSV import & export',
    description: 'Import SA-SAMS, EMIS, or client spreadsheets cleanly.',
    group: 'Front office',
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'invoices',
    label: 'Fee invoices & AR',
    description: 'Term/monthly tuition invoices, part payments, and reminders.',
    group: 'Finance',
    sectors: ['school'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'customer_ledger',
    label: 'Customer Credits & Ledger',
    description: 'Whole-cents usage charges, prepaid session packs, itemized invoices, FIFO/manual allocations, and credit notes.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'billing_engine',
    label: 'Global billing engine',
    description: 'Multi-currency invoicing, tax regimes, discounts, and instalments.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'payables',
    label: 'Bills & AP',
    description: 'Supplier invoices, direct expenses, and role-based approvals.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'finance_intel',
    label: 'Finance intelligence',
    description: 'Fee vs. agreement audits, duplicate bill alerts, renewal radar, budgets & cash flow forecast.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'rewards',
    label: 'Rewards & eWallet',
    description: 'Promotions, coupons, vouchers, loyalty points, and AI order desk.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'embedded_finance',
    label: 'Embedded finance (Verto)',
    description: 'Verto Atlas multi-currency accounts, virtual staff cards, gateway loading, and rewards.',
    group: 'Finance',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'docs',
    label: 'Documents & OCR',
    description: 'Papermerge archive, DocuSeal packs, BookStack SOPs, and AI OCR.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'kyc',
    label: 'KYC & VerifyNow',
    description: 'Embedded SA ID, biometric liveness, document OCR, AVS, AML/PEP, and CIPC KYB.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'contracts',
    label: 'Contracts & e-sign',
    description: 'Agreements, leases, consent packs, and signing links.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'card_studio',
    label: 'Card & ID studio',
    description: 'Front/back ID cards, A4 certificates, e-tickets, and lanyard badges with QR verification.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'dam',
    label: 'Asset vault (DAM)',
    description: 'Role-scoped templates, exports, media, and storage quotas.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'portals',
    label: 'Roles & portals',
    description: 'Preview parent, client, and stylist portals plus staff permissions.',
    group: 'Documents & access',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'ai',
    label: 'AI workbench',
    description: 'Structured briefings, WhatsApp drafts, document triage, and bill audits.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['full'],
  },
  {
    id: 'site',
    label: 'Website & domain',
    description: 'WordPress + WooCommerce theme studio, DNS, and Enhance provisioning.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['full'],
  },
  {
    id: 'integrations',
    label: 'Integrations & n8n',
    description: 'Webhook outbox, WooCommerce flow, and Moodle sync.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['full'],
  },
  {
    id: 'setup',
    label: 'Workspace setup',
    description: 'Business profile, classes/services, bank details, and modules.',
    group: 'Core',
    locked: true,
    sectors: ['school', 'salon'],
    presets: ['essentials', 'operations', 'full'],
  },
  {
    id: 'config_wizards',
    label: 'Setup wizards',
    description: 'Guided setup flows for fees, bookings, catalog, and hours.',
    group: 'Core',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'plans',
    label: 'Plans & wallet',
    description: 'Subscriptions, prepaid usage wallet, and add-on retainers.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['operations', 'full'],
  },
  {
    id: 'pitch',
    label: 'Pitch deck (PDF)',
    description: 'Exportable investor and partner overview deck.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['full'],
  },
  {
    id: 'devdocs',
    label: 'Backend docs',
    description: 'OpenAPI reference, schema guide, and webhook specs.',
    group: 'Growth',
    sectors: ['school', 'salon'],
    presets: ['full'],
  },
];

export function getSectorModules(sector: Sector): AppModuleDef[] {
  return ALL_MODULES.filter((m) => m.sectors.includes(sector));
}

export function buildPresetModulesMap(
  sector: Sector,
  presetId: ModulePresetId
): Partial<Record<WorkspaceTab, boolean>> {
  const map: Partial<Record<WorkspaceTab, boolean>> = {};
  for (const mod of getSectorModules(sector)) {
    map[mod.id] = Boolean(mod.locked || mod.presets.includes(presetId));
  }
  return map;
}

export function isModuleEnabled(settings: WorkspaceSettings, tab: WorkspaceTab): boolean {
  const mod = ALL_MODULES.find((m) => m.id === tab);
  if (mod?.locked) return true;
  if (!settings.enabledAppModules) return true;
  const val = settings.enabledAppModules[tab];
  return val !== false;
}

export function getEnabledModuleCounts(settings: WorkspaceSettings): {
  enabled: number;
  total: number;
} {
  const mods = getSectorModules(settings.sector);
  const enabled = mods.filter((m) => isModuleEnabled(settings, m.id)).length;
  return { enabled, total: mods.length };
}

export function detectActivePreset(settings: WorkspaceSettings): ModulePresetId | 'custom' {
  const mods = getSectorModules(settings.sector);
  for (const preset of MODULE_PRESETS) {
    const matches = mods.every((m) => {
      const expected = Boolean(m.locked || m.presets.includes(preset.id));
      return isModuleEnabled(settings, m.id) === expected;
    });
    if (matches) return preset.id;
  }
  return 'custom';
}
