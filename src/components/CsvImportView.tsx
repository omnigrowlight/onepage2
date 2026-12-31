import React, { useMemo, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import {
  COUNTRY_PROFILES,
  SAMPLE_CSV_TEMPLATES,
  normalizePhone,
} from '../data/countryConfig';
import {
  downloadTextFile,
  nextInvoiceNumber,
  parseCsv,
  toCsv,
  todayIso,
  uid,
} from '../store/storage';
import type {
  Enrolment,
  Guardian,
  Invoice,
  Learner,
  OmniGrowData,
  SalonClient,
  WorkspaceTab,
} from '../types/omnigrow';

interface CsvImportViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

type SchoolTargetField =
  | 'ignore'
  | 'externalId'
  | 'learnerName'
  | 'dob'
  | 'grade'
  | 'feePlan'
  | 'guardianName'
  | 'guardianPhone'
  | 'relationship'
  | 'payerName'
  | 'payerPhone'
  | 'termFee';

type SalonTargetField = 'ignore' | 'clientName' | 'clientPhone' | 'notes';

const SCHOOL_FIELDS: { value: SchoolTargetField; label: string }[] = [
  { value: 'ignore', label: 'Skip / ignore column' },
  { value: 'externalId', label: 'Learner external ID (LIN / No.)' },
  { value: 'learnerName', label: 'Learner name *' },
  { value: 'dob', label: 'Date of birth' },
  { value: 'grade', label: 'Grade / Class' },
  { value: 'feePlan', label: 'Day or Boarding / Fee plan' },
  { value: 'guardianName', label: 'Guardian name' },
  { value: 'guardianPhone', label: 'Guardian phone' },
  { value: 'relationship', label: 'Guardian relationship' },
  { value: 'payerName', label: 'Fee payer name' },
  { value: 'payerPhone', label: 'Fee payer phone' },
  { value: 'termFee', label: 'Term fee amount' },
];

const SALON_FIELDS: { value: SalonTargetField; label: string }[] = [
  { value: 'ignore', label: 'Skip / ignore column' },
  { value: 'clientName', label: 'Client name *' },
  { value: 'clientPhone', label: 'Client phone *' },
  { value: 'notes', label: 'Notes' },
];

function guessSchoolField(header: string): SchoolTargetField {
  const h = header.toLowerCase();
  if (/national_id|refugee|id_number|medical|attendance|marks/.test(h)) return 'ignore';
  if (/lin|learner_no|external_id/.test(h)) return 'externalId';
  if (/learner_name|student_name|child_name|^name$/.test(h)) return 'learnerName';
  if (/dob|birth/.test(h)) return 'dob';
  if (/^class$|grade/.test(h)) return 'grade';
  if (/day_or_boarding|boarding|fee_plan/.test(h)) return 'feePlan';
  if (/guardian_name|parent_name/.test(h)) return 'guardianName';
  if (/guardian_phone|parent_phone/.test(h)) return 'guardianPhone';
  if (/relation/.test(h)) return 'relationship';
  if (/payer_name|fee_payer/.test(h)) return 'payerName';
  if (/payer_phone/.test(h)) return 'payerPhone';
  if (/fee|tuition|amount/.test(h)) return 'termFee';
  return 'ignore';
}

function guessSalonField(header: string): SalonTargetField {
  const h = header.toLowerCase();
  if (/name|client/.test(h)) return 'clientName';
  if (/phone|whatsapp|mobile|cell/.test(h)) return 'clientPhone';
  if (/note|prefer/.test(h)) return 'notes';
  return 'ignore';
}

export const CsvImportView: React.FC<CsvImportViewProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];

  const [csvText, setCsvText] = useState('');
  const [schoolMap, setSchoolMap] = useState<Record<string, SchoolTargetField>>({});
  const [salonMap, setSalonMap] = useState<Record<string, SalonTargetField>>({});
  const [createDraftInvoices, setCreateDraftInvoices] = useState(true);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  const parsed = useMemo(() => parseCsv(csvText), [csvText]);

  const applyCsvText = (text: string) => {
    setCsvText(text);
    setImportSummary(null);
    const { headers } = parseCsv(text);
    if (isSchool) {
      const m: Record<string, SchoolTargetField> = {};
      headers.forEach((h) => {
        m[h] = guessSchoolField(h);
      });
      setSchoolMap(m);
    } else {
      const m: Record<string, SalonTargetField> = {};
      headers.forEach((h) => {
        m[h] = guessSalonField(h);
      });
      setSalonMap(m);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyCsvText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const loadSample = () => {
    const key = isSchool
      ? settings.country === 'UG'
        ? 'UG_SCHOOL'
        : 'ZA_SCHOOL'
      : 'SALON';
    applyCsvText(SAMPLE_CSV_TEMPLATES[key]);
  };

  const downloadTemplate = () => {
    const key = isSchool
      ? settings.country === 'UG'
        ? 'UG_SCHOOL'
        : 'ZA_SCHOOL'
      : 'SALON';
    const name = isSchool
      ? `omnigrow-${settings.country.toLowerCase()}-${profile.exportFormatLabel.toLowerCase()}-sample.csv`
      : 'omnigrow-salon-clients-sample.csv';
    downloadTextFile(name, SAMPLE_CSV_TEMPLATES[key]);
    onNotify(`Downloaded ${name}.`);
  };

  const exportExistingCsv = () => {
    if (isSchool) {
      const headers =
        settings.country === 'UG'
          ? ['EMIS_No', 'LIN', 'Learner_Name', 'Class', 'Day_Or_Boarding', 'Guardian_Name', 'Guardian_Phone', 'Fee_Payer_Name', 'Term_Fee_UGX', 'Stage']
          : ['School_Code', 'Learner_No', 'Learner_Name', 'Class', 'Fee_Plan', 'Guardian_Name', 'Guardian_Phone', 'Fee_Payer_Name', 'Term_Fee_ZAR', 'Stage'];
      const rows = data.learners.map((l) => {
        const g = data.guardians.find((x) => l.guardianIds.includes(x.id));
        const e = data.enrolments.find((x) => x.learnerId === l.id);
        return [
          settings.schoolExternalId ?? '',
          l.externalId ?? '',
          l.fullName,
          e?.gradeLabel ?? '',
          e?.feePlanName ?? '',
          g?.fullName ?? '',
          g?.phone ?? '',
          l.payerName,
          e?.feeAmount ?? 0,
          l.stage,
        ];
      });
      downloadTextFile(`${settings.slug}-${profile.exportFormatLabel.toLowerCase()}-export.csv`, toCsv(headers, rows));
    } else {
      const headers = ['Client_Name', 'Phone', 'Notes', 'Created_At'];
      const rows = data.clients.map((c) => [c.fullName, c.phone, c.notes ?? '', c.createdAt]);
      downloadTextFile(`${settings.slug}-clients-export.csv`, toCsv(headers, rows));
    }
    onNotify('Exported current records to CSV.');
  };

  // Detect sensitive/deferred columns automatically
  const skippedSensitiveHeaders = useMemo(() => {
    return parsed.headers.filter((h) =>
      /national_id|refugee|id_number|medical|attendance|marks/i.test(h)
    );
  }, [parsed.headers]);

  const handleImport = () => {
    if (parsed.rows.length === 0) return;

    if (isSchool) {
      let importedLearners = 0;
      let skippedDuplicates = 0;
      let linkedGuardians = 0;

      onUpdateData((prev) => {
        const guardians = [...prev.guardians];
        const learners = [...prev.learners];
        const enrolments = [...prev.enrolments];
        const invoices = [...prev.invoices];

        const getVal = (row: Record<string, string>, target: SchoolTargetField) => {
          const h = Object.keys(schoolMap).find((key) => schoolMap[key] === target);
          return h ? (row[h] ?? '').trim() : '';
        };

        for (const row of parsed.rows) {
          const learnerName = getVal(row, 'learnerName');
          if (!learnerName) continue;

          const extId = getVal(row, 'externalId');
          if (extId && learners.some((l) => l.externalId && l.externalId.toLowerCase() === extId.toLowerCase())) {
            skippedDuplicates++;
            continue;
          }

          const gName = getVal(row, 'guardianName') || 'Guardian';
          const gPhone = getVal(row, 'guardianPhone');
          const gNorm = normalizePhone(gPhone, profile.phoneCountryCode);
          const rel = getVal(row, 'relationship') || 'Guardian';

          // Link ONLY if both phone AND guardian name match (never silently merge different people!)
          let guardian = guardians.find(
            (g) => gNorm && g.normalizedPhone === gNorm && g.fullName.toLowerCase() === gName.toLowerCase()
          );
          if (guardian) {
            linkedGuardians++;
          } else {
            guardian = {
              id: uid('grd'),
              fullName: gName,
              phone: gPhone,
              normalizedPhone: gNorm,
              relationship: rel,
              createdAt: todayIso(0),
            } as Guardian;
            guardians.unshift(guardian);
          }

          const pName = getVal(row, 'payerName') || guardian.fullName;
          const pPhone = getVal(row, 'payerPhone') || guardian.phone;
          const gradeRaw = getVal(row, 'grade');
          const matchedGrade =
            prev.grades.find(
              (g) =>
                g.className.toLowerCase() === gradeRaw.toLowerCase() ||
                g.grade.toLowerCase() === gradeRaw.toLowerCase() ||
                g.className.toLowerCase().includes(gradeRaw.toLowerCase())
            ) ?? prev.grades[0];

          const planRaw = getVal(row, 'feePlan');
          const matchedPlan =
            prev.feePlans.find((fp) => planRaw && fp.name.toLowerCase().includes(planRaw.toLowerCase())) ??
            prev.feePlans[0];

          const feeOverride = Number(getVal(row, 'termFee').replace(/[^0-9.]/g, ''));
          const feeAmount = feeOverride > 0 ? feeOverride : matchedPlan?.amount ?? 0;

          const learner: Learner = {
            id: uid('lrn'),
            fullName: learnerName,
            externalId: extId || undefined,
            dateOfBirth: getVal(row, 'dob') || undefined,
            stage: createDraftInvoices ? 'applied' : 'enrolled',
            guardianIds: [guardian.id],
            payerGuardianId: pName.toLowerCase() === guardian.fullName.toLowerCase() ? guardian.id : undefined,
            payerName: pName,
            payerPhone: pPhone,
            consentCaptured: true,
            consentLaw: profile.privacyLaw,
            consentTimestamp: todayIso(0),
            createdAt: todayIso(0),
          };
          learners.unshift(learner);

          const enrolment: Enrolment = {
            id: uid('enr'),
            learnerId: learner.id,
            year: prev.settings.currentYear,
            term: prev.settings.currentTerm,
            gradeClassId: matchedGrade?.id ?? '',
            gradeLabel: matchedGrade?.className ?? (gradeRaw || 'Unassigned'),
            feePlanId: matchedPlan?.id ?? '',
            feePlanName: matchedPlan?.name ?? (planRaw || 'Standard'),
            feeAmount,
            status: 'pending',
            createdAt: todayIso(0),
          };
          enrolments.unshift(enrolment);

          if (createDraftInvoices && feeAmount > 0) {
            const inv: Invoice = {
              id: uid('inv'),
              invoiceNumber: nextInvoiceNumber(invoices, prev.settings.currentYear),
              learnerId: learner.id,
              enrolmentId: enrolment.id,
              payerName: pName,
              payerPhone: pPhone,
              description: `${prev.settings.currentTerm} fees — ${enrolment.gradeLabel} (${enrolment.feePlanName})`,
              term: prev.settings.currentTerm,
              year: prev.settings.currentYear,
              amountDue: feeAmount,
              dueDate: todayIso(14),
              status: 'draft',
              payments: [],
              createdAt: todayIso(0),
            };
            invoices.unshift(inv);
          }

          importedLearners++;
        }

        return { ...prev, guardians, learners, enrolments, invoices };
      });

      const msg = `Imported ${importedLearners} learner(s) (${linkedGuardians} sibling link(s) reused, ${skippedDuplicates} duplicate external ID(s) skipped).`;
      setImportSummary(msg);
      onNotify(msg);
    } else {
      let imported = 0;
      let skipped = 0;

      onUpdateData((prev) => {
        const clients = [...prev.clients];
        const getVal = (row: Record<string, string>, target: SalonTargetField) => {
          const h = Object.keys(salonMap).find((key) => salonMap[key] === target);
          return h ? (row[h] ?? '').trim() : '';
        };

        for (const row of parsed.rows) {
          const name = getVal(row, 'clientName');
          const phone = getVal(row, 'clientPhone');
          if (!name) continue;
          const norm = normalizePhone(phone, profile.phoneCountryCode);
          if (norm && clients.some((c) => c.normalizedPhone === norm && c.fullName.toLowerCase() === name.toLowerCase())) {
            skipped++;
            continue;
          }
          const cli: SalonClient = {
            id: uid('cli'),
            fullName: name,
            phone,
            normalizedPhone: norm,
            notes: getVal(row, 'notes') || undefined,
            createdAt: todayIso(0),
          };
          clients.unshift(cli);
          imported++;
        }

        return { ...prev, clients };
      });

      const msg = `Imported ${imported} client contact(s) (${skipped} exact duplicate(s) skipped).`;
      setImportSummary(msg);
      onNotify(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {isSchool ? `Draft ${profile.exportFormatLabel} CSV mapping · File-based import/export` : 'Client contact import'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Import &amp; export CSV
          </h1>
          <p className="text-sm text-[#475569]">
            {isSchool
              ? `Map columns from your school export into OmniGrow records. Sensitive fields like national ID, refugee ID, medical notes, attendance, and marks are skipped by default.`
              : 'Upload a CSV of existing client contacts or paste rows directly.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadTemplate}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Sample template
          </button>
          <button
            type="button"
            onClick={exportExistingCsv}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            Export current CSV
          </button>
        </div>
      </div>

      {/* Upload or paste */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload CSV file
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={loadSample}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              Load fictional {isSchool ? profile.exportFormatLabel : 'salon'} sample
            </button>
          </div>
          <span className="text-xs text-[#64748B]">
            Always remove or fake real details when testing column templates.
          </span>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => applyCsvText(e.target.value)}
          placeholder="Or paste CSV headings and rows here..."
          className="w-full p-3 rounded-lg border border-[#D0D5DD] font-mono text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
        />
      </div>

      {/* Column Mapping */}
      {parsed.headers.length > 0 && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Map columns ({parsed.rows.length} row{parsed.rows.length === 1 ? '' : 's'} detected)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {isSchool
                  ? `Draft target mapping — confirm against your school’s actual ${profile.exportFormatLabel} headings.`
                  : 'Match each source column to an OmniGrow client field.'}
              </p>
            </div>
            {isSchool && (
              <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createDraftInvoices}
                  onChange={(e) => setCreateDraftInvoices(e.target.checked)}
                  className="accent-[#0F5C4D]"
                />
                Draft term invoices for imported learners
              </label>
            )}
          </div>

          {skippedSensitiveHeaders.length > 0 && (
            <p className="text-xs text-[#475569] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3.5 py-2.5">
              Sensitive or later-stage columns automatically set to skip:{' '}
              <span className="font-mono-num text-[#0F172A]">{skippedSensitiveHeaders.join(', ')}</span>.
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 pr-4">CSV heading</th>
                  <th className="py-2.5 pr-4">Sample value (row 1)</th>
                  <th className="py-2.5">Maps to OmniGrow record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {parsed.headers.map((header) => (
                  <tr key={header}>
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#0F172A]">{header}</td>
                    <td className="py-2.5 pr-4 text-xs text-[#64748B] truncate max-w-[200px]">
                      {parsed.rows[0]?.[header] || '—'}
                    </td>
                    <td className="py-2.5">
                      {isSchool ? (
                        <select
                          value={schoolMap[header] ?? 'ignore'}
                          onChange={(e) =>
                            setSchoolMap((prev) => ({
                              ...prev,
                              [header]: e.target.value as SchoolTargetField,
                            }))
                          }
                          className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs text-[#0F172A]"
                        >
                          {SCHOOL_FIELDS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={salonMap[header] ?? 'ignore'}
                          onChange={(e) =>
                            setSalonMap((prev) => ({
                              ...prev,
                              [header]: e.target.value as SalonTargetField,
                            }))
                          }
                          className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs text-[#0F172A]"
                        >
                          {SALON_FIELDS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleImport}
              className="px-5 py-2.5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold cursor-pointer"
            >
              Import {parsed.rows.length} row{parsed.rows.length === 1 ? '' : 's'}
            </button>
            {importSummary && (
              <div className="flex items-center gap-3 text-sm text-[#15803D]">
                <span>{importSummary}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('crm')}
                  className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                >
                  View CRM
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {isSchool && (
        <div className="text-xs text-[#64748B] leading-relaxed max-w-3xl space-y-1">
          <p>
            No public API exists for SA-SAMS or Uganda EMIS, so OmniGrow uses file import and export.
            For fee onboarding, you only need the learner, grade/class, guardian, and payer.
          </p>
          <p>
            Optional paid add-on: once-off fee for importing and cleaning a school’s messy legacy spreadsheets.
          </p>
        </div>
      )}
    </div>
  );
};
