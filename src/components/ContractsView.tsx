import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl, formatMoney } from '../data/countryConfig';
import {
  CONTRACT_CATEGORY_LABELS,
  CONTRACT_CYCLE_LABELS,
  CONTRACT_STATUS_LABELS,
  addMonthsIso,
  createDefaultContracts,
  getDaysUntil,
  getTemplatesForSector,
  renderContractTemplate,
  type ContractTemplateDef,
} from '../data/contractsConfig';
import { buildDocumentPreviewSections, isAssetAllowedForTenant } from '../data/educationTemplates';
import { createDefaultDocs, downloadTextFile, todayIso, uid } from '../store/storage';
import type {
  ContractBillingCycle,
  ContractCategory,
  ContractRecord,
  ContractStatus,
  DigitisedDocRecord,
  OmniGrowData,
  PortalKind,
  WorkspaceTab,
} from '../types/omnigrow';
import { buildContractSigningUrl } from '../utils/contractLinks';

interface ContractsViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onOpenContractPortal?: (portal: PortalKind, contractId: string) => void;
}

const STATUS_FILTER_ORDER: ('all' | ContractStatus)[] = [
  'all',
  'active',
  'awaiting_signature',
  'under_review',
  'draft',
  'expired',
  'terminated',
];

export const ContractsView: React.FC<ContractsViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  onNavigate,
  onOpenContractPortal,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const templates = useMemo(() => getTemplatesForSector(settings.sector), [settings.sector]);

  const contracts = useMemo(
    () => data.contracts ?? createDefaultContracts(settings.sector, settings.country, settings.businessName),
    [data.contracts, settings.sector, settings.country, settings.businessName]
  );

  const [statusFilter, setStatusFilter] = useState<'all' | ContractStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ContractCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'details' | 'preview' | 'audit'>('preview');

  // Create form state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id ?? 'custom');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ContractCategory>(templates[0]?.category ?? 'custom');
  const [formCounterparty, setFormCounterparty] = useState('');
  const [formCounterpartyRole, setFormCounterpartyRole] = useState(
    templates[0]?.counterpartyRoleLabel ?? 'Counterparty'
  );
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formValue, setFormValue] = useState('0');
  const [formCycle, setFormCycle] = useState<ContractBillingCycle>(
    templates[0]?.defaultBillingCycle ?? 'monthly'
  );
  const [formDeposit, setFormDeposit] = useState('0');
  const [formStart, setFormStart] = useState(todayIso(0));
  const [formEnd, setFormEnd] = useState(addMonthsIso(todayIso(0), 12));
  const [formAutoRenew, setFormAutoRenew] = useState(true);
  const [formNoticeDays, setFormNoticeDays] = useState('30');
  const [formBody, setFormBody] = useState('');
  const [formError, setFormError] = useState('');

  // Inline signer name when marking signed
  const [signerInput, setSignerInput] = useState('');
  const [amendmentNote, setAmendmentNote] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedContract = useMemo(
    () => contracts.find((c) => c.id === selectedContractId) ?? null,
    [contracts, selectedContractId]
  );

  // Dismiss drawers on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCreateDrawer) setShowCreateDrawer(false);
        else if (selectedContractId) setSelectedContractId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateDrawer, selectedContractId]);

  const applyTemplate = (tpl: ContractTemplateDef) => {
    const start = formStart || todayIso(0);
    const end = addMonthsIso(start, tpl.defaultDurationMonths);
    setSelectedTemplateId(tpl.id);
    setFormTitle(tpl.title);
    setFormCategory(tpl.category);
    setFormCounterpartyRole(tpl.counterpartyRoleLabel);
    setFormCycle(tpl.defaultBillingCycle);
    setFormEnd(end);
    setFormNoticeDays(String(tpl.defaultNoticeDays));
    setFormBody(
      renderContractTemplate(tpl.bodyTemplate, {
        businessName: settings.businessName,
        counterpartyName: formCounterparty.trim(),
        value: formatMoney(Number(formValue) || 0, settings.country),
        billingCycle: CONTRACT_CYCLE_LABELS[tpl.defaultBillingCycle],
        startDate: start,
        endDate: end,
        noticePeriodDays: tpl.defaultNoticeDays,
        privacyLaw: profile.privacyLaw,
      })
    );
  };

  const openCreateWithTemplate = (tpl?: ContractTemplateDef) => {
    setFormError('');
    setFormCounterparty('');
    setFormPhone('');
    setFormEmail('');
    setFormValue(isSchool ? (settings.country === 'UG' ? '650000' : '2800') : settings.country === 'UG' ? '450000' : '3500');
    setFormDeposit('0');
    setFormStart(todayIso(0));
    setFormAutoRenew(true);
    const chosen = tpl ?? templates[0];
    if (chosen) {
      applyTemplate(chosen);
    } else {
      setSelectedTemplateId('custom');
      setFormTitle('');
      setFormCategory('custom');
      setFormCounterpartyRole('Counterparty');
      setFormCycle('monthly');
      setFormEnd(addMonthsIso(todayIso(0), 12));
      setFormNoticeDays('30');
      setFormBody('');
    }
    setShowCreateDrawer(true);
  };

  const updateContracts = (fn: (prev: ContractRecord[]) => ContractRecord[]) => {
    onUpdateData((prev) => ({
      ...prev,
      contracts: fn(
        prev.contracts ??
          createDefaultContracts(prev.settings.sector, prev.settings.country, prev.settings.businessName)
      ),
    }));
  };

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Enter a contract title.');
      return;
    }
    if (!formCounterparty.trim()) {
      setFormError('Enter the counterparty name.');
      return;
    }
    const now = new Date().toISOString();
    const today = todayIso(0);
    const refNum = (isSchool ? 100 : 200) + contracts.length + 1;
    const numericValue = Math.max(0, Number(formValue) || 0);
    const numericDeposit = Math.max(0, Number(formDeposit) || 0);
    const noticeDays = Math.max(0, Number(formNoticeDays) || 30);

    const tpl = templates.find((t) => t.id === selectedTemplateId);
    const mergedBody =
      formBody.trim() ||
      (tpl
        ? renderContractTemplate(tpl.bodyTemplate, {
            businessName: settings.businessName,
            counterpartyName: formCounterparty.trim(),
            value: formatMoney(numericValue, settings.country),
            billingCycle: CONTRACT_CYCLE_LABELS[formCycle],
            startDate: formStart,
            endDate: formEnd,
            noticePeriodDays: noticeDays,
            privacyLaw: profile.privacyLaw,
          })
        : `AGREEMENT\nBetween ${settings.businessName} and ${formCounterparty.trim()}\nTerm: ${formStart} to ${formEnd}\nValue: ${formatMoney(numericValue, settings.country)} (${CONTRACT_CYCLE_LABELS[formCycle]})`);

    const finalBody = mergedBody
      .replace(/\[Counterparty Name\]/g, formCounterparty.trim())
      .replace(/\{\{counterpartyName\}\}/g, formCounterparty.trim());

    const record: ContractRecord = {
      id: uid('ctr'),
      referenceCode: `CTR-${refNum}`,
      title: formTitle.trim(),
      category: formCategory,
      status: 'draft',
      counterpartyName: formCounterparty.trim(),
      counterpartyRole: formCounterpartyRole.trim() || 'Counterparty',
      counterpartyPhone: formPhone.trim() || undefined,
      counterpartyEmail: formEmail.trim() || undefined,
      value: numericValue,
      billingCycle: formCycle,
      depositAmount: numericDeposit > 0 ? numericDeposit : undefined,
      startDate: formStart,
      endDate: formEnd,
      autoRenew: formAutoRenew,
      noticePeriodDays: noticeDays,
      ownerName: isSchool ? 'Principal' : 'Salon Owner',
      bodyText: finalBody,
      tags: [formCategory.replace(/_/g, '-')],
      auditTrail: [
        {
          id: uid('aud'),
          timestamp: now,
          actor: isSchool ? 'Principal' : 'Salon Owner',
          action: tpl ? `Created from "${tpl.title}" template` : 'Created custom contract',
        },
      ],
      createdAt: today,
      updatedAt: today,
    };

    updateContracts((prev) => [record, ...prev]);
    setShowCreateDrawer(false);
    setSelectedContractId(record.id);
    setDrawerTab('preview');
    onNotify(`Created ${record.referenceCode}: ${record.title}.`);
  };

  const transitionStatus = (
    contract: ContractRecord,
    nextStatus: ContractStatus,
    actionLabel: string,
    extra?: Partial<ContractRecord>
  ) => {
    const now = new Date().toISOString();
    const today = todayIso(0);
    updateContracts((prev) =>
      prev.map((c) =>
        c.id === contract.id
          ? {
              ...c,
              ...extra,
              status: nextStatus,
              updatedAt: today,
              auditTrail: [
                {
                  id: uid('aud'),
                  timestamp: now,
                  actor: c.ownerName || 'Owner',
                  action: actionLabel,
                },
                ...c.auditTrail,
              ],
            }
          : c
      )
    );
    onNotify(`${contract.referenceCode} moved to ${CONTRACT_STATUS_LABELS[nextStatus]}.`);
  };

  const handleRenewContract = (contract: ContractRecord) => {
    const nextEnd = addMonthsIso(contract.endDate || todayIso(0), 12);
    transitionStatus(
      contract,
      'active',
      `Renewed for 12 months (new end date ${nextEnd})`,
      { endDate: nextEnd }
    );
  };

  const handleUploadSignedCopy = (contract: ContractRecord, file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('File exceeds the 10 MB upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const today = todayIso(0);
      const now = new Date().toISOString();
      const existingDocs = data.docs ?? createDefaultDocs(settings.sector, settings.country);
      const docRef = `DOC-${100 + existingDocs.length + 1}`;
      const newDoc: DigitisedDocRecord = {
        id: uid('doc'),
        referenceCode: docRef,
        title: `Signed: ${contract.title}`,
        category: contract.category === 'chair_lease' || contract.category === 'stylist_commission' || contract.category === 'staff_employment'
          ? 'Staff Contract'
          : 'Policy / Handbook',
        linkedName: contract.counterpartyName,
        linkedPhone: contract.counterpartyPhone,
        linkedContractRef: contract.referenceCode,
        sourceFormat: 'PDF upload',
        recommendedTool: 'DocuSeal',
        status: 'signed_archived',
        version: 1,
        folder: 'Signed Contracts',
        expiryDate: contract.endDate,
        retentionNote: `Retain for contract duration + 3 years (${profile.privacyLaw}).`,
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        previewDataUrl: file.type.startsWith('image/') ? dataUrl : undefined,
        createdAt: today,
        updatedAt: today,
      };

      onUpdateData((prev) => ({
        ...prev,
        docs: [
          newDoc,
          ...(prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country)),
        ],
        contracts: (
          prev.contracts ??
          createDefaultContracts(prev.settings.sector, prev.settings.country, prev.settings.businessName)
        ).map((c) =>
          c.id === contract.id
            ? {
                ...c,
                status: 'active',
                signedAt: c.signedAt ?? today,
                signedByName: c.signedByName || c.counterpartyName,
                signedFileName: file.name,
                signedFileMime: file.type,
                signedFileDataUrl: dataUrl,
                linkedDocRef: docRef,
                updatedAt: today,
                auditTrail: [
                  {
                    id: uid('aud'),
                    timestamp: now,
                    actor: c.ownerName || 'Owner',
                    action: `Uploaded signed copy (${file.name}) and archived as ${docRef}`,
                  },
                  ...c.auditTrail,
                ],
              }
            : c
        ),
      }));
      onNotify(`Signed copy saved on ${contract.referenceCode} and filed in Docs & signing (${docRef}).`);
    };
    reader.readAsDataURL(file);
  };

  const handleAddAmendmentNote = (contract: ContractRecord) => {
    if (!amendmentNote.trim()) return;
    const now = new Date().toISOString();
    updateContracts((prev) =>
      prev.map((c) =>
        c.id === contract.id
          ? {
              ...c,
              updatedAt: todayIso(0),
              auditTrail: [
                {
                  id: uid('aud'),
                  timestamp: now,
                  actor: c.ownerName || 'Owner',
                  action: 'Amendment note recorded',
                  note: amendmentNote.trim(),
                },
                ...c.auditTrail,
              ],
            }
          : c
      )
    );
    setAmendmentNote('');
    onNotify('Added amendment note to audit trail.');
  };

  const handleDownloadContract = (contract: ContractRecord) => {
    const text = [
      `${contract.referenceCode} — ${contract.title}`,
      `Status: ${CONTRACT_STATUS_LABELS[contract.status]}`,
      `Category: ${CONTRACT_CATEGORY_LABELS[contract.category]}`,
      `Business: ${settings.businessName}`,
      `Counterparty: ${contract.counterpartyName} (${contract.counterpartyRole})`,
      `Value: ${formatMoney(contract.value, settings.country)} (${CONTRACT_CYCLE_LABELS[contract.billingCycle]})`,
      `Term: ${contract.startDate} to ${contract.endDate} | Notice: ${contract.noticePeriodDays} days`,
      '',
      '------------------------------------------------------------',
      '',
      contract.bodyText,
      '',
      '------------------------------------------------------------',
      `Signed by: ${contract.signedByName || '_______________________'}   Date: ${contract.signedAt || '______________'}`,
    ].join('\n');
    downloadTextFile(`${contract.referenceCode.toLowerCase()}-${settings.slug}.txt`, text, 'text/plain;charset=utf-8;');
    onNotify(`Downloaded ${contract.referenceCode}.`);
  };

  const handleExportCsv = () => {
    const header = [
      'Reference',
      'Title',
      'Category',
      'Counterparty',
      'Role',
      'Value',
      'Cycle',
      'Start Date',
      'End Date',
      'Auto Renew',
      'Status',
      'Linked Doc',
    ];
    const rows = contracts.map((c) =>
      [
        c.referenceCode,
        c.title,
        CONTRACT_CATEGORY_LABELS[c.category],
        c.counterpartyName,
        c.counterpartyRole,
        c.value,
        CONTRACT_CYCLE_LABELS[c.billingCycle],
        c.startDate,
        c.endDate,
        c.autoRenew ? 'Yes' : 'No',
        CONTRACT_STATUS_LABELS[c.status],
        c.linkedDocRef ?? '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const filename = `omnigrow-contracts-${settings.slug}-${todayIso(0)}.csv`;
    downloadTextFile(filename, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filename}`);
  };

  const handleDeleteContract = (id: string) => {
    updateContracts((prev) => prev.filter((c) => c.id !== id));
    if (selectedContractId === id) setSelectedContractId(null);
    setConfirmDeleteId(null);
    onNotify('Contract removed.');
  };

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      const matchStatus = statusFilter === 'all' || c.status === statusFilter;
      const matchCat = categoryFilter === 'all' || c.category === categoryFilter;
      const matchQuery =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.referenceCode.toLowerCase().includes(q) ||
        c.counterpartyName.toLowerCase().includes(q) ||
        CONTRACT_CATEGORY_LABELS[c.category].toLowerCase().includes(q);
      return matchStatus && matchCat && matchQuery;
    });
  }, [contracts, statusFilter, categoryFilter, search]);

  const metrics = useMemo(() => {
    const active = contracts.filter((c) => c.status === 'active');
    const awaiting = contracts.filter((c) => c.status === 'awaiting_signature');
    const expiringSoon = active.filter((c) => {
      const days = getDaysUntil(c.endDate);
      return days >= 0 && days <= 30;
    });
    const totalActiveValue = active.reduce((sum, c) => sum + c.value, 0);
    return {
      activeCount: active.length,
      awaitingCount: awaiting.length,
      expiringSoonCount: expiringSoon.length,
      expiringList: expiringSoon,
      totalActiveValue,
    };
  }, [contracts]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#64748B]">
            Agreements, renewals &amp; e-sign register · {profile.privacyLaw} aligned
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Contract management
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Draft {isSchool ? 'enrolment, staff, and supplier' : 'chair lease, stylist, bridal, and supplier'} contracts from templates, track renewals, and archive signed copies straight into Docs &amp; signing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Docs &amp; signing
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
            onClick={() => openCreateWithTemplate()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New contract
          </button>
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Active contracts</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">
            {metrics.activeCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Awaiting signature</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#B45309]">
            {metrics.awaitingCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Renewing within 30 days</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {metrics.expiringSoonCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Active contract value</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {formatMoney(metrics.totalActiveValue, settings.country)}
          </p>
        </div>
      </div>

      {/* Renewal alert banner */}
      {metrics.expiringList.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#92400E]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {metrics.expiringList.length} contract{metrics.expiringList.length > 1 ? 's' : ''} expiring within 30 days
              </p>
              <p className="mt-0.5">
                {metrics.expiringList
                  .map((c) => `${c.referenceCode} (${c.counterpartyName} · ${getDaysUntil(c.endDate)}d left)`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedContractId(metrics.expiringList[0].id);
              setDrawerTab('details');
            }}
            className="px-3 py-1.5 text-xs font-semibold text-[#92400E] bg-white border border-[#F59E0B]/50 hover:bg-[#FEF3C7] rounded-lg cursor-pointer shrink-0"
          >
            Review renewal
          </button>
        </div>
      )}

      {/* Quick Template Strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Starter templates for {isSchool ? 'schools' : 'salons'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Pick a template to pre-fill clauses with {settings.businessName} and {profile.privacyLaw} terms.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => openCreateWithTemplate(tpl)}
              className="text-left p-4 rounded-xl border border-[#E4E7EC] hover:border-[#0F5C4D]/60 hover:bg-[#EAF3F1]/20 transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F172A]">{tpl.title}</p>
                <FileSignature className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">{tpl.shortDesc}</p>
              <p className="text-[11px] text-[#64748B] font-mono-num">
                {CONTRACT_CYCLE_LABELS[tpl.defaultBillingCycle]} · {tpl.defaultNoticeDays}d notice
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Contracts Register Table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E7EC] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {STATUS_FILTER_ORDER.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                  }`}
                >
                  {st === 'all'
                    ? `All (${contracts.length})`
                    : CONTRACT_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#F1F5F9]">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contract title, reference, or counterparty..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ContractCategory)}
              className="h-9 px-3 text-xs border border-[#E4E7EC] rounded-lg bg-white text-[#0F172A]"
            >
              <option value="all">All categories</option>
              {(Object.keys(CONTRACT_CATEGORY_LABELS) as ContractCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CONTRACT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-xs text-[#64748B]">
                <th className="px-5 py-2.5 font-medium">Contract</th>
                <th className="px-4 py-2.5 font-medium">Counterparty</th>
                <th className="px-4 py-2.5 font-medium">Value</th>
                <th className="px-4 py-2.5 font-medium">Term &amp; renewal</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filteredContracts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#64748B]">
                    No contracts match this view. Click <strong>New contract</strong> or pick a starter template above.
                  </td>
                </tr>
              ) : (
                filteredContracts.map((c) => {
                  const daysLeft = getDaysUntil(c.endDate);
                  const isSoon = c.status === 'active' && daysLeft >= 0 && daysLeft <= 30;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => {
                        setSelectedContractId(c.id);
                        setDrawerTab('preview');
                      }}
                      className="hover:bg-[#F7F8FA]/80 cursor-pointer"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#0F172A] text-sm">
                          <span className="font-mono-num text-xs text-[#64748B] mr-2">
                            {c.referenceCode}
                          </span>
                          {c.title}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {CONTRACT_CATEGORY_LABELS[c.category]}
                          {c.linkedDocRef ? ` · Linked ${c.linkedDocRef}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-[#0F172A]">{c.counterpartyName}</p>
                        <p className="text-[#64748B]">{c.counterpartyRole}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-xs text-[#0F172A] whitespace-nowrap">
                        <p className="font-semibold">{formatMoney(c.value, settings.country)}</p>
                        <p className="text-[#64748B] font-sans">
                          {CONTRACT_CYCLE_LABELS[c.billingCycle]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-xs whitespace-nowrap">
                        <p className="text-[#0F172A]">
                          {c.startDate} → {c.endDate}
                        </p>
                        <p className={isSoon ? 'text-[#B45309] font-semibold font-sans' : 'text-[#64748B] font-sans'}>
                          {isSoon
                            ? `Renewing in ${daysLeft}d`
                            : c.autoRenew
                            ? `Auto-renew · ${c.noticePeriodDays}d notice`
                            : `${c.noticePeriodDays}d notice`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            c.status === 'active'
                              ? 'text-[#0F5C4D] font-semibold'
                              : c.status === 'awaiting_signature'
                              ? 'text-[#B45309] font-semibold'
                              : c.status === 'terminated' || c.status === 'expired'
                              ? 'text-[#B91C1C] font-medium'
                              : 'text-[#475569] font-medium'
                          }
                        >
                          {CONTRACT_STATUS_LABELS[c.status]}
                        </span>
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedContractId(c.id);
                            setDrawerTab('preview');
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Contract Slide-Over Drawer */}
      {showCreateDrawer && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setShowCreateDrawer(false)}
        >
          <div
            className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-[#E4E7EC] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <p className="text-[11px] text-[#64748B]">Contract builder</p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Create new contract
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateDrawer(false)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContract} className="p-6 space-y-5 flex-1">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#0F172A]">Start from template</label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => {
                    const tpl = templates.find((t) => t.id === e.target.value);
                    if (tpl) applyTemplate(tpl);
                    else setSelectedTemplateId('custom');
                  }}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({CONTRACT_CATEGORY_LABELS[t.category]})
                    </option>
                  ))}
                  <option value="custom">Blank custom contract</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-medium text-[#0F172A]">Contract title</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Chair 2 Independent Stylist Lease"
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as ContractCategory)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                  >
                    {(Object.keys(CONTRACT_CATEGORY_LABELS) as ContractCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CONTRACT_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Counterparty role</label>
                  <input
                    type="text"
                    value={formCounterpartyRole}
                    onChange={(e) => setFormCounterpartyRole(e.target.value)}
                    placeholder="e.g. Independent Stylist, Supplier"
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Counterparty name</label>
                  <input
                    type="text"
                    required
                    value={formCounterparty}
                    onChange={(e) => setFormCounterparty(e.target.value)}
                    placeholder="Person or company name"
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">WhatsApp / phone</label>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder={profile.phonePlaceholder}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-medium text-[#0F172A]">Email (optional)</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="counterparty@example.com"
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">
                    Value ({profile.currencyCode})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Billing cycle</label>
                  <select
                    value={formCycle}
                    onChange={(e) => setFormCycle(e.target.value as ContractBillingCycle)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                  >
                    {(Object.keys(CONTRACT_CYCLE_LABELS) as ContractBillingCycle[]).map((cy) => (
                      <option key={cy} value={cy}>
                        {CONTRACT_CYCLE_LABELS[cy]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Start date</label>
                  <input
                    type="date"
                    value={formStart}
                    onChange={(e) => setFormStart(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">End / renewal date</label>
                  <input
                    type="date"
                    value={formEnd}
                    onChange={(e) => setFormEnd(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">Notice period (days)</label>
                  <input
                    type="number"
                    min="0"
                    value={formNoticeDays}
                    onChange={(e) => setFormNoticeDays(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">
                    Deposit ({profile.currencyCode}, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formDeposit}
                    onChange={(e) => setFormDeposit(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAutoRenew}
                    onChange={(e) => setFormAutoRenew(e.target.checked)}
                    className="accent-[#0F5C4D]"
                  />
                  Enable auto-renewal reminder before expiry
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#0F172A]">
                    Contract clauses &amp; terms
                  </label>
                  {(data.damAssets ?? []).some((a) =>
                    isAssetAllowedForTenant(a, settings.sector, settings.country)
                  ) && (
                    <select
                      aria-label="Load clauses from DAM document"
                      defaultValue=""
                      onChange={(e) => {
                        const asset = (data.damAssets ?? []).find((a) => a.id === e.target.value);
                        if (!asset) return;
                        const sections = buildDocumentPreviewSections(asset, {
                          sector: settings.sector,
                          country: settings.country,
                          businessName: settings.businessName,
                        });
                        const text =
                          sections.length > 0
                            ? sections
                                .map(
                                  (sec) =>
                                    `${sec.heading}\n${sec.lines.map((line) => `- ${line}`).join('\n')}`
                                )
                                .join('\n\n')
                            : `Drafted from DAM document ${asset.code} — ${asset.title}.`;
                        setFormTitle((curr) => curr || asset.title);
                        setFormBody(text);
                        onNotify(`Loaded clauses from DAM asset ${asset.code}.`);
                        e.target.value = '';
                      }}
                      className="h-8 px-2.5 text-xs text-[#0F5C4D] bg-[#EAF3F1] border border-[#0F5C4D]/25 rounded-md cursor-pointer"
                    >
                      <option value="">Import from DAM vault...</option>
                      {(data.damAssets ?? [])
                        .filter((a) => isAssetAllowedForTenant(a, settings.sector, settings.country))
                        .sort((a, b) => Number(Boolean(b.useAsContractTemplate)) - Number(Boolean(a.useAsContractTemplate)))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.useAsContractTemplate ? '★ ' : ''}
                            {a.code} — {a.title}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
                <textarea
                  rows={10}
                  value={formBody}
                  onChange={(e) => setFormBody(e.target.value)}
                  className="w-full p-3.5 text-xs font-mono leading-relaxed border border-[#D0D5DD] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  placeholder="Enter contract clauses..."
                />
              </div>

              {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setShowCreateDrawer(false)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Create draft contract
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contract Detail Slide-Over Drawer */}
      {selectedContract && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setSelectedContractId(null)}
        >
          <div
            className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-[#E4E7EC] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <p className="text-[11px] text-[#64748B] font-mono-num">
                  {selectedContract.referenceCode} · {CONTRACT_STATUS_LABELS[selectedContract.status]}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A] truncate">
                  {selectedContract.title}
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  {selectedContract.counterpartyName} ({selectedContract.counterpartyRole}) ·{' '}
                  {formatMoney(selectedContract.value, settings.country)} {CONTRACT_CYCLE_LABELS[selectedContract.billingCycle]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContractId(null)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer shrink-0"
                aria-label="Close contract drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub-tabs */}
            <div className="px-6 pt-3 border-b border-[#E4E7EC] flex items-center gap-4 text-xs font-medium">
              {(
                [
                  { id: 'preview', label: 'Agreement & signing' },
                  { id: 'details', label: 'Terms & files' },
                  { id: 'audit', label: `Audit trail (${selectedContract.auditTrail.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDrawerTab(tab.id)}
                  className={`pb-3 border-b-2 transition-colors cursor-pointer ${
                    drawerTab === tab.id
                      ? 'border-[#0F5C4D] text-[#0F5C4D]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-6 space-y-5 flex-1">
              {/* Lifecycle action bar */}
              <div className="flex flex-wrap items-center gap-2">
                {selectedContract.status === 'draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        transitionStatus(selectedContract, 'under_review', 'Submitted for internal review')
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg cursor-pointer"
                    >
                      Submit for review
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        transitionStatus(selectedContract, 'awaiting_signature', 'Sent to counterparty for signature')
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send for signature
                    </button>
                  </>
                )}
                {selectedContract.status === 'under_review' && (
                  <button
                    type="button"
                    onClick={() =>
                      transitionStatus(selectedContract, 'awaiting_signature', 'Approved review and sent for signature')
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Approve &amp; send to sign
                  </button>
                )}
                {selectedContract.status === 'active' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRenewContract(selectedContract)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Renew +12 mo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        transitionStatus(selectedContract, 'terminated', 'Contract terminated')
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] bg-white border border-[#FCA5A5] rounded-lg cursor-pointer"
                    >
                      Terminate
                    </button>
                  </>
                )}
                {selectedContract.counterpartyPhone && (
                  <a
                    href={buildWhatsAppUrl(
                      selectedContract.counterpartyPhone,
                      `Hello ${selectedContract.counterpartyName}, please review ${selectedContract.title} (${selectedContract.referenceCode}) from ${settings.businessName}.`,
                      profile.phoneCountryCode
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5"
                  >
                    WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadContract(selectedContract)}
                  className="px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>

              {drawerTab === 'preview' && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
                    <pre className="whitespace-pre-wrap font-sans text-xs text-[#0F172A] leading-relaxed">
                      {selectedContract.bodyText}
                    </pre>
                  </div>

                  {/* In-app sign-off or upload signed PDF */}
                  <div className="border border-[#E4E7EC] rounded-xl p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-[#0F172A]">Signature &amp; signed copy</h3>
                    {selectedContract.signedAt ? (
                      <div className="space-y-2.5">
                        <div className="text-xs text-[#0F5C4D] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Signed by <strong>{selectedContract.signedByName}</strong> on{' '}
                            <span className="font-mono-num">{selectedContract.signedAt}</span>
                            {selectedContract.signedFileName ? ` · ${selectedContract.signedFileName}` : ''}
                          </span>
                        </div>
                        {selectedContract.signedFileDataUrl?.startsWith('data:image/') && (
                          <div className="p-3 bg-white border border-[#E4E7EC] rounded-lg max-w-sm">
                            <img
                              src={selectedContract.signedFileDataUrl}
                              alt={`Signature by ${selectedContract.signedByName ?? selectedContract.counterpartyName}`}
                              className="max-h-24 w-auto object-contain"
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Self-service parent / client signing link actions */}
                        <div className="p-3 bg-[#F7F8FA] rounded-lg space-y-2">
                          <p className="text-xs font-medium text-[#0F172A]">
                            Send for {isSchool ? 'parent / guardian' : 'client'} electronic signature
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {onOpenContractPortal && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (selectedContract.status === 'draft' || selectedContract.status === 'under_review') {
                                    transitionStatus(
                                      selectedContract,
                                      'awaiting_signature',
                                      `Opened ${isSchool ? 'Parent' : 'Client'} Portal for signature`
                                    );
                                  }
                                  onOpenContractPortal(
                                    isSchool ? 'parent' : 'client',
                                    selectedContract.id
                                  );
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <FileSignature className="w-3.5 h-3.5" />
                                Open {isSchool ? 'parent' : 'client'} signing view
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const url = buildContractSigningUrl({
                                  portalKind: isSchool ? 'parent' : 'client',
                                  contractId: selectedContract.id,
                                });
                                navigator.clipboard?.writeText(url).catch(() => undefined);
                                onNotify('Signing link copied.');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy signing link
                            </button>
                            {selectedContract.counterpartyPhone && (
                              <a
                                href={buildWhatsAppUrl(
                                  selectedContract.counterpartyPhone,
                                  `Hello ${selectedContract.counterpartyName}, please review and sign "${selectedContract.title}" (${selectedContract.referenceCode}) for ${settings.businessName}: ${buildContractSigningUrl({ portalKind: isSchool ? 'parent' : 'client', contractId: selectedContract.id })}`,
                                  profile.phoneCountryCode
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  if (selectedContract.status === 'draft' || selectedContract.status === 'under_review') {
                                    transitionStatus(
                                      selectedContract,
                                      'awaiting_signature',
                                      'Sent signing link via WhatsApp'
                                    );
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5"
                              >
                                WhatsApp link
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={signerInput}
                            onChange={(e) => setSignerInput(e.target.value)}
                            placeholder={`Signer full name (e.g. ${selectedContract.counterpartyName})`}
                            className="flex-1 h-9 px-3 text-xs border border-[#D0D5DD] rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const name = signerInput.trim() || selectedContract.counterpartyName;
                              transitionStatus(
                                selectedContract,
                                'active',
                                `Signed & activated by ${name}`,
                                { signedAt: todayIso(0), signedByName: name }
                              );
                              setSignerInput('');
                            }}
                            className="px-4 h-9 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer shrink-0"
                          >
                            Mark signed manually
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#475569]">
                        Upload signed scan/PDF (auto-archives in Docs &amp; signing)
                      </span>
                      <label className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {selectedContract.signedFileName ? 'Replace signed file' : 'Upload signed copy'}
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            handleUploadSignedCopy(selectedContract, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'details' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
                    <div>
                      <p className="text-[#64748B]">Start date</p>
                      <p className="font-mono-num font-medium text-[#0F172A] mt-0.5">{selectedContract.startDate}</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">End / renewal date</p>
                      <p className="font-mono-num font-medium text-[#0F172A] mt-0.5">{selectedContract.endDate}</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Notice period</p>
                      <p className="font-mono-num font-medium text-[#0F172A] mt-0.5">{selectedContract.noticePeriodDays} days</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Auto-renew</p>
                      <p className="font-medium text-[#0F172A] mt-0.5">{selectedContract.autoRenew ? 'Enabled' : 'Manual renewal'}</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Email</p>
                      <p className="font-medium text-[#0F172A] mt-0.5">{selectedContract.counterpartyEmail || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Linked document</p>
                      <p className="font-mono-num font-medium text-[#0F5C4D] mt-0.5">
                        {selectedContract.linkedDocRef ? (
                          onNavigate ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedContractId(null);
                                onNavigate('docs');
                              }}
                              className="hover:underline cursor-pointer"
                            >
                              {selectedContract.linkedDocRef} (Open in Docs)
                            </button>
                          ) : (
                            selectedContract.linkedDocRef
                          )
                        ) : (
                          'None yet'
                        )}
                      </p>
                    </div>
                  </div>

                  {selectedContract.signedFileDataUrl &&
                    selectedContract.signedFileMime?.startsWith('image/') && (
                      <div className="space-y-1.5">
                        <p className="text-[#64748B] font-medium">Uploaded signed copy preview</p>
                        <img
                          src={selectedContract.signedFileDataUrl}
                          alt={selectedContract.signedFileName || 'Signed contract'}
                          className="max-h-72 rounded-xl border border-[#E4E7EC]"
                        />
                      </div>
                    )}

                  <div className="pt-4 border-t border-[#E4E7EC]">
                    {confirmDeleteId === selectedContract.id ? (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
                        <span className="text-[#991B1B]">Remove {selectedContract.referenceCode} permanently?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs text-[#475569] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteContract(selectedContract.id)}
                            className="px-3 py-1 text-xs font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                          >
                            Confirm delete
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedContract.id)}
                        className="text-xs text-[#B91C1C] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete contract
                      </button>
                    )}
                  </div>
                </div>
              )}

              {drawerTab === 'audit' && (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={amendmentNote}
                      onChange={(e) => setAmendmentNote(e.target.value)}
                      placeholder="Log an amendment, fee update, or renewal discussion..."
                      className="flex-1 h-9 px-3 text-xs border border-[#D0D5DD] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddAmendmentNote(selectedContract)}
                      className="px-3.5 h-9 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer shrink-0"
                    >
                      Log note
                    </button>
                  </div>
                  <ol className="space-y-3 border-l border-[#E4E7EC] pl-4">
                    {selectedContract.auditTrail.map((entry) => (
                      <li key={entry.id} className="space-y-0.5 text-xs">
                        <p className="font-medium text-[#0F172A]">{entry.action}</p>
                        {entry.note && <p className="text-[#475569]">{entry.note}</p>}
                        <p className="text-[11px] text-[#64748B] font-mono-num">
                          {entry.actor} · {entry.timestamp.slice(0, 16).replace('T', ' ')}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
