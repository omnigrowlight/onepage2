import React, { useEffect, useState } from 'react';
import { PublicForm } from './PublicForm';
import { Scanner } from './Scanner';
import QRCode from 'qrcode';
import { getAuthToken } from '../utils/saasApi';
import { buildPrefilledFormUrl, type CrmPrefillRecord } from '../utils/crmPrefill';

const box = 'px-2.5 py-1.5 border border-[#D0D5DD] rounded-lg text-sm bg-white';
const btn = 'px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D0D5DD] bg-white cursor-pointer';
const id = () => Math.random().toString(36).slice(2, 10);
// "label|type|flags|options": r = required, s = sensitive
// Starting values only: each tenant sets its own names, fees, length and colour.
const plans = () => ([['Student', '#1D4ED8', 12], ['Associate', '#047857', 12], ['Silver', '#9CA3AF', 12], ['Gold', '#CA8A04', 12], ['Royal', '#6D28D9', 12], ['Lifetime', '#111827', 0]] as const)
  .map(([name, colour, months]) => ({ id: id(), name, colour, months, fee: 0 }));
const PURPOSE_OPTIONS = [
  ['client_intake', 'New client intake'],
  ['consent', 'Consent & consultation'],
  ['job_application', 'Job application'],
  ['event_registration', 'Event registration'],
  ['membership_registration', 'Membership registration'],
  ['identity_check', 'Identity check (KYC)'],
  ['enquiry', 'General enquiry'],
  ['custom', 'Custom form'],
] as const;
type FormPurpose = (typeof PURPOSE_OPTIONS)[number][0];

const ACCESS_OPTIONS = [
  ['owner_only', 'Owner only'],
  ['owner_manager', 'Owner & managers'],
  ['all_staff', 'All staff (private fields hidden)'],
] as const;
type SubmissionAccess = (typeof ACCESS_OPTIONS)[number][0];

const SUBMISSION_STATUSES = ['New', 'In review', 'Approved', 'Declined'] as const;

const purposeLabel = (p?: string) =>
  PURPOSE_OPTIONS.find(([k]) => k === p)?.[1] ?? 'Custom form';

const accessLabel = (a?: string) =>
  ACCESS_OPTIONS.find(([k]) => k === a)?.[1] ?? 'Owner & managers';

const defaultAccessForPurpose = (p: FormPurpose): SubmissionAccess =>
  p === 'job_application' || p === 'identity_check' ? 'owner_only' : 'owner_manager';

const inferPurpose = (f: any): FormPurpose => {
  if (PURPOSE_OPTIONS.some(([k]) => k === f?.purpose)) return f.purpose as FormPurpose;
  if (f?.event) return 'event_registration';
  if (f?.membership) return 'membership_registration';
  const t = String(f?.title ?? '').toLowerCase();
  if (t.includes('identity') || t.includes('kyc')) return 'identity_check';
  if (t.includes('job') || t.includes('career') || t.includes('recruit')) return 'job_application';
  if (t.includes('consent') || t.includes('consultation')) return 'consent';
  if (t.includes('intake') || t.includes('new client') || t.includes('application')) return 'client_intake';
  if (t.includes('enquir') || t.includes('rental') || t.includes('visitor')) return 'enquiry';
  return 'custom';
};

const normalizeStatus = (raw?: string): (typeof SUBMISSION_STATUSES)[number] => {
  if (!raw || raw === 'Pending') return 'New';
  if (raw === 'Rejected') return 'Declined';
  if ((SUBMISSION_STATUSES as readonly string[]).includes(raw)) {
    return raw as (typeof SUBMISSION_STATUSES)[number];
  }
  return 'New';
};

const statusBadgeClass = (st: string) => {
  switch (st) {
    case 'Approved':
      return 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]';
    case 'In review':
      return 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
    case 'Declined':
      return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
    default:
      return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
  }
};

const make = (title: string, rows: string[], purpose: FormPurpose = 'custom', attachToBooking = false) => ({
  id: id(),
  title,
  purpose,
  submissionAccess: defaultAccessForPurpose(purpose),
  publishStatus: 'draft' as const,
  draftVersion: 1,
  publishedVersion: 0,
  attachToBooking,
  pipeline: purpose === 'client_intake' || purpose === 'enquiry',
  approval: purpose === 'identity_check' || purpose === 'job_application',
  event:
    purpose === 'event_registration'
      ? {
          date: '',
          time: '',
          venue: '',
          capacity: 0,
          pendingHoldHours: 24,
          transferRule: 'Ticket transfers allowed up to 24 hours before doors open.',
          cancellationRule: 'Full refund if cancelled by the organiser. Buyer cancellations follow event notice.',
          postponementRule: 'Tickets stay valid for the new date, or buyers may request a refund within 14 days.',
          payoutSchedule: 'after_event',
          types: [{ id: id(), name: 'Regular', price: 0, capacity: 0, salesStart: '', salesEnd: '' }],
        }
      : undefined,
  membership: purpose === 'membership_registration' ? { prefix: 'MEM', plans: plans() } : undefined,
  fields: rows.map((row) => {
    const [label, type, flags = '', options = ''] = row.split('|');
    return { id: id(), label, type, required: flags.includes('r'), sensitive: flags.includes('s'), options: options ? options.split(',') : [] };
  }),
});
const QUICK: [string, string][] = [['Email', 'text'], ['Suburb', 'text'], ['Emergency contact', 'text'], ['Notes', 'textarea'], ['Document or photo', 'file']];
const TEMPLATES: [string, string, string[], FormPurpose, boolean][] = [
  ['New client intake', 'New client intake', ['Email|text|r', 'Allergies or sensitivities|textarea|s', 'How did you hear about us?|text', 'Inspiration photo|file|s'], 'client_intake', true],
  ['Consent & consultation', 'Consent & consultation', ['Treatment allergies or conditions|textarea|rs', 'Patch test completed?|checkbox|r', 'Emergency contact|text|r', 'Signed consent / photo|file|s'], 'consent', true],
  ['Job application', 'Job application', ['Position applying for|text|r', 'Email|text|r', 'Years of experience|number|r', 'Portfolio or CV|file|rs'], 'job_application', false],
  ['Event registration', 'Event registration', ['Email|text|r'], 'event_registration', false],
  ['Membership registration', 'Membership registration', ['Email|text|r', 'Country or chapter|text|r', 'Your photo|file|r'], 'membership_registration', false],
  ['KYC identity check', 'Identity verification', ['ID type|select|rs|South African ID,Passport,National ID', 'ID or passport number|text|rs', 'Date of birth|date|rs', 'Residential address|textarea|rs', 'Copy of ID or passport|file|rs', 'Proof of address|file|rs'], 'identity_check', false],
  ['Church visitor', 'Welcome, visitor', ['Visit date|date|r', 'How did you hear about us?|text|s', 'May we call you?|checkbox|s', 'Prayer request|textarea|s'], 'enquiry', false],
  ['Property rental', 'Rental enquiry', ['Which property?|text|r', 'Move-in date|date|r', 'Number of occupants|number|r', 'Employment|text', 'Monthly income range|select|s|Under R10 000,R10 000 to R25 000,Over R25 000'], 'enquiry', false],
  ['Blank custom form', 'New form', [], 'custom', false],
];

const STORAGE_PREFIX = 'omnigrow_local_forms_';

function normalizeLocalForms(list: any[]) {
  return list.map((f) => {
    const purpose = inferPurpose(f);
    return {
      ...f,
      purpose,
      submissionAccess: f.submissionAccess ?? defaultAccessForPurpose(purpose),
      publishStatus: f.publishStatus ?? 'draft',
      draftVersion: f.draftVersion ?? f.publishedVersion ?? 1,
      publishedVersion: f.publishedVersion ?? 0,
    };
  });
}

function readLocalFormsStore(key: string, business: string, currency: string) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.forms)) {
        return {
          slug: String(parsed.slug || key),
          business: String(parsed.business || business),
          currency: String(parsed.currency || currency),
          canReview: true,
          canManageAccess: true,
          forms: normalizeLocalForms(parsed.forms),
          submissions: Array.isArray(parsed.submissions)
            ? parsed.submissions.map((s: any) => ({ ...s, status: normalizeStatus(s.status) }))
            : [],
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {
    slug: key,
    business,
    currency,
    canReview: true,
    canManageAccess: true,
    forms: [
      make('New client intake', TEMPLATES[0][2], 'client_intake', true),
      make('Event registration', TEMPLATES[3][2], 'event_registration', false),
      make('Membership registration', TEMPLATES[4][2], 'membership_registration', false),
    ],
    submissions: [],
  };
}

function writeLocalFormsStore(key: string, payload: { slug: string; business: string; currency: string; forms: any[]; submissions: any[] }) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function FormBuilder({
  tenantId,
  localKey = 'demo',
  businessName = 'Workspace',
  currency = 'ZAR',
  catalog,
  services = [],
  resources = [],
  crmRecords = [],
  newBookingTarget = 'engine',
  membershipTiers = [],
  packages = [],
  onOpenMemberships,
  onSendFileToOcr,
  onFormsChanged,
  step,
  view,
}: {
  tenantId?: string;
  localKey?: string;
  businessName?: string;
  currency?: string;
  catalog: { name: string; price: number }[];
  services?: { id: string; name: string }[];
  resources?: { id: string; name: string }[];
  crmRecords?: CrmPrefillRecord[];
  newBookingTarget?: string;
  membershipTiers?: Array<{
    id: string;
    name: string;
    billingInterval: string;
    monthlyFee: number;
    annualFee: number;
    active: boolean;
  }>;
  packages?: Array<{ id: string; slug: string; title: string; active: boolean }>;
  onOpenMemberships?: () => void;
  onSendFileToOcr?: (payload: {
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
    linkedName?: string;
    linkedPhone?: string;
  }) => void;
  onFormsChanged?: () => void;
  step?: number;
  view?: 'forms' | 'submissions';
}) {
  const [data, setData] = useState<any>(null);
  const [openId, setOpenId] = useState('');
  const [note, setNote] = useState('');
  const [dirty, setDirty] = useState(false);
  const [confirmId, setConfirmId] = useState('');
  const [mode, setMode] = useState<'live' | 'design'>('live');
  const [statusFilter, setStatusFilter] = useState<'All' | (typeof SUBMISSION_STATUSES)[number]>('All');
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [selectedCrmId, setSelectedCrmId] = useState('');
  const [payQr, setPayQr] = useState('');
  const [connectedChannels, setConnectedChannels] = useState<Record<string, { storeUrl: string; connected: boolean }>>({});
  const selectedCrm = crmRecords.find((r) => r.id === selectedCrmId) ?? null;
  const payLink: string = data?.forms.find((f: any) => f.id === openId)?.payment?.link ?? '';
  useEffect(() => {
    setPayQr('');
    if (!payLink.startsWith('https://')) return;
    let cancelled = false;
    void QRCode.toDataURL(payLink, { width: 320, margin: 1 })
      .then((dataUrl) => {
        if (!cancelled) setPayQr(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setPayQr('');
      });
    return () => {
      cancelled = true;
    };
  }, [payLink]);
  useEffect(() => {
    const slug = data?.slug;
    const token = getAuthToken();
    if (!slug || !token) return;
    let cancelled = false;
    fetch(`/api/saas/commerce/connections?tenantSlug=${encodeURIComponent(slug)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.connections) return;
        const map: Record<string, { storeUrl: string; connected: boolean }> = {};
        for (const c of payload.connections) {
          map[c.platform] = {
            storeUrl: String(c.storeUrl || ''),
            connected: Boolean(c.storeUrl || c.hasWebhookSecret || c.hasApiToken),
          };
        }
        setConnectedChannels(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [data?.slug]);
  const isLocal = !tenantId;
  const call = (init?: RequestInit) =>
    fetch(`/api/forms/${tenantId}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()));

  useEffect(() => {
    setData(null);
    setOpenId('');
    setDirty(false);
    setNote('');
    if (!tenantId) {
      const d = readLocalFormsStore(localKey, businessName, currency);
      setData(d);
      if (d.forms.length > 0) {
        const preferred =
          newBookingTarget && newBookingTarget !== 'engine'
            ? d.forms.find((f: any) => f.id === newBookingTarget)
            : undefined;
        setOpenId((preferred ?? d.forms[0]).id);
      }
      return;
    }
    call()
      .then((d) => {
        setData(d);
        if (Array.isArray(d?.forms) && d.forms.length > 0) {
          const preferred =
            newBookingTarget && newBookingTarget !== 'engine'
              ? d.forms.find((f: any) => f.id === newBookingTarget)
              : undefined;
          setOpenId((preferred ?? d.forms[0]).id);
        }
      })
      .catch(() => setNote('Forms could not be loaded. Refresh to try again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, localKey]);

  if (!data) return <p className="text-sm text-[#64748B] mb-4">{note || 'Loading forms…'}</p>;

  const download = async (file: string, name: string) => {
    const r = await fetch(`/api/forms/${tenantId}/files/${file}`, { headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => null);
    if (!r?.ok) return setNote('File could not be downloaded.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await r.blob());
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const sendSubmissionFileToOcr = async (file: string, name: string, sub: any) => {
    if (!onSendFileToOcr) return;
    setNote('Opening file in Docs & OCR scanner…');
    const r = await fetch(`/api/forms/${tenantId}/files/${file}`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    }).catch(() => null);
    if (!r?.ok) return setNote('Could not load uploaded file for OCR.');
    const blob = await r.blob();
    const mimeType =
      blob.type && blob.type !== 'application/octet-stream'
        ? blob.type
        : /\.pdf$/i.test(name)
        ? 'application/pdf'
        : /\.png$/i.test(name)
        ? 'image/png'
        : /\.webp$/i.test(name)
        ? 'image/webp'
        : 'image/jpeg';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('read_failed'));
      reader.readAsDataURL(blob);
    }).catch(() => '');
    if (!dataUrl) return setNote('Could not read file for OCR.');
    onSendFileToOcr({
      name,
      mimeType,
      size: blob.size,
      dataUrl,
      linkedName: sub?.name ? String(sub.name) : undefined,
      linkedPhone: sub?.phone ? String(sub.phone) : undefined,
    });
    setNote('');
  };

  const importDoc = (file?: File) => {
    if (!file) return;
    if (isLocal) {
      setNote('Sign in to a workspace to import questions from a document.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) return setNote('Use a file under 5 MB.');
    setNote('Reading your document…');
    const reader = new FileReader();
    reader.onload = async () => {
      const r = await fetch(`/api/forms/${tenantId}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ data: String(reader.result).split(',')[1] }),
      }).catch(() => null);
      const draft = await r?.json().catch(() => null);
      if (!r?.ok || !draft) return setNote(draft?.error || 'Could not read that document.');
      const f = {
        id: id(),
        pipeline: false,
        purpose: draft.purpose ?? inferPurpose(draft),
        submissionAccess: draft.submissionAccess ?? defaultAccessForPurpose(draft.purpose ?? inferPurpose(draft)),
        publishStatus: 'draft',
        draftVersion: 1,
        publishedVersion: 0,
        importedFromDoc: true,
        needsFieldReview: true,
        reviewCheckedFieldIds: [],
        ...draft,
      };
      setData((d: any) => ({ ...d, forms: [...d.forms, f] }));
      setDirty(true);
      setOpenId(f.id);
      setMode('design');
      setNote('Draft imported. Review every generated field and confirm submission access before publishing.');
    };
    reader.readAsDataURL(file);
  };

  const act = async (subId: string, init: RequestInit, path = '') => {
    if (isLocal) {
      setData((d: any) => {
        const nextSubs = init.method === 'DELETE'
          ? d.submissions.filter((s: any) => s.id !== subId)
          : d.submissions.map((s: any) => {
              if (s.id !== subId) return s;
              const body = init.body ? JSON.parse(String(init.body)) : {};
              return { ...s, ...body, reviewedAt: new Date().toISOString() };
            });
        writeLocalFormsStore(localKey, { slug: d.slug, business: d.business, currency: d.currency, forms: d.forms, submissions: nextSubs });
        return { ...d, submissions: nextSubs };
      });
      setNote(init.method === 'DELETE' ? 'Submission deleted' : 'Review saved');
      return;
    }
    const r = await fetch(`/api/forms/${tenantId}/submissions/${subId}${path}`, {
      ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
    }).catch(() => null);
    const out = await r?.json().catch(() => null);
    if (!r?.ok) return setNote(out?.error || 'That did not work. Try again.');
    setData((d: any) => ({ ...d, submissions: out.deleted
      ? d.submissions.filter((s: any) => s.id !== subId)
      : d.submissions.map((s: any) => (s.id === subId ? { ...s, ...out.submission } : s)) }));
    setNote(out.deleted ? 'Submission deleted' : 'Review saved');
  };

  const form = data.forms.find((f: any) => f.id === openId);
  const currentPurpose: FormPurpose = form ? inferPurpose(form) : 'custom';
  const currentAccess: SubmissionAccess = form?.submissionAccess ?? defaultAccessForPurpose(currentPurpose);
  const isPublished = Boolean(form && (form.publishedVersion > 0 || (form.publishStatus === 'published' && !form.needsFieldReview)));
  const hasUnpublishedDraft = Boolean(form && (form.publishStatus === 'draft' || dirty));
  const fieldIds: string[] = Array.isArray(form?.fields) ? form.fields.map((x: any) => x.id) : [];
  const reviewedIds: string[] = Array.isArray(form?.reviewCheckedFieldIds) ? form.reviewCheckedFieldIds : [];
  const reviewedCount = fieldIds.filter((fid) => reviewedIds.includes(fid)).length;
  const requiresDocReview = Boolean(form?.importedFromDoc && form?.needsFieldReview && reviewedCount < fieldIds.length);
  const canManageAccess = isLocal || data.canManageAccess !== false;

  const setForms = (forms: any[]) => { setData({ ...data, forms }); setDirty(true); setNote('Unsaved draft changes'); };
  const edit = (patch: object) =>
    setForms(
      data.forms.map((f: any) =>
        f.id === openId
          ? {
              ...f,
              ...patch,
              publishStatus: 'draft',
              draftVersion: Math.max(Number(f.draftVersion) || 1, Number(f.publishedVersion) || 0) + (f.publishStatus === 'draft' ? 0 : 1),
            }
          : f
      )
    );
  const editField = (fid: string, patch: object) => edit({ fields: form.fields.map((x: any) => (x.id === fid ? { ...x, ...patch } : x)) });
  const toggleFieldReviewed = (fid: string) => {
    const next = reviewedIds.includes(fid) ? reviewedIds.filter((x) => x !== fid) : [...reviewedIds, fid];
    const allDone = fieldIds.every((idVal) => next.includes(idVal));
    edit({ reviewCheckedFieldIds: next, needsFieldReview: form.importedFromDoc ? !allDone : false });
  };

  const saveDraft = () => {
    const updatedForms = data.forms.map((f: any) =>
      f.id === openId
        ? {
            ...f,
            publishStatus: 'draft',
            draftVersion: Math.max(Number(f.draftVersion) || 1, (Number(f.publishedVersion) || 0) + 1),
          }
        : f
    );
    if (isLocal) {
      const nextData = { ...data, forms: updatedForms };
      setData(nextData);
      writeLocalFormsStore(localKey, {
        slug: nextData.slug,
        business: nextData.business,
        currency: nextData.currency,
        forms: nextData.forms,
        submissions: nextData.submissions,
      });
      setDirty(false);
      setNote('Draft saved in this browser (demo mode). Sign in to publish.');
      onFormsChanged?.();
      return;
    }
    void call({ method: 'PUT', body: JSON.stringify({ forms: updatedForms }) })
      .then((res) => {
        if (Array.isArray(res?.forms)) setData((d: any) => ({ ...d, forms: res.forms }));
        setDirty(false);
        setNote(`Draft saved${isPublished ? ` · Live link still serves v${form?.publishedVersion || 1}` : ''}`);
        onFormsChanged?.();
      })
      .catch(() => setNote('Draft could not be saved. Try again.'));
  };

  const publishForm = () => {
    if (isLocal) {
      setNote('Sign in to a workspace to publish a live share link.');
      return;
    }
    if (!form) return;
    if (requiresDocReview) {
      setNote(`Review all ${fieldIds.length} generated fields before publishing.`);
      return;
    }
    void call({ method: 'PUT', body: JSON.stringify({ forms: data.forms, publishFormId: openId }) })
      .then((res) => {
        if (Array.isArray(res?.forms)) setData((d: any) => ({ ...d, forms: res.forms }));
        const updated = Array.isArray(res?.forms) ? res.forms.find((x: any) => x.id === openId) : null;
        setDirty(false);
        setNote(`Published live as v${updated?.publishedVersion ?? ((Number(form.publishedVersion) || 0) + 1)}`);
        onFormsChanged?.();
      })
      .catch(() => setNote('Could not publish. Check that all imported fields are reviewed.'));
  };

  // In the wizard only the current step's controls are shown.
  const on = (n: number) => (step && step !== n ? 'hidden' : 'space-y-2');
  const link = `${window.location.origin}/#/form/${data.slug}/${openId}`;
  const items: any[] = form?.items ?? [];
  const addItem = (name: string, price: number) => edit({ items: [...items, { id: id(), name, price }] });
  const editItem = (iid: string, patch: object) => edit({ items: items.map((i) => (i.id === iid ? { ...i, ...patch } : i)) });
  const embed = `<iframe src="${link}" width="100%" height="900" style="border:0" title="Form"></iframe>`;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setNote('Copied')).catch(() => setNote('Could not copy'));

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 mb-5 space-y-4 text-[#0F172A]">
      <div className={view === 'submissions' ? 'hidden' : 'space-y-4'}>
      {isLocal && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
          Previewing custom forms in local demo mode — edits save in this browser. Sign in to a workspace to publish live public share links and collect submissions from customers.
        </div>
      )}
      <h2 className="text-base font-semibold">Your forms</h2>
      <div className="flex flex-wrap gap-2">
        {data.forms.map((f: any) => {
          const p = inferPurpose(f);
          const isLive = (Number(f.publishedVersion) || 0) > 0 || f.publishStatus === 'published';
          return (
            <button
              key={f.id}
              type="button"
              className={`${btn} flex items-center gap-1.5 ${f.id === openId ? '!border-[#0F5C4D] !bg-[#EAF3F1]' : ''}`}
              onClick={() => setOpenId(f.id)}
            >
              <span>{f.title}</span>
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/80 text-[#475569] border border-[#E4E7EC]">
                {purposeLabel(p)}
              </span>
              {f.attachToBooking && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D]">
                  In booking
                </span>
              )}
              {!isLive && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#92400E]">
                  Draft
                </span>
              )}
            </button>
          );
        })}
        <select className={box} value="" aria-label="New form" onChange={(e) => {
          if (e.target.value === '') return;
          const t = TEMPLATES[Number(e.target.value)];
          if (!t) return;
          const f = make(t[1], t[2], t[3], t[4]);
          setForms([...data.forms, f]);
          setOpenId(f.id);
          setMode('design');
        }}>
          <option value="">New form from…</option>
          {TEMPLATES.map((t, i) => <option key={t[0]} value={i}>{t[0]}</option>)}
        </select>
        <label className={btn}>
          Create from a document
          <input className="sr-only" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { importDoc(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>

      {form && view === 'forms' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E4E7EC]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded font-semibold bg-[#F2F4F7] text-[#334155]">
              Purpose: {purposeLabel(currentPurpose)}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-semibold border ${
                isPublished
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] border-[#C6DDD7]'
                  : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              {isPublished
                ? `Live: v${form.publishedVersion || 1}${hasUnpublishedDraft ? ` · Draft v${form.draftVersion || (form.publishedVersion || 1) + 1}` : ''}`
                : `Draft only (v${form.draftVersion || 1}) · not live`}
            </span>
            <span className="px-2 py-0.5 rounded font-medium bg-[#F7F8FA] text-[#475569] border border-[#E4E7EC]">
              Viewable by: {accessLabel(currentAccess)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 p-1 bg-[#F2F4F7] rounded-lg">
              {([['live', 'Live form'], ['design', 'Form designer']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${mode === k ? 'bg-white shadow-xs' : 'text-[#475569]'}`}>{l}</button>
              ))}
            </div>
            {isLocal ? (
              <button
                type="button"
                disabled
                title="Sign in to a workspace to publish a live link that collects customer submissions."
                className={`${btn} opacity-60 cursor-not-allowed`}
              >
                Sign in to publish
              </button>
            ) : (
              <button
                type="button"
                disabled={!isPublished}
                title={isPublished ? 'Copy public share link' : 'Publish this form before sharing its link.'}
                className={`${btn} ${!isPublished ? 'opacity-60 cursor-not-allowed' : ''}`}
                onClick={() => copy(link)}
              >
                Share link
              </button>
            )}
          </div>
        </div>
      )}

      {form && (
        <div className={view === 'forms' ? 'grid lg:grid-cols-[2fr_1fr] gap-6 items-start' : ''}>
        {view === 'forms' && mode === 'live' && (
          <div className="space-y-2">
            {requiresDocReview && (
              <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
                Imported from a document: open <strong>Form designer</strong> and review all {fieldIds.length} generated fields ({reviewedCount} of {fieldIds.length} reviewed) before publishing.
              </p>
            )}
            {dirty && !requiresDocReview && (
              <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
                Preview includes your unsaved draft changes. Click <strong>Save draft</strong> to keep editing, or <strong>{isLocal ? 'Sign in to publish' : 'Publish'}</strong> to update the live link.
              </p>
            )}
            {crmRecords.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs">
                <span className="font-semibold text-[#0F172A]">Pre-fill from CRM:</span>
                <span className="text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] px-2 py-0.5 rounded">
                  Staff only · hidden on shared links
                </span>
                <select
                  value={selectedCrmId}
                  onChange={(e) => setSelectedCrmId(e.target.value)}
                  aria-label="Pre-fill custom form from CRM contact"
                  className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs text-[#0F172A] min-w-[200px]"
                >
                  <option value="">Choose a contact…</option>
                  {crmRecords.map((rec) => (
                    <option key={rec.id} value={rec.id}>
                      {rec.fullName} ({rec.kind}) — {rec.subtitle}
                    </option>
                  ))}
                </select>
                {selectedCrm && (
                  <>
                    <button
                      type="button"
                      disabled={isLocal || !isPublished}
                      className={`px-2.5 py-1.5 rounded-lg border border-[#0F5C4D] text-[#0F5C4D] font-semibold bg-white ${isLocal || !isPublished ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                      onClick={() => copy(buildPrefilledFormUrl(link, selectedCrm, form.fields ?? []))}
                    >
                      Copy pre-filled link
                    </button>
                    <button
                      type="button"
                      className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      onClick={() => setSelectedCrmId('')}
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            )}
            <PublicForm
              key={`${form.id}:${selectedCrmId}`}
              prefill={selectedCrm}
              preview={{ business: data.business, currency: data.currency, form }}
            />
          </div>
        )}
        <div className={view === 'forms' && mode === 'live' ? 'hidden' : 'space-y-3'}>
          <div className={on(1)}>
          {requiresDocReview && (
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] space-y-1">
              <p className="font-semibold">
                Review every generated field before publishing ({reviewedCount} of {fieldIds.length} reviewed)
              </p>
              <p>
                Check wording, mark sensitive personal or health questions as Private, and confirm who can view submissions below.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block text-xs text-[#475569] space-y-1">
              <span className="font-medium">Form title</span>
              <input className={`${box} w-full font-semibold`} aria-label="Form title" value={form.title} onChange={(e) => edit({ title: e.target.value })} />
            </label>
            <label className="block text-xs text-[#475569] space-y-1">
              <span className="font-medium">Form purpose</span>
              <select
                className={`${box} w-full`}
                aria-label="Form purpose"
                value={currentPurpose}
                onChange={(e) => {
                  const nextPurpose = e.target.value as FormPurpose;
                  edit({
                    purpose: nextPurpose,
                    submissionAccess: canManageAccess ? defaultAccessForPurpose(nextPurpose) : currentAccess,
                  });
                }}
              >
                {PURPOSE_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block text-xs text-[#475569] space-y-1">
              <span className="font-medium">Who can view submissions</span>
              <select
                className={`${box} w-full`}
                aria-label="Who can view submissions"
                value={currentAccess}
                disabled={!canManageAccess}
                onChange={(e) => edit({ submissionAccess: e.target.value as SubmissionAccess })}
              >
                {ACCESS_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {!canManageAccess && <span className="text-[11px] text-[#64748B]">Only the workspace owner can change submission access.</span>}
            </label>
            <div className="flex flex-col justify-end text-[11px] text-[#64748B] pb-1">
              {currentPurpose === 'job_application'
                ? 'Job applications default to Owner only to protect applicant privacy.'
                : currentPurpose === 'identity_check'
                ? 'ID & KYC checks default to Owner only.'
                : 'Files & questions marked Private are always hidden from general staff.'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#64748B]">
            <span className="font-medium text-[#334155]">Add fields:</span>
            {QUICK.map(([label, type]) => {
              const has = form.fields.some((x: any) => x.label === label);
              return (
                <button key={label} type="button" aria-pressed={has} className={`${btn} ${has ? '!border-[#0F5C4D] !bg-[#EAF3F1] text-[#0F5C4D]' : ''}`}
                  onClick={() => {
                    const nextFields = has
                      ? form.fields.filter((x: any) => x.label !== label)
                      : [...form.fields, { id: id(), label, type, required: false, sensitive: type === 'file', options: [] }];
                    edit({ fields: nextFields });
                  }}>
                  {has ? `✓ ${label}` : `+ ${label}`}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#64748B]">Name, phone and consent are always included.</p>
          {form.fields.map((x: any) => {
            const isReviewed = reviewedIds.includes(x.id);
            return (
              <div key={x.id} className={`flex flex-wrap items-center gap-2 text-xs p-2 rounded-lg border ${form.importedFromDoc && form.needsFieldReview && !isReviewed ? 'border-[#FCD34D] bg-[#FFFBEB]/60' : 'border-[#E4E7EC] bg-white'}`}>
                <input className={`${box} flex-1 min-w-[160px]`} aria-label="Question" value={x.label} onChange={(e) => editField(x.id, { label: e.target.value })} />
                <select className={box} aria-label="Answer type" value={x.type} onChange={(e) => editField(x.id, { type: e.target.value })}>
                  {[['text', 'Short text'], ['textarea', 'Long text'], ['date', 'Date'], ['number', 'Number'], ['select', 'Dropdown'], ['checkbox', 'Tick box'], ['file', 'File upload']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                {x.type === 'select' && <input className={box} placeholder="Choices, separated by commas" value={x.options.join(',')} onChange={(e) => editField(x.id, { options: e.target.value.split(',') })} />}
                <label className="inline-flex items-center gap-1"><input type="checkbox" checked={x.required} onChange={(e) => editField(x.id, { required: e.target.checked })} /> Required</label>
                <label className="inline-flex items-center gap-1"><input type="checkbox" checked={x.sensitive || x.type === 'file'} disabled={x.type === 'file'} onChange={(e) => editField(x.id, { sensitive: e.target.checked })} /> Private</label>
                {form.importedFromDoc && (
                  <label className="inline-flex items-center gap-1 font-semibold text-[#0F5C4D] cursor-pointer">
                    <input type="checkbox" checked={isReviewed} onChange={() => toggleFieldReviewed(x.id)} className="accent-[#0F5C4D]" />
                    Reviewed
                  </label>
                )}
                <button type="button" className={btn} onClick={() => edit({ fields: form.fields.filter((y: any) => y.id !== x.id), reviewCheckedFieldIds: reviewedIds.filter((rId) => rId !== x.id) })}>Remove</button>
              </div>
            );
          })}
          <button type="button" className={btn} onClick={() => edit({ fields: [...form.fields, { id: id(), label: '', type: 'text', required: false, sensitive: false, options: [] }] })}>Add question</button>
          </div>
          <div className={on(2)}>
          <label className="block text-sm"><input type="checkbox" checked={!!form.membership} onChange={(e) => edit({ membership: e.target.checked ? { prefix: 'MEM', plans: plans() } : undefined })} /> This is a membership form</label>
          {form.membership && (() => {
            const slug = String(data.slug || 'your-business');
            const origin = window.location.origin;
            const formShareUrl = `${origin}/#/form/${slug}/${form.id}`;
            const dirUrl = `${origin}/#/members/${slug}`;
            const gateUrl = `${origin}/#/members/${slug}?mode=gate`;
            const wpSnippet = `[omnigrow_members_only slug="${slug}"]\n<!-- Or embed directly in any WordPress Custom HTML block: -->\n<iframe src="${gateUrl}" width="100%" height="360" style="border:0;border-radius:12px;" loading="lazy"></iframe>`;
            const shopifyLiquid = `{% comment %} Paste into a Shopify Page / Custom Liquid section {% endcomment %}\n<iframe src="${gateUrl}" width="100%" height="360" frameborder="0" loading="lazy"></iframe>`;
            const wixEmbed = `<!-- Paste into Wix Add > Embed Code > Embed HTML -->\n<iframe src="${dirUrl}" width="100%" height="560" frameborder="0" loading="lazy"></iframe>`;
            const emailTemplates = [
              {
                title: 'Welcome (on activation)',
                subject: `Welcome to ${data.business || 'us'} — Membership {member_number}`,
                body: `Hi {name},\n\nYour {category} membership is now active.\nMember number: {member_number}\nValid through: {end_date}\n\nOpen your Member Dashboard anytime to view your ID card and certificate.`,
              },
              {
                title: 'Expiring soon (7 days before)',
                subject: `Your {category} membership expires on {end_date}`,
                body: `Hi {name},\n\nYour {category} membership ({member_number}) expires in 7 days on {end_date}.\nRenew here to keep your benefits without interruption: {renew_link}`,
              },
              {
                title: 'Grace period (past expiry)',
                subject: `Action needed: Renew your {category} membership`,
                body: `Hi {name},\n\nYour membership ({member_number}) recently ended on {end_date}, and you are in your 30-day grace window.\nRenew now to stay active: {renew_link}`,
              },
              {
                title: 'Expired / Rejoin',
                subject: `We miss you — rejoin {category}`,
                body: `Hi {name},\n\nYour {category} membership ({member_number}) has expired. Rejoin anytime using the link below: {renew_link}`,
              },
            ];
            const activeTiers = (membershipTiers ?? []).filter((t) => t.active);
            return (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#C6DDD7] bg-[#EAF3F1]/70 px-3 py-2.5 text-xs text-[#0F172A] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-[#0F5C4D]">Single source of truth: Membership Tiers.</strong>{' '}
                    {activeTiers.length > 0
                      ? `This signup form automatically displays your ${activeTiers.length} active tier${activeTiers.length === 1 ? '' : 's'} — edit pricing, discounts & certificates in Membership tiers.`
                      : 'Add tiers in Membership tiers so this form, One-Page Checkout, and all portals stay automatically in sync.'}
                  </span>
                  {onOpenMemberships && (
                    <button
                      type="button"
                      onClick={onOpenMemberships}
                      className="px-2.5 py-1 rounded-md bg-white border border-[#C6DDD7] text-[#0F5C4D] font-semibold hover:bg-[#EAF3F1] cursor-pointer shrink-0"
                    >
                      Manage Membership tiers
                    </button>
                  )}
                </div>
                {activeTiers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeTiers.map((t) => {
                      const fee = t.billingInterval === 'annual' && t.annualFee > 0 ? t.annualFee : t.monthlyFee || t.annualFee;
                      return (
                        <span key={t.id} className="px-2 py-0.5 rounded bg-white border border-[#C6DDD7] font-mono text-[11px] text-[#0F172A]">
                          {t.name} ({t.billingInterval}) · {currency} {fee}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-xs">Number prefix <input className={`${box} w-28`} value={form.membership.prefix} onChange={(e) => edit({ membership: { ...form.membership, prefix: e.target.value } })} /></label>
                <label className="inline-flex items-center gap-1.5 text-xs pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.membership.directoryEnabled)}
                    onChange={(e) => edit({ membership: { ...form.membership, directoryEnabled: e.target.checked } })}
                  />
                  Legacy directory flag (override via workspace toggle in Membership tiers)
                </label>
              </div>
              <p className="text-xs text-[#64748B]">
                {activeTiers.length > 0
                  ? 'Fallback categories below are only used if you turn off all Membership Tiers. Edit live prices in Membership tiers.'
                  : 'Category, fee, months (0 means lifetime), card colour · Optional checkout link & promo code · 30-day grace window'}
              </p>
              {form.membership.plans.map((p: any) => {
                const set = (patch: object) => edit({ membership: { ...form.membership, plans: form.membership.plans.map((y: any) => (y.id === p.id ? { ...y, ...patch } : y)) } });
                return (
                  <div key={p.id} className="rounded-lg border border-[#E4E7EC] bg-[#F7F8FA]/60 p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input className={`${box} flex-1 min-w-[140px]`} aria-label="Category" placeholder="Category name" value={p.name} onChange={(e) => set({ name: e.target.value })} />
                      <input className={`${box} w-28`} aria-label="Fee" type="number" min={0} value={p.fee} onChange={(e) => set({ fee: Number(e.target.value) })} />
                      <input className={`${box} w-20`} aria-label="Months" type="number" min={0} value={p.months} onChange={(e) => set({ months: Number(e.target.value) })} />
                      <input aria-label="Card colour" type="color" value={p.colour} onChange={(e) => set({ colour: e.target.value })} />
                      <button className={btn} onClick={() => edit({ membership: { ...form.membership, plans: form.membership.plans.filter((y: any) => y.id !== p.id) } })}>Remove</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        className={`${box} sm:col-span-2 text-xs font-mono`}
                        aria-label="Checkout URL"
                        type="url"
                        placeholder="Optional Shopify / Wix / Woo checkout URL (https://...)"
                        value={p.checkoutUrl ?? ''}
                        onChange={(e) => set({ checkoutUrl: e.target.value })}
                      />
                      <input
                        className={`${box} text-xs uppercase font-mono`}
                        aria-label="Promo code"
                        placeholder="Promo code (optional)"
                        value={p.promoCode ?? ''}
                        onChange={(e) => set({ promoCode: e.target.value.toUpperCase() })}
                      />
                    </div>
                  </div>
                );
              })}
              <button className={btn} onClick={() => edit({ membership: { ...form.membership, plans: [...form.membership.plans, { id: id(), name: '', fee: 0, months: 12, colour: '#0F5C4D', checkoutUrl: '', promoCode: '' }] } })}>Add category</button>

              <details className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-xs">
                <summary className="font-semibold text-[#0F172A] cursor-pointer">
                  WordPress, Shopify &amp; Wix embed snippets (member gate &amp; directory)
                </summary>
                <div className="space-y-3 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <a href={gateUrl} target="_blank" rel="noreferrer" className="underline text-[#0F5C4D] font-medium">Preview member gate</a>
                    <span className="text-[#CBD5E1]">|</span>
                    <a href={dirUrl} target="_blank" rel="noreferrer" className="underline text-[#0F5C4D] font-medium">Preview directory</a>
                    <span className="text-[#CBD5E1]">|</span>
                    <a href={formShareUrl} target="_blank" rel="noreferrer" className="underline text-[#0F5C4D] font-medium">Preview signup form</a>
                  </div>
                  {[
                    { label: 'WordPress (member gate)', code: wpSnippet },
                    { label: 'Shopify Liquid (member gate)', code: shopifyLiquid },
                    { label: 'Wix HTML embed (member directory)', code: wixEmbed },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#334155]">{item.label}</span>
                        <button
                          type="button"
                          className="text-[#0F5C4D] font-semibold hover:underline cursor-pointer"
                          onClick={() => navigator.clipboard?.writeText(item.code).catch(() => {})}
                        >
                          Copy
                        </button>
                      </div>
                      <pre className="p-2.5 rounded-lg bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono overflow-x-auto">{item.code}</pre>
                    </div>
                  ))}
                </div>
              </details>

              <details className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-xs">
                <summary className="font-semibold text-[#0F172A] cursor-pointer">
                  Renewal &amp; expiry email templates (copy-ready)
                </summary>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-3">
                  {emailTemplates.map((tpl) => (
                    <div key={tpl.title} className="rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">{tpl.title}</span>
                        <button
                          type="button"
                          className="text-[#0F5C4D] font-semibold hover:underline cursor-pointer shrink-0"
                          onClick={() => navigator.clipboard?.writeText(`Subject: ${tpl.subject}\n\n${tpl.body}`).catch(() => {})}
                        >
                          Copy
                        </button>
                      </div>
                      <p className="text-[11px] text-[#475569]"><strong>Subject:</strong> {tpl.subject}</p>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#64748B] leading-relaxed">{tpl.body}</pre>
                    </div>
                  ))}
                </div>
              </details>
            </div>
            );
          })()}
          {form.event && (() => {
            const ev = form.event;
            const set = (patch: object) => edit({ event: { ...ev, ...patch } });
            const setType = (tid: string, patch: object) => set({ types: ev.types.map((t: any) => (t.id === tid ? { ...t, ...patch } : t)) });
            const slug = String(data.slug || 'your-business');
            const checkoutUrl = `${window.location.origin}/#/checkout/${encodeURIComponent(slug)}`;
            return (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-[#C6DDD7] bg-[#EAF3F1]/60 px-3 py-2 text-xs text-[#0F172A] flex flex-wrap items-center justify-between gap-2">
                  <span>QR tickets are issued only after payment is confirmed. Uploaded proof of payment does not release a ticket until someone verifies the money arrived. Pending tickets expire automatically so they do not block capacity.</span>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <a href={checkoutUrl} target="_blank" rel="noreferrer" className="underline font-semibold text-[#0F5C4D]">
                      Preview checkout
                    </a>
                    {ev.linkedPackageSlug && (
                      <a href={`#/package/${encodeURIComponent(ev.linkedPackageSlug)}`} target="_blank" rel="noreferrer" className="underline font-semibold text-[#0F5C4D]">
                        Open linked package
                      </a>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  <input className={box} placeholder="Event date, e.g. 25 May 2027" value={ev.date ?? ''} onChange={(e) => set({ date: e.target.value })} />
                  <input className={box} placeholder="Time, e.g. 14:00 – 22:00" value={ev.time ?? ''} onChange={(e) => set({ time: e.target.value })} />
                  <input className={box} placeholder="Venue" value={ev.venue ?? ''} onChange={(e) => set({ venue: e.target.value })} />
                  <input className={box} type="number" min={0} aria-label="Total event capacity" placeholder="Total capacity (0 = unlimited)" value={ev.capacity ?? 0} onChange={(e) => set({ capacity: Math.max(0, Number(e.target.value) || 0) })} />
                  <input className={box} type="number" min={1} max={72} aria-label="Pending ticket hold hours" placeholder="Hold hours (default 24)" title="Unpaid pending ticket hold expiry in hours (1–72)" value={ev.pendingHoldHours ?? 24} onChange={(e) => set({ pendingHoldHours: Math.min(72, Math.max(1, Math.floor(Number(e.target.value) || 24))) })} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    className={`${box} min-w-[200px]`}
                    aria-label="Organiser payout schedule"
                    value={ev.payoutSchedule ?? 'after_event'}
                    onChange={(e) => set({ payoutSchedule: e.target.value as 'after_event' | 'staged' })}
                  >
                    <option value="after_event">Payout: After the event (holds funds for refunds)</option>
                    <option value="staged">Payout: In stages (partial hold kept for refunds)</option>
                  </select>
                  <select
                    className={`${box} min-w-[180px]`}
                    aria-label="Link to event package"
                    value={ev.linkedPackageSlug ?? ''}
                    onChange={(e) => set({ linkedPackageSlug: e.target.value || undefined })}
                  >
                    <option value="">No linked package</option>
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.slug}>
                        Package: {pkg.title}{pkg.active ? '' : ' (Draft)'}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Holding ticket money until after an event requires approval from your payment provider (e.g. Flutterwave in Uganda or Paystack in South Africa). Unique QR tickets scan once at the door.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="block text-[11px] text-[#475569] space-y-1">
                    <span>Transfer rule</span>
                    <input className={`${box} w-full`} placeholder="e.g. Free name transfer up to 24h before event" value={ev.transferRule ?? ''} onChange={(e) => set({ transferRule: e.target.value })} />
                  </label>
                  <label className="block text-[11px] text-[#475569] space-y-1">
                    <span>Cancellation &amp; refund rule</span>
                    <input className={`${box} w-full`} placeholder="e.g. Full refund if organiser cancels" value={ev.cancellationRule ?? ''} onChange={(e) => set({ cancellationRule: e.target.value })} />
                  </label>
                  <label className="block text-[11px] text-[#475569] space-y-1">
                    <span>Postponement rule</span>
                    <input className={`${box} w-full`} placeholder="e.g. Valid on new date or refund in 14 days" value={ev.postponementRule ?? ''} onChange={(e) => set({ postponementRule: e.target.value })} />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-xs text-[#64748B]">Ticket type, price, quantity (0 = unlimited), and sales dates</p>
                  <div className="flex flex-wrap gap-1.5">
                    {['Early bird', 'Regular', 'VIP', 'Group'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="px-2 py-1 text-[11px] font-medium rounded border border-[#D0D5DD] bg-[#F8FAFC] hover:border-[#0F5C4D] cursor-pointer"
                        onClick={() => set({ types: [...ev.types, { id: id(), name: preset, price: 0, capacity: 0, salesStart: '', salesEnd: '' }] })}
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>
                {ev.types.map((t: any) => (
                  <div key={t.id} className="grid grid-cols-12 gap-2 items-center">
                    <input className={`${box} col-span-12 sm:col-span-3`} aria-label="Ticket name" placeholder="Early bird / VIP" value={t.name} onChange={(e) => setType(t.id, { name: e.target.value })} />
                    <input className={`${box} col-span-6 sm:col-span-2`} aria-label="Price" type="number" min={0} placeholder="Price" value={t.price} onChange={(e) => setType(t.id, { price: Number(e.target.value) })} />
                    <input className={`${box} col-span-6 sm:col-span-1`} aria-label="Seats" type="number" min={0} placeholder="Qty" value={t.capacity} onChange={(e) => setType(t.id, { capacity: Number(e.target.value) })} />
                    <input className={`${box} col-span-6 sm:col-span-2`} aria-label="Sales start date" type="date" value={t.salesStart ?? ''} onChange={(e) => setType(t.id, { salesStart: e.target.value })} />
                    <input className={`${box} col-span-6 sm:col-span-2`} aria-label="Sales end date" type="date" value={t.salesEnd ?? ''} onChange={(e) => setType(t.id, { salesEnd: e.target.value })} />
                    <button type="button" className={`${btn} col-span-12 sm:col-span-2`} onClick={() => set({ types: ev.types.filter((y: any) => y.id !== t.id) })}>Remove</button>
                  </div>
                ))}
                <button type="button" className={btn} onClick={() => set({ types: [...ev.types, { id: id(), name: '', price: 0, capacity: 0, salesStart: '', salesEnd: '' }] })}>Add ticket type</button>
              </div>
            );
          })()}
          </div>
          <div className={on(3)}>
          {(() => {
            const suggestions: { id: string; label: string; group: 'Web store' | 'Social'; placeholder: string }[] = [
              { id: 'woocommerce', label: 'WooCommerce checkout', group: 'Web store', placeholder: 'https://your-site.com/checkout' },
              { id: 'shopify', label: 'Shopify checkout', group: 'Web store', placeholder: 'https://your-store.myshopify.com' },
              { id: 'wix', label: 'Wix checkout', group: 'Web store', placeholder: 'https://your-wix-site.com/store' },
              { id: 'facebook', label: 'Facebook Shop', group: 'Social', placeholder: 'https://www.facebook.com/yourpage/shop' },
              { id: 'instagram', label: 'Instagram Shop', group: 'Social', placeholder: 'https://www.instagram.com/yourhandle' },
              { id: 'tiktok', label: 'TikTok Shop', group: 'Social', placeholder: 'https://www.tiktok.com/@yourhandle' },
            ];
            const currentChannels: string[] = Array.isArray(form.payment?.channels)
              ? form.payment.channels
              : form.payment?.woo
              ? ['woocommerce']
              : [];
            const currentUrls: Record<string, string> =
              form.payment?.channelUrls && typeof form.payment.channelUrls === 'object'
                ? form.payment.channelUrls
                : {};
            const toggleChannel = (chId: string) => {
              const has = currentChannels.includes(chId);
              const nextChannels = has
                ? currentChannels.filter((x) => x !== chId)
                : [...currentChannels, chId];
              const nextUrls = { ...currentUrls };
              if (!has && !nextUrls[chId] && connectedChannels[chId]?.storeUrl) {
                nextUrls[chId] = connectedChannels[chId].storeUrl;
              }
              edit({
                payment: {
                  link: payLink,
                  woo: chId === 'woocommerce' ? !has : !!form.payment?.woo || nextChannels.includes('woocommerce'),
                  channels: nextChannels,
                  channelUrls: nextUrls,
                },
              });
            };
            const setChannelUrl = (chId: string, url: string) => {
              edit({
                payment: {
                  link: payLink,
                  woo: !!form.payment?.woo || currentChannels.includes('woocommerce'),
                  channels: currentChannels,
                  channelUrls: { ...currentUrls, [chId]: url.trim() },
                },
              });
            };
            return (
              <div className="space-y-3 pt-2">
                <div>
                  <h3 className="text-sm font-semibold">How customers pay</h3>
                  <p className="text-xs text-[#64748B]">
                    Pick one or more suggested payment options to show after the customer submits this form.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {suggestions.map((s) => {
                    const active = s.id === 'woocommerce'
                      ? !!form.payment?.woo || currentChannels.includes('woocommerce')
                      : currentChannels.includes(s.id);
                    const info = connectedChannels[s.id];
                    return (
                      <div
                        key={s.id}
                        className={`p-2.5 rounded-lg border text-xs space-y-2 transition-colors ${
                          active ? 'bg-[#EAF3F1]/60 border-[#0F5C4D]' : 'bg-white border-[#E4E7EC]'
                        }`}
                      >
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                          <span className="inline-flex items-center gap-2 font-medium text-[#0F172A]">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleChannel(s.id)}
                              className="accent-[#0F5C4D]"
                            />
                            {s.label}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              info?.connected
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : 'bg-[#F2F4F7] text-[#64748B]'
                            }`}
                          >
                            {info?.connected ? 'Connected' : s.group}
                          </span>
                        </label>
                        {active && s.id !== 'woocommerce' && (
                          <input
                            type="url"
                            className={`${box} w-full !text-xs`}
                            aria-label={`${s.label} URL`}
                            placeholder={info?.storeUrl || s.placeholder}
                            value={currentUrls[s.id] ?? info?.storeUrl ?? ''}
                            onChange={(e) => setChannelUrl(s.id, e.target.value)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-medium text-[#334155]">
                    Direct payment link &amp; QR code (PayFast, Yoco, SnapScan, Stripe, or MoMo)
                  </label>
                  <input
                    className={`${box} w-full`}
                    aria-label="Payment link"
                    placeholder="Payment link starting with https:// (optional)"
                    value={payLink}
                    onChange={(e) =>
                      edit({
                        payment: {
                          woo: !!form.payment?.woo,
                          channels: currentChannels,
                          channelUrls: currentUrls,
                          link: e.target.value.trim(),
                        },
                      })
                    }
                  />
                  {payQr && (
                    <a className="inline-block text-xs underline" href={payQr} download="payment-qr.png">
                      <img src={payQr} alt="Payment link QR code" className="w-32 h-32" />
                      Download QR code
                    </a>
                  )}
                </div>
              </div>
            );
          })()}
          </div>
          <div className={on(2)}>
          <h3 className="text-sm font-semibold pt-2">Services and products</h3>
          {items.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2">
              <input className={`${box} flex-1 min-w-[160px]`} aria-label="Item name" value={i.name} onChange={(e) => editItem(i.id, { name: e.target.value })} />
              <input className={`${box} w-32`} aria-label="Price" type="number" min={0} value={i.price} onChange={(e) => editItem(i.id, { price: Number(e.target.value) })} />
              <button className={btn} onClick={() => edit({ items: items.filter((y) => y.id !== i.id) })}>Remove</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {catalog.length > 0 && (
              <select className={box} value="" aria-label="Attach from your list" onChange={(e) => { if (e.target.value === '') return; const c = catalog[Number(e.target.value)]; if (!c) return; addItem(c.name, c.price); }}>
                <option value="">Attach from your list…</option>
                {catalog.map((c, n) => <option key={n} value={n}>{c.name} ({c.price})</option>)}
              </select>
            )}
            <button className={btn} onClick={() => addItem('', 0)}>Add new item</button>
          </div>
          </div>
          <div className={on(4)}>
          <div className="p-3 rounded-lg bg-[#EAF3F1]/45 border border-[#C6DDD7] space-y-2 text-xs">
            <label className="flex items-start gap-2 text-sm font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.attachToBooking}
                onChange={(e) => edit({ attachToBooking: e.target.checked })}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                Attach these questions to the booking engine
                <span className="block text-xs font-normal text-[#475569]">
                  Booking engine still owns availability, price, and deposit. These questions appear inside New booking and the public Check Availability page.
                </span>
              </span>
            </label>
            {form.attachToBooking && (services.length > 0 || resources.length > 0) && (
              <div className="space-y-1.5 pl-6">
                <p className="text-[11px] text-[#475569]">
                  Show on (leave blank for all rooms &amp; services):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {services.map((s) => {
                    const list: string[] = Array.isArray(form.serviceIds) ? form.serviceIds : [];
                    const active = list.includes(s.id);
                    return (
                      <button
                        key={`fb-svc-${s.id}`}
                        type="button"
                        onClick={() =>
                          edit({
                            serviceIds: active ? list.filter((x) => x !== s.id) : [...list, s.id],
                          })
                        }
                        className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          active
                            ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white font-medium'
                            : 'bg-white border-[#D0D5DD] text-[#475569]'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                  {resources.map((r) => {
                    const list: string[] = Array.isArray(form.staffIds) ? form.staffIds : [];
                    const active = list.includes(r.id);
                    return (
                      <button
                        key={`fb-res-${r.id}`}
                        type="button"
                        onClick={() =>
                          edit({
                            staffIds: active ? list.filter((x) => x !== r.id) : [...list, r.id],
                          })
                        }
                        className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          active
                            ? 'bg-[#0F172A] border-[#0F172A] text-white font-medium'
                            : 'bg-white border-[#D0D5DD] text-[#475569]'
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <label className="block text-sm"><input type="checkbox" checked={!!form.approval} onChange={(e) => edit({ approval: e.target.checked })} /> Replies need approval before activating members, issuing tickets, or adding to CRM</label>
          <label className="block text-sm"><input type="checkbox" checked={form.pipeline} onChange={(e) => edit({ pipeline: e.target.checked })} /> Also add replies to the pipeline</label>
          {isLocal ? (
            <p className="text-xs text-[#92400E]">Sign in to a workspace to get a live public link, website embed code, or WhatsApp share link.</p>
          ) : (
            <>
              <p className="text-xs break-all">
                Public link {isPublished ? `(serves v${form.publishedVersion || 1})` : '(publish first)'}:{' '}
                {isPublished ? <a className="underline" href={link} target="_blank" rel="noreferrer">{link}</a> : <span className="text-[#64748B]">{link}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!isPublished} className={`${btn} ${!isPublished ? 'opacity-50 cursor-not-allowed' : ''}`} onClick={() => copy(link)}>Copy link</button>
                <button type="button" disabled={!isPublished} className={`${btn} ${!isPublished ? 'opacity-50 cursor-not-allowed' : ''}`} onClick={() => copy(embed)}>Copy website widget code</button>
                {isPublished ? (
                  <a className={btn} href={`https://wa.me/?text=${encodeURIComponent(`${form.title}: ${link}`)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
                ) : (
                  <span className={`${btn} opacity-50 cursor-not-allowed`}>Share on WhatsApp</span>
                )}
              </div>
            </>
          )}
          <button type="button" className={btn} onClick={() => {
            const remaining = data.forms.filter((f: any) => f.id !== openId);
            setForms(remaining);
            setOpenId(remaining[0]?.id ?? '');
          }}>Delete form</button>
          </div>
        </div>
        {view === 'forms' && (
          <aside className="border border-[#E4E7EC] rounded-2xl p-5 space-y-3 text-sm bg-[#F7F8FA]/40">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">What this submission creates</h3>
              {dirty && <span className="text-[11px] font-medium text-[#B45309]">Draft preview</span>}
            </div>
            <ol className="list-decimal pl-5 space-y-2 text-[#475569]">
              <li>A <strong>New</strong> record under Submissions (tracks New, In review, Approved, Declined) — viewable by <strong>{accessLabel(currentAccess)}</strong></li>
              {newBookingTarget === form.id && <li>Set as what your <strong>Shared link opens</strong> by default</li>}
              {form.attachToBooking && (
                <li>
                  Appears inside booking for{' '}
                  {Array.isArray(form.serviceIds) && form.serviceIds.length > 0
                    ? `${form.serviceIds.length} selected service${form.serviceIds.length === 1 ? '' : 's'}`
                    : 'all services'}
                </li>
              )}
              {form.membership && <li>A <strong>pending</strong> member record. Membership activates and gets a number after approval or confirmed payment</li>}
              {form.event && (
                <li>
                  Uses booking engine event rules: {form.event.capacity > 0 ? `${form.event.capacity} total capacity` : 'unlimited capacity'},{' '}
                  {form.event.pendingHoldHours || 24}h unpaid hold expiry, and QR tickets issued only after payment
                </li>
              )}
              {form.approval && <li>Requires staff approval before releasing tickets, memberships, or CRM pipeline entries</li>}
              <li>{form.approval ? 'You send the payment request after approving'
                : (() => {
                    const active: string[] = [];
                    const chs: string[] = Array.isArray(form.payment?.channels) ? form.payment.channels : [];
                    if (form.payment?.woo || chs.includes('woocommerce')) active.push('WooCommerce');
                    if (chs.includes('shopify')) active.push('Shopify');
                    if (chs.includes('wix')) active.push('Wix');
                    if (chs.includes('facebook')) active.push('Facebook Shop');
                    if (chs.includes('instagram')) active.push('Instagram Shop');
                    if (chs.includes('tiktok')) active.push('TikTok Shop');
                    if (form.payment?.link) active.push('Payment link & QR');
                    if (active.length === 0) return 'No online payment (set it up in Form designer)';
                    return `Payment options: ${active.join(', ')}`;
                  })()}</li>
              <li>{form.pipeline ? `A client and pipeline entry${form.approval ? ' after approval' : ''}` : 'No CRM pipeline entry (turn it on in Form designer)'}</li>
              {form.fields.some((x: any) => x.type === 'file') && <li>Private files that authorized reviewers can download or send to <strong>Docs &amp; OCR AI</strong></li>}
              {items.length > 0 && <li>Order summary across {items.length} listed item{items.length === 1 ? '' : 's'}</li>}
            </ol>
          </aside>
        )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E4E7EC]">
        <button type="button" className={btn} onClick={saveDraft}>Save draft</button>
        <button
          type="button"
          disabled={isLocal || requiresDocReview}
          title={
            isLocal
              ? 'Sign in to publish live public links.'
              : requiresDocReview
              ? `Review all ${fieldIds.length} generated fields first.`
              : 'Publish current draft to the live share link.'
          }
          className={`${btn} !bg-[#0F5C4D] text-white ${isLocal || requiresDocReview ? 'opacity-50 cursor-not-allowed' : ''}`}
          onClick={publishForm}
        >
          {isLocal ? 'Sign in to publish' : 'Publish'}
        </button>
        <span role="status" className="text-xs text-[#64748B]">{note}</span>
      </div>

      </div>
      <div className={step || view === 'forms' ? 'hidden' : 'space-y-4'}>
      {view === 'submissions' && (
        <div className="flex items-center gap-3">
          <button
            className={btn}
            onClick={() => {
              if (isLocal) {
                const d = readLocalFormsStore(localKey, businessName, currency);
                setData((old: any) => ({ ...old, submissions: d.submissions }));
                setNote('');
                return;
              }
              void call().then((d) => { setData((old: any) => ({ ...old, submissions: d.submissions })); setNote(''); }).catch(() => setNote('Could not refresh.'));
            }}
          >
            Refresh
          </button>
          <span role="status" className="text-xs text-[#64748B]">{note}</span>
        </div>
      )}
      {!isLocal && tenantId && view !== 'forms' && data.canReview && data.forms.some((f: any) => f.event) && <Scanner tenantId={tenantId} onCheckIn={() => void call().then((d) => setData((old: any) => ({ ...old, submissions: d.submissions })))} />}
      {(() => {
        const allSubs: any[] = data.submissions.map((s: any) => ({ ...s, status: normalizeStatus(s.status) }));
        const filteredSubs = statusFilter === 'All' ? allSubs : allSubs.filter((s) => s.status === statusFilter);
        return (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Submissions ({filteredSubs.length}{statusFilter !== 'All' ? ` of ${allSubs.length}` : ''})</h3>
              <div className="flex flex-wrap gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                {(['All', ...SUBMISSION_STATUSES] as const).map((st) => {
                  const count = st === 'All' ? allSubs.length : allSubs.filter((x) => x.status === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        statusFilter === st ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                      }`}
                    >
                      {st} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
            {data.restrictedSubmissionsCount > 0 && (
              <p className="text-xs text-[#64748B] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3 py-2">
                {data.restrictedSubmissionsCount} submission{data.restrictedSubmissionsCount === 1 ? '' : 's'} hidden because of form access permissions (e.g. Owner only).
              </p>
            )}
            {filteredSubs.length === 0 && (
              <p className="text-xs text-[#64748B]">
                {allSubs.length === 0
                  ? 'Publish and share a form link to receive replies. Refresh to see new ones.'
                  : `No submissions with status "${statusFilter}".`}
              </p>
            )}
            {filteredSubs.map((s: any) => (
              <details key={s.id} className="text-sm border-t border-[#E4E7EC] pt-2">
                <summary className="cursor-pointer flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[#0F172A]">{s.name}</span>
                  <span className="text-[#64748B]">{s.formTitle}</span>
                  <span className="text-xs text-[#64748B]">{s.createdAt.slice(0, 10)}</span>
                  <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${statusBadgeClass(s.status)}`}>
                    {s.status}
                  </span>
                </summary>
                <p className="mt-1.5 text-xs text-[#475569]">{s.phone}</p>
                {s.answers.map((a: any, i: number) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 mt-1">
                    <span>{a.label}: {a.value || 'No answer'}</span>
                    {a.file && (
                      <>
                        <button type="button" className={btn} onClick={() => download(a.file, a.value)}>Download</button>
                        {onSendFileToOcr && (
                          <button
                            type="button"
                            className={`${btn} !border-[#0F5C4D] !bg-[#EAF3F1] text-[#0F5C4D]`}
                            onClick={() => void sendSubmissionFileToOcr(a.file, a.value, s)}
                          >
                            Scan with OCR AI
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
                {s.total > 0 && <p className="mt-1.5 text-xs text-[#334155]">Total {s.total}. {s.paidRef ? `Paid (${s.paidRef})` : `Payment reference to look for: ${s.id}`}</p>}
                {s.member && (() => {
                  const todayStr = new Date().toISOString().slice(0, 10);
                  if (!s.member.number) {
                    return (
                      <div className="space-y-1.5 py-2">
                        <p className="text-xs text-[#B45309] font-medium">
                          Member status: Pending — {s.member.name} ({s.member.months === 0 ? 'Lifetime' : `${s.member.months} mo`})
                        </p>
                        {data.canReview && (
                          <div className="flex flex-wrap gap-2">
                            <input className={box} aria-label="Payment reference" placeholder="Payment reference" value={refs[s.id] ?? ''} onChange={(e) => setRefs({ ...refs, [s.id]: e.target.value })} />
                            <button type="button" className={btn} onClick={() => act(s.id, { method: 'POST', body: JSON.stringify({ paymentRef: refs[s.id] ?? '' }) }, '/activate')}>Payment received, activate</button>
                          </div>
                        )}
                      </div>
                    );
                  }
                  const exp = s.member.expiresAt as string | undefined;
                  const graceEnd = exp ? new Date(Date.parse(`${exp}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10) : undefined;
                  const statusLabel = exp
                    ? todayStr > (graceEnd ?? exp) ? 'Expired' : todayStr > exp ? 'Grace' : 'Current'
                    : 'Current';
                  return (
                    <p className="text-xs font-semibold text-[#0F172A] mt-1.5">
                      <span className={`inline-block mr-2 px-2 py-0.5 rounded ${statusLabel === 'Current' ? 'bg-[#EAF3F1] text-[#0F5C4D]' : statusLabel === 'Grace' ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
                        {statusLabel}
                      </span>
                      {s.member.number} · {s.member.name} · {exp ? `End ${exp}` : 'Lifetime'}
                      {s.member.issuedAt ? ` · Joined ${s.member.issuedAt}` : ''}
                    </p>
                  );
                })()}
                {s.ticket && (s.ticket.number ? (
                  <div className="flex flex-wrap items-center gap-2 py-2">
                    <a className="underline" href={`#/ticket/${s.ticket.code}`} target="_blank" rel="noreferrer">{s.ticket.number}, {s.ticket.type}</a>
                    <a className={btn} target="_blank" rel="noreferrer" href={`https://wa.me/${s.phone.replace(/\D/g, '').replace(/^0/, data.currency === 'UGX' ? '256' : '27')}?text=${encodeURIComponent(`Your ticket for ${s.ticket.event}: ${window.location.origin}/#/ticket/${s.ticket.code}`)}`}>Send on WhatsApp</a>
                    {s.ticket.checkedInAt ? <span>Checked in</span> : data.canReview && <button type="button" className={btn} onClick={() => act(s.id, { method: 'POST' }, '/checkin')}>Check in</button>}
                  </div>
                ) : data.canReview && (
                  <div className="flex flex-wrap gap-2 py-2">
                    <input className={box} aria-label="Payment reference" placeholder="Payment reference" value={refs[s.id] ?? ''} onChange={(e) => setRefs({ ...refs, [s.id]: e.target.value })} />
                    <button type="button" className={btn} onClick={() => act(s.id, { method: 'POST', body: JSON.stringify({ paymentRef: refs[s.id] ?? '' }) }, '/issue')}>Issue QR ticket</button>
                  </div>
                ))}
                {data.canReview && (
                  <div className="flex flex-wrap items-center gap-2 py-2">
                    <select className={box} aria-label="Submission status" value={s.status} onChange={(e) => act(s.id, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) })}>
                      {SUBMISSION_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <button type="button" className={btn} onClick={() => (confirmId === s.id ? act(s.id, { method: 'DELETE' }) : setConfirmId(s.id))}>
                      {confirmId === s.id ? 'Confirm: delete for good' : 'Delete submission'}
                    </button>
                    {s.reviewedBy && <span className="text-xs text-[#64748B]">Reviewed by {s.reviewedBy}, {s.reviewedAt?.slice(0, 10)}</span>}
                  </div>
                )}
              </details>
            ))}
          </>
        );
      })()}
      </div>
    </section>
  );
}
