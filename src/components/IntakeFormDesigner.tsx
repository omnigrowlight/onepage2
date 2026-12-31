import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { uid } from '../store/storage';
import { getSectorCopy } from '../data/sectorCopy';
import type {
  IntakeCustomField,
  IntakeCustomFieldType,
  IntakeFormConfig,
  IntakeOptionalFields,
  OmniGrowData,
  WorkspaceTab,
} from '../types/omnigrow';

interface IntakeFormDesignerProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onSwitchToForm: () => void;
  onNotify: (msg: string) => void;
}

const FIELD_TYPES: { id: IntakeCustomFieldType; label: string }[] = [
  { id: 'text', label: 'Short text' },
  { id: 'textarea', label: 'Long text' },
  { id: 'number', label: 'Number' },
  { id: 'date', label: 'Date' },
  { id: 'select', label: 'Dropdown' },
  { id: 'checkbox', label: 'Checkbox / Yes-No' },
  { id: 'file', label: 'File / photo upload' },
];

export const IntakeFormDesigner: React.FC<IntakeFormDesignerProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onSwitchToForm,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const copy = getSectorCopy(settings);

  const optFields: IntakeOptionalFields = settings.intakeOptionalFields ?? {
    dob: true,
    externalId: true,
    notes: true,
    preferredTime: true,
    email: false,
    address: false,
    emergencyContact: false,
    documentUpload: true,
  };

  const formConfig: IntakeFormConfig = settings.intakeFormConfig ?? {};
  const customFields: IntakeCustomField[] = settings.intakeCustomFields ?? [];

  const docCategories = copy.docCategories;

  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<IntakeCustomFieldType>('text');
  const [newRequired, setNewRequired] = useState(false);
  const [newPlaceholder, setNewPlaceholder] = useState('');
  const [newOptionsText, setNewOptionsText] = useState('');
  const [newDocCategory, setNewDocCategory] = useState(docCategories[0]);
  const [newAiScan, setNewAiScan] = useState(true);
  const [newSensitive, setNewSensitive] = useState(false);
  const [newServiceIds, setNewServiceIds] = useState<string[]>([]);
  const [newStaffIds, setNewStaffIds] = useState<string[]>([]);

  const holdPolicy = settings.calendarHoldPolicy ?? 'approved_or_paid';
  const toggleScopeId = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const updateHoldPolicy = (policy: 'approved_or_paid' | 'immediate') => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        calendarHoldPolicy: policy,
      },
    }));
    onNotify(
      policy === 'approved_or_paid'
        ? 'Unpaid web requests will no longer block your calendar.'
        : 'Public requests will hold the slot/room immediately.'
    );
  };

  const toggleFieldScope = (fieldId: string, scopeKey: 'serviceIds' | 'staffIds', targetId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeCustomFields: (prev.settings.intakeCustomFields ?? []).map((f) => {
          if (f.id !== fieldId) return f;
          const current = Array.isArray(f[scopeKey]) ? f[scopeKey]! : [];
          const next = toggleScopeId(current, targetId);
          return { ...f, [scopeKey]: next.length > 0 ? next : undefined };
        }),
      },
    }));
  };

  const toggleFieldSensitive = (fieldId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeCustomFields: (prev.settings.intakeCustomFields ?? []).map((f) =>
          f.id === fieldId ? { ...f, sensitive: !f.sensitive } : f
        ),
      },
    }));
  };

  const updateFormConfig = (patch: Partial<IntakeFormConfig>) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeFormConfig: {
          ...(prev.settings.intakeFormConfig ?? {}),
          ...patch,
        },
      },
    }));
  };

  const toggleBuiltIn = (key: keyof IntakeOptionalFields) => {
    onUpdateData((prev) => {
      const current = prev.settings.intakeOptionalFields ?? optFields;
      const currentVal = key === 'documentUpload' ? current[key] !== false : Boolean(current[key]);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          intakeOptionalFields: {
            ...current,
            [key]: !currentVal,
          },
        },
      };
    });
  };

  const addCustomField = (field: Omit<IntakeCustomField, 'id'>) => {
    const item: IntakeCustomField = { ...field, id: uid('fld') };
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeCustomFields: [...(prev.settings.intakeCustomFields ?? []), item],
      },
    }));
    onNotify(`Added "${item.label}" to your intake form.`);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const options =
      newType === 'select'
        ? newOptionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    addCustomField({
      label: newLabel.trim(),
      type: newType,
      required: newRequired,
      placeholder: newPlaceholder.trim() || undefined,
      options: options && options.length > 0 ? options : undefined,
      docCategory: newType === 'file' ? newDocCategory : undefined,
      aiScanEnabled: newType === 'file' ? newAiScan : undefined,
      sensitive: newType === 'file' ? true : newSensitive || undefined,
      serviceIds: newServiceIds.length > 0 ? newServiceIds : undefined,
      staffIds: newStaffIds.length > 0 ? newStaffIds : undefined,
    });
    setNewLabel('');
    setNewPlaceholder('');
    setNewOptionsText('');
    setNewRequired(false);
    setNewSensitive(false);
    setNewServiceIds([]);
    setNewStaffIds([]);
  };

  const removeField = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeCustomFields: (prev.settings.intakeCustomFields ?? []).filter((f) => f.id !== id),
      },
    }));
  };

  const moveField = (index: number, dir: -1 | 1) => {
    const next = [...customFields];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, intakeCustomFields: next },
    }));
  };

  const toggleFieldRequired = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        intakeCustomFields: (prev.settings.intakeCustomFields ?? []).map((f) =>
          f.id === id ? { ...f, required: !f.required } : f
        ),
      },
    }));
  };

  const starterPresets: Omit<IntakeCustomField, 'id'>[] = isSchool
    ? [
        {
          label: 'Previous school or crèche',
          type: 'text',
          required: false,
          placeholder: 'e.g. Previous institution name',
        },
        {
          label: 'Allergies or medical notes',
          type: 'textarea',
          required: false,
          placeholder: 'Optional — list any severe allergies or asthma action plan',
        },
        {
          label: 'Transport needed',
          type: 'select',
          required: false,
          options: ['Parent drop-off', 'School bus', 'Aftercare', 'Walks'],
        },
        {
          label: 'ID / Birth certificate upload',
          type: 'file',
          required: false,
          docCategory: 'ID / Birth Cert',
          aiScanEnabled: true,
        },
        {
          label: 'Previous report card upload',
          type: 'file',
          required: false,
          docCategory: 'Report Card',
          aiScanEnabled: true,
        },
      ]
    : copy.categoryKey === 'bnb'
    ? [
        {
          label: 'Estimated arrival time (ETA)',
          type: 'text',
          required: false,
          placeholder: 'e.g. 14:00 – 16:00',
        },
        {
          label: 'Dietary requirements / allergies',
          type: 'textarea',
          required: false,
          placeholder: 'Vegetarian, halaal, gluten-free, nut allergy, etc.',
        },
        {
          label: 'Airport shuttle requested',
          type: 'checkbox',
          required: false,
        },
        {
          label: 'Guest ID / passport copy',
          type: 'file',
          required: false,
          docCategory: copy.docCategories[0] || 'Guest Registration',
          aiScanEnabled: true,
        },
        {
          label: 'Signed house rules / indemnity',
          type: 'file',
          required: false,
          docCategory: copy.docCategories[3] || 'Indemnity / Rules',
          aiScanEnabled: true,
        },
      ]
    : copy.categoryKey === 'travel'
    ? [
        {
          label: 'Pickup hotel / flight number',
          type: 'text',
          required: false,
          placeholder: 'e.g. KQ412 or City Hotel',
        },
        {
          label: 'Dietary or mobility notes',
          type: 'textarea',
          required: false,
          placeholder: 'Special requests for guides or vehicles',
        },
        {
          label: 'Travel insurance confirmed',
          type: 'checkbox',
          required: false,
        },
        {
          label: 'Passport / ID upload',
          type: 'file',
          required: false,
          docCategory: copy.docCategories[1] || 'ID / Passport',
          aiScanEnabled: true,
        },
        {
          label: 'Signed indemnity waiver',
          type: 'file',
          required: false,
          docCategory: copy.docCategories[2] || 'Indemnity Waiver',
          aiScanEnabled: true,
        },
      ]
    : copy.categoryKey === 'salon'
    ? [
        {
          label: 'Hair texture / nail preference',
          type: 'select',
          required: false,
          options: ['Natural / coils', 'Relaxed', 'Braids / extensions', 'Gel / acrylic nails'],
        },
        {
          label: 'Known allergies or sensitivities',
          type: 'textarea',
          required: false,
          placeholder: 'Dye, latex, adhesives, fragrances, etc.',
        },
        {
          label: 'Patch test completed',
          type: 'checkbox',
          required: false,
        },
        {
          label: 'Style inspiration photo',
          type: 'file',
          required: false,
          docCategory: 'Inspiration Photo',
          aiScanEnabled: false,
        },
        {
          label: 'Signed consent / waiver slip',
          type: 'file',
          required: false,
          docCategory: 'Booking Waiver',
          aiScanEnabled: true,
        },
      ]
    : [
        {
          label: 'Company / organisation name',
          type: 'text',
          required: false,
          placeholder: 'Optional — for group or corporate bookings',
        },
        {
          label: 'Special requirements',
          type: 'textarea',
          required: false,
          placeholder: 'Dietary, accessibility, or setup notes',
        },
        {
          label: 'Terms & conditions accepted',
          type: 'checkbox',
          required: false,
        },
        {
          label: 'ID / supporting document',
          type: 'file',
          required: false,
          docCategory: copy.docCategories[0] || 'Supporting Document',
          aiScanEnabled: true,
        },
      ];

  const builtInToggles: { key: keyof IntakeOptionalFields; label: string; desc: string }[] = isSchool
    ? [
        { key: 'dob', label: 'Date of birth', desc: 'Auto-filled from ID or birth certificate AI scan.' },
        { key: 'externalId', label: settings.country === 'UG' ? 'LIN' : 'Learner No. / LIN', desc: 'Prevents duplicates on re-import.' },
        { key: 'email', label: 'Guardian email', desc: 'Optional email for invoice PDFs.' },
        { key: 'address', label: 'Home address / suburb', desc: 'Useful for transport routing.' },
        { key: 'emergencyContact', label: 'Emergency contact', desc: 'Secondary adult phone number.' },
        { key: 'notes', label: copy.formDesignerNotesLabel, desc: copy.formDesignerNotesDesc },
        { key: 'documentUpload', label: 'AI document upload box', desc: copy.formDesignerAiDesc },
      ]
    : [
        { key: 'preferredTime', label: 'Preferred time slot', desc: `${copy.customerLabelPlural} pick an available check-in or start time.` },
        { key: 'email', label: `${copy.customerLabel} email`, desc: 'Optional email for receipts & confirmations.' },
        { key: 'address', label: 'Address / location', desc: 'Helpful for pickups, call-outs, or invoicing.' },
        { key: 'emergencyContact', label: 'Emergency contact', desc: 'Optional secondary contact number.' },
        { key: 'notes', label: copy.formDesignerNotesLabel, desc: copy.formDesignerNotesDesc },
        { key: 'documentUpload', label: 'AI document upload box', desc: copy.formDesignerAiDesc },
      ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left main builder column */}
      <div className="lg:col-span-8 space-y-6">
        {/* Form Copy & AI Toggle */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Form header &amp; AI upload
              </h2>
              <p className="text-xs text-[#64748B]">
                Changes update the live intake form and your shareable link immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToForm}
              className="px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer self-start"
            >
              Preview live form
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-[#0F172A]">Form title</span>
              <input
                type="text"
                value={formConfig.title ?? ''}
                onChange={(e) => updateFormConfig({ title: e.target.value })}
                placeholder={copy.formTitle}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-[#0F172A]">Intro message</span>
              <input
                type="text"
                value={formConfig.subtitle ?? ''}
                onChange={(e) => updateFormConfig({ subtitle: e.target.value })}
                placeholder={copy.formDesignerSubtitlePlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#0F172A]">Submit button label</span>
              <input
                type="text"
                value={formConfig.submitLabel ?? ''}
                onChange={(e) => updateFormConfig({ submitLabel: e.target.value })}
                placeholder={copy.submitLabel}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm"
              />
            </label>
            <label className="flex items-start gap-2.5 p-3 border border-[#E4E7EC] rounded-lg cursor-pointer self-end">
              <input
                type="checkbox"
                checked={formConfig.enableAiUpload !== false}
                onChange={(e) => updateFormConfig({ enableAiUpload: e.target.checked })}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span className="text-xs">
                <strong className="text-[#0F172A] block">Enable AI OCR auto-fill</strong>
                <span className="text-[#64748B]">
                  Reads uploaded PDFs/photos via Gemini OCR and links them into Docs &amp; signing.
                </span>
              </span>
            </label>
          </div>
        </section>

        {/* Built-in optional fields */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Built-in optional fields
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {builtInToggles.map((item) => {
              const checked =
                item.key === 'documentUpload'
                  ? optFields[item.key] !== false
                  : Boolean(optFields[item.key]);
              return (
                <label
                  key={item.key}
                  className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                    checked ? 'border-[#0F5C4D] bg-[#EAF3F1]/35' : 'border-[#E4E7EC] bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleBuiltIn(item.key)}
                    className="mt-0.5 accent-[#0F5C4D]"
                  />
                  <span className="text-xs">
                    <strong className="text-[#0F172A] block">{item.label}</strong>
                    <span className="text-[#64748B]">{item.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* Calendar Hold Policy */}
        {!isSchool && (
          <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                When a public request holds the calendar
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Availability, price, and deposits are owned by your booking engine. Choose whether unpaid web requests block a {copy.resourceLabel.toLowerCase()}.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label
                className={`flex items-start gap-2.5 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                  holdPolicy === 'approved_or_paid'
                    ? 'bg-[#EAF3F1]/60 border-[#0F5C4D]'
                    : 'bg-[#F7F8FA] border-[#E4E7EC]'
                }`}
              >
                <input
                  type="radio"
                  name="calendar-hold-policy"
                  checked={holdPolicy === 'approved_or_paid'}
                  onChange={() => updateHoldPolicy('approved_or_paid')}
                  className="mt-0.5 accent-[#0F5C4D]"
                />
                <span>
                  <strong className="text-[#0F172A] block">Only after approval or payment (recommended)</strong>
                  <span className="text-[#64748B]">Unpaid requests stay in your pipeline without blocking live availability.</span>
                </span>
              </label>
              <label
                className={`flex items-start gap-2.5 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                  holdPolicy === 'immediate'
                    ? 'bg-[#EAF3F1]/60 border-[#0F5C4D]'
                    : 'bg-[#F7F8FA] border-[#E4E7EC]'
                }`}
              >
                <input
                  type="radio"
                  name="calendar-hold-policy"
                  checked={holdPolicy === 'immediate'}
                  onChange={() => updateHoldPolicy('immediate')}
                  className="mt-0.5 accent-[#0F5C4D]"
                />
                <span>
                  <strong className="text-[#0F172A] block">Hold straight away</strong>
                  <span className="text-[#64748B]">Every new web request locks the dates until you cancel or mark it rebook.</span>
                </span>
              </label>
            </div>
          </section>
        )}

        {/* Custom Fields List */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Extra booking questions ({customFields.length})
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Build each question once and pick which {copy.offeringLabel.toLowerCase()}s or {copy.resourcePlural.toLowerCase()} use it. Answers &amp; files sit straight on the booking record.
            </p>
          </div>

          {customFields.length > 0 ? (
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden">
              {customFields.map((fld, idx) => (
                <div
                  key={fld.id}
                  className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#0F172A]">{fld.label}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F2F4F7] text-[#475569] font-mono-num text-[11px]">
                        {fld.type}
                      </span>
                      {fld.type === 'file' && fld.docCategory && (
                        <span className="inline-flex items-center gap-1 text-[#0F5C4D] font-medium">
                          <FileUp className="w-3 h-3" />
                          → Docs: {fld.docCategory}
                        </span>
                      )}
                      {fld.type === 'file' && fld.aiScanEnabled && (
                        <span className="inline-flex items-center gap-1 text-[#0F5C4D]">
                          <Sparkles className="w-3 h-3" />
                          AI OCR
                        </span>
                      )}
                    </div>
                    {fld.type === 'select' && fld.options && (
                      <p className="text-[#64748B]">Options: {fld.options.join(', ')}</p>
                    )}
                    {!isSchool && (data.services.length > 0 || data.staff.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <span className="text-[11px] text-[#64748B]">
                          Shown on:
                        </span>
                        {(!fld.serviceIds?.length && !fld.staffIds?.length) && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D] text-[10px] font-medium">
                            All {copy.resourcePlural.toLowerCase()} &amp; {copy.offeringLabel.toLowerCase()}s
                          </span>
                        )}
                        {data.services.map((s) => {
                          const active = fld.serviceIds?.includes(s.id) ?? false;
                          return (
                            <button
                              key={`svc-${s.id}`}
                              type="button"
                              onClick={() => toggleFieldScope(fld.id, 'serviceIds', s.id)}
                              className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white font-medium'
                                  : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#64748B] hover:border-[#0F5C4D]'
                              }`}
                            >
                              {s.name}
                            </button>
                          );
                        })}
                        {data.staff.map((st) => {
                          const active = fld.staffIds?.includes(st.id) ?? false;
                          return (
                            <button
                              key={`st-${st.id}`}
                              type="button"
                              onClick={() => toggleFieldScope(fld.id, 'staffIds', st.id)}
                              className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0F172A] border-[#0F172A] text-white font-medium'
                                  : 'bg-white border-[#E4E7EC] text-[#64748B] hover:border-[#0F172A]'
                              }`}
                            >
                              {st.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFieldSensitive(fld.id)}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        fld.sensitive || fld.type === 'file'
                          ? 'bg-[#F1F5F9] border-[#CBD5E1] text-[#0F172A] font-medium'
                          : 'bg-white border-[#E4E7EC] text-[#64748B]'
                      }`}
                    >
                      {fld.sensitive || fld.type === 'file' ? 'Private' : 'Standard'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFieldRequired(fld.id)}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        fld.required
                          ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E] font-medium'
                          : 'bg-white border-[#E4E7EC] text-[#64748B]'
                      }`}
                    >
                      {fld.required ? 'Required' : 'Optional'}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveField(idx, -1)}
                      aria-label="Move up"
                      className="p-1.5 text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === customFields.length - 1}
                      onClick={() => moveField(idx, 1)}
                      aria-label="Move down"
                      className="p-1.5 text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeField(fld.id)}
                      aria-label={`Remove ${fld.label}`}
                      className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] p-4 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC]">
              No custom fields yet. Add one below or click a quick-add starter on the right.
            </p>
          )}

          {/* Add new field form */}
          <form
            onSubmit={handleAddSubmit}
            className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3"
          >
            <p className="text-xs font-semibold text-[#0F172A]">Add a custom field</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] text-[#475569]">Field label</span>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={copy.formDesignerCustomLabelPlaceholder}
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#475569]">Field type</span>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as IntakeCustomFieldType)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              {newType === 'select' && (
                <label className="space-y-1 sm:col-span-3">
                  <span className="text-[11px] text-[#475569]">
                    Dropdown options (comma-separated)
                  </span>
                  <input
                    type="text"
                    value={newOptionsText}
                    onChange={(e) => setNewOptionsText(e.target.value)}
                    placeholder="Option 1, Option 2, Option 3"
                    className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  />
                </label>
              )}

              {newType === 'file' ? (
                <>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] text-[#475569]">
                      Auto-file inside Docs &amp; signing under
                    </span>
                    <select
                      value={newDocCategory}
                      onChange={(e) => setNewDocCategory(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                    >
                      {docCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#0F172A] pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAiScan}
                      onChange={(e) => setNewAiScan(e.target.checked)}
                      className="accent-[#0F5C4D]"
                    />
                    Allow AI OCR scan
                  </label>
                </>
              ) : (
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] text-[#475569]">Helper / placeholder (optional)</span>
                  <input
                    type="text"
                    value={newPlaceholder}
                    onChange={(e) => setNewPlaceholder(e.target.value)}
                    placeholder="Shown inside the input box"
                    className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  />
                </label>
              )}
            </div>

            {!isSchool && (data.services.length > 0 || data.staff.length > 0) && (
              <div className="space-y-1.5 pt-1 text-[11px]">
                <p className="text-[#475569] font-medium">
                  Which {copy.offeringLabel.toLowerCase()}s &amp; {copy.resourcePlural.toLowerCase()} use this question? (leave blank for all)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.services.map((s) => (
                    <button
                      key={`new-svc-${s.id}`}
                      type="button"
                      onClick={() => setNewServiceIds((prev) => toggleScopeId(prev, s.id))}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        newServiceIds.includes(s.id)
                          ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white font-medium'
                          : 'bg-white border-[#D0D5DD] text-[#475569]'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                  {data.staff.map((st) => (
                    <button
                      key={`new-st-${st.id}`}
                      type="button"
                      onClick={() => setNewStaffIds((prev) => toggleScopeId(prev, st.id))}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        newStaffIds.includes(st.id)
                          ? 'bg-[#0F172A] border-[#0F172A] text-white font-medium'
                          : 'bg-white border-[#D0D5DD] text-[#475569]'
                      }`}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRequired}
                    onChange={(e) => setNewRequired(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Required field
                </label>
                <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newType === 'file' ? true : newSensitive}
                    disabled={newType === 'file'}
                    onChange={(e) => setNewSensitive(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Private (owner / manager)
                </label>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add field
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Right quick-add starters & Docs integration card */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Quick-add {copy.categoryKey === 'school' ? 'school' : copy.recordLabel.toLowerCase()} fields
          </h3>
          <p className="text-xs text-[#64748B]">
            One click adds common fields (including AI document uploads).
          </p>
          <div className="space-y-2">
            {starterPresets.map((preset) => {
              const exists = customFields.some(
                (f) => f.label.toLowerCase() === preset.label.toLowerCase()
              );
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={exists}
                  onClick={() => addCustomField(preset)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
                    exists
                      ? 'bg-[#F7F8FA] border-[#E4E7EC] text-[#94A3B8] cursor-not-allowed'
                      : 'bg-white border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] cursor-pointer'
                  }`}
                >
                  <span className="font-medium truncate">
                    {preset.label}
                    {preset.aiScanEnabled && (
                      <span className="ml-1.5 text-[10px] text-[#0F5C4D] font-mono-num">AI</span>
                    )}
                  </span>
                  <span className="text-[11px] shrink-0">{exists ? 'Added' : '+ Add'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-2.5 text-xs text-[#475569]">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Connected to Document Management
          </h3>
          <p className="leading-relaxed">
            Every file uploaded through this form is logged automatically in{' '}
            <strong>Docs &amp; AI → Docs &amp; signing</strong> with a{' '}
            <code className="font-mono-num text-[#0F172A]">DOC-XXX</code> reference linked back to
            the {copy.customerLabel.toLowerCase()} record.
          </p>
          <p className="leading-relaxed text-[#64748B]">
            Note on DAM: heavy shared media folders (videos, galleries, exam packs) are tagged for{' '}
            <strong>Pydio Cells</strong> inside Docs &amp; signing.
          </p>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="mt-1 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              Open Docs &amp; signing
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
