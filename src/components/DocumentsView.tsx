import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  FolderOpen,
  Plus,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl } from '../data/countryConfig';
import { isModuleEnabled } from '../data/modulesConfig';
import { createDefaultDocs, downloadTextFile, todayIso, uid } from '../store/storage';
import { BookStackPanel } from './BookStackPanel';
import { DocuSealPacksPanel } from './DocuSealPacksPanel';
import { OcrScannerPanel, type OcrPreloadFile } from './OcrScannerPanel';
import { PapermergePanel } from './PapermergePanel';
import type {
  DigitisedDocRecord,
  DocStatus,
  DocTool,
  OmniGrowData,
  WorkspaceTab,
} from '../types/omnigrow';
import type { OcrDocumentKind } from '../types/ocr';

interface DocumentsViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  initialOcrKind?: OcrDocumentKind;
  pendingOcrFile?: OcrPreloadFile | null;
  onClearPendingOcr?: () => void;
  focusDocRef?: string | null;
  onClearFocusDocRef?: () => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onOpenAiDocCheck?: () => void;
}

const STATUS_LABELS: Record<DocStatus, string> = {
  to_scan: 'To scan',
  ocr_indexed: 'OCR indexed',
  awaiting_signature: 'Awaiting sign',
  signed_archived: 'Signed & archived',
};

const NEXT_STATUS: Record<DocStatus, { next: DocStatus; label: string } | null> = {
  to_scan: { next: 'ocr_indexed', label: 'Mark scanned (OCR)' },
  ocr_indexed: { next: 'awaiting_signature', label: 'Request signature' },
  awaiting_signature: { next: 'signed_archived', label: 'Mark signed' },
  signed_archived: null,
};

const CORE_TOOLS: {
  name: string;
  role: string;
  bestFor: string;
  schoolUse: string;
  salonUse: string;
}[] = [
  {
    name: 'Papermerge',
    role: 'Scan & OCR archive',
    bestFor: 'Turning paper invoices, receipts, and cabinets into searchable PDFs',
    schoolUse: 'Supplier invoices, expense receipts, birth certs, report cards',
    salonUse: 'Supplier bills, product receipts, signed waivers, bank proof',
  },
  {
    name: 'DocuSeal',
    role: 'E-sign & fillable PDFs',
    bestFor: 'Sending mobile-friendly forms to sign over WhatsApp',
    schoolUse: 'Enrolment & POPIA/DPPA consent, fee payment agreements, trip forms',
    salonUse: 'Patch-test & allergy waivers, staff commission & chair agreements',
  },
  {
    name: 'BookStack',
    role: 'Handbooks & SOPs',
    bestFor: 'Simple structured manuals non-technical staff can edit',
    schoolUse: 'Parent handbook, fee rules, safeguarding & onboarding guides',
    salonUse: 'Opening/closing checklists, hygiene SOPs, service price book',
  },
];

const SKIP_OVERLAPS: { name: string; reason: string }[] = [
  { name: 'Pydio Cells', reason: 'Optional later only for heavy shared folders (exam packs, videos, large galleries).' },
  { name: 'Documenso', reason: 'Overlaps DocuSeal. Pick one e-sign tool — DocuSeal handles fillable forms faster.' },
  { name: 'Wiki.js / Outline / Documize', reason: 'All overlap BookStack. BookStack is simpler to hand over to schools and salons.' },
  { name: 'UserTour', reason: 'Product walkthrough tooltips only — not a document digitisation tool.' },
  { name: 'Answer', reason: 'Q&A forum software — only useful later for a public support community.' },
];

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  initialOcrKind,
  pendingOcrFile,
  onClearPendingOcr,
  focusDocRef,
  onClearFocusDocRef,
  onNavigate,
  onOpenAiDocCheck,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const docs = useMemo(
    () => data.docs ?? createDefaultDocs(settings.sector, settings.country),
    [data.docs, settings.sector, settings.country]
  );

  const [filter, setFilter] = useState<'all' | DocStatus | 'linked_bills'>('all');
  const [toolFilter, setToolFilter] = useState<'all' | DocTool>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showAddons, setShowAddons] = useState(false);
  const [selectedOcrKind, setSelectedOcrKind] = useState<OcrDocumentKind>(initialOcrKind ?? 'auto');
  const [scannerPreload, setScannerPreload] = useState<OcrPreloadFile | null>(null);
  const scannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialOcrKind) {
      setSelectedOcrKind(initialOcrKind);
    }
  }, [initialOcrKind]);

  useEffect(() => {
    if (pendingOcrFile) {
      setScannerPreload(pendingOcrFile);
      if (pendingOcrFile.kind) setSelectedOcrKind(pendingOcrFile.kind);
      setTimeout(() => {
        scannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [pendingOcrFile]);

  useEffect(() => {
    if (!focusDocRef) return;
    const match = docs.find((d) => d.referenceCode === focusDocRef);
    if (match) {
      setSelectedDocId(match.id);
    }
    onClearFocusDocRef?.();
  }, [focusDocRef, docs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedDocId) setSelectedDocId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDocId]);

  const inferOcrKindForDoc = (doc: DigitisedDocRecord): OcrDocumentKind => {
    const cat = doc.category.toLowerCase();
    if (cat.includes('supplier') || cat.includes('tax')) return 'supplier_bill';
    if (cat.includes('receipt') || cat.includes('expense')) return 'expense_receipt';
    if (cat.includes('report')) return 'report_card';
    if (cat.includes('id') || cat.includes('passport') || cat.includes('birth')) return 'id_document';
    if (cat.includes('waiver') || cat.includes('consent')) return 'salon_consent';
    return 'auto';
  };

  const handleSendDocToOcr = (doc: DigitisedDocRecord) => {
    const kind = inferOcrKindForDoc(doc);
    setSelectedOcrKind(kind);
    setSelectedDocId(null);
    if (doc.previewDataUrl) {
      setScannerPreload({
        name: doc.fileName || `${doc.referenceCode}.png`,
        mimeType: doc.mimeType || 'image/png',
        size: doc.fileSizeBytes || Math.round(doc.previewDataUrl.length * 0.75),
        dataUrl: doc.previewDataUrl,
        docId: doc.id,
        docRef: doc.referenceCode,
        linkedName: doc.linkedName,
        linkedPhone: doc.linkedPhone,
        linkedContractRef: doc.linkedContractRef,
        kind,
      });
      onNotify(`Loaded ${doc.referenceCode} into OCR AI scanner. Click Parse with OCR.`);
    } else {
      onNotify(`OCR scanner set for ${doc.referenceCode}. Upload or snap the paper/PDF file to extract fields.`);
    }
    scannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleScanType = (kind: OcrDocumentKind) => {
    setSelectedOcrKind(kind);
    scannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onNotify(`OCR scanner set to ${kind.replace('_', ' ')}. Upload or photograph your document.`);
  };

  const categories = isSchool
    ? [
        'Supplier / Tax',
        'Expense Receipt',
        'Enrolment / Consent',
        'Report Card',
        'ID / Birth Cert',
        'Policy / Handbook',
        'Other',
      ]
    : [
        'Supplier / Tax',
        'Expense Receipt',
        'Booking Waiver',
        'Staff Contract',
        'Policy / Handbook',
        'Other',
      ];

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [linkedName, setLinkedName] = useState('');
  const [linkedPhone, setLinkedPhone] = useState('');
  const [folder, setFolder] = useState('General Vault');
  const [expiryDate, setExpiryDate] = useState('');
  const [linkedContractRef, setLinkedContractRef] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [pendingFile, setPendingFile] = useState<{
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    dataUrl: string;
  } | null>(null);
  const [sourceFormat, setSourceFormat] =
    useState<DigitisedDocRecord['sourceFormat']>('Paper scan (OCR)');
  const [recommendedTool, setRecommendedTool] = useState<DocTool>('Papermerge');

  const suggestToolForFormat = (fmt: DigitisedDocRecord['sourceFormat'], cat: string): DocTool => {
    if (cat === 'Policy / Handbook') return 'BookStack';
    if (
      fmt === 'E-sign form' ||
      cat === 'Enrolment / Consent' ||
      cat === 'Booking Waiver' ||
      cat === 'Staff Contract'
    ) {
      return 'DocuSeal';
    }
    return 'Papermerge';
  };

  const folderOptions = useMemo(() => {
    const base = isSchool
      ? ['General Vault', 'Admissions & IDs', 'Signed Contracts', 'Finance & AP', 'Policies & SOPs']
      : ['General Vault', 'Client Waivers', 'Signed Contracts', 'Finance & AP', 'Policies & SOPs'];
    const custom = docs.map((d) => d.folder).filter((f): f is string => Boolean(f));
    return Array.from(new Set([...base, ...custom]));
  }, [isSchool, docs]);

  const selectedDoc = useMemo(
    () => docs.find((d) => d.id === selectedDocId) ?? null,
    [docs, selectedDocId]
  );

  const filteredDocs = docs.filter((d) => {
    const q = searchQuery.trim().toLowerCase();
    const matchStatus =
      filter === 'all'
        ? true
        : filter === 'linked_bills'
        ? Boolean(d.linkedBillNumber)
        : d.status === filter;
    const matchTool = toolFilter === 'all' || d.recommendedTool === toolFilter;
    const matchFolder = folderFilter === 'all' || (d.folder || 'General Vault') === folderFilter;
    const matchQuery =
      !q ||
      d.title.toLowerCase().includes(q) ||
      d.referenceCode.toLowerCase().includes(q) ||
      d.linkedName.toLowerCase().includes(q) ||
      (d.fileName ?? '').toLowerCase().includes(q) ||
      (d.linkedContractRef ?? '').toLowerCase().includes(q);
    return matchStatus && matchTool && matchFolder && matchQuery;
  });

  const toolCounts: Record<DocTool, number> = {
    Papermerge: docs.filter((d) => d.recommendedTool === 'Papermerge').length,
    DocuSeal: docs.filter((d) => d.recommendedTool === 'DocuSeal').length,
    BookStack: docs.filter((d) => d.recommendedTool === 'BookStack').length,
    'Pydio Cells': docs.filter((d) => d.recommendedTool === 'Pydio Cells').length,
  };

  const counts = {
    to_scan: docs.filter((d) => d.status === 'to_scan').length,
    ocr_indexed: docs.filter((d) => d.status === 'ocr_indexed').length,
    awaiting_signature: docs.filter((d) => d.status === 'awaiting_signature').length,
    signed_archived: docs.filter((d) => d.status === 'signed_archived').length,
    linked_bills: docs.filter((d) => Boolean(d.linkedBillNumber)).length,
  };

  const updateDocs = (fn: (prev: DigitisedDocRecord[]) => DigitisedDocRecord[]) => {
    onUpdateData((prev) => ({
      ...prev,
      docs: fn(prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country)),
    }));
  };

  const handlePickFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('File exceeds the 10 MB upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPendingFile({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        dataUrl: String(reader.result ?? ''),
      });
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
      }
      if (file.type === 'application/pdf') {
        setSourceFormat('PDF upload');
      } else if (file.type.startsWith('image/')) {
        setSourceFormat('Phone photo');
      }
    };
    reader.readAsDataURL(file);
  };

  const saveDocRecord = (runOcrAfter: boolean) => {
    if (!title.trim()) return;
    const refNum = 100 + docs.length + 1;
    const canPreview =
      Boolean(pendingFile?.mimeType.startsWith('image/')) &&
      (pendingFile?.dataUrl.length ?? 0) <= 280_000;
    const record: DigitisedDocRecord = {
      id: uid('doc'),
      referenceCode: `DOC-${refNum}`,
      title: title.trim(),
      category,
      linkedName: linkedName.trim() || (isSchool ? 'General school file' : 'General file'),
      linkedPhone: linkedPhone.trim() || undefined,
      linkedContractRef: linkedContractRef.trim() || undefined,
      sourceFormat,
      recommendedTool,
      status: sourceFormat === 'E-sign form' ? 'awaiting_signature' : 'to_scan',
      version: 1,
      folder: folder || 'General Vault',
      expiryDate: expiryDate || undefined,
      notes: docNotes.trim() || undefined,
      fileName: pendingFile?.fileName,
      mimeType: pendingFile?.mimeType,
      fileSizeBytes: pendingFile?.fileSizeBytes,
      previewDataUrl: canPreview ? pendingFile?.dataUrl : undefined,
      retentionNote: `Store securely under ${profile.privacyLaw}; keep minimum necessary fields.`,
      createdAt: todayIso(0),
      updatedAt: todayIso(0),
    };
    const fileToScan = pendingFile;
    updateDocs((prev) => [record, ...prev]);
    setTitle('');
    setLinkedName('');
    setLinkedPhone('');
    setLinkedContractRef('');
    setExpiryDate('');
    setDocNotes('');
    setPendingFile(null);
    setShowAdd(false);
    if (runOcrAfter && fileToScan) {
      const kind = inferOcrKindForDoc(record);
      setSelectedOcrKind(kind);
      setScannerPreload({
        name: fileToScan.fileName,
        mimeType: fileToScan.mimeType,
        size: fileToScan.fileSizeBytes,
        dataUrl: fileToScan.dataUrl,
        docId: record.id,
        docRef: record.referenceCode,
        linkedName: record.linkedName,
        linkedPhone: record.linkedPhone,
        linkedContractRef: record.linkedContractRef,
        kind,
      });
      scannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onNotify(`Saved ${record.referenceCode} and loaded it into OCR AI scanner.`);
    } else {
      onNotify(`Added ${record.referenceCode} to ${record.folder}.`);
    }
  };

  const handleAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    saveDocRecord(false);
  };

  const handleBumpVersion = (doc: DigitisedDocRecord) => {
    const nextVer = (doc.version ?? 1) + 1;
    updateDocs((prev) =>
      prev.map((d) =>
        d.id === doc.id ? { ...d, version: nextVer, updatedAt: todayIso(0) } : d
      )
    );
    onNotify(`${doc.referenceCode} updated to v${nextVer}.`);
  };

  const handleUpdateDocMeta = (docId: string, patch: Partial<DigitisedDocRecord>) => {
    updateDocs((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, ...patch, updatedAt: todayIso(0) } : d))
    );
  };

  const handleAdvanceStatus = (doc: DigitisedDocRecord) => {
    const step = NEXT_STATUS[doc.status];
    if (!step) return;
    updateDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, status: step.next } : d)));
    onNotify(`${doc.referenceCode} moved to ${STATUS_LABELS[step.next]}.`);
  };

  const handleDelete = (id: string) => {
    updateDocs((prev) => prev.filter((d) => d.id !== id));
    onNotify('Removed document entry from register.');
  };

  const handleExportCsv = () => {
    const header = [
      'Reference',
      'Title',
      'Category',
      'Linked To',
      'Linked Bill',
      'Format',
      'Tool',
      'Status',
      'Created',
      'Retention',
    ];
    const rows = docs.map((d) =>
      [
        d.referenceCode,
        d.title,
        d.category,
        d.linkedName,
        d.linkedBillNumber ?? '',
        d.sourceFormat,
        d.recommendedTool,
        STATUS_LABELS[d.status],
        d.createdAt,
        d.retentionNote,
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',')
    );
    const filename = `omnigrow-doc-register-${settings.slug}-${todayIso(0)}.csv`;
    downloadTextFile(filename, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filename}`);
  };

  const payablesEnabled = isModuleEnabled(settings, 'payables');

  const workflowLinks: { tab: WorkspaceTab; step: string; title: string; detail: string }[] = (
    isSchool
      ? [
          { tab: 'site' as WorkspaceTab, step: '01', title: 'Site & domain', detail: 'WordPress + Enhance hosting' },
          { tab: 'intake' as WorkspaceTab, step: '02', title: 'Enrolment form', detail: 'Leads feed CRM directly' },
          { tab: 'crm' as WorkspaceTab, step: '03', title: 'CRM pipeline', detail: 'Learners & guardians' },
          { tab: 'invoices' as WorkspaceTab, step: '04', title: 'Invoices & AR', detail: 'Fees & WhatsApp reminders' },
          { tab: 'payables' as WorkspaceTab, step: '05', title: 'Bills & AP', detail: 'Suppliers, approvals, expenses' },
          { tab: 'integrations' as WorkspaceTab, step: '06', title: 'Integrations', detail: 'n8n, Moodle & WooCommerce' },
        ]
      : [
          { tab: 'site' as WorkspaceTab, step: '01', title: 'Site & domain', detail: 'WordPress + booking theme' },
          { tab: 'intake' as WorkspaceTab, step: '02', title: 'Booking form', detail: 'Picks stylist & working days' },
          { tab: 'crm' as WorkspaceTab, step: '03', title: 'Client pipeline', detail: 'History & consent notes' },
          { tab: 'chairs' as WorkspaceTab, step: '04', title: 'Chairs & rent', detail: 'Stylist diaries & rent' },
          { tab: 'payables' as WorkspaceTab, step: '05', title: 'Bills & AP', detail: 'Stock, expenses & approvals' },
          { tab: 'integrations' as WorkspaceTab, step: '06', title: 'Integrations', detail: 'WordPress, Woo & n8n' },
        ]
  ).filter((item) => isModuleEnabled(settings, item.tab));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#64748B]">
            Unified documentation, OCR &amp; AP proof archive · {profile.privacyLaw} aligned
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Docs, OCR &amp; signing
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Scan supplier invoices, expense receipts, IDs, report cards, or consent slips — linked directly into Bills &amp; AP and your CRM.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('contracts')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSignature className="w-3.5 h-3.5" />
              Contracts
            </button>
          )}
          {onOpenAiDocCheck && isModuleEnabled(settings, 'ai') && (
            <button
              type="button"
              onClick={onOpenAiDocCheck}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-white border border-[#0F5C4D]/35 hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI doc check
            </button>
          )}
          {onNavigate && payablesEnabled && (
            <button
              type="button"
              onClick={() => onNavigate('payables')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              Bills &amp; AP
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log document
          </button>
        </div>
      </div>

      {/* Live Document & Invoice OCR Scanner */}
      <div ref={scannerRef} className="scroll-mt-20">
        <OcrScannerPanel
          data={data}
          onUpdateData={onUpdateData}
          onNotify={onNotify}
          initialKind={selectedOcrKind}
          preloadFile={scannerPreload}
          onClearPreload={() => {
            setScannerPreload(null);
            onClearPendingOcr?.();
          }}
          onOpenBills={onNavigate && payablesEnabled ? () => onNavigate('payables') : undefined}
          onOpenCrm={onNavigate ? () => onNavigate('crm') : undefined}
          onOpenContracts={onNavigate ? () => onNavigate('contracts') : undefined}
        />
      </div>

      {/* Interactive Metrics Row — click any tile to filter the register */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] overflow-hidden">
        <button
          type="button"
          onClick={() => setFilter(filter === 'to_scan' ? 'all' : 'to_scan')}
          className={`p-4 text-left transition-colors cursor-pointer ${filter === 'to_scan' ? 'bg-[#EAF3F1]/60' : 'hover:bg-[#F7F8FA]'}`}
        >
          <p className="text-xs text-[#64748B]">To scan (paper)</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">{counts.to_scan}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter(filter === 'awaiting_signature' ? 'all' : 'awaiting_signature')}
          className={`p-4 text-left transition-colors cursor-pointer ${filter === 'awaiting_signature' ? 'bg-[#FFFBEB]' : 'hover:bg-[#F7F8FA]'}`}
        >
          <p className="text-xs text-[#64748B]">Awaiting signature</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#B45309]">{counts.awaiting_signature}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter(filter === 'signed_archived' ? 'all' : 'signed_archived')}
          className={`p-4 text-left transition-colors cursor-pointer ${filter === 'signed_archived' ? 'bg-[#EAF3F1]/60' : 'hover:bg-[#F7F8FA]'}`}
        >
          <p className="text-xs text-[#64748B]">Signed &amp; archived</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">{counts.signed_archived}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter(filter === 'linked_bills' ? 'all' : 'linked_bills')}
          className={`p-4 text-left transition-colors cursor-pointer ${filter === 'linked_bills' ? 'bg-[#EAF3F1]/60' : 'hover:bg-[#F7F8FA]'}`}
        >
          <p className="text-xs text-[#64748B]">Linked to Bills &amp; AP</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">{counts.linked_bills}</p>
        </button>
      </div>

      {/* Add Document Form */}
      {showAdd && (
        <form
          onSubmit={handleAddDoc}
          className="bg-white border border-[#0F5C4D]/40 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#0F172A]">Log a document or e-sign pack</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Document title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isSchool ? 'e.g. City Print Invoice #419' : 'e.g. Braids Supply Receipt'}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Category</span>
              <select
                value={category}
                onChange={(e) => {
                  const next = e.target.value;
                  setCategory(next);
                  setRecommendedTool(suggestToolForFormat(sourceFormat, next));
                }}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Format</span>
              <select
                value={sourceFormat}
                onChange={(e) => {
                  const next = e.target.value as DigitisedDocRecord['sourceFormat'];
                  setSourceFormat(next);
                  setRecommendedTool(suggestToolForFormat(next, category));
                }}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                <option value="Paper scan (OCR)">Paper scan (OCR)</option>
                <option value="E-sign form">E-sign form</option>
                <option value="PDF upload">PDF upload</option>
                <option value="Phone photo">Phone photo</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Linked supplier / person</span>
              <input
                type="text"
                value={linkedName}
                onChange={(e) => setLinkedName(e.target.value)}
                placeholder={isSchool ? 'Supplier, learner, or parent' : 'Supplier, client, or stylist'}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">WhatsApp (optional)</span>
              <input
                type="tel"
                value={linkedPhone}
                onChange={(e) => setLinkedPhone(e.target.value)}
                placeholder={profile.phonePlaceholder}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Assigned tool</span>
              <select
                value={recommendedTool}
                onChange={(e) => setRecommendedTool(e.target.value as DocTool)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                <option value="Papermerge">Papermerge (OCR archive)</option>
                <option value="DocuSeal">DocuSeal (E-sign)</option>
                <option value="BookStack">BookStack (Handbook / SOP)</option>
                <option value="Pydio Cells">Pydio Cells (Shared folders)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Vault folder</span>
              <select
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {folderOptions.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Expiry / review date (optional)</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Linked contract ref (optional)</span>
              <input
                type="text"
                value={linkedContractRef}
                onChange={(e) => setLinkedContractRef(e.target.value)}
                placeholder="e.g. CTR-101"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#F7F8FA] border border-dashed border-[#D0D5DD]">
              <div className="flex items-center gap-2 text-xs text-[#475569] min-w-0">
                <FileText className="w-4 h-4 text-[#0F5C4D] shrink-0" />
                <span className="truncate">
                  {pendingFile
                    ? `${pendingFile.fileName} (${Math.max(1, Math.round(pendingFile.fileSizeBytes / 1024))} KB)`
                    : 'Attach a PDF or image file (max 10 MB)'}
                </span>
              </div>
              <label className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                {pendingFile ? 'Replace file' : 'Upload file'}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handlePickFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <label className="space-y-1 md:col-span-3">
              <span className="text-xs text-[#475569]">Notes (optional)</span>
              <input
                type="text"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="Retention context, approving manager, or cabinet reference"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            {pendingFile && (
              <button
                type="button"
                onClick={() => saveDocRecord(true)}
                className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                Save &amp; run OCR AI
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Save to register
            </button>
          </div>
        </form>
      )}

      {/* Document register table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E7EC] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {(['all', 'to_scan', 'ocr_indexed', 'awaiting_signature', 'signed_archived'] as const).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                      filter === f
                        ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                        : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {f === 'all' ? `All (${docs.length})` : `${STATUS_LABELS[f]} (${counts[f]})`}
                  </button>
                )
              )}
            </div>
            <span className="text-[11px] text-[#64748B]">
              Metadata stays local in OmniGrow · Archive scans inside Papermerge / DocuSeal
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#F1F5F9]">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, DOC ref, person, filename, or CTR ref..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <div className="inline-flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-[#64748B]" />
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white text-[#0F172A]"
              >
                <option value="all">All folders</option>
                {folderOptions.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F1F5F9]">
            <span className="text-[11px] font-medium text-[#64748B] mr-1">Tool:</span>
            {(['all', 'Papermerge', 'DocuSeal', 'BookStack', 'Pydio Cells'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setToolFilter(t)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer transition-colors ${
                  toolFilter === t
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#475569] border-[#E4E7EC] hover:border-[#D0D5DD]'
                }`}
              >
                {t === 'all' ? 'All tools' : `${t} (${toolCounts[t]})`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-xs text-[#64748B]">
                <th className="px-5 py-2.5 font-medium">Document</th>
                <th className="px-4 py-2.5 font-medium">Tool</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium text-right">Next step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-[#64748B]">
                    No documents in this view. Scan a bill/receipt above or click <strong>Log document</strong>.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const next = NEXT_STATUS[doc.status];
                  const waLink = doc.linkedPhone
                    ? buildWhatsAppUrl(
                        doc.linkedPhone,
                        `Hello from ${settings.businessName}. Please review and sign/return: ${doc.title} (${doc.referenceCode}).`,
                        profile.phoneCountryCode
                      )
                    : null;
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => setSelectedDocId(doc.id)}
                      className="hover:bg-[#F7F8FA]/80 cursor-pointer"
                    >
                      <td className="px-5 py-3.5 min-w-[260px]">
                        <div className="flex items-start gap-3">
                          {doc.previewDataUrl && (
                            <img
                              src={doc.previewDataUrl}
                              alt={doc.fileName ?? doc.title}
                              className="w-9 h-9 object-cover rounded border border-[#E4E7EC] shrink-0 mt-0.5"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[#0F172A] text-sm">
                              <span className="font-mono-num text-xs text-[#64748B] mr-2">
                                {doc.referenceCode}
                              </span>
                              {doc.title}
                              <span className="font-mono-num text-[11px] text-[#94A3B8] ml-2">
                                v{doc.version ?? 1}
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mt-0.5">
                              <span>
                                {doc.folder || 'General Vault'} · {doc.category} · {doc.linkedName}
                              </span>
                              {doc.expiryDate && (
                                <span className="font-mono-num text-[11px] text-[#B45309]">
                                  Review {doc.expiryDate}
                                </span>
                              )}
                              {doc.linkedContractRef && (
                                <span className="font-mono-num text-[11px] text-[#0F5C4D] font-medium">
                                  {doc.linkedContractRef}
                                </span>
                              )}
                              {doc.fileName && (
                                <span className="font-mono-num text-[11px] text-[#475569] truncate max-w-[180px]" title={doc.fileName}>
                                  {doc.fileName}
                                </span>
                              )}
                              {doc.linkedBillNumber && (
                                onNavigate && payablesEnabled ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onNavigate('payables');
                                    }}
                                    className="font-mono-num text-[#0F5C4D] hover:underline font-medium cursor-pointer"
                                  >
                                    {doc.linkedBillNumber}
                                  </button>
                                ) : (
                                  <span className="font-mono-num text-[#0F5C4D] font-medium">
                                    {doc.linkedBillNumber}
                                  </span>
                                )
                              )}
                            </div>
                            {doc.extractedSummary && (
                              <p className="text-[11px] text-[#0F5C4D] mt-1 line-clamp-1">
                                AI: {doc.extractedSummary}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {doc.recommendedTool}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            doc.status === 'signed_archived'
                              ? 'text-[#0F5C4D] font-semibold'
                              : doc.status === 'awaiting_signature'
                              ? 'text-[#B45309] font-semibold'
                              : 'text-[#475569]'
                          }
                        >
                          {STATUS_LABELS[doc.status]}
                        </span>
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 text-xs text-[#475569] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1"
                              title="Send WhatsApp reminder"
                            >
                              WhatsApp
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {doc.status === 'to_scan' && (
                            <button
                              type="button"
                              onClick={() => handleSendDocToOcr(doc)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ScanLine className="w-3 h-3" />
                              Scan with OCR AI
                            </button>
                          )}
                          {next && doc.status !== 'to_scan' && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(doc)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              {next.label}
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            aria-label={`Remove ${doc.title}`}
                            className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Setup tools and add-ons, closed until asked for so capture and filing stay in front */}
      <button
        type="button"
        onClick={() => setShowAddons((v) => !v)}
        aria-expanded={showAddons}
        className="w-full text-left bg-white border border-[#E4E7EC] rounded-xl px-5 py-4 text-sm font-semibold text-[#0F172A] cursor-pointer"
      >
        {showAddons ? 'Hide add-ons and setup' : 'Show add-ons and setup'}
        <span className="block text-xs font-normal text-[#64748B]">E-signing packs, handbooks, archive structure and documentation hosting</span>
      </button>
      {showAddons && (
        <>
      {/* Papermerge 3.x Archive & Metadata Schema */}
      <PapermergePanel
        data={data}
        onNotify={onNotify}
        onScanType={handleScanType}
        onOpenBilling={onNavigate ? () => onNavigate('plans') : undefined}
      />

      {/* DocuSeal E-Sign Template Packs & Bulk CSV Dispatch */}
      <DocuSealPacksPanel
        data={data}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
        onOpenBilling={onNavigate ? () => onNavigate('plans') : undefined}
      />

      {/* BookStack Handbooks & SOP Library */}
      <BookStackPanel
        data={data}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
        onOpenBilling={onNavigate ? () => onNavigate('plans') : undefined}
      />

      {/* Connected system workflow map */}
      {onNavigate && workflowLinks.length > 0 && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              How your {isSchool ? 'school' : 'salon'} modules connect
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              One shared record flow from public website launch through intake, billing, supplier expenses, and archived proof.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {workflowLinks.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="text-left p-3.5 border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] text-[#64748B]">{item.step}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#0F5C4D] transition-colors" />
                </div>
                <p className="text-sm font-semibold text-[#0F172A] mt-1">{item.title}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{item.detail}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Curated tool selection */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Which open-source tools to actually deploy (out of the 10)
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Start with these 3 — they cover invoice/paper OCR, e-signing, and SOPs with zero overlap.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CORE_TOOLS.map((tool) => (
            <div key={tool.name} className="border border-[#E4E7EC] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">{tool.name}</h3>
                {tool.name === 'Papermerge' ? (
                  <ScanLine className="w-4 h-4 text-[#0F5C4D]" />
                ) : (
                  <FileSignature className="w-4 h-4 text-[#0F5C4D]" />
                )}
              </div>
              <p className="text-xs font-medium text-[#0F5C4D]">{tool.role}</p>
              <p className="text-xs text-[#475569] leading-relaxed">{tool.bestFor}</p>
              <p className="text-xs text-[#64748B] pt-2 border-t border-[#F1F5F9]">
                <strong className="text-[#0F172A]">For you:</strong>{' '}
                {isSchool ? tool.schoolUse : tool.salonUse}
              </p>
            </div>
          ))}
        </div>

        <div className="border-t border-[#E4E7EC] pt-4 space-y-2">
          <p className="text-xs font-semibold text-[#0F172A]">What to skip for now (avoid overlap)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#475569]">
            {SKIP_OVERLAPS.map((item) => (
              <p key={item.name}>
                <strong className="text-[#0F172A]">{item.name}:</strong> {item.reason}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Paid upsell play */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-2">
        <h3 className="text-sm font-semibold text-[#0F172A]">
          Turn digitisation into a paid once-off setup pack
        </h3>
        <p className="text-xs text-[#475569] leading-relaxed max-w-3xl">
          Charge a once-off onboarding fee to scan and index supplier invoices, receipts, and paper records into{' '}
          <strong>Papermerge</strong>, convert top paper consent/waiver PDFs into{' '}
          <strong>DocuSeal</strong> WhatsApp links, and publish their handbook in{' '}
          <strong>BookStack</strong>. Keep sensitive scans access-controlled and follow{' '}
          <strong>{profile.privacyLaw}</strong>.
        </p>
      </div>

        </>
      )}

      {/* Document Detail Slide-Over Drawer */}
      {selectedDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setSelectedDocId(null)}
        >
          <div
            className="w-full max-w-lg bg-white h-full overflow-y-auto border-l border-[#E4E7EC] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <p className="text-[11px] font-mono-num text-[#64748B]">
                  {selectedDoc.referenceCode} · v{selectedDoc.version ?? 1} · {STATUS_LABELS[selectedDoc.status]}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A] truncate">
                  {selectedDoc.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer shrink-0"
                aria-label="Close document drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs flex-1">
              {selectedDoc.previewDataUrl && (
                <img
                  src={selectedDoc.previewDataUrl}
                  alt={selectedDoc.fileName ?? selectedDoc.title}
                  className="w-full max-h-64 object-contain bg-[#F7F8FA] rounded-xl border border-[#E4E7EC]"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[#64748B]">Folder</span>
                  <select
                    value={selectedDoc.folder || 'General Vault'}
                    onChange={(e) => handleUpdateDocMeta(selectedDoc.id, { folder: e.target.value })}
                    className="w-full h-9 px-2.5 border border-[#E4E7EC] rounded-lg bg-white text-[#0F172A]"
                  >
                    {folderOptions.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#64748B]">Expiry / review date</span>
                  <input
                    type="date"
                    value={selectedDoc.expiryDate ?? ''}
                    onChange={(e) =>
                      handleUpdateDocMeta(selectedDoc.id, { expiryDate: e.target.value || undefined })
                    }
                    className="w-full h-9 px-2.5 border border-[#E4E7EC] rounded-lg font-mono-num text-[#0F172A]"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="text-[#64748B]">Linked contract reference</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={selectedDoc.linkedContractRef ?? ''}
                      onChange={(e) =>
                        handleUpdateDocMeta(selectedDoc.id, {
                          linkedContractRef: e.target.value || undefined,
                        })
                      }
                      placeholder="e.g. CTR-101"
                      className="flex-1 h-9 px-2.5 border border-[#E4E7EC] rounded-lg font-mono-num text-[#0F172A]"
                    />
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(null);
                          onNavigate('contracts');
                        }}
                        className="px-3 h-9 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg cursor-pointer shrink-0"
                      >
                        Open contracts
                      </button>
                    )}
                  </div>
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="text-[#64748B]">Notes &amp; retention</span>
                  <textarea
                    rows={3}
                    value={selectedDoc.notes ?? ''}
                    onChange={(e) => handleUpdateDocMeta(selectedDoc.id, { notes: e.target.value })}
                    placeholder={selectedDoc.retentionNote}
                    className="w-full p-2.5 border border-[#E4E7EC] rounded-lg text-[#0F172A]"
                  />
                </label>
              </div>

              {selectedDoc.extractedSummary && (
                <div className="p-3.5 rounded-xl bg-[#EAF3F1]/60 border border-[#C6DDD7] space-y-1">
                  <p className="text-[11px] font-semibold text-[#0F5C4D] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3" />
                    OCR AI extracted summary
                  </p>
                  <p className="text-xs text-[#0F172A] leading-relaxed">
                    {selectedDoc.extractedSummary}
                  </p>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-1.5 text-[11px] text-[#475569]">
                <p><strong>Linked to:</strong> {selectedDoc.linkedName}</p>
                {selectedDoc.linkedBillNumber && (
                  <p>
                    <strong>Linked bill:</strong>{' '}
                    <span className="font-mono-num text-[#0F5C4D] font-semibold">{selectedDoc.linkedBillNumber}</span>
                    {onNavigate && payablesEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(null);
                          onNavigate('payables');
                        }}
                        className="ml-2 text-[#0F5C4D] underline cursor-pointer"
                      >
                        Open Bills &amp; AP
                      </button>
                    )}
                  </p>
                )}
                <p><strong>Format &amp; tool:</strong> {selectedDoc.sourceFormat} · {selectedDoc.recommendedTool}</p>
                <p><strong>Created:</strong> <span className="font-mono-num">{selectedDoc.createdAt}</span>{selectedDoc.updatedAt ? ` · Updated ${selectedDoc.updatedAt}` : ''}</p>
                <p><strong>Retention rule:</strong> {selectedDoc.retentionNote}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E7EC]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSendDocToOcr(selectedDoc)}
                    className="px-3 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    {selectedDoc.status === 'to_scan' ? 'Scan with OCR AI' : 'Re-scan with OCR AI'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBumpVersion(selectedDoc)}
                    className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                  >
                    Bump version (v{(selectedDoc.version ?? 1) + 1})
                  </button>
                  {NEXT_STATUS[selectedDoc.status] && selectedDoc.status !== 'to_scan' && (
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(selectedDoc)}
                      className="px-3 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      {NEXT_STATUS[selectedDoc.status]?.label}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleDelete(selectedDoc.id);
                    setSelectedDocId(null);
                  }}
                  className="text-xs text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
