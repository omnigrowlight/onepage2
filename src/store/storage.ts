import {
  COUNTRY_PROFILES,
  DEFAULT_SALON_SERVICES,
  DEFAULT_SALON_STAFF,
  normalizePhone,
  slugifyBusinessName,
} from '../data/countryConfig';
import { createDefaultSiteLaunch } from '../data/siteThemes';
import type {
  CountryCode,
  DigitisedDocRecord,
  FeatureKey,
  FeeReminderTemplate,
  Invoice,
  ModuleKey,
  ModuleLayoutConfig,
  OmniGrowData,
  RolePresetName,
  Sector,
} from '../types/omnigrow';

export const MODULE_ORDER_DEFAULT: ModuleKey[] = [
  'stats',
  'addbox',
  'board',
  'forms',
  'comm',
  'tasks',
];

export const ROLE_PRESETS: Record<RolePresetName, (ModuleKey | FeatureKey)[]> = {
  Owner: ['stats', 'addbox', 'board', 'forms', 'comm', 'tasks', 'pay', 'remind'],
  'Front desk': ['addbox', 'board', 'forms', 'tasks'],
  'Bursar / cashier': ['stats', 'board', 'comm', 'pay', 'remind'],
};

export function createModuleConfig(preset: RolePresetName = 'Owner'): ModuleLayoutConfig {
  const active = new Set(ROLE_PRESETS[preset]);
  return {
    activePreset: preset,
    order: [...MODULE_ORDER_DEFAULT],
    collapsed: {},
    enabled: {
      stats: active.has('stats'),
      addbox: active.has('addbox'),
      board: active.has('board'),
      forms: active.has('forms'),
      comm: active.has('comm'),
      tasks: active.has('tasks'),
      pay: active.has('pay'),
      remind: active.has('remind'),
    },
  };
}

export function defaultTasks() {
  return [
    { id: uid('tsk'), text: 'Follow up unpaid records', done: false },
    { id: uid('tsk'), text: 'Check today’s new contacts', done: false },
  ];
}

export function createDefaultDocs(sector: Sector, country: CountryCode): DigitisedDocRecord[] {
  const law = country === 'UG' ? 'Uganda DPPA' : 'POPIA';
  const today = todayIso(0);
  if (sector === 'school') {
    return [
      {
        id: uid('doc'),
        referenceCode: 'DOC-101',
        title: 'Guardian Enrolment & Consent Pack',
        category: 'Enrolment / Consent',
        linkedName: 'All new learners',
        sourceFormat: 'E-sign form',
        recommendedTool: 'DocuSeal',
        status: 'awaiting_signature',
        retentionNote: `Retain per ${law}; restrict access to admin & principal.`,
        createdAt: today,
      },
      {
        id: uid('doc'),
        referenceCode: 'DOC-102',
        title: 'Legacy Learner Files (Birth Cert & Transfer Card)',
        category: 'ID / Birth Cert',
        linkedName: 'Archive cabinet A',
        sourceFormat: 'Paper scan (OCR)',
        recommendedTool: 'Papermerge',
        status: 'to_scan',
        retentionNote: `Scan PDF with OCR; keep minimum fields only (${law}).`,
        createdAt: today,
      },
      {
        id: uid('doc'),
        referenceCode: 'DOC-103',
        title: 'Parent Handbook & Fee Policy',
        category: 'Policy / Handbook',
        linkedName: 'School-wide',
        sourceFormat: 'PDF upload',
        recommendedTool: 'BookStack',
        status: 'ocr_indexed',
        retentionNote: 'Update annually before Term 1.',
        createdAt: today,
      },
    ];
  }
  return [
    {
      id: uid('doc'),
      referenceCode: 'DOC-201',
      title: 'Client Consultation & Patch-Test Waiver',
      category: 'Booking Waiver',
      linkedName: 'Chemical & colour clients',
      sourceFormat: 'E-sign form',
      recommendedTool: 'DocuSeal',
      status: 'awaiting_signature',
      retentionNote: `Store securely (${law}); link to client phone.`,
      createdAt: today,
    },
    {
      id: uid('doc'),
      referenceCode: 'DOC-202',
      title: 'Stylist Commission & Chair Agreement',
      category: 'Staff Contract',
      linkedName: 'All stylists',
      sourceFormat: 'E-sign form',
      recommendedTool: 'DocuSeal',
      status: 'to_scan',
      retentionNote: 'Keep signed copy for duration of contract + 3 yrs.',
      createdAt: today,
    },
    {
      id: uid('doc'),
      referenceCode: 'DOC-203',
      title: 'Opening / Hygiene Checklist & Price Book',
      category: 'Policy / Handbook',
      linkedName: 'Salon team',
      sourceFormat: 'PDF upload',
      recommendedTool: 'BookStack',
      status: 'ocr_indexed',
      retentionNote: 'Review quarterly when prices change.',
      createdAt: today,
    },
  ];
}

export function createDefaultReminderTemplates(country: CountryCode): FeeReminderTemplate[] {
  const payHint =
    country === 'UG'
      ? 'Mobile Money, bank transfer, or cash at the bursar office'
      : 'EFT or cash at the bursar office';
  return [
    {
      id: 'tpl_upcoming_3d',
      name: 'Upcoming due notice (3 days before)',
      trigger: 'upcoming_3d',
      daysOffset: -3,
      active: true,
      body: `Hello {{payerName}}, a friendly reminder from {{schoolName}}: invoice {{invoiceNumber}} for {{learnerName}} ({{amount}}) is due on {{dueDate}}. You can pay via {{bankDetails}} (${payHint}).`,
    },
    {
      id: 'tpl_overdue_1d',
      name: 'Friendly overdue reminder (1–13 days)',
      trigger: 'overdue_1d',
      daysOffset: 1,
      active: true,
      body: `Hello {{payerName}}, invoice {{invoiceNumber}} for {{learnerName}} is now past due ({{amount}}, due {{dueDate}}). Please send proof of payment or reply if you need a payment plan. — {{schoolName}}`,
    },
    {
      id: 'tpl_overdue_14d',
      name: '14-day follow-up (14–29 days)',
      trigger: 'overdue_14d',
      daysOffset: 14,
      active: true,
      body: `Dear {{payerName}}, following up on overdue invoice {{invoiceNumber}} for {{learnerName}}. Current balance: {{amount}} (due {{dueDate}}). Please pay via {{bankDetails}} or contact our bursar to arrange part payments.`,
    },
    {
      id: 'tpl_overdue_30d',
      name: '30-day bursar notice (30+ days)',
      trigger: 'overdue_30d',
      daysOffset: 30,
      active: true,
      body: `Dear {{payerName}}, invoice {{invoiceNumber}} for {{learnerName}} has been outstanding for over 30 days ({{amount}}, due {{dueDate}}). Kindly contact the {{schoolName}} bursar urgently this week so we can agree on a settlement schedule.`,
    },
  ];
}

export function getInvoiceDaysOverdue(inv: Invoice): number {
  const due = new Date(`${inv.dueDate}T00:00:00`).getTime();
  const now = new Date(`${todayIso(0)}T00:00:00`).getTime();
  return Math.floor((now - due) / (1000 * 60 * 60 * 24));
}

export function renderReminderTemplate(
  templateBody: string,
  vars: {
    payerName: string;
    learnerName: string;
    invoiceNumber: string;
    amount: string;
    dueDate: string;
    schoolName: string;
    bankDetails: string;
  }
): string {
  return templateBody
    .replaceAll('{{payerName}}', vars.payerName)
    .replaceAll('{{learnerName}}', vars.learnerName)
    .replaceAll('{{invoiceNumber}}', vars.invoiceNumber)
    .replaceAll('{{amount}}', vars.amount)
    .replaceAll('{{dueDate}}', vars.dueDate)
    .replaceAll('{{schoolName}}', vars.schoolName)
    .replaceAll('{{bankDetails}}', vars.bankDetails);
}

const STORAGE_KEY = 'omnigrow_workspace_v1';

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function getInvoicePaidTotal(inv: Invoice): number {
  return inv.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

export function getInvoiceCreditTotal(inv: Invoice): number {
  return (inv.creditNotes ?? []).reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
}

export function getInvoiceBalance(inv: Invoice): number {
  return Math.max(0, inv.amountDue - getInvoicePaidTotal(inv) - getInvoiceCreditTotal(inv));
}

export type AgeingBucket = 'current' | '1_30' | '31_60' | '61_90' | '90_plus';

export function getInvoiceAgeingBucket(inv: Invoice): AgeingBucket | null {
  if (inv.status === 'draft') return null;
  if (getInvoiceBalance(inv) <= 0) return null;
  const due = new Date(`${inv.dueDate}T00:00:00`).getTime();
  const now = new Date(`${todayIso(0)}T00:00:00`).getTime();
  const diffDays = Math.floor((now - due) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'current';
  if (diffDays <= 30) return '1_30';
  if (diffDays <= 60) return '31_60';
  if (diffDays <= 90) return '61_90';
  return '90_plus';
}

export function isInvoiceOverdue(inv: Invoice): boolean {
  if (inv.status === 'draft' || inv.status === 'paid') return false;
  const bal = getInvoiceBalance(inv);
  if (bal <= 0) return false;
  return inv.dueDate < todayIso(0);
}

export function getInvoiceDisplayStatus(
  inv: Invoice
): 'Draft' | 'Overdue' | 'Part-paid' | 'Sent' | 'Paid' {
  const bal = getInvoiceBalance(inv);
  if (inv.status === 'draft') return 'Draft';
  if (bal <= 0) return 'Paid';
  if (isInvoiceOverdue(inv)) return 'Overdue';
  if (getInvoicePaidTotal(inv) > 0) return 'Part-paid';
  return 'Sent';
}

export function normalizeWorkspaceData(parsed: OmniGrowData): OmniGrowData {
  // Backfill newly added settings cleanly for server-loaded or legacy workspaces
  if (!parsed.settings.modules) {
    parsed.settings.modules = createModuleConfig('Owner');
  }
  if (!parsed.settings.intakeOptionalFields) {
    parsed.settings.intakeOptionalFields = {
      dob: true,
      externalId: true,
      notes: true,
      preferredTime: true,
    };
  }
  return parsed;
}

export function loadWorkspace(): OmniGrowData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OmniGrowData;
    if (!parsed || !parsed.settings || !parsed.settings.sector) return null;
    normalizeWorkspaceData(parsed);
    if (typeof parsed.settings.commissionRate !== 'number') {
      parsed.settings.commissionRate = 40;
    }
    if (!Array.isArray(parsed.tasks)) {
      parsed.tasks = defaultTasks();
    }
    if (!Array.isArray(parsed.staffPayouts)) {
      parsed.staffPayouts = [];
    }
    if (!Array.isArray(parsed.chairRentPayments)) {
      parsed.chairRentPayments = [];
    }
    if (!Array.isArray(parsed.bills)) {
      parsed.bills = [];
    }
    if (!Array.isArray(parsed.integrationEvents)) {
      parsed.integrationEvents = [];
    }
    if (!parsed.siteLaunch) {
      parsed.siteLaunch = createDefaultSiteLaunch(
        parsed.settings.slug,
        parsed.settings.sector,
        parsed.settings.country
      );
    }
    if (!Array.isArray(parsed.docs)) {
      parsed.docs = createDefaultDocs(parsed.settings.sector, parsed.settings.country);
    }
    if (!Array.isArray(parsed.reminderTemplates) || parsed.reminderTemplates.length === 0) {
      parsed.reminderTemplates = createDefaultReminderTemplates(parsed.settings.country);
    }
    if (!Array.isArray(parsed.reminderLogs)) {
      parsed.reminderLogs = [];
    }
    parsed.feePlans = (parsed.feePlans ?? []).map((fp) => ({
      ...fp,
      cadence: fp.cadence ?? 'term',
    }));
    const defaultDays = [
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      ['Thu', 'Fri', 'Sat'],
    ];
    parsed.staff = (parsed.staff ?? []).map((st, idx) => ({
      ...st,
      commissionRate:
        typeof st.commissionRate === 'number'
          ? st.commissionRate
          : parsed.settings.commissionRate,
      chairLabel: st.chairLabel || `Chair ${idx + 1}`,
      arrangement: st.arrangement ?? 'commission',
      workingDays: Array.isArray(st.workingDays) && st.workingDays.length > 0
        ? st.workingDays
        : defaultDays[idx % defaultDays.length],
      clientOwner: st.clientOwner ?? (st.arrangement === 'chair_renter' ? 'stylist' : 'salon'),
    }));
    return parsed;
  } catch {
    return null;
  }
}

export function exportWorkspaceBackup(data: OmniGrowData): { updated: OmniGrowData; filename: string } {
  const stamp = new Date().toISOString();
  const updated: OmniGrowData = {
    ...data,
    settings: {
      ...data.settings,
      lastBackupAt: stamp,
    },
  };
  const filename = `omnigrow-backup-${data.settings.slug}-${stamp.slice(0, 10)}.json`;
  const payload = JSON.stringify({ app: 'OmniGrow', schemaVersion: 1, exportedAt: stamp, data: updated }, null, 2);
  downloadTextFile(filename, payload, 'application/json;charset=utf-8;');
  return { updated, filename };
}

export function parseWorkspaceBackup(raw: string): { ok: true; data: OmniGrowData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as { app?: string; data?: OmniGrowData } | OmniGrowData;
    const candidate =
      parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
        ? parsed.data
        : (parsed as OmniGrowData);
    if (!candidate || !candidate.settings || !candidate.settings.sector || !candidate.settings.businessName) {
      return { ok: false, error: 'This file does not look like an OmniGrow workspace backup.' };
    }
    if (!candidate.settings.modules) {
      candidate.settings.modules = createModuleConfig('Owner');
    }
    if (!candidate.settings.intakeOptionalFields) {
      candidate.settings.intakeOptionalFields = {
        dob: true,
        externalId: true,
        notes: true,
        preferredTime: true,
      };
    }
    if (typeof candidate.settings.commissionRate !== 'number') {
      candidate.settings.commissionRate = 40;
    }
    if (!Array.isArray(candidate.tasks)) candidate.tasks = defaultTasks();
    if (!Array.isArray(candidate.staffPayouts)) candidate.staffPayouts = [];
    if (!Array.isArray(candidate.chairRentPayments)) candidate.chairRentPayments = [];
    if (!Array.isArray(candidate.bills)) candidate.bills = [];
    if (!Array.isArray(candidate.integrationEvents)) candidate.integrationEvents = [];
    if (!candidate.siteLaunch) {
      candidate.siteLaunch = createDefaultSiteLaunch(
        candidate.settings.slug || slugifyBusinessName(candidate.settings.businessName),
        candidate.settings.sector,
        candidate.settings.country || 'ZA'
      );
    }
    if (!Array.isArray(candidate.docs)) {
      candidate.docs = createDefaultDocs(candidate.settings.sector, candidate.settings.country || 'ZA');
    }
    if (!Array.isArray(candidate.reminderTemplates) || candidate.reminderTemplates.length === 0) {
      candidate.reminderTemplates = createDefaultReminderTemplates(candidate.settings.country || 'ZA');
    }
    if (!Array.isArray(candidate.reminderLogs)) {
      candidate.reminderLogs = [];
    }
    if (!Array.isArray(candidate.grades)) candidate.grades = [];
    if (!Array.isArray(candidate.feePlans)) candidate.feePlans = [];
    if (!Array.isArray(candidate.guardians)) candidate.guardians = [];
    if (!Array.isArray(candidate.learners)) candidate.learners = [];
    if (!Array.isArray(candidate.enrolments)) candidate.enrolments = [];
    if (!Array.isArray(candidate.invoices)) candidate.invoices = [];
    if (!Array.isArray(candidate.services)) candidate.services = [];
    if (!Array.isArray(candidate.staff)) candidate.staff = [];
    if (!Array.isArray(candidate.clients)) candidate.clients = [];
    if (!Array.isArray(candidate.bookings)) candidate.bookings = [];
    candidate.feePlans = candidate.feePlans.map((fp) => ({ ...fp, cadence: fp.cadence ?? 'term' }));
    candidate.staff = candidate.staff.map((st, idx) => ({
      ...st,
      commissionRate: typeof st.commissionRate === 'number' ? st.commissionRate : candidate.settings.commissionRate,
      chairLabel: st.chairLabel || `Chair ${idx + 1}`,
      arrangement: st.arrangement ?? 'commission',
      workingDays: Array.isArray(st.workingDays) && st.workingDays.length > 0
        ? st.workingDays
        : ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      clientOwner: st.clientOwner ?? (st.arrangement === 'chair_renter' ? 'stylist' : 'salon'),
    }));
    return { ok: true, data: candidate };
  } catch {
    return { ok: false, error: 'Could not read that JSON file. Please pick an unmodified OmniGrow backup.' };
  }
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function saveWorkspace(data: OmniGrowData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage quota full or blocked in private iframe
  }
}

export function clearWorkspace(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function createFreshWorkspace(params: {
  sector: Sector;
  businessName: string;
  whatsappNumber: string;
  country?: CountryCode;
}): OmniGrowData {
  const country: CountryCode = params.country ?? 'ZA';
  const profile = COUNTRY_PROFILES[country];
  const currentYear = new Date().getFullYear();

  const grades =
    params.sector === 'school'
      ? profile.defaultGrades.map((g) => ({
          id: uid('grd'),
          grade: g.grade,
          className: g.className,
        }))
      : [];

  const feePlans =
    params.sector === 'school'
      ? profile.defaultFeePlans.map((fp) => ({
          id: uid('fp'),
          name: fp.name,
          amount: fp.amount,
          cadence: 'term' as const,
          description: fp.description,
        }))
      : [];

  const services =
    params.sector === 'salon'
      ? DEFAULT_SALON_SERVICES.map((s) => ({ ...s, id: uid('svc') }))
      : [];

  const staff =
    params.sector === 'salon'
      ? DEFAULT_SALON_STAFF.map((st, idx) => ({
          ...st,
          id: uid('stf'),
          commissionRate: idx === 0 ? 45 : idx === 1 ? 40 : 35,
          chairLabel: `Chair ${idx + 1}`,
          arrangement: (idx === 1 ? 'chair_renter' : 'commission') as 'commission' | 'chair_renter',
          workingDays:
            idx === 0
              ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
              : idx === 1
              ? ['Tue', 'Wed', 'Thu', 'Fri', 'Sat']
              : ['Thu', 'Fri', 'Sat'],
          rentAmount: idx === 1 ? (country === 'UG' ? 250000 : 1200) : undefined,
          rentCadence: idx === 1 ? ('week' as const) : undefined,
          clientOwner: (idx === 1 ? 'stylist' : 'salon') as 'salon' | 'stylist',
        }))
      : [];

  return {
    settings: {
      slug: slugifyBusinessName(params.businessName),
      sector: params.sector,
      businessName: params.businessName.trim(),
      whatsappNumber: params.whatsappNumber.trim(),
      country,
      schoolCategory: params.sector === 'school' ? 'independent' : undefined,
      currentYear,
      currentTerm: profile.terms[0],
      requireDeposit: params.sector === 'salon',
      defaultDepositPercent: 25,
      commissionRate: 40,
      payments: {
        bankName: '',
        accountName: params.businessName.trim(),
        accountNumber: '',
        branchOrSwift: '',
        mobileMoneyNumber: country === 'UG' ? params.whatsappNumber.trim() : '',
        mobileMoneyProvider: country === 'UG' ? 'MTN MoMo / Airtel Money' : '',
        gatewayStatus: {
          yoco: false,
          payfast: false,
          pawapay: false,
        },
      },
      plan: 'free',
      freeCap: 30,
      whatsappBundleRemaining: 50,
      modules: createModuleConfig('Owner'),
      intakeOptionalFields: {
        dob: true,
        externalId: true,
        notes: true,
        preferredTime: true,
      },
    },
    tasks: defaultTasks(),
    grades,
    feePlans,
    guardians: [],
    learners: [],
    enrolments: [],
    invoices: [],
    services,
    staff,
    clients: [],
    bookings: [],
    staffPayouts: [],
    bills: [],
    integrationEvents: [],
    siteLaunch: createDefaultSiteLaunch(
      slugifyBusinessName(params.businessName),
      params.sector,
      country
    ),
    docs: createDefaultDocs(params.sector, country),
    reminderTemplates: createDefaultReminderTemplates(country),
    reminderLogs: [],
  };
}

export function createSampleWorkspace(
  preset: 'ZA_SCHOOL' | 'UG_SCHOOL' | 'SALON'
): OmniGrowData {
  if (preset === 'SALON') {
    const ws = createFreshWorkspace({
      sector: 'salon',
      businessName: 'Sable Hair & Beauty Studio',
      whatsappNumber: '+27 82 555 0190',
      country: 'ZA',
    });
    ws.settings.slug = 'sable-hair-studio';
    ws.settings.payments.bankName = 'First National Bank';
    ws.settings.payments.accountNumber = '6289 4410 223';
    ws.settings.payments.branchOrSwift = '250655';
    ws.settings.sharedLinkAt = todayIso(-2);
    ws.settings.setupReviewedAt = todayIso(-3);

    const [svcCut, svcBraids, svcGel, svcFade] = ws.services;
    const [stf1, stf2, stf3] = ws.staff;

    // Configure chair rental pilot example on sample salon
    stf2.arrangement = 'chair_renter';
    stf2.chairLabel = 'Chair 2';
    stf2.workingDays = ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    stf2.rentAmount = 1200;
    stf2.rentCadence = 'week';
    stf2.clientOwner = 'stylist';
    stf2.paymentHandle = 'FNB 6201 9980 112 (stylist direct)';

    ws.chairRentPayments = [
      {
        id: uid('rent'),
        staffId: stf2.id,
        staffName: stf2.name,
        chairLabel: 'Chair 2',
        amount: 1200,
        periodLabel: 'This week',
        method: 'eft',
        reference: 'RENT-CH2-001',
        date: todayIso(-2),
      },
    ];

    const c1 = {
      id: uid('cli'),
      fullName: 'Naledi Maseko',
      phone: '+27 82 555 0175',
      normalizedPhone: normalizePhone('+27 82 555 0175', '27'),
      notes: 'Prefers morning slots.',
      createdAt: todayIso(-6),
    };
    const c2 = {
      id: uid('cli'),
      fullName: 'Zanele Nkosi',
      phone: '+27 71 555 0133',
      normalizedPhone: normalizePhone('+27 71 555 0133', '27'),
      createdAt: todayIso(-4),
    };
    const c3 = {
      id: uid('cli'),
      fullName: 'Tshepo Modise',
      phone: '+27 83 555 0189',
      normalizedPhone: normalizePhone('+27 83 555 0189', '27'),
      createdAt: todayIso(-12),
    };
    const c4 = {
      id: uid('cli'),
      fullName: 'Palesa Molefe',
      phone: '+27 76 555 0154',
      normalizedPhone: normalizePhone('+27 76 555 0154', '27'),
      createdAt: todayIso(-21),
    };
    ws.clients = [c1, c2, c3, c4];

    ws.bookings = [
      {
        id: uid('bk'),
        clientId: c1.id,
        serviceId: svcBraids.id,
        serviceName: svcBraids.name,
        staffId: stf2.id,
        staffName: stf2.name,
        date: todayIso(1),
        time: '09:00',
        price: svcBraids.price,
        depositRequired: svcBraids.depositAmount,
        depositStatus: 'requested',
        stage: 'booked',
        payments: [],
        createdAt: todayIso(-1),
      },
      {
        id: uid('bk'),
        clientId: c2.id,
        serviceId: svcGel.id,
        serviceName: svcGel.name,
        staffId: stf3.id,
        staffName: stf3.name,
        date: todayIso(0),
        time: '13:30',
        price: svcGel.price,
        depositRequired: svcGel.depositAmount,
        depositStatus: 'paid',
        stage: 'confirmed',
        confirmationSentAt: todayIso(-1),
        payments: [
          {
            id: uid('pay'),
            amount: svcGel.depositAmount,
            method: 'eft',
            reference: 'EFT-ZN-401',
            date: todayIso(-1),
            recordedAt: new Date().toISOString(),
            note: 'Booking deposit',
          },
        ],
        createdAt: todayIso(-2),
      },
      {
        id: uid('bk'),
        clientId: c3.id,
        serviceId: svcFade.id,
        serviceName: svcFade.name,
        staffId: stf3.id,
        staffName: stf3.name,
        date: todayIso(-3),
        time: '11:00',
        price: svcFade.price,
        depositRequired: svcFade.depositAmount,
        depositStatus: 'paid',
        stage: 'visited',
        confirmationSentAt: todayIso(-4),
        payments: [
          {
            id: uid('pay'),
            amount: svcFade.price,
            method: 'cash',
            reference: 'CASH-109',
            date: todayIso(-3),
            recordedAt: new Date().toISOString(),
          },
        ],
        createdAt: todayIso(-5),
      },
      {
        id: uid('bk'),
        clientId: c4.id,
        serviceId: svcCut.id,
        serviceName: svcCut.name,
        staffId: stf1.id,
        staffName: stf1.name,
        date: todayIso(-28),
        time: '10:30',
        price: svcCut.price,
        depositRequired: svcCut.depositAmount,
        depositStatus: 'paid',
        stage: 'rebook',
        confirmationSentAt: todayIso(-29),
        payments: [
          {
            id: uid('pay'),
            amount: svcCut.price,
            method: 'eft',
            reference: 'EFT-PM-219',
            date: todayIso(-28),
            recordedAt: new Date().toISOString(),
          },
        ],
        createdAt: todayIso(-30),
      },
    ];

    return ws;
  }

  const isUg = preset === 'UG_SCHOOL';
  const ws = createFreshWorkspace({
    sector: 'school',
    businessName: isUg ? 'Kampala Horizon Primary School' : 'Greenfield Independent Academy',
    whatsappNumber: isUg ? '+256 772 555 010' : '+27 82 555 0100',
    country: isUg ? 'UG' : 'ZA',
  });
  ws.settings.slug = isUg ? 'kampala-horizon' : 'greenfield-academy';
  const cc = isUg ? '256' : '27';
  const law = isUg ? 'Uganda DPPA' : 'POPIA';

  ws.settings.setupReviewedAt = todayIso(-4);
  ws.settings.sharedLinkAt = todayIso(-2);
  ws.settings.schoolExternalId = isUg ? 'EMIS-UG-40219' : 'ZA-IND-7782';
  ws.settings.payments.bankName = isUg ? 'Stanbic Bank Uganda' : 'Standard Bank';
  ws.settings.payments.accountNumber = isUg ? '9030012345678' : '0124 889 4410';
  ws.settings.payments.branchOrSwift = isUg ? 'SBICUGKX' : '051001';

  const g1 = {
    id: uid('grd'),
    fullName: isUg ? 'Sarah Namukasa' : 'Nomsa Ndlovu',
    phone: isUg ? '+256 772 555 021' : '+27 82 555 0114',
    normalizedPhone: normalizePhone(isUg ? '+256 772 555 021' : '+27 82 555 0114', cc),
    relationship: 'Mother',
    createdAt: todayIso(-14),
  };
  const g2 = {
    id: uid('grd'),
    fullName: isUg ? 'Peter Okello' : 'Annelize van der Merwe',
    phone: isUg ? '+256 701 555 044' : '+27 72 555 0161',
    normalizedPhone: normalizePhone(isUg ? '+256 701 555 044' : '+27 72 555 0161', cc),
    relationship: isUg ? 'Uncle (Fee Payer)' : 'Mother',
    createdAt: todayIso(-10),
  };
  const g3 = {
    id: uid('grd'),
    fullName: isUg ? 'Florence Tumusiime' : 'Thabo Khumalo',
    phone: isUg ? '+256 782 555 067' : '+27 84 555 0127',
    normalizedPhone: normalizePhone(isUg ? '+256 782 555 067' : '+27 84 555 0127', cc),
    relationship: isUg ? 'Mother' : 'Father',
    createdAt: todayIso(-5),
  };
  ws.guardians = [g1, g2, g3];

  const planA = ws.feePlans[0]; // Day / Standard
  const planB = ws.feePlans[1] ?? ws.feePlans[0]; // Boarding / Aftercare
  const class1 = ws.grades[isUg ? 5 : 4] ?? ws.grades[0];
  const class2 = ws.grades[isUg ? 3 : 2] ?? ws.grades[0];
  const class3 = ws.grades[isUg ? 7 : 5] ?? ws.grades[0];
  const class4 = ws.grades[isUg ? 10 : 1] ?? ws.grades[0];

  // Two siblings linked to guardian g1!
  const l1 = {
    id: uid('lrn'),
    fullName: isUg ? 'Amina Nalubega' : 'Amahle Ndlovu',
    externalId: isUg ? 'LIN-UG-88201' : 'SA-2026-0101',
    stage: 'paid' as const,
    guardianIds: [g1.id],
    payerGuardianId: g1.id,
    payerName: g1.fullName,
    payerPhone: g1.phone,
    consentCaptured: true,
    consentLaw: law as 'POPIA' | 'Uganda DPPA',
    consentTimestamp: todayIso(-14),
    createdAt: todayIso(-14),
  };
  const l2 = {
    id: uid('lrn'),
    fullName: isUg ? 'Daniel Ssemwogerere' : 'Sipho Ndlovu',
    externalId: isUg ? '' : 'SA-2026-0102',
    stage: 'invoiced' as const,
    guardianIds: [g1.id],
    payerGuardianId: g1.id,
    payerName: isUg ? 'Joseph Ssemwogerere' : 'David Ndlovu',
    payerPhone: isUg ? '+256 772 555 099' : '+27 83 555 0198',
    consentCaptured: true,
    consentLaw: law as 'POPIA' | 'Uganda DPPA',
    consentTimestamp: todayIso(-12),
    notes: 'Shares guardian phone with sibling; separate fee payer.',
    createdAt: todayIso(-12),
  };
  const l3 = {
    id: uid('lrn'),
    fullName: isUg ? 'Samuel Okello' : 'Liam van der Merwe',
    externalId: isUg ? 'LIN-UG-88202' : 'SA-2026-0103',
    stage: 'invoiced' as const,
    guardianIds: [g2.id],
    payerGuardianId: g2.id,
    payerName: g2.fullName,
    payerPhone: g2.phone,
    consentCaptured: true,
    consentLaw: law as 'POPIA' | 'Uganda DPPA',
    consentTimestamp: todayIso(-10),
    createdAt: todayIso(-10),
  };
  const l4 = {
    id: uid('lrn'),
    fullName: isUg ? 'Hope Tumusiime' : 'Zuri Khumalo',
    externalId: '',
    stage: 'applied' as const,
    guardianIds: [g3.id],
    payerGuardianId: g3.id,
    payerName: g3.fullName,
    payerPhone: g3.phone,
    consentCaptured: true,
    consentLaw: law as 'POPIA' | 'Uganda DPPA',
    consentTimestamp: todayIso(-1),
    createdAt: todayIso(-1),
  };
  ws.learners = [l1, l2, l3, l4];

  const makeEnr = (learnerId: string, grd: typeof class1, plan: typeof planA, status: 'active' | 'pending') => ({
    id: uid('enr'),
    learnerId,
    year: ws.settings.currentYear,
    term: ws.settings.currentTerm,
    gradeClassId: grd.id,
    gradeLabel: grd.className,
    feePlanId: plan.id,
    feePlanName: plan.name,
    feeAmount: plan.amount,
    status,
    createdAt: todayIso(-10),
  });

  const e1 = makeEnr(l1.id, class1, planB, 'active');
  const e2 = makeEnr(l2.id, class2, planA, 'active');
  const e3 = makeEnr(l3.id, class3, planA, 'active');
  const e4 = makeEnr(l4.id, class4, planB, 'pending');
  ws.enrolments = [e1, e2, e3, e4];

  ws.invoices = [
    {
      id: uid('inv'),
      invoiceNumber: `INV-${ws.settings.currentYear}-001`,
      learnerId: l1.id,
      enrolmentId: e1.id,
      payerName: l1.payerName,
      payerPhone: l1.payerPhone,
      description: `${ws.settings.currentTerm} fees — ${class1.className} (${planB.name})`,
      term: ws.settings.currentTerm,
      year: ws.settings.currentYear,
      amountDue: planB.amount,
      dueDate: todayIso(10),
      status: 'paid',
      sentAt: todayIso(-13),
      payments: [
        {
          id: uid('pay'),
          amount: planB.amount,
          method: isUg ? 'mobile_money' : 'eft',
          reference: isUg ? 'MOMO-88412' : 'EFT-88412',
          date: todayIso(-8),
          recordedAt: new Date().toISOString(),
        },
      ],
      createdAt: todayIso(-14),
    },
    {
      id: uid('inv'),
      invoiceNumber: `INV-${ws.settings.currentYear}-002`,
      learnerId: l2.id,
      enrolmentId: e2.id,
      payerName: l2.payerName,
      payerPhone: l2.payerPhone,
      description: `${ws.settings.currentTerm} fees — ${class2.className} (${planA.name})`,
      term: ws.settings.currentTerm,
      year: ws.settings.currentYear,
      amountDue: planA.amount,
      dueDate: todayIso(-5), // OVERDUE!
      status: isUg ? 'part_paid' : 'sent',
      sentAt: todayIso(-12),
      payments: isUg
        ? [
            {
              id: uid('pay'),
              amount: Math.round(planA.amount * 0.45),
              method: 'mobile_money',
              reference: 'AIRTEL-22014',
              date: todayIso(-7),
              recordedAt: new Date().toISOString(),
              note: 'First instalment',
            },
          ]
        : [],
      createdAt: todayIso(-12),
    },
    {
      id: uid('inv'),
      invoiceNumber: `INV-${ws.settings.currentYear}-003`,
      learnerId: l3.id,
      enrolmentId: e3.id,
      payerName: l3.payerName,
      payerPhone: l3.payerPhone,
      description: `${ws.settings.currentTerm} fees — ${class3.className} (${planA.name})`,
      term: ws.settings.currentTerm,
      year: ws.settings.currentYear,
      amountDue: planA.amount,
      dueDate: todayIso(14),
      status: 'part_paid',
      sentAt: todayIso(-9),
      payments: [
        {
          id: uid('pay'),
          amount: Math.round(planA.amount * 0.5),
          method: 'cash',
          reference: 'RCPT-0041',
          date: todayIso(-4),
          recordedAt: new Date().toISOString(),
          note: 'Half paid at office',
        },
      ],
      createdAt: todayIso(-10),
    },
    {
      id: uid('inv'),
      invoiceNumber: `INV-${ws.settings.currentYear}-004`,
      learnerId: l4.id,
      enrolmentId: e4.id,
      payerName: l4.payerName,
      payerPhone: l4.payerPhone,
      description: `${ws.settings.currentTerm} fees — ${class4.className} (${planB.name})`,
      term: ws.settings.currentTerm,
      year: ws.settings.currentYear,
      amountDue: planB.amount,
      dueDate: todayIso(21),
      status: 'draft',
      payments: [],
      createdAt: todayIso(-1),
    },
  ];

  return ws;
}

export function nextInvoiceNumber(existing: Invoice[], year: number): string {
  const prefix = `INV-${year}-`;
  let maxSeq = 0;
  for (const inv of existing) {
    if (typeof inv.invoiceNumber === 'string' && inv.invoiceNumber.startsWith(prefix)) {
      const parsed = Number.parseInt(inv.invoiceNumber.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  const num = Math.max(maxSeq, existing.length) + 1;
  return `${prefix}${String(num).padStart(3, '0')}`;
}

export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        lines.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    lines.push(row);
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0];
  const rows = lines.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export function toCsv(headers: string[], rows: (string | number | undefined)[][]): string {
  const escape = (val: string | number | undefined) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
