import type { OmniGrowData } from '../types/omnigrow';

export interface CrmPrefillRecord {
  id: string;
  kind: 'client' | 'guardian' | 'learner';
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  emergencyContact?: string;
  dateOfBirth?: string;
  externalId?: string;
  notes?: string;
  relationship?: string;
  customFields?: Record<string, string>;
  subtitle: string;
}

export interface PrefillFieldDef {
  id: string;
  label: string;
  type: string;
  options?: string[];
}

export function buildCrmPrefillRecords(data: OmniGrowData): CrmPrefillRecord[] {
  const out: CrmPrefillRecord[] = [];
  const guardianById = new Map((data.guardians ?? []).map((g) => [g.id, g]));

  for (const c of data.clients ?? []) {
    out.push({
      id: `client:${c.id}`,
      kind: 'client',
      fullName: c.fullName || '',
      phone: c.phone || '',
      email: c.email || undefined,
      address: c.address || undefined,
      emergencyContact: c.emergencyContact || undefined,
      notes: c.notes || undefined,
      customFields: c.customFields,
      subtitle: [c.phone, c.email].filter(Boolean).join(' · ') || 'Client',
    });
  }

  for (const l of data.learners ?? []) {
    const primaryGuardian = l.guardianIds?.map((gid) => guardianById.get(gid)).find(Boolean);
    out.push({
      id: `learner:${l.id}`,
      kind: 'learner',
      fullName: l.fullName || '',
      phone: l.payerPhone || primaryGuardian?.phone || '',
      email: l.email || primaryGuardian?.email || undefined,
      address: l.address || undefined,
      emergencyContact: l.emergencyContact || (primaryGuardian ? `${primaryGuardian.fullName} (${primaryGuardian.phone})` : undefined),
      dateOfBirth: l.dateOfBirth || undefined,
      externalId: l.externalId || undefined,
      notes: l.notes || undefined,
      relationship: primaryGuardian?.relationship || undefined,
      customFields: l.customFields,
      subtitle: [l.externalId, primaryGuardian ? `Guardian: ${primaryGuardian.fullName}` : l.payerPhone]
        .filter(Boolean)
        .join(' · ') || 'Learner',
    });
  }

  for (const g of data.guardians ?? []) {
    out.push({
      id: `guardian:${g.id}`,
      kind: 'guardian',
      fullName: g.fullName || '',
      phone: g.phone || '',
      email: g.email || undefined,
      relationship: g.relationship || undefined,
      subtitle: [g.relationship, g.phone].filter(Boolean).join(' · ') || 'Guardian',
    });
  }

  return out.sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function matchFieldValue(
  label: string,
  type: string,
  record: CrmPrefillRecord
): string {
  if (type === 'file') return '';
  const norm = (label || '').trim().toLowerCase();

  // Direct match against saved customFields first
  if (record.customFields) {
    for (const [k, v] of Object.entries(record.customFields)) {
      if (!v) continue;
      if (k.trim().toLowerCase() === norm) return String(v);
    }
  }

  if (/e-?mail/.test(norm)) return record.email ?? '';
  if (/full\s*name|your\s*name|contact\s*name|^name$/.test(norm)) return record.fullName ?? '';
  if (/phone|whatsapp|mobile|cell|tel/.test(norm)) return record.phone ?? '';
  if (/date\s*of\s*birth|\bdob\b|birthday/.test(norm)) return record.dateOfBirth ?? '';
  if (/address|suburb|location|street|city/.test(norm)) return record.address ?? '';
  if (/emergency/.test(norm)) return record.emergencyContact ?? '';
  if (/\blin\b|id\s*(or\s*passport\s*)?number|passport\s*number|external\s*id/.test(norm)) {
    return record.externalId ?? '';
  }
  if (/note|allerg|medical|remark|comment|prayer|why are you/.test(norm)) {
    return record.notes ?? '';
  }
  if (/relation/.test(norm)) return record.relationship ?? '';
  return '';
}

function safeParamValue(raw: string, max = 300): string {
  return raw.trim().slice(0, max);
}

export function buildPrefillParams(
  record: CrmPrefillRecord,
  fields: PrefillFieldDef[] = []
): URLSearchParams {
  const params = new URLSearchParams();
  if (record.fullName) params.set('name', safeParamValue(record.fullName, 160));
  if (record.phone) params.set('phone', safeParamValue(record.phone, 40));
  if (record.email) params.set('email', safeParamValue(record.email, 160));
  if (record.address) params.set('address', safeParamValue(record.address, 240));
  if (record.emergencyContact) params.set('emergency', safeParamValue(record.emergencyContact, 160));
  if (record.dateOfBirth) params.set('dob', safeParamValue(record.dateOfBirth, 30));
  if (record.notes) params.set('notes', safeParamValue(record.notes, 300));

  for (const f of fields) {
    if (f.type === 'file') continue;
    const val = matchFieldValue(f.label, f.type, record);
    if (val) {
      params.set(`f_${f.id}`, safeParamValue(val, 240));
    }
  }
  return params;
}

export function buildPrefilledFormUrl(
  baseLink: string,
  record: CrmPrefillRecord,
  fields: PrefillFieldDef[] = []
): string {
  const cleanBase = baseLink.split('?')[0];
  const qs = buildPrefillParams(record, fields).toString();
  return qs ? `${cleanBase}?${qs}` : cleanBase;
}

export interface ParsedFormPrefill {
  name: string;
  phone: string;
  email: string;
  address: string;
  emergency: string;
  dob: string;
  notes: string;
  fieldValues: Record<string, string>;
  hasAny: boolean;
}

export function parsePrefillFromPath(path: string): ParsedFormPrefill {
  const queryIdx = path.indexOf('?');
  const rawQuery = queryIdx >= 0 ? path.slice(queryIdx + 1) : '';
  const params = new URLSearchParams(rawQuery);
  const fieldValues: Record<string, string> = {};

  params.forEach((value, key) => {
    if (key.startsWith('f_') && value.trim()) {
      fieldValues[key.slice(2)] = safeParamValue(value, 300);
    }
  });

  const parsed: ParsedFormPrefill = {
    name: safeParamValue(params.get('name') ?? '', 160),
    phone: safeParamValue(params.get('phone') ?? '', 40),
    email: safeParamValue(params.get('email') ?? '', 160),
    address: safeParamValue(params.get('address') ?? '', 240),
    emergency: safeParamValue(params.get('emergency') ?? '', 160),
    dob: safeParamValue(params.get('dob') ?? '', 30),
    notes: safeParamValue(params.get('notes') ?? '', 300),
    fieldValues,
    hasAny: false,
  };
  parsed.hasAny = Boolean(
    parsed.name ||
      parsed.phone ||
      parsed.email ||
      parsed.address ||
      parsed.emergency ||
      parsed.dob ||
      parsed.notes ||
      Object.keys(fieldValues).length > 0
  );
  return parsed;
}
