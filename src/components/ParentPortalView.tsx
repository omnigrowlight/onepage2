import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Globe,
  Home,
  KeyRound,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Printer,
  Receipt,
  Save,
  ShieldCheck,
  ShoppingBag,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import { createDefaultContracts } from '../data/contractsConfig';
import { createDefaultDocs, todayIso, uid } from '../store/storage';
import type {
  ContractRecord,
  DigitisedDocRecord,
  Learner,
  OmniGrowData,
} from '../types/omnigrow';
import { matchContractsForRecord } from '../utils/contractLinks';
import {
  buildPortalLoginUrl,
  buildPortalWelcomeMailtoUrl,
  buildPortalWelcomeWhatsAppUrl,
  generatePortalAccessCode,
} from '../utils/portalAccess';
import { ContractSignDrawer } from './ContractSignDrawer';

interface ParentPortalViewProps {
  data: OmniGrowData;
  selectedLearner: Learner | undefined;
  onSelectLearnerId: (learnerId: string) => void;
  initialContractId?: string | null;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onExit: () => void;
}

type ParentSection =
  | 'overview'
  | 'attendance'
  | 'fees'
  | 'docs'
  | 'contracts'
  | 'messages'
  | 'profile';

interface PrintableInvoiceReceipt {
  title: string;
  reference: string;
  date: string;
  lines: { label: string; value: string }[];
  total: string;
  balanceLabel: string;
}

const PARENT_DOC_CATEGORIES = [
  'ID / Birth Cert',
  'Report Card',
  'Medical / Allergy Note',
  'Proof of Payment',
  'Consent Form',
  'Other',
];

export const ParentPortalView: React.FC<ParentPortalViewProps> = ({
  data,
  selectedLearner,
  onSelectLearnerId,
  initialContractId,
  onUpdateData,
  onNotify,
  onExit,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const [section, setSection] = useState<ParentSection>(
    initialContractId ? 'contracts' : 'overview'
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [signingContractId, setSigningContractId] = useState<string | null>(
    initialContractId ?? null
  );
  const [receiptModal, setReceiptModal] = useState<PrintableInvoiceReceipt | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const primaryGuardian = useMemo(() => {
    if (!selectedLearner) return undefined;
    const gId = selectedLearner.payerGuardianId || selectedLearner.guardianIds[0];
    return gId ? data.guardians.find((g) => g.id === gId) : undefined;
  }, [selectedLearner, data.guardians]);

  const ensureGuardianAccessCode = () => {
    if (!primaryGuardian) return;
    if (primaryGuardian.portalAccessCode) return;
    const code = generatePortalAccessCode();
    onUpdateData((prev) => ({
      ...prev,
      guardians: prev.guardians.map((g) =>
        g.id === primaryGuardian.id
          ? {
              ...g,
              portalAccessCode: code,
              portalInviteSentAt: new Date().toISOString(),
              portalInviteChannel: g.email ? 'email' : 'whatsapp',
            }
          : g
      ),
    }));
  };

  const handleOpenLoginModal = () => {
    ensureGuardianAccessCode();
    setShowLoginModal(true);
  };

  const handleRegenerateCode = () => {
    if (!primaryGuardian) return;
    const code = generatePortalAccessCode();
    onUpdateData((prev) => ({
      ...prev,
      guardians: prev.guardians.map((g) =>
        g.id === primaryGuardian.id
          ? { ...g, portalAccessCode: code, portalInviteSentAt: new Date().toISOString() }
          : g
      ),
    }));
    onNotify('Generated a new 6-digit portal access code.');
  };

  // Payment proof form
  const [proofRef, setProofRef] = useState('');
  const [proofNote, setProofNote] = useState('');

  // Document upload form
  const [docCategory, setDocCategory] = useState(PARENT_DOC_CATEGORIES[0]);
  const [docLabel, setDocLabel] = useState('');

  // Messages form
  const [msgTopic, setMsgTopic] = useState('Absence explanation');
  const [msgBody, setMsgBody] = useState('');
  const [msgSent, setMsgSent] = useState(false);

  // Profile editor state
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  useEffect(() => {
    if (selectedLearner) {
      setPayerName(selectedLearner.payerName ?? '');
      setPayerPhone(selectedLearner.payerPhone ?? '');
      setPayerEmail(selectedLearner.email ?? '');
      setAddress(selectedLearner.address ?? '');
      setEmergencyContact(selectedLearner.emergencyContact ?? '');
    }
  }, [selectedLearner]);

  const docs = useMemo(
    () => data.docs ?? createDefaultDocs(settings.sector, settings.country),
    [data.docs, settings.sector, settings.country]
  );

  const contracts = useMemo(
    () =>
      data.contracts ??
      createDefaultContracts(settings.sector, settings.country, settings.businessName),
    [data.contracts, settings.sector, settings.country, settings.businessName]
  );

  const learnerEnrolment = useMemo(
    () =>
      selectedLearner
        ? data.enrolments.find((e) => e.learnerId === selectedLearner.id)
        : undefined,
    [selectedLearner, data.enrolments]
  );

  const learnerInvoices = useMemo(
    () =>
      selectedLearner
        ? data.invoices.filter((inv) => inv.learnerId === selectedLearner.id)
        : [],
    [selectedLearner, data.invoices]
  );

  const totalBilled = learnerInvoices.reduce((s, i) => s + i.amountDue, 0);
  const totalPaid = learnerInvoices.reduce(
    (s, i) => s + i.payments.reduce((ps, p) => ps + p.amount, 0),
    0
  );
  const totalCredits = learnerInvoices.reduce(
    (s, i) => s + (i.creditNotes ?? []).reduce((cs, c) => cs + c.amount, 0),
    0
  );
  const totalBalance = Math.max(0, totalBilled - totalPaid - totalCredits);

  const learnerAttendance = useMemo(() => {
    if (!selectedLearner || !data.attendanceRecords) return [];
    return [...data.attendanceRecords]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((s) => {
        const entry = s.entries.find((e) => e.learnerId === selectedLearner.id);
        return entry ? { date: s.date, gradeLabel: s.gradeLabel, ...entry } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [selectedLearner, data.attendanceRecords]);

  const attPresent = learnerAttendance.filter((a) => a.status === 'present').length;
  const attAbsent = learnerAttendance.filter((a) => a.status === 'absent').length;
  const attLate = learnerAttendance.filter((a) => a.status === 'late').length;
  const attExcused = learnerAttendance.filter((a) => a.status === 'excused').length;
  const attRate =
    learnerAttendance.length > 0
      ? Math.round(((attPresent + attLate) / learnerAttendance.length) * 100)
      : null;

  const learnerDocs = useMemo(() => {
    if (!selectedLearner) return [];
    const lName = selectedLearner.fullName.toLowerCase();
    const pName = (selectedLearner.payerName ?? '').toLowerCase();
    return docs.filter(
      (d) =>
        d.linkedName.toLowerCase().includes(lName) ||
        (pName && d.linkedName.toLowerCase().includes(pName))
    );
  }, [selectedLearner, docs]);

  const learnerContracts = useMemo(() => {
    if (!selectedLearner) return [];
    const matched = matchContractsForRecord(
      contracts,
      selectedLearner.fullName,
      selectedLearner.payerName,
      selectedLearner.payerPhone
    );
    if (initialContractId && !matched.some((c) => c.id === initialContractId)) {
      const target = contracts.find((c) => c.id === initialContractId);
      if (target) return [target, ...matched];
    }
    return matched;
  }, [contracts, selectedLearner, initialContractId]);

  const awaitingContractsCount = learnerContracts.filter(
    (c) => c.status === 'awaiting_signature'
  ).length;

  const familyTasks = useMemo(() => {
    if (!selectedLearner) return [];
    const lName = selectedLearner.fullName.toLowerCase();
    return (data.tasks ?? []).filter((t) => t.text.toLowerCase().includes(lName));
  }, [selectedLearner, data.tasks]);

  const paymentProofTasks = familyTasks.filter((t) =>
    t.text.toLowerCase().startsWith('payment proof from')
  );
  const messageTasks = familyTasks.filter(
    (t) => !t.text.toLowerCase().startsWith('payment proof from')
  );

  const signingContract: ContractRecord | null = useMemo(
    () =>
      signingContractId ? contracts.find((c) => c.id === signingContractId) ?? null : null,
    [contracts, signingContractId]
  );

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello ${settings.businessName}, I am messaging regarding ${selectedLearner?.fullName ?? 'my child'}.`,
    profile.phoneCountryCode
  );

  const handleCopyText = (val: string, label: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const handleQuickConsentSign = () => {
    if (!selectedLearner) return;
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      learners: prev.learners.map((l) =>
        l.id === selectedLearner.id
          ? { ...l, consentCaptured: true, consentTimestamp: nowIso }
          : l
      ),
    }));
    onNotify(`${profile.privacyLaw} consent signed for ${selectedLearner.fullName}.`);
  };

  const handleCompleteSignature = (
    contract: ContractRecord,
    payload: { signerName: string; signatureDataUrl: string; fileName: string }
  ) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => {
      const currentContracts =
        prev.contracts ??
        createDefaultContracts(
          prev.settings.sector,
          prev.settings.country,
          prev.settings.businessName
        );
      return {
        ...prev,
        contracts: currentContracts.map((c) =>
          c.id !== contract.id
            ? c
            : {
                ...c,
                status: 'active' as const,
                signedAt: todayIso(0),
                signedByName: payload.signerName,
                signedFileName: payload.fileName,
                signedFileMime: payload.fileName.endsWith('.png')
                  ? 'image/png'
                  : 'image/svg+xml',
                signedFileDataUrl: payload.signatureDataUrl,
                updatedAt: nowIso,
                auditTrail: [
                  {
                    id: uid('aud'),
                    timestamp: nowIso,
                    actor: payload.signerName,
                    action: 'E-signed via Parent Portal',
                    note: `${payload.fileName} (${profile.privacyLaw} consent confirmed)`,
                  },
                  ...c.auditTrail,
                ],
              }
        ),
        learners: selectedLearner
          ? prev.learners.map((l) =>
              l.id === selectedLearner.id
                ? { ...l, consentCaptured: true, consentTimestamp: nowIso }
                : l
            )
          : prev.learners,
      };
    });
    setSigningContractId(null);
    onNotify(`Agreement signed by ${payload.signerName}. Copy saved to Contracts.`);
  };

  const handleSubmitPaymentProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLearner || !proofRef.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('tsk'),
          text: `Payment proof from ${selectedLearner.payerName || 'Parent'} (${selectedLearner.fullName}): Ref ${proofRef.trim()}${
            proofNote.trim() ? ` (${proofNote.trim()})` : ''
          }`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    setProofRef('');
    setProofNote('');
    onNotify('Payment reference submitted to the bursar.');
  };

  const handleUploadDoc = (file: File | undefined) => {
    if (!file || !selectedLearner) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('File exceeds the 10 MB upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const canPreview = file.type.startsWith('image/') && dataUrl.length <= 280_000;
      onUpdateData((prev) => {
        const existingDocs =
          prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
        const newDoc: DigitisedDocRecord = {
          id: uid('doc'),
          referenceCode: `DOC-${100 + existingDocs.length + 1}`,
          title: `${docLabel.trim() || docCategory} — ${selectedLearner.fullName}`,
          category: docCategory,
          linkedName: selectedLearner.fullName,
          linkedPhone: selectedLearner.payerPhone,
          sourceFormat: file.type.startsWith('image/') ? 'Phone photo' : 'PDF upload',
          recommendedTool: 'Papermerge',
          status: 'to_scan',
          retentionNote: `Uploaded via Parent Portal (${profile.privacyLaw}).`,
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          previewDataUrl: canPreview ? dataUrl : undefined,
          createdAt: todayIso(0),
        };
        return { ...prev, docs: [newDoc, ...existingDocs] };
      });
      setDocLabel('');
      onNotify(`Uploaded "${file.name}" for ${selectedLearner.fullName}.`);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLearner || !msgBody.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('tsk'),
          text: `${msgTopic} (${selectedLearner.fullName}): ${msgBody.trim()}`,
          done: false,
        },
        ...(prev.tasks ?? []),
      ],
    }));
    setMsgBody('');
    setMsgSent(true);
    onNotify(`Message sent to ${settings.businessName}.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLearner) return;
    onUpdateData((prev) => ({
      ...prev,
      learners: prev.learners.map((l) =>
        l.id !== selectedLearner.id
          ? l
          : {
              ...l,
              payerName: payerName.trim() || l.payerName,
              payerPhone: payerPhone.trim() || l.payerPhone,
              email: payerEmail.trim() || undefined,
              address: address.trim() || undefined,
              emergencyContact: emergencyContact.trim() || undefined,
            }
      ),
    }));
    onNotify('Family contact details updated.');
  };

  const navItems: {
    id: ParentSection;
    label: string;
    icon: React.ElementType;
    count?: number;
    highlight?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: Home },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: CalendarCheck,
      count: learnerAttendance.length || undefined,
    },
    {
      id: 'fees',
      label: 'Fees & receipts',
      icon: Receipt,
      count: learnerInvoices.length || undefined,
    },
    {
      id: 'docs',
      label: 'Reports & docs',
      icon: FileText,
      count: learnerDocs.length || undefined,
    },
    {
      id: 'contracts',
      label: 'Contracts & consent',
      icon: FileSignature,
      count: awaitingContractsCount || learnerContracts.length || undefined,
      highlight: awaitingContractsCount > 0,
    },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      count: messageTasks.length || undefined,
    },
    { id: 'profile', label: 'Family profile', icon: User },
  ];

  const activeNavLabel = navItems.find((n) => n.id === section)?.label ?? 'Overview';

  const navigateTo = (next: ParentSection) => {
    setSection(next);
    setMsgSent(false);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E4E7EC]">
      <div className="h-16 px-5 border-b border-[#E4E7EC] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="font-display text-base font-semibold text-[#0F172A] truncate">
            {settings.businessName}
          </p>
          <p className="text-[11px] text-[#64748B]">Parent &amp; guardian portal</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Learner switcher */}
      {data.learners.length > 0 && (
        <div className="px-4 py-3.5 border-b border-[#E4E7EC] space-y-1.5">
          <label className="block text-[11px] font-medium text-[#64748B]">
            Viewing learner
          </label>
          <select
            value={selectedLearner?.id ?? ''}
            onChange={(e) => onSelectLearnerId(e.target.value)}
            className="w-full px-2.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer focus:outline-none focus:border-[#0F5C4D]"
          >
            {data.learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.fullName}
              </option>
            ))}
          </select>
          {learnerEnrolment && (
            <p className="text-[11px] text-[#64748B]">
              {learnerEnrolment.gradeLabel} · {settings.currentTerm}
            </p>
          )}
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#475569] hover:bg-[#F7F8FA] hover:text-[#0F172A]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono-num text-[11px] ${
                    item.highlight
                      ? 'text-[#B45309] font-semibold'
                      : active
                      ? 'text-[#0F5C4D]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E4E7EC] space-y-1 shrink-0">
        <div className="px-2 pb-1.5 mb-1 border-b border-[#E4E7EC]/70 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
          <a
            href={`#/members/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <Users className="w-3 h-3" />
            Directory
          </a>
          <a
            href={`#/checkout/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <ShoppingBag className="w-3 h-3" />
            Checkout
          </a>
          <a
            href={`#/site/${encodeURIComponent(settings.slug)}`}
            className="inline-flex items-center gap-1 hover:text-[#0F5C4D]"
          >
            <Globe className="w-3 h-3" />
            Website
          </a>
        </div>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#F7F8FA] hover:text-[#0F172A] flex items-center justify-between gap-2"
        >
          <span>WhatsApp school</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
        </a>
        <button
          type="button"
          onClick={onExit}
          className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:bg-[#F7F8FA] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to workspace
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#0F172A]">
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {renderSidebar()}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E4E7EC] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0 truncate">
              <span className="hidden sm:inline truncate">{settings.businessName}</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="text-[#0F172A] font-semibold truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedLearner && primaryGuardian && (
              <button
                type="button"
                onClick={handleOpenLoginModal}
                className="px-3 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] border border-[#0F5C4D]/20 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Portal login
              </button>
            )}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Contact school
              <ExternalLink className="w-3 h-3 text-[#64748B]" />
            </a>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
          {!selectedLearner ? (
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-10 text-center text-sm text-[#475569]">
              No learners added yet. Enrol a learner or upload a class roster CSV to activate the Parent Portal.
            </div>
          ) : (
            <>
              {/* 1. OVERVIEW */}
              {section === 'overview' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
                      {selectedLearner.fullName}
                    </h1>
                    <p className="text-sm text-[#475569] mt-0.5">
                      {learnerEnrolment?.gradeLabel ?? 'Pending class assignment'} ·{' '}
                      {settings.currentTerm} {settings.currentYear} · Stage:{' '}
                      <span className="capitalize">{selectedLearner.stage}</span>
                    </p>
                  </div>

                  {/* 4-column tabular KPI strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
                    <button
                      type="button"
                      onClick={() => navigateTo('attendance')}
                      className="p-5 text-left hover:bg-[#F7F8FA]/70 cursor-pointer"
                    >
                      <p className="text-xs text-[#64748B]">Attendance rate</p>
                      <p
                        className={`font-mono-num text-2xl font-semibold mt-1 ${
                          attRate === null
                            ? 'text-[#64748B]'
                            : attRate < 80
                            ? 'text-[#B91C1B]'
                            : 'text-[#0F5C4D]'
                        }`}
                      >
                        {attRate === null ? '—' : `${attRate}%`}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
                        {learnerAttendance.length} days recorded
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('fees')}
                      className="p-5 text-left hover:bg-[#F7F8FA]/70 cursor-pointer"
                    >
                      <p className="text-xs text-[#64748B]">Fee balance due</p>
                      <p
                        className={`font-mono-num text-2xl font-semibold mt-1 ${
                          totalBalance > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                        }`}
                      >
                        {formatMoney(totalBalance, settings.country)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
                        Paid {formatMoney(totalPaid, settings.country)}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('contracts')}
                      className="p-5 text-left hover:bg-[#F7F8FA]/70 cursor-pointer"
                    >
                      <p className="text-xs text-[#64748B]">Agreements to sign</p>
                      <p
                        className={`font-mono-num text-2xl font-semibold mt-1 ${
                          awaitingContractsCount > 0 ? 'text-[#B45309]' : 'text-[#0F5C4D]'
                        }`}
                      >
                        {awaitingContractsCount}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {selectedLearner.consentCaptured
                          ? `${profile.privacyLaw} signed`
                          : 'Consent needed'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('docs')}
                      className="p-5 text-left hover:bg-[#F7F8FA]/70 cursor-pointer"
                    >
                      <p className="text-xs text-[#64748B]">Reports &amp; docs</p>
                      <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-1">
                        {learnerDocs.length}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Report cards &amp; uploads
                      </p>
                    </button>
                  </div>

                  {((data.membershipTiers ?? []).some((t) => t.active) ||
                    (data.reservationEngine?.packages ?? []).some((p) => p.active)) && (
                    <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F172A] inline-flex items-center gap-2">
                          <Award className="w-4 h-4 text-[#0F5C4D]" />
                          Membership plans, events &amp; packages
                        </p>
                        <a
                          href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                          className="text-xs font-semibold text-[#0F5C4D] hover:underline"
                        >
                          Express checkout →
                        </a>
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(data.membershipTiers ?? [])
                          .filter((t) => t.active)
                          .slice(0, 3)
                          .map((tier) => {
                            const amt =
                              tier.billingInterval === 'annual' && tier.annualFee > 0
                                ? tier.annualFee
                                : tier.monthlyFee || tier.annualFee;
                            return (
                              <a
                                key={tier.id}
                                href={
                                  tier.checkoutUrl ||
                                  `#/checkout/${encodeURIComponent(settings.slug)}${
                                    tier.promoCode ? `?promo=${encodeURIComponent(tier.promoCode)}` : ''
                                  }`
                                }
                                target={tier.checkoutUrl ? '_blank' : undefined}
                                rel={tier.checkoutUrl ? 'noopener noreferrer' : undefined}
                                className="border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-xl p-3.5 flex flex-col justify-between gap-1.5 transition-colors"
                              >
                                <div>
                                  <p className="text-xs font-semibold text-[#0F172A]">{tier.name}</p>
                                  <p className="text-[11px] text-[#64748B] capitalize">
                                    {tier.billingInterval} · {formatMoney(amt, settings.country)}
                                  </p>
                                </div>
                                <span className="text-[11px] font-semibold text-[#0F5C4D]">
                                  {tier.promoCode ? `Join (${tier.promoCode}) →` : 'Join / renew →'}
                                </span>
                              </a>
                            );
                          })}
                        {(data.reservationEngine?.packages ?? [])
                          .filter((p) => p.active)
                          .slice(0, 3)
                          .map((pkg) => (
                            <a
                              key={pkg.id}
                              href={`#/package/${encodeURIComponent(pkg.slug)}`}
                              className="border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-xl p-3.5 flex flex-col justify-between gap-1.5 transition-colors"
                            >
                              <div>
                                <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                                  <Package className="w-3.5 h-3.5 text-[#0F5C4D]" />
                                  {pkg.title}
                                </p>
                                {(pkg.dateLabel || pkg.location) && (
                                  <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                                    {[pkg.dateLabel, pkg.location].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold text-[#0F5C4D]">View event / package →</span>
                            </a>
                          ))}
                      </div>
                    </div>
                  )}

                  {!selectedLearner.consentCaptured && (
                    <div className="bg-white border border-[#FDE68A] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {profile.privacyLaw} parent consent pending
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Confirm consent so {settings.businessName} can store learner records and share updates safely.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleQuickConsentSign}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        Confirm &amp; sign consent
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-[#0F172A]">
                          Recent class attendance
                        </h2>
                        <button
                          type="button"
                          onClick={() => navigateTo('attendance')}
                          className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                        >
                          Full log
                        </button>
                      </div>
                      {learnerAttendance.length === 0 ? (
                        <p className="p-5 text-xs text-[#64748B]">
                          No daily registers recorded for {selectedLearner.fullName} yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E4E7EC]">
                          {learnerAttendance.slice(0, 5).map((a) => (
                            <div
                              key={`${a.date}-${a.gradeLabel}`}
                              className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="font-mono-num text-[#0F172A]">
                                {a.date} ·{' '}
                                <span className="font-sans text-[#64748B]">{a.gradeLabel}</span>
                              </span>
                              <span
                                className={`font-semibold capitalize ${
                                  a.status === 'present'
                                    ? 'text-[#15803D]'
                                    : a.status === 'absent'
                                    ? 'text-[#B91C1B]'
                                    : 'text-[#B45309]'
                                }`}
                              >
                                {a.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
                      <h2 className="text-sm font-semibold text-[#0F172A]">Quick actions</h2>
                      <div className="divide-y divide-[#E4E7EC] text-xs">
                        {[
                          {
                            label: 'Submit fee payment reference',
                            desc: 'Send EFT or Mobile Money proof to bursar',
                            go: () => navigateTo('fees'),
                          },
                          {
                            label: 'Explain an absence',
                            desc: 'Send a note to the class teacher',
                            go: () => navigateTo('messages'),
                          },
                          {
                            label: 'Upload birth cert or medical note',
                            desc: 'Keep school records up to date',
                            go: () => navigateTo('docs'),
                          },
                        ].map((qa) => (
                          <button
                            key={qa.label}
                            type="button"
                            onClick={qa.go}
                            className="w-full py-3 flex items-center justify-between gap-3 text-left hover:text-[#0F5C4D] cursor-pointer"
                          >
                            <div>
                              <p className="font-semibold text-[#0F172A]">{qa.label}</p>
                              <p className="text-[#64748B] mt-0.5">{qa.desc}</p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. ATTENDANCE */}
              {section === 'attendance' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                      Class attendance log
                    </h1>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Daily roll-call records synced directly from {settings.businessName}&apos;s class registers.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
                    <div className="p-4">
                      <p className="text-xs text-[#64748B]">Present</p>
                      <p className="font-mono-num text-xl font-semibold text-[#15803D] mt-0.5">
                        {attPresent}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B]">Absent</p>
                      <p className="font-mono-num text-xl font-semibold text-[#B91C1B] mt-0.5">
                        {attAbsent}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B]">Late / Excused</p>
                      <p className="font-mono-num text-xl font-semibold text-[#B45309] mt-0.5">
                        {attLate} / {attExcused}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B]">Rate</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-0.5">
                        {attRate === null ? '—' : `${attRate}%`}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    {learnerAttendance.length === 0 ? (
                      <p className="p-6 text-xs text-[#64748B]">
                        No attendance entries recorded for {selectedLearner.fullName} yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {learnerAttendance.map((a) => (
                          <div
                            key={`${a.date}-${a.gradeLabel}`}
                            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <p className="font-mono-num font-semibold text-[#0F172A] text-sm">
                                {a.date}
                              </p>
                              <p className="text-[#64748B]">
                                {a.gradeLabel}
                                {a.note ? ` · ${a.note}` : ''}
                              </p>
                            </div>
                            <span
                              className={`font-semibold capitalize ${
                                a.status === 'present'
                                  ? 'text-[#15803D]'
                                  : a.status === 'absent'
                                  ? 'text-[#B91C1B]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. FEES & RECEIPTS */}
              {section === 'fees' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                      Fee invoices &amp; receipts
                    </h1>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Track termly tuition, print statements, and notify the bursar when you pay.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    {learnerInvoices.length === 0 ? (
                      <p className="p-6 text-xs text-[#64748B]">
                        No invoices issued for {selectedLearner.fullName} yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {learnerInvoices.map((inv) => {
                          const paid = inv.payments.reduce((s, p) => s + p.amount, 0);
                          const credits = (inv.creditNotes ?? []).reduce(
                            (s, c) => s + c.amount,
                            0
                          );
                          const bal = Math.max(0, inv.amountDue - paid - credits);
                          return (
                            <div
                              key={inv.id}
                              className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                            >
                              <div>
                                <p className="font-semibold text-[#0F172A]">
                                  <span className="font-mono-num text-xs text-[#64748B] mr-2">
                                    {inv.invoiceNumber}
                                  </span>
                                  {inv.description}
                                </p>
                                <p className="text-xs text-[#64748B] font-mono-num mt-0.5">
                                  {inv.term} {inv.year} · Due {inv.dueDate}
                                </p>
                              </div>
                              <div className="flex items-center gap-4">
                                <div className="text-right font-mono-num text-xs">
                                  <p
                                    className={
                                      bal > 0
                                        ? 'font-semibold text-[#B45309]'
                                        : 'font-semibold text-[#15803D]'
                                    }
                                  >
                                    {bal > 0
                                      ? `Due ${formatMoney(bal, settings.country)}`
                                      : 'Paid in full'}
                                  </p>
                                  <p className="text-[#64748B]">
                                    Paid {formatMoney(paid, settings.country)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReceiptModal({
                                      title: 'School Fee Statement',
                                      reference: inv.invoiceNumber,
                                      date: inv.dueDate,
                                      lines: [
                                        { label: 'Learner', value: selectedLearner.fullName },
                                        { label: 'Description', value: inv.description },
                                        {
                                          label: 'Term / Year',
                                          value: `${inv.term} ${inv.year}`,
                                        },
                                        {
                                          label: 'Amount paid',
                                          value: formatMoney(paid, settings.country),
                                        },
                                        ...(credits > 0
                                          ? [
                                              {
                                                label: 'Credits applied',
                                                value: formatMoney(credits, settings.country),
                                              },
                                            ]
                                          : []),
                                      ],
                                      total: formatMoney(inv.amountDue, settings.country),
                                      balanceLabel:
                                        bal > 0
                                          ? `Balance due: ${formatMoney(bal, settings.country)}`
                                          : 'Paid in full',
                                    })
                                  }
                                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  Print
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3 text-xs">
                      <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-[#0F5C4D]" />
                        Direct school payment details
                      </p>
                      <div className="divide-y divide-[#E4E7EC] text-[#475569]">
                        <div className="py-2.5 flex justify-between">
                          <span>Bank</span>
                          <strong className="text-[#0F172A]">
                            {settings.payments.bankName || 'Set in School setup'}
                          </strong>
                        </div>
                        {settings.payments.accountNumber && (
                          <div className="py-2.5 flex justify-between items-center">
                            <span>Account</span>
                            <span className="inline-flex items-center gap-2 font-mono-num">
                              <strong className="text-[#0F172A]">
                                {settings.payments.accountNumber}
                              </strong>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    settings.payments.accountNumber,
                                    'account number'
                                  )
                                }
                                className="text-[#0F5C4D] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          </div>
                        )}
                        {settings.payments.mobileMoneyNumber && (
                          <div className="py-2.5 flex justify-between items-center">
                            <span>{settings.payments.mobileMoneyProvider || 'Mobile Money'}</span>
                            <span className="inline-flex items-center gap-2 font-mono-num">
                              <strong className="text-[#0F172A]">
                                {settings.payments.mobileMoneyNumber}
                              </strong>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    settings.payments.mobileMoneyNumber,
                                    'mobile money number'
                                  )
                                }
                                className="text-[#0F5C4D] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          </div>
                        )}
                        <div className="py-2.5 flex justify-between items-center">
                          <span>Reference</span>
                          <strong className="text-[#0F172A]">
                            {selectedLearner.fullName}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <form
                      onSubmit={handleSubmitPaymentProof}
                      className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3 text-xs"
                    >
                      <p className="text-sm font-semibold text-[#0F172A]">
                        Submit payment reference
                      </p>
                      <input
                        type="text"
                        required
                        value={proofRef}
                        onChange={(e) => setProofRef(e.target.value)}
                        placeholder="EFT / Mobile Money reference *"
                        className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg"
                      />
                      <input
                        type="text"
                        value={proofNote}
                        onChange={(e) => setProofNote(e.target.value)}
                        placeholder="Amount paid & date (optional)"
                        className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        Notify bursar
                      </button>
                    </form>
                  </div>

                  {paymentProofTasks.length > 0 && (
                    <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC]">
                      {paymentProofTasks.map((t) => (
                        <div
                          key={t.id}
                          className="px-6 py-3 flex items-center justify-between gap-4 text-xs"
                        >
                          <span className="text-[#0F172A]">{t.text}</span>
                          <span
                            className={`shrink-0 font-medium ${
                              t.done ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {t.done ? 'Reconciled' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. REPORTS & DOCS */}
              {section === 'docs' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                      Report cards &amp; documents
                    </h1>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Access school documents or upload birth certificates, medical notes, and payment slips.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3 text-xs">
                    <div className="grid sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block font-medium text-[#475569] mb-1">Category</label>
                        <select
                          value={docCategory}
                          onChange={(e) => setDocCategory(e.target.value)}
                          className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg bg-white"
                        >
                          {PARENT_DOC_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-[#475569] mb-1">
                          Label (optional)
                        </label>
                        <input
                          type="text"
                          value={docLabel}
                          onChange={(e) => setDocLabel(e.target.value)}
                          placeholder="e.g. Term 1 Report"
                          className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg"
                        />
                      </div>
                      <label className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Upload file
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            handleUploadDoc(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    {learnerDocs.length === 0 ? (
                      <p className="p-6 text-xs text-[#64748B]">
                        No documents on file for {selectedLearner.fullName} yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {learnerDocs.map((d) => (
                          <div
                            key={d.id}
                            className="px-6 py-4 flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {d.previewDataUrl ? (
                                <img
                                  src={d.previewDataUrl}
                                  alt={d.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E4E7EC]"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-[#F2F4F7] text-[#64748B] flex items-center justify-center">
                                  <FileText className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-[#0F172A] truncate">
                                  <span className="font-mono-num text-[#64748B] mr-2">
                                    {d.referenceCode}
                                  </span>
                                  {d.title}
                                </p>
                                <p className="text-[#64748B]">
                                  {d.category} · {d.createdAt}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="capitalize text-[#0F5C4D] font-medium">
                                {d.status.replace('_', ' ')}
                              </span>
                              {d.previewDataUrl && (
                                <a
                                  href={d.previewDataUrl}
                                  download={d.fileName || d.referenceCode}
                                  className="text-[#475569] hover:text-[#0F5C4D]"
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. CONTRACTS & CONSENT */}
              {section === 'contracts' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                      Contracts &amp; {profile.privacyLaw} consent
                    </h1>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Review enrolment agreements and complete electronic signing.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck
                        className={`w-5 h-5 ${
                          selectedLearner.consentCaptured
                            ? 'text-[#0F5C4D]'
                            : 'text-[#B45309]'
                        }`}
                      />
                      <div>
                        <p className="font-semibold text-[#0F172A]">
                          {profile.privacyLaw} Data Processing Consent
                        </p>
                        <p className="text-[#64748B]">
                          {selectedLearner.consentCaptured
                            ? `Signed and verified on file.`
                            : 'Signature required for school records.'}
                        </p>
                      </div>
                    </div>
                    {!selectedLearner.consentCaptured && (
                      <button
                        type="button"
                        onClick={handleQuickConsentSign}
                        className="px-4 py-2 font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                      >
                        Confirm consent
                      </button>
                    )}
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    {learnerContracts.length === 0 ? (
                      <p className="p-6 text-xs text-[#64748B]">
                        No agreements assigned to {selectedLearner.fullName} right now.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {learnerContracts.map((c) => {
                          const isSigned = Boolean(c.signedAt) || c.status === 'active';
                          return (
                            <div
                              key={c.id}
                              className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                            >
                              <div>
                                <p className="font-semibold text-[#0F172A]">
                                  <span className="font-mono-num text-xs text-[#64748B] mr-2">
                                    {c.referenceCode}
                                  </span>
                                  {c.title}
                                </p>
                                <p className="text-xs text-[#64748B] font-mono-num mt-0.5">
                                  {c.startDate} to {c.endDate} ·{' '}
                                  {formatMoney(c.value, settings.country)}
                                </p>
                                {isSigned && c.signedByName && (
                                  <p className="text-xs text-[#0F5C4D] inline-flex items-center gap-1 pt-0.5">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Signed by {c.signedByName} on {c.signedAt}
                                  </p>
                                )}
                              </div>
                              {isSigned ? (
                                <span className="text-xs font-semibold text-[#0F5C4D]">
                                  Signed
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSigningContractId(c.id)}
                                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                                >
                                  Review &amp; sign
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. MESSAGES */}
              {section === 'messages' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleSendMessage}
                    className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs"
                  >
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      Message {settings.businessName}
                    </h2>
                    {msgSent && (
                      <div className="p-3 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] font-medium flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Sent to the school office.
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-[#475569] mb-1">Topic</label>
                      <select
                        value={msgTopic}
                        onChange={(e) => setMsgTopic(e.target.value)}
                        className="w-full px-3 py-2.5 border border-[#E4E7EC] rounded-lg bg-white"
                      >
                        <option value="Absence explanation">Absence explanation</option>
                        <option value="Fee plan query">Fee / payment query</option>
                        <option value="Pickup / transport update">Pickup / transport update</option>
                        <option value="Teacher meeting request">Teacher meeting request</option>
                      </select>
                    </div>
                    <textarea
                      required
                      rows={4}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder={`Write your note regarding ${selectedLearner.fullName}…`}
                      className="w-full p-3 border border-[#E4E7EC] rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                    >
                      Send note
                    </button>
                  </form>

                  <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#E4E7EC]">
                      <h2 className="text-sm font-semibold text-[#0F172A]">Sent notes</h2>
                    </div>
                    {messageTasks.length === 0 ? (
                      <p className="p-6 text-xs text-[#64748B]">No messages sent yet.</p>
                    ) : (
                      <div className="divide-y divide-[#E4E7EC]">
                        {messageTasks.map((t) => (
                          <div
                            key={t.id}
                            className="px-6 py-3.5 flex items-start justify-between gap-4 text-xs"
                          >
                            <p className="text-[#0F172A]">{t.text}</p>
                            <span
                              className={`shrink-0 font-medium ${
                                t.done ? 'text-[#15803D]' : 'text-[#B45309]'
                              }`}
                            >
                              {t.done ? 'Resolved' : 'Pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 7. FAMILY PROFILE */}
              {section === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="max-w-2xl bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs"
                >
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Parent &amp; guardian contact details
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-medium text-[#334155] mb-1">
                        Guardian name
                      </label>
                      <input
                        type="text"
                        value={payerName}
                        onChange={(e) => setPayerName(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#334155] mb-1">
                        Mobile / WhatsApp
                      </label>
                      <input
                        type="tel"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-medium text-[#334155] mb-1">Email</label>
                      <input
                        type="email"
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#334155] mb-1">
                        Emergency contact
                      </label>
                      <input
                        type="text"
                        value={emergencyContact}
                        onChange={(e) => setEmergencyContact(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">Address</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2.5 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save changes
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#0F5C4D]">{settings.businessName}</p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  {receiptModal.title}
                </h2>
                <p className="text-xs font-mono-num text-[#64748B]">
                  {receiptModal.reference} · {receiptModal.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer no-print"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC] text-xs">
              {receiptModal.lines.map((line) => (
                <div key={line.label} className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#64748B]">{line.label}</dt>
                  <dd className="text-[#0F172A] font-medium text-right font-mono-num">
                    {line.value}
                  </dd>
                </div>
              ))}
              <div className="py-3 flex justify-between text-sm font-semibold text-[#0F172A]">
                <dt>Total</dt>
                <dd className="font-mono-num">{receiptModal.total}</dd>
              </div>
            </dl>
            <p className="text-xs font-medium text-[#475569]">{receiptModal.balanceLabel}</p>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="px-3.5 py-2 text-xs font-medium border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showLoginModal && selectedLearner && primaryGuardian && (() => {
        const accessCode = primaryGuardian.portalAccessCode ?? '';
        const loginId = primaryGuardian.email || primaryGuardian.phone;
        const portalUrl = buildPortalLoginUrl('parent', settings.slug, {
          learnerId: selectedLearner.id,
          accessCode,
        });
        const payload = {
          businessName: settings.businessName,
          portalName: 'Parent & guardian portal',
          recipientName: primaryGuardian.fullName,
          loginId,
          accessCode,
          portalUrl,
          summaryLine: `Access ${selectedLearner.fullName}'s attendance, fees, invoices, and documents anytime.`,
        };
        return (
          <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4 no-print">
            <div className="bg-white border border-[#E4E7EC] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A] inline-flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#0F5C4D]" />
                    Parent portal login details
                  </h2>
                  <p className="text-[#64748B] mt-0.5">
                    Share this link and access code with {primaryGuardian.fullName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3 py-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block">Login ID</span>
                  <span className="font-mono-num font-medium text-[#0F172A] break-all">{loginId}</span>
                </div>
                <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[#64748B] block">6-digit access code</span>
                    <span className="font-mono-num font-bold text-base text-[#0F5C4D] tracking-widest">
                      {accessCode || 'Generating…'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(accessCode).catch(() => {});
                        onNotify('Copied access code.');
                      }}
                      className="px-2.5 py-1.5 font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      className="px-2 py-1.5 font-medium text-[#475569] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-md cursor-pointer"
                    >
                      New code
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={buildPortalWelcomeWhatsAppUrl(
                    primaryGuardian.phone,
                    profile.phoneCountryCode,
                    payload
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5"
                >
                  Send on WhatsApp
                  <ExternalLink className="w-3 h-3" />
                </a>
                {primaryGuardian.email && (
                  <a
                    href={buildPortalWelcomeMailtoUrl(primaryGuardian.email, payload)}
                    className="px-3.5 py-2 font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3 h-3 text-[#64748B]" />
                    Email details
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(portalUrl).catch(() => {});
                    onNotify('Copied portal login link.');
                  }}
                  className="px-3.5 py-2 font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3 h-3 text-[#64748B]" />
                  Copy link
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {signingContract && (
        <ContractSignDrawer
          contract={signingContract}
          defaultSignerName={selectedLearner?.payerName || signingContract.counterpartyName}
          privacyLaw={profile.privacyLaw}
          businessName={settings.businessName}
          onClose={() => setSigningContractId(null)}
          onSubmitSignature={(payload) => handleCompleteSignature(signingContract, payload)}
        />
      )}
    </div>
  );
};
