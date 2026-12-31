import type {
  CountryCode,
  DamAccessLevel,
  DamAsset,
  DamCollection,
  DamStoragePlan,
  OmniGrowData,
  Sector,
} from '../types/omnigrow';

export const DAM_COLLECTION_LABELS: Record<DamCollection, string> = {
  ug_emis: 'Uganda EMIS Exports',
  sa_sams: 'SA-SAMS Exports',
  brand_media: 'Brand & Media',
  lesson_lookbook: 'Lookbooks & Learning Packs',
  compliance_forms: 'Compliance & Consent Forms',
  invoices_receipts: 'Invoices & Receipts',
};

export const DAM_ACCESS_LABELS: Record<DamAccessLevel, string> = {
  public_link: 'Public link',
  portal_users: 'Portal users',
  staff_only: 'Staff only',
  owner_bursar: 'Owner & Bursar',
};

export interface DamStoragePlanDef {
  id: DamStoragePlan;
  label: string;
  quotaMb: number;
  quotaLabel: string;
  monthly: Record<CountryCode, number>;
  audience: string;
  note: string;
}

export const DAM_STORAGE_PLANS: DamStoragePlanDef[] = [
  {
    id: 'starter_500mb',
    label: 'Starter Vault',
    quotaMb: 500,
    quotaLabel: '500 MB',
    monthly: { ZA: 0, UG: 0 },
    audience: 'New schools & solo salons',
    note: 'Included free for core CSV exports & forms.',
  },
  {
    id: 'growth_5gb',
    label: 'Growth Vault',
    quotaMb: 5120,
    quotaLabel: '5 GB',
    monthly: { ZA: 99, UG: 28000 },
    audience: 'Active schools & multi-chair salons',
    note: 'OCR scans, signed waivers & brand assets.',
  },
  {
    id: 'pro_25gb',
    label: 'Pro Vault',
    quotaMb: 25600,
    quotaLabel: '25 GB',
    monthly: { ZA: 249, UG: 68000 },
    audience: 'Large schools & studio groups',
    note: 'Multi-year archives & HD lookbooks.',
  },
  {
    id: 'enterprise_100gb',
    label: 'Campus Vault',
    quotaMb: 102400,
    quotaLabel: '100 GB',
    monthly: { ZA: 599, UG: 165000 },
    audience: 'Multi-campus networks',
    note: 'Multi-branch institutions & full compliance.',
  },
];

export const DAM_ROLE_ACCESS_MATRIX: {
  role: string;
  schoolDocs: string;
  salonDocs: string;
  accessRule: string;
}[] = [
  {
    role: 'Owner / Principal',
    schoolDocs: 'All files, Uganda EMIS / SA-SAMS exports, invoices, contracts & consent packs',
    salonDocs: 'All files, chair leases, client exports, invoices & waivers',
    accessRule: 'Full read, upload, share & quota management',
  },
  {
    role: 'Manager / Bursar',
    schoolDocs: 'Uganda EMIS / SA-SAMS exports, fee registers, bills & policies',
    salonDocs: 'Supplier bills, booking waivers, lookbooks & brand assets',
    accessRule: 'Read, upload & approve tenant records',
  },
  {
    role: 'Clerk / Reception',
    schoolDocs: 'Admissions forms, consent packs & receipt copies',
    salonDocs: 'Client patch-test waivers, booking sheets & lookbooks',
    accessRule: 'View & upload intake files (no restricted exports)',
  },
  {
    role: 'Teacher / Stylist',
    schoolDocs: 'Approved learning packs & handbooks',
    salonDocs: 'Own client consent forms & service lookbooks',
    accessRule: 'Read-only access to assigned staff collections',
  },
  {
    role: 'Parent / Client',
    schoolDocs: 'Own enrolment consent & shared handbooks',
    salonDocs: 'Own signed waivers & public style lookbooks',
    accessRule: 'Portal & public link assets only',
  },
];

export interface EducationTemplateDef {
  key: string;
  shortCode: string;
  authority: string;
  title: string;
  description: string;
  sector: Sector;
  sectors: Sector[];
  countries: CountryCode[];
  collection: DamCollection;
  fileName: string;
  mimeType: string;
  headers: string[];
  accessLevel: DamAccessLevel;
  showOnIntakeForm?: boolean;
  useAsContractTemplate?: boolean;
}

const ALL_TEMPLATES: EducationTemplateDef[] = [
  {
    key: 'sa_sams_learners',
    shortCode: 'SA-SAMS',
    authority: 'DBE South Africa',
    title: 'SA-SAMS Learner Register Export',
    description: 'Standard South African learner roster CSV ready for admin verification.',
    sector: 'school',
    sectors: ['school'],
    countries: ['ZA'],
    collection: 'sa_sams',
    fileName: 'sa-sams-learner-register.csv',
    mimeType: 'text/csv',
    headers: ['EMIS_No', 'Learner_No', 'Learner_Name', 'Class', 'Fee_Plan', 'Guardian_Name', 'Guardian_Phone', 'Term_Fee_ZAR'],
    accessLevel: 'owner_bursar',
  },
  {
    key: 'ug_emis_learners',
    shortCode: 'EMIS',
    authority: 'MoES Uganda',
    title: 'Uganda EMIS Learner Register Export',
    description: 'MoES EMIS-aligned learner upload CSV with LIN and guardian details.',
    sector: 'school',
    sectors: ['school'],
    countries: ['UG'],
    collection: 'ug_emis',
    fileName: 'uganda-emis-learner-register.csv',
    mimeType: 'text/csv',
    headers: ['EMIS_No', 'LIN', 'Learner_Name', 'Class', 'Day_Or_Boarding', 'Guardian_Name', 'Guardian_Phone', 'Term_Fee_UGX'],
    accessLevel: 'owner_bursar',
  },
  {
    key: 'school_consent_pack',
    shortCode: 'CONSENT',
    authority: 'POPIA / DPPA',
    title: 'Learner Enrolment & Privacy Consent Form',
    description: 'Parent/guardian consent notice suitable for intake attachment & e-signing.',
    sector: 'school',
    sectors: ['school'],
    countries: ['ZA', 'UG'],
    collection: 'compliance_forms',
    fileName: 'enrolment-consent-form.txt',
    mimeType: 'text/plain',
    headers: ['Section', 'Clause'],
    accessLevel: 'portal_users',
    showOnIntakeForm: true,
    useAsContractTemplate: true,
  },
  {
    key: 'salon_clients',
    shortCode: 'CLIENTS',
    authority: 'POPIA / DPPA',
    title: 'Salon Client Portability Export',
    description: 'Full stylist/salon client directory CSV for backups and transfers.',
    sector: 'salon',
    sectors: ['salon'],
    countries: ['ZA', 'UG'],
    collection: 'compliance_forms',
    fileName: 'salon-clients-export.csv',
    mimeType: 'text/csv',
    headers: ['Client_Name', 'Phone', 'Email', 'Preferred_Stylist', 'Notes'],
    accessLevel: 'staff_only',
  },
  {
    key: 'salon_consent',
    shortCode: 'WAIVER',
    authority: 'Salon Safety',
    title: 'Patch-Test & Allergy Consultation Waiver',
    description: 'Standard chemical & colour consultation slip attachable to booking intake.',
    sector: 'salon',
    sectors: ['salon'],
    countries: ['ZA', 'UG'],
    collection: 'compliance_forms',
    fileName: 'salon-patch-test-waiver.txt',
    mimeType: 'text/plain',
    headers: ['Section', 'Clause'],
    accessLevel: 'portal_users',
    showOnIntakeForm: true,
    useAsContractTemplate: true,
  },
];

export function getAllowedDamCollections(sector: Sector, country: CountryCode): DamCollection[] {
  if (sector === 'school') {
    return [
      country === 'UG' ? 'ug_emis' : 'sa_sams',
      'compliance_forms',
      'invoices_receipts',
      'brand_media',
      'lesson_lookbook',
    ];
  }
  return ['compliance_forms', 'invoices_receipts', 'brand_media', 'lesson_lookbook'];
}

export function getTemplatesForTenant(sector: Sector, country: CountryCode): EducationTemplateDef[] {
  return ALL_TEMPLATES.filter((t) => t.sectors.includes(sector) && t.countries.includes(country));
}

export function findDamTemplateByKey(key?: string): EducationTemplateDef | undefined {
  if (!key) return undefined;
  return ALL_TEMPLATES.find((t) => t.key === key);
}

export function isAssetAllowedForTenant(
  asset: Pick<DamAsset, 'collection' | 'sourceTemplateKey'>,
  sector: Sector,
  country: CountryCode
): boolean {
  const allowed = getAllowedDamCollections(sector, country);
  if (!allowed.includes(asset.collection)) return false;
  if (asset.sourceTemplateKey) {
    const tpl = findDamTemplateByKey(asset.sourceTemplateKey);
    if (tpl && (!tpl.sectors.includes(sector) || !tpl.countries.includes(country))) {
      return false;
    }
  }
  return true;
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildBlankTemplateCsv(tpl: EducationTemplateDef): string {
  return tpl.headers.join(',');
}

export function buildPopulatedTemplateCsv(
  data: OmniGrowData,
  tpl: EducationTemplateDef
): { filename: string; csv: string; count: number } {
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = data.learners.map((l) => {
    const g = data.guardians.find((x) => l.guardianIds.includes(x.id));
    const e = data.enrolments.find((x) => x.learnerId === l.id);
    return [
      data.settings.schoolExternalId ?? '',
      l.externalId ?? '',
      l.fullName,
      e?.gradeLabel ?? '',
      e?.feePlanName ?? '',
      g?.fullName ?? l.payerName,
      g?.phone ?? l.payerPhone,
      e?.feeAmount ?? 0,
    ]
      .slice(0, tpl.headers.length)
      .map(escape)
      .join(',');
  });
  return {
    filename: tpl.fileName,
    csv: [tpl.headers.join(','), ...rows].join('\n'),
    count: rows.length,
  };
}

export function buildSalonPopulatedCsv(
  data: OmniGrowData,
  tpl: EducationTemplateDef
): { filename: string; csv: string; count: number } {
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = tpl.headers.length ? tpl.headers : ['Client_Name', 'Phone', 'Email', 'Preferred_Stylist', 'Notes'];
  const rows = data.clients.map((c) => {
    const owner = data.staff.find((s) => s.id === c.ownerStaffId);
    return [c.fullName, c.phone, c.email ?? '', owner?.name ?? '', c.notes ?? '']
      .slice(0, headers.length)
      .map(escape)
      .join(',');
  });
  return {
    filename: tpl.fileName,
    csv: [headers.join(','), ...rows].join('\n'),
    count: rows.length,
  };
}

export function buildDocumentPreviewSections(
  asset: DamAsset,
  ctx: { sector: Sector; country: CountryCode; businessName: string }
): { heading: string; lines: string[] }[] {
  const law = ctx.country === 'UG' ? 'Uganda DPPA' : 'POPIA';
  return [
    {
      heading: 'Document details',
      lines: [
        `Title: ${asset.title}`,
        `Reference: ${asset.code} (v${asset.version})`,
        `Organisation: ${ctx.businessName}`,
        `Collection: ${DAM_COLLECTION_LABELS[asset.collection]}`,
        `Access level: ${DAM_ACCESS_LABELS[asset.accessLevel]}`,
      ],
    },
    {
      heading: 'Compliance & retention',
      lines: [
        `Consent verified: ${asset.consentVerified ? 'Yes' : 'Pending review'}`,
        `Privacy framework: ${law}`,
        `Uploaded by: ${asset.uploadedBy} on ${asset.uploadedAt}`,
      ],
    },
    {
      heading: 'Key clauses / contents',
      lines:
        asset.tags.length > 0
          ? [`Tags: ${asset.tags.join(', ')}`, 'Review full signed PDF or attach updates inside this vault.']
          : ['Review full signed PDF or attach updates inside this vault.'],
    },
  ];
}

export function createDefaultDamAssets(sector: Sector, country: CountryCode): DamAsset[] {
  const today = new Date().toISOString().slice(0, 10);
  const templates = getTemplatesForTenant(sector, country);
  return templates.map((tpl, idx) => ({
    id: `dam_${tpl.key}`,
    code: `DAM-${String(idx + 101)}`,
    title: tpl.title,
    fileName: tpl.fileName,
    mimeType: tpl.mimeType,
    sizeBytes: tpl.mimeType === 'text/csv' ? 2480 : 1820,
    collection: tpl.collection,
    accessLevel: tpl.accessLevel,
    consentVerified: true,
    version: 1,
    tags: [sector, country.toLowerCase(), tpl.collection],
    uploadedBy: 'System template',
    uploadedAt: today,
    columnsPreview: tpl.mimeType === 'text/csv' ? tpl.headers : undefined,
    csvSampleText: tpl.mimeType === 'text/csv' ? buildBlankTemplateCsv(tpl) : undefined,
    sourceTemplateKey: tpl.key,
    showOnIntakeForm: tpl.showOnIntakeForm,
    useAsContractTemplate: tpl.useAsContractTemplate,
  }));
}
