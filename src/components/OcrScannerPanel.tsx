import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Plus,
  ScanLine,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  USAGE_UNIT_RATES,
  applyWalletUsage,
  formatWalletMoney,
} from '../data/addonPricing';
import { COUNTRY_PROFILES, formatMoney, normalizePhone } from '../data/countryConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { createDefaultDocs, todayIso, uid } from '../store/storage';
import { getAuthToken } from '../utils/saasApi';
import type {
  DigitisedDocRecord,
  Guardian,
  Learner,
  OmniGrowData,
  PayableBill,
  SalonClient,
} from '../types/omnigrow';
import type { OcrDocumentKind, OcrExtractionResult } from '../types/ocr';

export interface OcrPreloadFile {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  docId?: string;
  docRef?: string;
  linkedName?: string;
  linkedPhone?: string;
  linkedContractRef?: string;
  kind?: OcrDocumentKind;
}

interface OcrScannerPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  initialKind?: OcrDocumentKind;
  preloadFile?: OcrPreloadFile | null;
  onClearPreload?: () => void;
  onOpenBills?: () => void;
  onOpenCrm?: () => void;
  onOpenContracts?: () => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const DETECTED_LABELS: Record<OcrExtractionResult['detectedDocumentType'], string> = {
  supplier_bill: 'Supplier invoice / bill',
  expense_receipt: 'Expense receipt',
  report_card: 'Paper report card',
  id_document: 'ID / Birth document',
  salon_consent: 'Salon consent slip',
  other: 'Scanned document',
};

const parseMoneyValue = (raw: string): number => {
  const cleaned = raw.replace(/[^0-9.,-]/g, '');
  if (!cleaned) return 0;
  // Handle European/SA comma decimal vs thousands separator carefully
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.replace(/,/g, '')
      : cleaned.includes(',') && /,\d{1,2}$/.test(cleaned)
      ? cleaned.replace(',', '.')
      : cleaned.replace(/,/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

const isPayableKind = (t: OcrExtractionResult['detectedDocumentType']) =>
  t === 'supplier_bill' || t === 'expense_receipt';

export const OcrScannerPanel: React.FC<OcrScannerPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
  initialKind,
  preloadFile,
  onClearPreload,
  onOpenBills,
  onOpenCrm,
  onOpenContracts,
}) => {
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const consentLabel = isSchool
    ? 'Consent / enrolment slip'
    : copy.categoryKey === 'salon'
    ? 'Salon consent slip'
    : 'Signed consent / waiver';

  const docKindOptions: { id: OcrDocumentKind; label: string }[] = [
    { id: 'auto', label: 'Auto-detect' },
    { id: 'supplier_bill', label: 'Supplier invoice / bill' },
    { id: 'expense_receipt', label: 'Expense receipt' },
    ...(isSchool ? [{ id: 'report_card' as OcrDocumentKind, label: 'Report card' }] : []),
    { id: 'id_document', label: 'ID / passport' },
    { id: 'salon_consent', label: consentLabel },
  ];

  const detectedLabels: Record<OcrExtractionResult['detectedDocumentType'], string> = {
    ...DETECTED_LABELS,
    salon_consent: consentLabel,
  };

  const expenseCategories = isSchool
    ? ['Stationery & books', 'Utilities', 'Maintenance', 'Cleaning & catering', 'Software / IT', 'Other']
    : copy.categoryKey === 'salon'
    ? ['Salon stock', 'Hair & nails consumables', 'Rent & utilities', 'Staff commissions', 'Marketing', 'Other']
    : ['Supplies & stock', 'Venue / utilities', 'Contractors & crew', 'Maintenance', 'Software / IT', 'Marketing', 'Other'];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [docKind, setDocKind] = useState<OcrDocumentKind>(initialKind ?? 'auto');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [targetDocId, setTargetDocId] = useState<string | null>(null);
  const [targetDocRef, setTargetDocRef] = useState<string | null>(null);
  const [linkedBookingId, setLinkedBookingId] = useState<string>('');
  const [linkedContractRef, setLinkedContractRef] = useState<string>('');
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<OcrExtractionResult | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [alsoSaveToCrm, setAlsoSaveToCrm] = useState(true);
  const [alsoSaveToBills, setAlsoSaveToBills] = useState(true);
  const [recordAsDirectExpense, setRecordAsDirectExpense] = useState(false);
  const [includeIdInCrm, setIncludeIdInCrm] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [savedBillNumber, setSavedBillNumber] = useState<string | null>(null);
  const [savedToCrm, setSavedToCrm] = useState(false);
  const [savedContractRef, setSavedContractRef] = useState<string | null>(null);

  useEffect(() => {
    if (initialKind) {
      setDocKind(initialKind);
    }
  }, [initialKind]);

  useEffect(() => {
    if (!preloadFile) return;
    setSelectedFile({
      name: preloadFile.name,
      mimeType: preloadFile.mimeType,
      size: preloadFile.size,
      dataUrl: preloadFile.dataUrl,
    });
    setTargetDocId(preloadFile.docId ?? null);
    setTargetDocRef(preloadFile.docRef ?? null);
    setLinkedContractRef(preloadFile.linkedContractRef ?? '');
    if (preloadFile.kind) setDocKind(preloadFile.kind);
    setResult(null);
    setErrorMsg('');
    setSavedMessage('');
    setSavedBillNumber(null);
    setSavedToCrm(false);
    setSavedContractRef(null);
    setShowRaw(false);
    // Try to auto-match a booking by name or phone when preloading from a doc or submission
    if (!isSchool && (preloadFile.linkedName || preloadFile.linkedPhone)) {
      const targetPhone = preloadFile.linkedPhone
        ? normalizePhone(preloadFile.linkedPhone, profile.phoneCountryCode)
        : '';
      const targetName = (preloadFile.linkedName ?? '').trim().toLowerCase();
      const matchedClient = data.clients.find(
        (c) =>
          (targetPhone && c.normalizedPhone === targetPhone) ||
          (targetName && c.fullName.toLowerCase() === targetName)
      );
      if (matchedClient) {
        const latestBooking = data.bookings.find((b) => b.clientId === matchedClient.id);
        setLinkedBookingId(latestBooking?.id ?? '');
      }
    }
  }, [preloadFile]);

  const clearScan = () => {
    setSelectedFile(null);
    setTargetDocId(null);
    setTargetDocRef(null);
    setLinkedBookingId('');
    setLinkedContractRef('');
    setResult(null);
    setErrorMsg('');
    setSavedMessage('');
    setSavedBillNumber(null);
    setSavedToCrm(false);
    setSavedContractRef(null);
    setShowRaw(false);
    onClearPreload?.();
  };

  const loadFile = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setSavedMessage('');
    setSavedBillNumber(null);
    setResult(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setErrorMsg('Please upload a JPG, PNG, WebP image, or PDF document.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorMsg('This file is larger than 10 MB. Please resize or compress it before scanning.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        mimeType: file.type,
        size: file.size,
        dataUrl: String(reader.result ?? ''),
      });
    };
    reader.onerror = () => {
      setErrorMsg('Could not read the selected file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleRunScan = async () => {
    if (!selectedFile) return;
    setScanning(true);
    setErrorMsg('');
    setSavedMessage('');
    setSavedBillNumber(null);

    try {
      const base64Data = selectedFile.dataUrl.split(',')[1] ?? '';
      const authToken = getAuthToken();
      const response = await fetch('/api/ocr-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          mimeType: selectedFile.mimeType,
          base64Data,
          documentHint: docKind,
          sector: settings.sector,
          country: settings.country,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        result?: OcrExtractionResult;
        error?: string;
      };

      if (!response.ok || !payload.result) {
        setErrorMsg(payload.error || 'Document scan failed. Please try a clearer image.');
        return;
      }

      const parsed = payload.result;
      setResult(parsed);
      const payable = isPayableKind(parsed.detectedDocumentType);
      setAlsoSaveToBills(payable);
      setRecordAsDirectExpense(
        parsed.detectedDocumentType === 'expense_receipt' || Boolean(parsed.alreadyPaidHint)
      );
      setAlsoSaveToCrm(!payable && Boolean(parsed.personName || preloadFile?.linkedName));
      setIncludeIdInCrm(false);
      // Auto-match an existing booking for non-payable scans
      if (!payable && !isSchool && !linkedBookingId) {
        const cleanPhone = (parsed.phone || preloadFile?.linkedPhone || '').trim();
        const normPhone = cleanPhone ? normalizePhone(cleanPhone, profile.phoneCountryCode) : '';
        const nameLower = (parsed.personName || preloadFile?.linkedName || '').trim().toLowerCase();
        const matchedClient = data.clients.find(
          (c) =>
            (normPhone && c.normalizedPhone === normPhone) ||
            (nameLower && c.fullName.toLowerCase() === nameLower)
        );
        if (matchedClient) {
          const matchedBooking = data.bookings.find((b) => b.clientId === matchedClient.id);
          if (matchedBooking) setLinkedBookingId(matchedBooking.id);
        }
      }
      let walletNote = '';
      onUpdateData((prev) => {
        const res = applyWalletUsage(
          prev,
          'ocr_scan',
          selectedFile.name || detectedLabels[parsed.detectedDocumentType]
        );
        if (res.deducted) {
          walletNote = ` (-${formatWalletMoney(res.cost, prev.settings.country)} wallet)`;
        }
        return res.next;
      });
      onNotify(
        `Parsed ${detectedLabels[parsed.detectedDocumentType]}${walletNote}. Review fields before saving.`
      );
    } catch {
      setErrorMsg('Could not reach the scan server. Check your connection and try again.');
    } finally {
      setScanning(false);
    }
  };

  const updateField = <K extends keyof OcrExtractionResult>(
    key: K,
    value: OcrExtractionResult[K]
  ) => {
    setResult((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const updateSubject = (index: number, field: 'subject' | 'mark' | 'comment', value: string) => {
    setResult((prev) => {
      if (!prev) return prev;
      const next = prev.subjects.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      );
      return { ...prev, subjects: next };
    });
  };

  const updateLineItem = (
    index: number,
    field: 'description' | 'quantity' | 'amount',
    value: string
  ) => {
    setResult((prev) => {
      if (!prev) return prev;
      const next = prev.lineItems.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      );
      return { ...prev, lineItems: next };
    });
  };

  const addLineItem = () => {
    setResult((prev) =>
      prev
        ? { ...prev, lineItems: [...prev.lineItems, { description: '', quantity: '1', amount: '' }] }
        : prev
    );
  };

  const removeLineItem = (index: number) => {
    setResult((prev) =>
      prev ? { ...prev, lineItems: prev.lineItems.filter((_, idx) => idx !== index) } : prev
    );
  };

  const handleSaveToWorkspace = () => {
    if (!result) return;
    const today = todayIso(0);
    const payableDoc = isPayableKind(result.detectedDocumentType);

    const category =
      result.detectedDocumentType === 'supplier_bill'
        ? 'Supplier / Tax'
        : result.detectedDocumentType === 'expense_receipt'
        ? 'Expense Receipt'
        : result.detectedDocumentType === 'report_card'
        ? 'Report Card'
        : result.detectedDocumentType === 'id_document'
        ? 'ID / Birth Cert'
        : result.detectedDocumentType === 'salon_consent'
        ? 'Booking Waiver'
        : 'Other';

    const recommendedTool =
      result.detectedDocumentType === 'salon_consent' ? 'DocuSeal' : 'Papermerge';

    const totalNum = parseMoneyValue(result.totalAmount);
    const taxNum = parseMoneyValue(result.taxAmount);

    const titleBase =
      selectedFile?.name.replace(/\.[^.]+$/, '') ||
      detectedLabels[result.detectedDocumentType];

    const effectivePersonName = result.personName.trim() || preloadFile?.linkedName?.trim() || '';
    const effectivePhone = result.phone.trim() || preloadFile?.linkedPhone?.trim() || '';

    const docTitle = payableDoc
      ? `${detectedLabels[result.detectedDocumentType]} — ${
          result.supplierName.trim() || effectivePersonName || titleBase
        }${result.invoiceNumber.trim() ? ` (${result.invoiceNumber.trim()})` : ''}`
      : effectivePersonName
      ? `${detectedLabels[result.detectedDocumentType]} — ${effectivePersonName}`
      : titleBase;

    const inferredFolder = payableDoc
      ? 'Finance & AP'
      : isSchool && (result.detectedDocumentType === 'id_document' || result.detectedDocumentType === 'report_card')
      ? 'Admissions & IDs'
      : result.detectedDocumentType === 'salon_consent'
      ? 'Client Waivers'
      : linkedContractRef.trim()
      ? 'Signed Contracts'
      : 'General Vault';

    const noteParts: string[] = [];
    if (result.academicTerm) noteParts.push(`Term: ${result.academicTerm}`);
    if (result.gradeOrClass) noteParts.push(`Class: ${result.gradeOrClass}`);
    if (result.serviceOrTreatment) noteParts.push(`Service: ${result.serviceOrTreatment}`);
    if (result.subjects.length > 0) {
      const subjSummary = result.subjects
        .slice(0, 6)
        .map((s) => `${s.subject}: ${s.mark}`)
        .join(', ');
      noteParts.push(`Marks: ${subjSummary}`);
    }
    if (result.allergiesOrNotes) noteParts.push(result.allergiesOrNotes);
    if (result.consentSigned) noteParts.push('Signed consent verified');

    const safePreviewUrl =
      selectedFile?.mimeType.startsWith('image/') && selectedFile.dataUrl.length <= 280_000
        ? selectedFile.dataUrl
        : undefined;

    let actionSummary = '';
    let createdBillNumber: string | null = null;
    let didUpdateCrm = false;
    let resolvedDocRef = '';

    onUpdateData((prev) => {
      const currentDocs =
        prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
      const currentBills = prev.bills ?? [];
      const existingTarget = targetDocId
        ? currentDocs.find((d) => d.id === targetDocId)
        : undefined;
      const docRefCode = existingTarget?.referenceCode ?? `DOC-${100 + currentDocs.length + 1}`;
      resolvedDocRef = docRefCode;
      let nextBills = currentBills;

      if (payableDoc && alsoSaveToBills && (result.supplierName.trim() || totalNum > 0)) {
        const billNum = `BILL-${prev.settings.currentYear}-${String(currentBills.length + 1).padStart(
          3,
          '0'
        )}`;
        createdBillNumber = billNum;

        const descSummary =
          result.lineItems.length > 0
            ? result.lineItems
                .filter((li) => li.description.trim())
                .slice(0, 3)
                .map((li) => li.description.trim())
                .join(', ')
            : '';

        const chosenCategory =
          expenseCategories.find(
            (c) => c.toLowerCase() === result.expenseCategory.trim().toLowerCase()
          ) ??
          (result.expenseCategory.trim() || expenseCategories[0]);

        const billAmount = totalNum > 0 ? totalNum : 0;
        const payRef =
          result.invoiceNumber.trim() || `RCP-${Math.floor(1000 + Math.random() * 9000)}`;

        const newBill: PayableBill = {
          id: uid('bill'),
          billNumber: billNum,
          supplierName: result.supplierName.trim() || 'Scanned supplier',
          supplierInvoiceRef: result.invoiceNumber.trim() || undefined,
          category: chosenCategory,
          description:
            descSummary ||
            result.summary ||
            (recordAsDirectExpense ? 'Direct expense receipt' : 'Supplier invoice'),
          amount: billAmount,
          taxAmount: taxNum > 0 ? taxNum : undefined,
          dueDate: result.dueDate.trim() || result.documentDate.trim() || todayIso(recordAsDirectExpense ? 0 : 14),
          status: recordAsDirectExpense ? 'paid' : 'pending_approval',
          capturedBy: 'Front desk / Clerk',
          approvedBy: recordAsDirectExpense ? 'Front desk / Clerk' : undefined,
          approvedAt: recordAsDirectExpense ? today : undefined,
          sourceDocRef: docRefCode,
          isDirectExpense: recordAsDirectExpense,
          payments: recordAsDirectExpense && billAmount > 0
            ? [
                {
                  id: uid('pay'),
                  amount: billAmount,
                  method: profile.paymentMethods[0],
                  reference: payRef,
                  date: result.documentDate.trim() || today,
                  recordedAt: new Date().toISOString(),
                  note: `Captured via OCR (${docRefCode})`,
                },
              ]
            : [],
          createdAt: today,
        };
        nextBills = [newBill, ...currentBills];
        actionSummary = recordAsDirectExpense
          ? `logged paid expense ${billNum} (${formatMoney(billAmount, prev.settings.country)})`
          : `sent ${billNum} (${formatMoney(billAmount, prev.settings.country)}) to Bills & AP for approval`;
      }

      const cleanContractRef = linkedContractRef.trim() || existingTarget?.linkedContractRef || undefined;
      const nextStatus: DigitisedDocRecord['status'] =
        payableDoc || !result.consentSigned ? 'ocr_indexed' : 'signed_archived';

      const docRecord: DigitisedDocRecord = existingTarget
        ? {
            ...existingTarget,
            title: docTitle || existingTarget.title,
            category: category || existingTarget.category,
            linkedName: payableDoc
              ? result.supplierName.trim() || existingTarget.linkedName
              : effectivePersonName || existingTarget.linkedName,
            linkedPhone: effectivePhone || existingTarget.linkedPhone,
            linkedBillNumber: createdBillNumber ?? existingTarget.linkedBillNumber,
            linkedContractRef: cleanContractRef,
            sourceFormat:
              selectedFile?.mimeType === 'application/pdf' ? 'PDF upload' : 'Paper scan (OCR)',
            recommendedTool,
            status: nextStatus,
            version: (existingTarget.version ?? 1) + 1,
            folder: existingTarget.folder || inferredFolder,
            fileName: selectedFile?.name || existingTarget.fileName,
            mimeType: selectedFile?.mimeType || existingTarget.mimeType,
            fileSizeBytes: selectedFile?.size || existingTarget.fileSizeBytes,
            previewDataUrl: safePreviewUrl || existingTarget.previewDataUrl,
            extractedSummary: result.summary || existingTarget.extractedSummary,
            notes: [noteParts.join(' · '), existingTarget.notes].filter(Boolean).join('\n') || undefined,
            retentionNote: `Parsed via OCR (${result.confidence} confidence). Keep per ${
              profile.privacyLaw
            }.${result.documentDate ? ` Doc date: ${result.documentDate}.` : ''}${
              createdBillNumber ? ` Linked bill: ${createdBillNumber}.` : ''
            }`,
            updatedAt: today,
          }
        : {
            id: uid('doc'),
            referenceCode: docRefCode,
            title: docTitle,
            category,
            linkedName: payableDoc
              ? result.supplierName.trim() || 'Scanned supplier'
              : effectivePersonName || 'Unassigned scan',
            linkedPhone: effectivePhone || undefined,
            linkedBillNumber: createdBillNumber ?? undefined,
            linkedContractRef: cleanContractRef,
            sourceFormat:
              selectedFile?.mimeType === 'application/pdf' ? 'PDF upload' : 'Paper scan (OCR)',
            recommendedTool,
            status: nextStatus,
            version: 1,
            folder: inferredFolder,
            fileName: selectedFile?.name,
            mimeType: selectedFile?.mimeType,
            fileSizeBytes: selectedFile?.size,
            previewDataUrl: safePreviewUrl,
            extractedSummary: result.summary || undefined,
            notes: noteParts.join(' · ') || undefined,
            retentionNote: `Parsed via OCR (${result.confidence} confidence). Keep per ${
              profile.privacyLaw
            }.${result.documentDate ? ` Doc date: ${result.documentDate}.` : ''}${
              createdBillNumber ? ` Linked bill: ${createdBillNumber}.` : ''
            }`,
            createdAt: today,
            updatedAt: today,
          };

      const nextDocs = existingTarget
        ? currentDocs.map((d) => (d.id === existingTarget.id ? docRecord : d))
        : [docRecord, ...currentDocs];
      let nextGuardians = prev.guardians;
      let nextLearners = prev.learners;
      let nextClients = prev.clients;
      let nextBookings = prev.bookings;

      if (!payableDoc && alsoSaveToCrm && effectivePersonName) {
        const cleanPhone = effectivePhone;
        const normPhone = cleanPhone
          ? normalizePhone(cleanPhone, profile.phoneCountryCode)
          : '';
        didUpdateCrm = true;

        if (prev.settings.sector === 'school') {
          let guardianId: string | undefined;
          let payerName = result.guardianOrEmergencyName.trim() || effectivePersonName;

          if (normPhone) {
            const matchedGuardian = prev.guardians.find((g) => g.normalizedPhone === normPhone);
            if (matchedGuardian) {
              guardianId = matchedGuardian.id;
              payerName = matchedGuardian.fullName;
            } else {
              const newGuardian: Guardian = {
                id: uid('grd'),
                fullName: payerName,
                phone: cleanPhone,
                normalizedPhone: normPhone,
                relationship: 'Guardian',
                createdAt: today,
              };
              guardianId = newGuardian.id;
              nextGuardians = [newGuardian, ...prev.guardians];
            }
          } else if (result.guardianOrEmergencyName.trim()) {
            const newGuardian: Guardian = {
              id: uid('grd'),
              fullName: result.guardianOrEmergencyName.trim(),
              phone: '',
              normalizedPhone: '',
              relationship: 'Guardian',
              createdAt: today,
            };
            guardianId = newGuardian.id;
            nextGuardians = [newGuardian, ...prev.guardians];
          }

          const existingLearner = prev.learners.find(
            (l) => l.fullName.toLowerCase() === effectivePersonName.toLowerCase()
          );

          if (existingLearner) {
            nextLearners = prev.learners.map((l) =>
              l.id === existingLearner.id
                ? {
                    ...l,
                    dateOfBirth: l.dateOfBirth || result.dateOfBirth || undefined,
                    externalId:
                      includeIdInCrm && result.idOrRefNumber
                        ? result.idOrRefNumber
                        : l.externalId,
                    consentCaptured: l.consentCaptured || result.consentSigned,
                    notes: [l.notes, `[OCR ${docRefCode}] ${noteParts.join(' · ')}`].filter(Boolean).join('\n'),
                    guardianIds:
                      guardianId && !l.guardianIds.includes(guardianId)
                        ? [...l.guardianIds, guardianId]
                        : l.guardianIds,
                  }
                : l
            );
            actionSummary = `updated learner "${existingLearner.fullName}"`;
          } else {
            const newLearner: Learner = {
              id: uid('lrn'),
              fullName: effectivePersonName,
              externalId: includeIdInCrm && result.idOrRefNumber ? result.idOrRefNumber : undefined,
              dateOfBirth: result.dateOfBirth || undefined,
              stage: 'applied',
              guardianIds: guardianId ? [guardianId] : [],
              payerGuardianId: guardianId,
              payerName,
              payerPhone: cleanPhone,
              consentCaptured: result.consentSigned,
              consentLaw: profile.privacyLaw,
              consentTimestamp: result.consentSigned ? today : undefined,
              notes: [`[OCR ${docRefCode}]`, noteParts.join(' · ')].filter(Boolean).join(' ') || undefined,
              createdAt: today,
            };
            nextLearners = [newLearner, ...prev.learners];
            actionSummary = `created learner "${newLearner.fullName}"`;
          }
        } else {
          const matchedClient = normPhone
            ? prev.clients.find((c) => c.normalizedPhone === normPhone)
            : prev.clients.find(
                (c) => c.fullName.toLowerCase() === effectivePersonName.toLowerCase()
              );

          const noteBlock = [
            `[OCR ${today} · ${docRefCode}]`,
            result.serviceOrTreatment ? `Service: ${result.serviceOrTreatment}` : '',
            result.allergiesOrNotes ? `Notes/Allergies: ${result.allergiesOrNotes}` : '',
            result.consentSigned ? 'Signed consent slip on file.' : 'Signature pending.',
            includeIdInCrm && result.idOrRefNumber ? `Ref: ${result.idOrRefNumber}` : '',
          ]
            .filter(Boolean)
            .join(' ');

          if (matchedClient) {
            nextClients = prev.clients.map((c) =>
              c.id === matchedClient.id
                ? {
                    ...c,
                    notes: [c.notes, noteBlock].filter(Boolean).join('\n'),
                  }
                : c
            );
            actionSummary = `updated ${copy.customerLabel.toLowerCase()} "${matchedClient.fullName}"`;
          } else {
            const newClient: SalonClient = {
              id: uid('cli'),
              fullName: effectivePersonName,
              phone: cleanPhone,
              normalizedPhone: normPhone,
              notes: noteBlock,
              createdAt: today,
            };
            nextClients = [newClient, ...prev.clients];
            actionSummary = `created ${copy.customerLabel.toLowerCase()} "${newClient.fullName}"`;
          }
        }
      }

      if (!payableDoc && !isSchool && linkedBookingId) {
        nextBookings = prev.bookings.map((b) => {
          if (b.id !== linkedBookingId) return b;
          const existingRefs = b.attachedDocRefs ?? [];
          if (existingRefs.includes(docRefCode)) return b;
          return {
            ...b,
            attachedDocRefs: [...existingRefs, docRefCode],
          };
        });
        didUpdateCrm = true;
        actionSummary = actionSummary
          ? `${actionSummary} and attached ${docRefCode} to ${copy.recordLabel.toLowerCase()}`
          : `attached ${docRefCode} to ${copy.recordLabel.toLowerCase()}`;
      }

      return {
        ...prev,
        docs: nextDocs,
        bills: nextBills,
        guardians: nextGuardians,
        learners: nextLearners,
        clients: nextClients,
        bookings: nextBookings,
      };
    });

    const msg = actionSummary
      ? `${targetDocId ? 'Updated' : 'Saved'} ${docTitle} (${resolvedDocRef}) and ${actionSummary}.`
      : `${targetDocId ? 'Updated' : 'Saved'} ${docTitle} (${resolvedDocRef}) in the document register.`;
    setSavedBillNumber(createdBillNumber);
    setSavedToCrm(didUpdateCrm);
    setSavedContractRef(linkedContractRef.trim() || null);
    setSavedMessage(msg);
    onNotify(msg);
  };

  const showPayableFields = Boolean(
    result &&
      (isPayableKind(result.detectedDocumentType) ||
        result.supplierName.trim() ||
        result.totalAmount.trim())
  );

  const canSaveBill = Boolean(
    result &&
      isPayableKind(result.detectedDocumentType) &&
      alsoSaveToBills &&
      (result.supplierName.trim() || parseMoneyValue(result.totalAmount) > 0)
  );

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ScanLine className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Unified document &amp; invoice OCR scanner
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Scan supplier invoices, expense receipts, report cards, ID documents, or consent slips into structured records for Bills &amp; AP or CRM.
            </p>
          </div>
        </div>
        <span className="text-[11px] text-[#64748B] font-mono-num shrink-0">
          {formatWalletMoney(USAGE_UNIT_RATES.ocr_scan.price[settings.country], settings.country)}/scan · Wallet {formatWalletMoney(settings.walletBalance ?? 0, settings.country)}
          {(settings.walletBalance ?? 0) < USAGE_UNIT_RATES.ocr_scan.price[settings.country] ? ' (preview enabled)' : ''}
        </span>
      </div>

      <div className="p-6 space-y-5">
        {targetDocRef && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#EAF3F1]/70 border border-[#C6DDD7] text-xs text-[#0F172A]">
            <span>
              Scanning attached file for <strong className="font-mono-num text-[#0F5C4D]">{targetDocRef}</strong>. Saving updates that record in place and marks it <strong>OCR indexed</strong>.
            </span>
            <button
              type="button"
              onClick={clearScan}
              className="text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Detach
            </button>
          </div>
        )}
        {/* Document type selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[#64748B] mr-1">Document type:</span>
          {docKindOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDocKind(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                docKind === opt.id
                  ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                  : 'bg-[#F7F8FA] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Upload / Preview area */}
        {!selectedFile ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              loadFile(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-xl px-6 py-8 text-center transition-colors ${
              dragging
                ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                : 'border-[#D0D5DD] bg-[#F7F8FA]'
            }`}
          >
            <Upload className="w-6 h-6 text-[#64748B] mx-auto mb-2.5" />
            <p className="text-sm font-medium text-[#0F172A]">
              Drop a supplier invoice, receipt, or paper scan here
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Supports JPG, PNG, WebP, or PDF up to 10 MB
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose file
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#475569]" />
                Take photo
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => {
                loadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                loadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* File preview column */}
            <div className="lg:col-span-4 border border-[#E4E7EC] rounded-xl overflow-hidden bg-[#F7F8FA]">
              <div className="px-3.5 py-2.5 bg-white border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#0F172A] truncate" title={selectedFile.name}>
                  {selectedFile.name}
                </span>
                <button
                  type="button"
                  onClick={clearScan}
                  aria-label="Remove file"
                  className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {selectedFile.mimeType.startsWith('image/') ? (
                <div className="p-3 flex items-center justify-center bg-[#F7F8FA]">
                  <img
                    src={selectedFile.dataUrl}
                    alt="Uploaded document preview"
                    className="max-h-72 w-auto rounded-lg border border-[#E4E7EC] object-contain"
                  />
                </div>
              ) : (
                <div className="p-8 text-center space-y-2">
                  <FileText className="w-8 h-8 text-[#0F5C4D] mx-auto" />
                  <p className="text-xs font-medium text-[#0F172A]">PDF document ready</p>
                  <p className="text-[11px] text-[#64748B] font-mono-num">
                    {(selectedFile.size / 1024).toFixed(0)} KB
                  </p>
                </div>
              )}
              <div className="px-3.5 py-3 bg-white border-t border-[#E4E7EC] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B] font-mono-num">
                  {(selectedFile.size / 1024).toFixed(0)} KB
                </span>
                <button
                  type="button"
                  onClick={handleRunScan}
                  disabled={scanning}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:bg-[#64748B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {scanning ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <ScanLine className="w-3.5 h-3.5" />
                      {result ? 'Re-scan document' : 'Parse with OCR'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Structured fields review column */}
            <div className="lg:col-span-8 space-y-4">
              {!result && !scanning && !errorMsg && (
                <div className="border border-[#E4E7EC] rounded-xl p-6 text-xs text-[#64748B] leading-relaxed">
                  Click <strong className="text-[#0F172A]">Parse with OCR</strong> to extract supplier invoice details, expense receipt totals, or CRM fields. You can edit every field before saving.
                </div>
              )}

              {scanning && (
                <div className="border border-[#E4E7EC] rounded-xl p-6 flex items-center gap-3 text-sm text-[#475569]">
                  <Loader2 className="w-4 h-4 text-[#0F5C4D] animate-spin shrink-0" />
                  Reading text, line items, totals, and structured fields from your document...
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="border border-[#FCA5A5] bg-[#FEF2F2] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#991B1B]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {savedMessage && (
                <div className="border border-[#0F5C4D]/30 bg-[#EAF3F1] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#0F5C4D]">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{savedMessage}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {savedBillNumber && onOpenBills && (
                      <button
                        type="button"
                        onClick={onOpenBills}
                        className="px-3 py-1.5 bg-[#0F5C4D] text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#0B4A3E]"
                      >
                        Open {savedBillNumber} in Bills &amp; AP
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {savedToCrm && onOpenCrm && (
                      <button
                        type="button"
                        onClick={onOpenCrm}
                        className="px-3 py-1.5 bg-[#0F5C4D] text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#0B4A3E]"
                      >
                        Open CRM pipeline
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {savedContractRef && onOpenContracts && (
                      <button
                        type="button"
                        onClick={onOpenContracts}
                        className="px-3 py-1.5 bg-white border border-[#0F5C4D]/40 text-[#0F5C4D] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#DCECE8]"
                      >
                        Open {savedContractRef}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {result && (
                <div className="border border-[#E4E7EC] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E4E7EC]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {detectedLabels[result.detectedDocumentType]}
                        </p>
                        <select
                          aria-label="Detected document type"
                          value={result.detectedDocumentType}
                          onChange={(e) => {
                            const nextType = e.target
                              .value as OcrExtractionResult['detectedDocumentType'];
                            updateField('detectedDocumentType', nextType);
                            const nextPayable = isPayableKind(nextType);
                            setAlsoSaveToBills(nextPayable);
                            setAlsoSaveToCrm(!nextPayable);
                            if (nextType === 'expense_receipt') {
                              setRecordAsDirectExpense(true);
                            }
                          }}
                          className="text-[11px] text-[#475569] border border-[#E4E7EC] rounded-md px-2 py-0.5 bg-[#F7F8FA] cursor-pointer"
                        >
                          <option value="supplier_bill">Switch: Supplier bill</option>
                          <option value="expense_receipt">Switch: Expense receipt</option>
                          <option value="report_card">Switch: Report card</option>
                          <option value="id_document">Switch: ID document</option>
                          <option value="salon_consent">Switch: {consentLabel}</option>
                          <option value="other">Switch: Other</option>
                        </select>
                      </div>
                      <p className="text-xs text-[#475569]">{result.summary}</p>
                    </div>
                    <span className="text-xs font-mono-num text-[#64748B]">
                      Confidence: <strong className="text-[#0F172A] capitalize">{result.confidence}</strong>
                    </span>
                  </div>

                  {result.warnings.length > 0 && (
                    <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3.5 py-2.5 text-xs text-[#92400E] space-y-1">
                      <p className="font-semibold">Review carefully</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {result.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {showPayableFields ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Supplier / vendor name</span>
                          <input
                            type="text"
                            value={result.supplierName}
                            onChange={(e) => updateField('supplierName', e.target.value)}
                            placeholder={isSchool ? 'e.g. City Print & Stationery' : 'e.g. Braids Supply Co.'}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Supplier invoice / receipt ref</span>
                          <input
                            type="text"
                            value={result.invoiceNumber}
                            onChange={(e) => updateField('invoiceNumber', e.target.value)}
                            placeholder="e.g. INV-2026-0419"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Expense category</span>
                          <select
                            value={
                              expenseCategories.includes(result.expenseCategory)
                                ? result.expenseCategory
                                : expenseCategories[0]
                            }
                            onChange={(e) => updateField('expenseCategory', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                          >
                            {expenseCategories.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">Invoice date</span>
                            <input
                              type="text"
                              value={result.documentDate}
                              onChange={(e) => updateField('documentDate', e.target.value)}
                              placeholder="YYYY-MM-DD"
                              className="w-full px-2.5 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">Due date</span>
                            <input
                              type="text"
                              value={result.dueDate}
                              onChange={(e) => updateField('dueDate', e.target.value)}
                              placeholder="YYYY-MM-DD"
                              className="w-full px-2.5 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">Subtotal ({result.currencyCode || profile.currencyCode})</span>
                            <input
                              type="text"
                              value={result.subtotalAmount}
                              onChange={(e) => updateField('subtotalAmount', e.target.value)}
                              placeholder="0.00"
                              className="w-full px-2.5 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">Tax / VAT</span>
                            <input
                              type="text"
                              value={result.taxAmount}
                              onChange={(e) => updateField('taxAmount', e.target.value)}
                              placeholder="0.00"
                              className="w-full px-2.5 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">Total amount</span>
                            <input
                              type="text"
                              value={result.totalAmount}
                              onChange={(e) => updateField('totalAmount', e.target.value)}
                              placeholder="0.00"
                              className="w-full px-2.5 py-2 text-sm font-semibold border border-[#0F5C4D]/50 rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Line items */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-[#0F172A]">Line items</p>
                          <button
                            type="button"
                            onClick={addLineItem}
                            className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add item
                          </button>
                        </div>
                        {result.lineItems.length > 0 ? (
                          <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                                  <th className="px-3 py-2 font-medium">Description</th>
                                  <th className="px-2 py-2 font-medium w-20">Qty</th>
                                  <th className="px-2 py-2 font-medium w-28 text-right">Amount</th>
                                  <th className="px-2 py-2 w-8" />
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E4E7EC]">
                                {result.lineItems.map((row, idx) => (
                                  <tr key={idx}>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.description}
                                        onChange={(e) =>
                                          updateLineItem(idx, 'description', e.target.value)
                                        }
                                        className="w-full px-2 py-1 border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.quantity}
                                        onChange={(e) =>
                                          updateLineItem(idx, 'quantity', e.target.value)
                                        }
                                        className="w-full px-2 py-1 font-mono-num border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.amount}
                                        onChange={(e) =>
                                          updateLineItem(idx, 'amount', e.target.value)
                                        }
                                        className="w-full px-2 py-1 text-right font-mono-num border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                    <td className="p-1.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() => removeLineItem(idx)}
                                        aria-label="Remove line item"
                                        className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#64748B]">
                            No itemized rows detected. The total amount above will still be saved to Bills &amp; AP.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 pt-2 border-t border-[#E4E7EC] text-xs text-[#0F172A]">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={alsoSaveToBills}
                            onChange={(e) => setAlsoSaveToBills(e.target.checked)}
                            className="accent-[#0F5C4D]"
                          />
                          Create bill / expense entry in Bills &amp; AP linked to this scan
                        </label>
                        {alsoSaveToBills && (
                          <label className="inline-flex items-center gap-2 pl-5 text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={recordAsDirectExpense}
                              onChange={(e) => setRecordAsDirectExpense(e.target.checked)}
                              className="accent-[#0F5C4D]"
                            />
                            Record as direct paid expense (uncheck to require approval from a second role)
                          </label>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">
                            {result.detectedDocumentType === 'salon_consent'
                              ? `${copy.customerLabel} full name`
                              : isSchool
                              ? 'Learner / holder name'
                              : 'Full name'}
                          </span>
                          <input
                            type="text"
                            value={result.personName}
                            onChange={(e) => updateField('personName', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Phone / WhatsApp</span>
                          <input
                            type="tel"
                            value={result.phone}
                            onChange={(e) => updateField('phone', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">
                            Guardian / emergency contact
                          </span>
                          <input
                            type="text"
                            value={result.guardianOrEmergencyName}
                            onChange={(e) => updateField('guardianOrEmergencyName', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Date of birth</span>
                          <input
                            type="text"
                            value={result.dateOfBirth}
                            onChange={(e) => updateField('dateOfBirth', e.target.value)}
                            placeholder="YYYY-MM-DD"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">
                            ID / birth cert / learner no.
                          </span>
                          <input
                            type="text"
                            value={result.idOrRefNumber}
                            onChange={(e) => updateField('idOrRefNumber', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#475569] font-medium">Document date</span>
                          <input
                            type="text"
                            value={result.documentDate}
                            onChange={(e) => updateField('documentDate', e.target.value)}
                            placeholder="YYYY-MM-DD"
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>

                        {(result.detectedDocumentType === 'report_card' ||
                          result.gradeOrClass ||
                          result.academicTerm) && (
                          <>
                            <label className="space-y-1">
                              <span className="text-[#475569] font-medium">Grade / class</span>
                              <input
                                type="text"
                                value={result.gradeOrClass}
                                onChange={(e) => updateField('gradeOrClass', e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[#475569] font-medium">Term / year</span>
                              <input
                                type="text"
                                value={result.academicTerm}
                                onChange={(e) => updateField('academicTerm', e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </label>
                          </>
                        )}

                        {(result.detectedDocumentType === 'salon_consent' ||
                          result.serviceOrTreatment) && (
                          <label className="space-y-1 sm:col-span-2">
                            <span className="text-[#475569] font-medium">
                              Treatment / service requested
                            </span>
                            <input
                              type="text"
                              value={result.serviceOrTreatment}
                              onChange={(e) => updateField('serviceOrTreatment', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </label>
                        )}

                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[#475569] font-medium">
                            {result.detectedDocumentType === 'report_card'
                              ? 'Teacher remarks / notes'
                              : 'Allergies, medical notes, or consent conditions'}
                          </span>
                          <textarea
                            rows={2}
                            value={result.allergiesOrNotes}
                            onChange={(e) => updateField('allergiesOrNotes', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </label>
                      </div>

                      {result.subjects.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#0F172A]">
                            Extracted subjects &amp; marks
                          </p>
                          <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                                  <th className="px-3 py-2 font-medium">Subject</th>
                                  <th className="px-3 py-2 font-medium w-28">Mark / grade</th>
                                  <th className="px-3 py-2 font-medium">Comment</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E4E7EC]">
                                {result.subjects.map((row, idx) => (
                                  <tr key={idx}>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.subject}
                                        onChange={(e) => updateSubject(idx, 'subject', e.target.value)}
                                        className="w-full px-2 py-1 border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.mark}
                                        onChange={(e) => updateSubject(idx, 'mark', e.target.value)}
                                        className="w-full px-2 py-1 font-mono-num border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.comment}
                                        onChange={(e) => updateSubject(idx, 'comment', e.target.value)}
                                        className="w-full px-2 py-1 border border-transparent hover:border-[#E4E7EC] focus:border-[#0F5C4D] rounded focus:outline-none"
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col gap-2.5 pt-3 border-t border-[#E4E7EC] text-xs text-[#0F172A]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {!isSchool && data.bookings.length > 0 && (
                            <label className="space-y-1">
                              <span className="text-[#475569] font-medium">
                                Attach to {copy.recordLabel.toLowerCase()} (optional)
                              </span>
                              <select
                                value={linkedBookingId}
                                onChange={(e) => setLinkedBookingId(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white text-[#0F172A]"
                              >
                                <option value="">Don&apos;t attach to a {copy.recordLabel.toLowerCase()}</option>
                                {data.bookings.slice(0, 40).map((b) => {
                                  const cli = data.clients.find((c) => c.id === b.clientId);
                                  const svc = data.services.find((s) => s.id === b.serviceId);
                                  return (
                                    <option key={b.id} value={b.id}>
                                      {(cli?.fullName || copy.customerLabel)} · {svc?.name || copy.offeringLabel} · {b.date}
                                    </option>
                                  );
                                })}
                              </select>
                            </label>
                          )}
                          <label className="space-y-1">
                            <span className="text-[#475569] font-medium">
                              Link contract reference (optional)
                            </span>
                            <input
                              type="text"
                              value={linkedContractRef}
                              onChange={(e) => setLinkedContractRef(e.target.value)}
                              placeholder="e.g. CTR-101"
                              className="w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg font-mono-num text-[#0F172A]"
                            />
                          </label>
                        </div>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={result.consentSigned}
                            onChange={(e) => updateField('consentSigned', e.target.checked)}
                            className="accent-[#0F5C4D]"
                          />
                          Signature / consent mark verified on document
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={alsoSaveToCrm}
                            onChange={(e) => setAlsoSaveToCrm(e.target.checked)}
                            className="accent-[#0F5C4D]"
                          />
                          Also create or update{' '}
                          {isSchool ? 'learner & guardian' : copy.customerLabel.toLowerCase()} record in CRM
                        </label>
                        {alsoSaveToCrm && result.idOrRefNumber && (
                          <label className="inline-flex items-center gap-2 pl-5 text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeIdInCrm}
                              onChange={(e) => setIncludeIdInCrm(e.target.checked)}
                              className="accent-[#0F5C4D]"
                            />
                            Copy ID / reference number to CRM ({profile.privacyLaw}: leave off unless needed)
                          </label>
                        )}
                      </div>
                    </>
                  )}

                  {/* Raw text toggle */}
                  {result.rawText && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowRaw((v) => !v)}
                        className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showRaw ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        {showRaw ? 'Hide raw OCR text' : 'View raw OCR text'}
                      </button>
                      {showRaw && (
                        <pre className="mt-2 p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-[11px] font-mono-num text-[#334155] whitespace-pre-wrap max-h-40 overflow-y-auto">
                          {result.rawText}
                        </pre>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
                    <button
                      type="button"
                      onClick={clearScan}
                      className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    >
                      Scan another
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveToWorkspace}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      {targetDocRef
                        ? `Update ${targetDocRef} & save OCR`
                        : canSaveBill
                        ? recordAsDirectExpense
                          ? 'Save scan & paid expense'
                          : 'Save scan & send to Bills & AP'
                        : alsoSaveToCrm && (result.personName.trim() || preloadFile?.linkedName)
                        ? 'Save to register & CRM'
                        : 'Save to document register'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {errorMsg && !selectedFile && (
        <div
          role="alert"
          className="mx-6 mb-5 border border-[#FCA5A5] bg-[#FEF2F2] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
