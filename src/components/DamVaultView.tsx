import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileSignature,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Link2,
  Plus,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { addMonthsIso, createDefaultContracts } from '../data/contractsConfig';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import {
  DAM_ACCESS_LABELS,
  DAM_COLLECTION_LABELS,
  DAM_ROLE_ACCESS_MATRIX,
  DAM_STORAGE_PLANS,
  buildBlankTemplateCsv,
  buildDocumentPreviewSections,
  buildPopulatedTemplateCsv,
  buildSalonPopulatedCsv,
  createDefaultDamAssets,
  findDamTemplateByKey,
  formatBytes,
  getAllowedDamCollections,
  getTemplatesForTenant,
  isAssetAllowedForTenant,
  type EducationTemplateDef,
} from '../data/educationTemplates';
import { downloadTextFile, parseCsv, todayIso, uid } from '../store/storage';
import type {
  ContractRecord,
  DamAccessLevel,
  DamAsset,
  DamCollection,
  DamStoragePlan,
  OmniGrowData,
  WorkspaceTab,
} from '../types/omnigrow';

interface DamVaultViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const DamVaultView: React.FC<DamVaultViewProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const country = settings.country;
  const isUG = country === 'UG';
  const profile = COUNTRY_PROFILES[country];

  const allowedCollections = useMemo(
    () => getAllowedDamCollections(settings.sector, country),
    [settings.sector, country]
  );

  const tenantTemplates = useMemo(
    () => getTemplatesForTenant(settings.sector, country),
    [settings.sector, country]
  );

  const rawAssets = useMemo(
    () => data.damAssets ?? createDefaultDamAssets(settings.sector, country),
    [data.damAssets, settings.sector, country]
  );

  // Strictly block cross-sector / cross-country assets from ever appearing in this tenant
  const assets = useMemo(
    () => rawAssets.filter((a) => isAssetAllowedForTenant(a, settings.sector, country)),
    [rawAssets, settings.sector, country]
  );

  const activeStoragePlanId: DamStoragePlan = settings.damStoragePlan ?? 'starter_500mb';
  const activeStoragePlan =
    DAM_STORAGE_PLANS.find((p) => p.id === activeStoragePlanId) ?? DAM_STORAGE_PLANS[0];

  const totalUsedBytes = useMemo(
    () => assets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0),
    [assets]
  );
  const quotaBytes = activeStoragePlan.quotaMb * 1024 * 1024;
  const usagePct = Math.min(100, Math.round((totalUsedBytes / quotaBytes) * 1000) / 10);

  const [query, setQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<'all' | DamCollection>('all');
  const [accessFilter, setAccessFilter] = useState<'all' | DamAccessLevel>('all');
  const [showUpload, setShowUpload] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [showMatrix, setShowMatrix] = useState(true);

  // In-app document & template viewer drawer state
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<EducationTemplateDef | null>(null);
  const [csvViewMode, setCsvViewMode] = useState<'table' | 'raw'>('table');

  // Upload form state
  const defaultCollection: DamCollection = allowedCollections[0];
  const [title, setTitle] = useState('');
  const [collection, setCollection] = useState<DamCollection>(defaultCollection);
  const [accessLevel, setAccessLevel] = useState<DamAccessLevel>(
    isSchool ? 'owner_bursar' : 'staff_only'
  );
  const [tagsText, setTagsText] = useState('');
  const [consentVerified, setConsentVerified] = useState(true);
  const [pendingFile, setPendingFile] = useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    previewDataUrl?: string;
    columnsPreview?: string[];
    csvSampleText?: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveCollection: DamCollection = allowedCollections.includes(collection)
    ? collection
    : defaultCollection;

  const effectiveCollectionFilter: 'all' | DamCollection =
    collectionFilter === 'all' || allowedCollections.includes(collectionFilter)
      ? collectionFilter
      : 'all';

  const selectedAsset = useMemo(
    () => (selectedAssetId ? assets.find((a) => a.id === selectedAssetId) ?? null : null),
    [selectedAssetId, assets]
  );

  // Dismiss viewer drawer with Escape key
  useEffect(() => {
    if (!selectedAsset && !previewTemplate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedAssetId(null);
        setPreviewTemplate(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAsset, previewTemplate]);

  // Tenant-scoped copy
  const vaultTitle = isSchool
    ? isUG
      ? 'DAM & Uganda EMIS templates'
      : 'DAM & SA-SAMS templates'
    : 'DAM & salon templates';

  const vaultSubtitle = isSchool
    ? isUG
      ? 'Store brand kits, compliance packs, and Uganda MoES / EMIS templates with scoped access links.'
      : 'Store brand kits, compliance packs, and South Africa DBE / SA-SAMS templates with scoped access links.'
    : `Store ${profile.label} salon brand kits, service menus, chair agreements, and ${profile.privacyLaw} consent templates.`;

  const templateSectionHeading = isSchool
    ? isUG
      ? 'Uganda · MoES / EMIS template vault'
      : 'South Africa · DBE / SA-SAMS template vault'
    : `${profile.label} · Salon template & ${profile.privacyLaw} vault`;

  const templateSectionSub = isSchool
    ? 'Download ready-made CSV templates, preview columns in-app, export live workspace records, or upload your own template.'
    : `Preview and download country-matched salon CSV templates, export live clients or chair ledgers, or upload your own ${profile.privacyLaw} form.`;

  const uploadPrimaryLabel = isSchool
    ? isUG
      ? 'Upload EMIS file'
      : 'Upload SA-SAMS file'
    : 'Upload salon template';

  const uploadDropzoneHint = isSchool
    ? isUG
      ? 'Select a Uganda EMIS CSV, PDF prospectus, or media asset'
      : 'Select an SA-SAMS CSV, PDF prospectus, or media asset'
    : `Select a ${profile.label} salon CSV, PDF menu/agreement, or brand image`;

  const uploadTitlePlaceholder = isSchool
    ? isUG
      ? 'e.g. Term 1 Uganda EMIS Upload'
      : 'e.g. Term 1 SA-SAMS Upload'
    : 'e.g. Braids Price List & Aftercare Guide';

  const uploadTagsPlaceholder = isSchool
    ? isUG
      ? 'uganda, emis, term-1, template'
      : 'south-africa, sa-sams, term-1, template'
    : isUG
    ? 'salon, uganda, dppa, menu'
    : 'salon, south-africa, popia, menu';

  const updateAssets = (fn: (prev: DamAsset[]) => DamAsset[]) => {
    onUpdateData((prev) => ({
      ...prev,
      damAssets: fn(prev.damAssets ?? createDefaultDamAssets(prev.settings.sector, prev.settings.country)),
    }));
  };

  const handleSelectStoragePlan = (planId: DamStoragePlan) => {
    const picked = DAM_STORAGE_PLANS.find((p) => p.id === planId);
    if (!picked) return;
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        damStoragePlan: planId,
      },
    }));
    setShowPlanPicker(false);
    onNotify(
      `DAM storage plan updated to ${picked.label} (${picked.quotaLabel} · ${formatMoney(picked.monthly[country], country)}/mo).`
    );
  };

  const handleOpenTemplateUpload = () => {
    const targetCol: DamCollection = isSchool
      ? isUG
        ? 'ug_emis'
        : 'sa_sams'
      : 'compliance_forms';
    setCollection(targetCol);
    setAccessLevel(isSchool ? 'owner_bursar' : 'staff_only');
    setTitle(
      isSchool
        ? isUG
          ? 'Custom Uganda EMIS Template'
          : 'Custom SA-SAMS Template'
        : `Custom ${profile.label} Salon Template`
    );
    setTagsText(uploadTagsPlaceholder);
    setShowUpload(true);
    window.setTimeout(() => fileInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isCsv = file.type === 'text/csv' || lower.endsWith('.csv') || file.type === 'text/plain';
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');

    if (isCsv) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result ?? '');
        const parsed = parseCsv(text);
        setPendingFile({
          fileName: file.name,
          mimeType: 'text/csv',
          sizeBytes: file.size,
          columnsPreview: parsed.headers.slice(0, 16),
          csvSampleText: text.slice(0, 24000),
        });
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
      };
      reader.readAsText(file);
    } else if (isImage || (isPdf && file.size <= 280_000)) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        setPendingFile({
          fileName: file.name,
          mimeType: isPdf ? 'application/pdf' : file.type,
          sizeBytes: file.size,
          previewDataUrl: dataUrl.length <= 380_000 ? dataUrl : undefined,
        });
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
      };
      reader.readAsDataURL(file);
    } else {
      setPendingFile({
        fileName: file.name,
        mimeType: file.type || (isPdf ? 'application/pdf' : 'application/octet-stream'),
        sizeBytes: file.size,
      });
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    e.target.value = '';
  };

  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !pendingFile) {
      onNotify('Choose a file and enter a title before saving to the DAM vault.');
      return;
    }

    const nextCode = `DAM-${String(rawAssets.length + 1).padStart(3, '0')}`;
    const newAsset: DamAsset = {
      id: uid('dam'),
      code: nextCode,
      title: title.trim(),
      fileName: pendingFile.fileName,
      mimeType: pendingFile.mimeType,
      sizeBytes: pendingFile.sizeBytes,
      collection: effectiveCollection,
      accessLevel,
      consentVerified,
      version: 1,
      tags: tagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      uploadedBy:
        settings.activeRole === 'manager'
          ? 'Bursar / Manager'
          : settings.activeRole === 'clerk'
          ? 'Front desk / Clerk'
          : settings.activeRole === 'staff'
          ? 'Staff'
          : 'Owner / Principal',
      uploadedAt: todayIso(0),
      previewDataUrl: pendingFile.previewDataUrl,
      columnsPreview: pendingFile.columnsPreview,
      csvSampleText: pendingFile.csvSampleText,
    };

    updateAssets((prev) => [newAsset, ...prev]);
    setTitle('');
    setTagsText('');
    setPendingFile(null);
    setShowUpload(false);
    setSelectedAssetId(newAsset.id);
    setPreviewTemplate(null);
    setCsvViewMode('table');
    onNotify(`Uploaded ${newAsset.code} (${DAM_COLLECTION_LABELS[effectiveCollection]}) to DAM vault.`);
  };

  const handleCreateShareLink = (asset: DamAsset) => {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 7);
    const expiryIso = expiry.toISOString().slice(0, 10);
    const token = uid('shr').slice(0, 14);
    const url = `${window.location.origin}${window.location.pathname}#/dam/${settings.slug}/${asset.code}?token=${token}&exp=${expiryIso}`;

    updateAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, shareExpiresAt: expiryIso } : a))
    );
    navigator.clipboard?.writeText(url).catch(() => {});
    onNotify(`Copied 7-day read-only link for ${asset.code} (expires ${expiryIso}).`);
  };

  const handleBumpVersion = (asset: DamAsset) => {
    updateAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, version: a.version + 1 } : a))
    );
    onNotify(`${asset.code} updated to v${asset.version + 1}.`);
  };

  const handleToggleConsent = (asset: DamAsset) => {
    updateAssets((prev) =>
      prev.map((a) =>
        a.id === asset.id ? { ...a, consentVerified: !a.consentVerified } : a
      )
    );
  };

  const handleToggleIntakeForm = (asset: DamAsset) => {
    const nextVal = !asset.showOnIntakeForm;
    updateAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, showOnIntakeForm: nextVal } : a))
    );
    onNotify(
      nextVal
        ? `${asset.title} is now shown on your public ${isSchool ? 'enrolment' : 'booking'} form.`
        : `${asset.title} removed from your intake form.`
    );
  };

  const handleToggleContractTemplate = (asset: DamAsset) => {
    const nextVal = !asset.useAsContractTemplate;
    updateAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, useAsContractTemplate: nextVal } : a))
    );
    onNotify(
      nextVal
        ? `${asset.title} added to the Contracts DAM template picker.`
        : `${asset.title} removed from contract templates.`
    );
  };

  const handleCreateContractFromAsset = (asset: DamAsset) => {
    const startDate = todayIso(0);
    const endDate = addMonthsIso(startDate, 12);
    const nowIso = new Date().toISOString();
    const sections = buildDocumentPreviewSections(asset, {
      sector: settings.sector,
      country,
      businessName: settings.businessName,
    });
    const clauses =
      sections.length > 0
        ? sections
            .map((sec) => `${sec.heading}\n${sec.lines.map((line) => `- ${line}`).join('\n')}`)
            .join('\n\n')
        : `Drafted from DAM document ${asset.code} (${asset.fileName}).\n\nProtected under ${profile.privacyLaw}.`;
    const record: ContractRecord = {
      id: uid('ctr'),
      referenceCode: `${isSchool ? 'SCH' : 'SAL'}-${(data.contracts?.length ?? 0) + 150}`,
      title: asset.title,
      category: isSchool ? 'enrolment_agreement' : 'custom',
      status: 'draft',
      counterpartyName: isSchool ? 'Parent / Guardian' : 'Client / Partner',
      counterpartyRole: isSchool ? 'Parent / Guardian' : 'Client',
      value: 0,
      billingCycle: isSchool ? 'termly' : 'once_off',
      startDate,
      endDate,
      autoRenew: false,
      noticePeriodDays: 30,
      ownerName: 'Owner',
      bodyText: clauses,
      linkedDocRef: asset.code,
      tags: ['from-dam', ...asset.tags.slice(0, 2)],
      auditTrail: [
        {
          id: uid('aud'),
          timestamp: nowIso,
          actor: 'DAM Vault',
          action: `Drafted from ${asset.code} (${asset.title})`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      damAssets: (
        prev.damAssets ?? createDefaultDamAssets(prev.settings.sector, prev.settings.country)
      ).map((a) => (a.id === asset.id ? { ...a, useAsContractTemplate: true } : a)),
      contracts: [
        record,
        ...(prev.contracts ??
          createDefaultContracts(
            prev.settings.sector,
            prev.settings.country,
            prev.settings.businessName
          )),
      ],
    }));
    setSelectedAssetId(null);
    onNotify(`Created draft contract ${record.referenceCode} from ${asset.code}.`);
    onNavigate?.('contracts');
  };

  const handleDeleteAsset = (asset: DamAsset) => {
    updateAssets((prev) => prev.filter((a) => a.id !== asset.id));
    if (selectedAssetId === asset.id) setSelectedAssetId(null);
    onNotify(`Removed ${asset.code} from DAM vault.`);
  };

  const handleDownloadAsset = (asset: DamAsset) => {
    if (asset.sourceTemplateKey) {
      const tpl = findDamTemplateByKey(asset.sourceTemplateKey);
      if (tpl) {
        downloadTextFile(tpl.fileName, buildBlankTemplateCsv(tpl), 'text/csv;charset=utf-8;');
        onNotify(`Downloaded ${tpl.fileName}`);
        return;
      }
    }
    if (asset.csvSampleText) {
      downloadTextFile(asset.fileName, asset.csvSampleText, 'text/csv;charset=utf-8;');
      onNotify(`Downloaded ${asset.fileName}`);
      return;
    }
    if (asset.previewDataUrl) {
      const a = document.createElement('a');
      a.href = asset.previewDataUrl;
      a.download = asset.fileName;
      a.click();
      onNotify(`Downloaded ${asset.fileName}`);
      return;
    }
    // Download a readable text sheet of the document preview so users never hit a dead end
    const sections = buildDocumentPreviewSections(asset, {
      sector: settings.sector,
      country,
      businessName: settings.businessName,
    });
    const textBody = [
      `${asset.title} (${asset.code} v${asset.version})`,
      `File: ${asset.fileName}`,
      '',
      ...sections.flatMap((s) => [s.heading.toUpperCase(), ...s.lines.map((l) => `- ${l}`), '']),
    ].join('\n');
    const safeName = asset.fileName.replace(/\.[^.]+$/, '') + '-preview.txt';
    downloadTextFile(safeName, textBody, 'text/plain;charset=utf-8;');
    onNotify(`Downloaded readable copy (${safeName}).`);
  };

  const handleDownloadBlankTemplate = (tpl: EducationTemplateDef) => {
    downloadTextFile(tpl.fileName, buildBlankTemplateCsv(tpl), 'text/csv;charset=utf-8;');
    onNotify(`Downloaded ${tpl.fileName}`);
  };

  const handleExportLiveTemplate = (tpl: EducationTemplateDef) => {
    const out =
      tpl.sector === 'salon'
        ? buildSalonPopulatedCsv(data, tpl)
        : buildPopulatedTemplateCsv(data, tpl);
    downloadTextFile(out.filename, out.csv, 'text/csv;charset=utf-8;');
    onNotify(`Exported ${out.count} workspace records to ${out.filename}.`);
  };

  const getTemplateLiveButton = (
    tpl: EducationTemplateDef
  ): { label: string; count: number } | null => {
    if (isSchool) {
      if (tpl.key === 'ug_emis_learners' || tpl.key === 'za_sams_learners') {
        return { label: `Export live (${data.learners.length})`, count: data.learners.length };
      }
      if (tpl.key === 'ug_emis_fees' || tpl.key === 'za_sams_finance') {
        return { label: `Export fees (${data.invoices.length})`, count: data.invoices.length };
      }
      return null;
    }
    if (tpl.key.endsWith('_clients')) {
      return { label: `Export clients (${data.clients.length})`, count: data.clients.length };
    }
    if (tpl.key.endsWith('_consent')) {
      return { label: `Export bookings (${data.bookings.length})`, count: data.bookings.length };
    }
    if (tpl.key.endsWith('_chairs')) {
      return { label: `Export chairs (${data.staff.length})`, count: data.staff.length };
    }
    return null;
  };

  const openAssetViewer = (asset: DamAsset) => {
    setPreviewTemplate(null);
    setSelectedAssetId(asset.id);
    setCsvViewMode('table');
  };

  const openTemplateViewer = (tpl: EducationTemplateDef) => {
    setSelectedAssetId(null);
    setPreviewTemplate(tpl);
    setCsvViewMode('table');
  };

  const filteredAssets = assets.filter((a) => {
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.fileName.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.tags.some((t) => t.includes(q));
    const matchCol = effectiveCollectionFilter === 'all' || a.collection === effectiveCollectionFilter;
    const matchAccess = accessFilter === 'all' || a.accessLevel === accessFilter;
    return matchQuery && matchCol && matchAccess;
  });

  // Compute drawer preview data
  const activeCsvText = useMemo(() => {
    if (previewTemplate) {
      const live =
        previewTemplate.sector === 'salon'
          ? buildSalonPopulatedCsv(data, previewTemplate)
          : buildPopulatedTemplateCsv(data, previewTemplate);
      return live.csv;
    }
    if (selectedAsset) {
      if (selectedAsset.csvSampleText) return selectedAsset.csvSampleText;
      if (selectedAsset.sourceTemplateKey) {
        const tpl = findDamTemplateByKey(selectedAsset.sourceTemplateKey);
        if (tpl) return buildBlankTemplateCsv(tpl);
      }
    }
    return null;
  }, [previewTemplate, selectedAsset, data]);

  const parsedCsvPreview = useMemo(() => {
    if (!activeCsvText) return null;
    return parseCsv(activeCsvText);
  }, [activeCsvText]);

  const activeDocSections = useMemo(() => {
    if (!selectedAsset || selectedAsset.previewDataUrl || activeCsvText) return [];
    return buildDocumentPreviewSections(selectedAsset, {
      sector: settings.sector,
      country,
      businessName: settings.businessName,
    });
  }, [selectedAsset, activeCsvText, settings.sector, country, settings.businessName]);

  const drawerOpen = Boolean(selectedAsset || previewTemplate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {profile.label} · {isSchool ? 'Education' : 'Salon'} DAM · {profile.privacyLaw} consent &amp; role access
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            {vaultTitle}
          </h1>
          <p className="text-sm text-[#475569]">{vaultSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('import')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Import CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowUpload((v) => !v)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload asset / template
          </button>
        </div>
      </div>

      {/* SaaS Tenant Storage Quota Strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">
              Tenant storage quota · {activeStoragePlan.label} ({activeStoragePlan.quotaLabel})
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              {formatBytes(totalUsedBytes)} used across {assets.length} versioned assets ·{' '}
              <span className="font-mono-num text-[#0F172A]">
                {formatMoney(activeStoragePlan.monthly[country], country)}/mo
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPlanPicker((v) => !v)}
            className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer whitespace-nowrap"
          >
            {showPlanPicker ? 'Close storage plans' : 'Change storage tier'}
          </button>
        </div>

        <div className="w-full h-2 bg-[#F2F4F7] rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${usagePct >= 85 ? 'bg-[#B91C1C]' : 'bg-[#0F5C4D]'}`}
            style={{ width: `${Math.max(1.5, usagePct)}%` }}
          />
        </div>

        {showPlanPicker && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E4E7EC]">
            {DAM_STORAGE_PLANS.map((plan) => {
              const active = plan.id === activeStoragePlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => handleSelectStoragePlan(plan.id)}
                  className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F5C4D] bg-[#EAF3F1]/55'
                      : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A]">{plan.label}</span>
                    <span className="font-mono-num text-[11px] text-[#0F5C4D]">{plan.quotaLabel}</span>
                  </div>
                  <p className="font-mono-num text-base font-semibold text-[#0F172A] mt-1">
                    {formatMoney(plan.monthly[country], country)}
                    <span className="text-[11px] font-sans font-normal text-[#64748B]">/mo</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{plan.audience}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Asset / Template Panel */}
      {showUpload && (
        <form
          onSubmit={handleSaveAsset}
          className="bg-white border border-[#0F5C4D]/40 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Upload digital asset or custom template
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Supports CSV/Excel templates (auto-reads column headers), compact PDFs (inline viewer), and images.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div
            ref={fileInputRef}
            className="border border-dashed border-[#CBD5E1] rounded-lg p-5 bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FolderUp className="w-5 h-5 text-[#0F5C4D] shrink-0" />
              <div className="min-w-0">
                {pendingFile ? (
                  <>
                    <p className="text-xs font-semibold text-[#0F172A] truncate">
                      {pendingFile.fileName}
                    </p>
                    <p className="text-[11px] text-[#64748B] font-mono-num">
                      {formatBytes(pendingFile.sizeBytes)} · {pendingFile.mimeType}
                      {pendingFile.columnsPreview && pendingFile.columnsPreview.length > 0
                        ? ` · ${pendingFile.columnsPreview.length} CSV columns detected`
                        : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-medium text-[#0F172A]">{uploadDropzoneHint}</p>
                    <p className="text-[11px] text-[#64748B]">
                      Accepted: .csv, .xlsx, .xls, .pdf, .docx, .png, .jpg, .webp, .svg
                    </p>
                  </>
                )}
              </div>
            </div>
            <label className="px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] bg-white border border-[#0F5C4D]/40 hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Choose file
              <input
                type="file"
                accept=".csv,.xlsx,.xls,.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.svg"
                onChange={handleFilePicked}
                className="hidden"
              />
            </label>
          </div>

          {pendingFile?.columnsPreview && pendingFile.columnsPreview.length > 0 && (
            <div className="p-3 rounded-lg bg-[#EAF3F1]/45 border border-[#0F5C4D]/25 text-xs">
              <p className="font-semibold text-[#0F5C4D] mb-1">Detected template columns</p>
              <p className="font-mono-num text-[11px] text-[#0F172A]">
                {pendingFile.columnsPreview.join(' · ')}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Asset / template title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={uploadTitlePlaceholder}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Collection / folder</span>
              <select
                value={effectiveCollection}
                onChange={(e) => setCollection(e.target.value as DamCollection)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {allowedCollections.map((colKey) => (
                  <option key={colKey} value={colKey}>
                    {DAM_COLLECTION_LABELS[colKey]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#475569]">Who can access</span>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as DamAccessLevel)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {Object.entries(DAM_ACCESS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex-1 space-y-1">
              <span className="text-xs text-[#475569]">Tags (comma-separated)</span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder={uploadTagsPlaceholder}
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer sm:pt-5">
              <input
                type="checkbox"
                checked={consentVerified}
                onChange={(e) => setConsentVerified(e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              {profile.privacyLaw} consent verified (no unconsented faces/IDs)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Save to DAM vault
            </button>
          </div>
        </form>
      )}

      {/* Tenant-Scoped Template Vault */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              {templateSectionHeading}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">{templateSectionSub}</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenTemplateUpload}
              className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {uploadPrimaryLabel}
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${
            tenantTemplates.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {tenantTemplates.map((tpl) => {
            const liveBtn = getTemplateLiveButton(tpl);
            return (
              <div
                key={tpl.key}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]/60 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{tpl.title}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {tpl.authority} · {tpl.headers.length} columns
                      </p>
                    </div>
                    <FileSpreadsheet className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{tpl.description}</p>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openTemplateViewer(tpl)}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadBlankTemplate(tpl)}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Blank CSV
                  </button>
                  {liveBtn && (
                    <button
                      type="button"
                      onClick={() => handleExportLiveTemplate(tpl)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      {liveBtn.label}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Digital Asset Library Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Asset &amp; template library ({filteredAssets.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title, tag, code…"
                  className="h-8 pl-8 pr-3 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <select
                value={effectiveCollectionFilter}
                onChange={(e) => setCollectionFilter(e.target.value as 'all' | DamCollection)}
                aria-label="Filter by collection"
                className="h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="all">All collections</option>
                {allowedCollections.map((colKey) => (
                  <option key={colKey} value={colKey}>
                    {DAM_COLLECTION_LABELS[colKey]}
                  </option>
                ))}
              </select>
              <select
                value={accessFilter}
                onChange={(e) => setAccessFilter(e.target.value as 'all' | DamAccessLevel)}
                aria-label="Filter by access level"
                className="h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="all">All access levels</option>
                {Object.entries(DAM_ACCESS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="px-5 py-2.5 font-medium">Asset / template</th>
                <th className="px-4 py-2.5 font-medium">Collection</th>
                <th className="px-4 py-2.5 font-medium">Access</th>
                <th className="px-4 py-2.5 font-medium">Consent</th>
                <th className="px-5 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#64748B]">
                    No assets match your search. Upload a file or download one of the{' '}
                    {isSchool ? (isUG ? 'Uganda EMIS' : 'SA-SAMS') : `${profile.label} salon`}{' '}
                    templates above.
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => {
                  const isActiveRow = selectedAsset?.id === asset.id;
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => openAssetViewer(asset)}
                      className={`cursor-pointer transition-colors ${
                        isActiveRow ? 'bg-[#EAF3F1]/45' : 'hover:bg-[#F7F8FA]/70'
                      }`}
                    >
                      <td className="px-5 py-3.5 min-w-[240px]">
                        <div className="flex items-start gap-3">
                          {asset.previewDataUrl && asset.previewDataUrl.startsWith('data:image/') ? (
                            <img
                              src={asset.previewDataUrl}
                              alt={asset.title}
                              className="w-9 h-9 object-cover rounded border border-[#E4E7EC] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded border border-[#E4E7EC] bg-[#F7F8FA] flex items-center justify-center shrink-0">
                              {asset.mimeType.includes('csv') ? (
                                <FileSpreadsheet className="w-4 h-4 text-[#0F5C4D]" />
                              ) : (
                                <FileText className="w-4 h-4 text-[#64748B]" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] text-sm">
                              <span className="font-mono-num text-[11px] text-[#64748B] mr-1.5">
                                {asset.code}
                              </span>
                              {asset.title}
                              <span className="font-mono-num text-[11px] font-normal text-[#64748B] ml-1.5">
                                v{asset.version}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num truncate">
                              {asset.fileName} · {formatBytes(asset.sizeBytes)} · {asset.uploadedAt}
                            </p>
                            {asset.columnsPreview && asset.columnsPreview.length > 0 && (
                              <p className="text-[11px] text-[#0F5C4D] mt-0.5 line-clamp-1">
                                Columns: {asset.columnsPreview.slice(0, 6).join(', ')}
                                {asset.columnsPreview.length > 6 ? '…' : ''}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#0F172A] whitespace-nowrap">
                        {DAM_COLLECTION_LABELS[asset.collection]}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-[#0F172A] font-medium">
                          {DAM_ACCESS_LABELS[asset.accessLevel]}
                        </p>
                        {asset.shareExpiresAt && (
                          <p className="text-[10px] font-mono-num text-[#64748B]">
                            Link exp: {asset.shareExpiresAt}
                          </p>
                        )}
                      </td>
                      <td
                        className="px-4 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleConsent(asset)}
                          className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
                            asset.consentVerified ? 'text-[#0F5C4D]' : 'text-[#B45309]'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {asset.consentVerified ? 'Verified' : 'Needs check'}
                        </button>
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAssetViewer(asset)}
                            className="px-2.5 py-1.5 bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg text-[#0F5C4D] font-medium inline-flex items-center gap-1 cursor-pointer"
                            title="View document"
                          >
                            <Eye className="w-3 h-3" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadAsset(asset)}
                            className="px-2 py-1.5 border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                            title="Download file"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCreateShareLink(asset)}
                            className="px-2 py-1.5 border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg text-[#0F5C4D] inline-flex items-center gap-1 cursor-pointer"
                            title="Copy 7-day expiring share link"
                          >
                            <Link2 className="w-3 h-3" />
                            Share
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBumpVersion(asset)}
                            className="px-2 py-1.5 border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg text-[#475569] inline-flex items-center gap-1 cursor-pointer"
                            title="Bump version"
                          >
                            <Copy className="w-3 h-3" />
                            v+1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAsset(asset)}
                            aria-label={`Delete ${asset.title}`}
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
      </section>

      {/* Recommended Role Access Matrix */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMatrix((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F8FA]/60"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Who should access which docs &amp; assets
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Recommended permission matrix separating private compliance files from shared media.
            </p>
          </div>
          <span className="text-xs font-medium text-[#0F5C4D] shrink-0">
            {showMatrix ? 'Hide' : 'Show'}
          </span>
        </button>

        {showMatrix && (
          <div className="overflow-x-auto border-t border-[#E4E7EC]">
            <table className="w-full text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                  <th className="px-6 py-2.5 font-medium">Role / person</th>
                  <th className="px-4 py-2.5 font-medium">
                    {isSchool ? 'Recommended school access' : 'Recommended salon access'}
                  </th>
                  <th className="px-6 py-2.5 font-medium">Access rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {DAM_ROLE_ACCESS_MATRIX.map((row) => {
                  const scopedSchoolDocs = isUG
                    ? row.schoolDocs.replace('Uganda EMIS / SA-SAMS exports', 'Uganda EMIS exports')
                    : row.schoolDocs.replace('Uganda EMIS / SA-SAMS exports', 'SA-SAMS exports');
                  return (
                    <tr key={row.role}>
                      <td className="px-6 py-3 font-semibold text-[#0F172A] whitespace-nowrap">
                        {row.role}
                      </td>
                      <td className="px-4 py-3 text-[#475569]">
                        {isSchool ? scopedSchoolDocs : row.salonDocs}
                      </td>
                      <td className="px-6 py-3 text-[#64748B]">{row.accessRule}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Right-Side Document & Template Viewer Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25 backdrop-blur-[2px]"
          onClick={() => {
            setSelectedAssetId(null);
            setPreviewTemplate(null);
          }}
        >
          <aside
            className="w-full max-w-2xl bg-white h-full border-l border-[#E4E7EC] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            aria-label="Document preview drawer"
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="font-mono-num text-[11px] text-[#64748B]">
                  {previewTemplate
                    ? `${previewTemplate.shortCode} · ${previewTemplate.authority}`
                    : selectedAsset
                    ? `${selectedAsset.code} · v${selectedAsset.version} · ${DAM_COLLECTION_LABELS[selectedAsset.collection]}`
                    : ''}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A] truncate mt-0.5">
                  {previewTemplate ? previewTemplate.title : selectedAsset?.title}
                </h2>
                <p className="font-mono-num text-[11px] text-[#64748B] mt-0.5 truncate">
                  {previewTemplate
                    ? `${previewTemplate.fileName} · ${previewTemplate.headers.length} columns · Live workspace preview`
                    : selectedAsset
                    ? `${selectedAsset.fileName} · ${formatBytes(selectedAsset.sizeBytes)} · Uploaded ${selectedAsset.uploadedAt}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAssetId(null);
                  setPreviewTemplate(null);
                }}
                aria-label="Close document preview"
                className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Metadata strip for saved assets */}
            {selectedAsset && (
              <div className="px-6 py-3 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-[#475569]">
                    Access:{' '}
                    <strong className="text-[#0F172A]">
                      {DAM_ACCESS_LABELS[selectedAsset.accessLevel]}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleConsent(selectedAsset)}
                    className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
                      selectedAsset.consentVerified ? 'text-[#0F5C4D]' : 'text-[#B45309]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {selectedAsset.consentVerified ? 'Consent verified' : 'Needs check'}
                  </button>
                  {selectedAsset.shareExpiresAt && (
                    <span className="font-mono-num text-[11px] text-[#64748B]">
                      Share exp: {selectedAsset.shareExpiresAt}
                    </span>
                  )}
                </div>
                {selectedAsset.tags.length > 0 && (
                  <span className="text-[11px] text-[#64748B]">
                    Tags: {selectedAsset.tags.join(', ')}
                  </span>
                )}
              </div>
            )}

            {/* Reuse across intake forms & contracts */}
            {selectedAsset && (
              <div className="px-6 py-2.5 bg-white border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedAsset.showOnIntakeForm)}
                      onChange={() => handleToggleIntakeForm(selectedAsset)}
                      className="accent-[#0F5C4D]"
                    />
                    Show on {isSchool ? 'enrolment' : 'booking'} form
                  </label>
                  <label className="inline-flex items-center gap-2 text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedAsset.useAsContractTemplate)}
                      onChange={() => handleToggleContractTemplate(selectedAsset)}
                      className="accent-[#0F5C4D]"
                    />
                    Contract template
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  {selectedAsset.showOnIntakeForm && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('intake')}
                      className="text-[11px] font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                    >
                      Open form
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCreateContractFromAsset(selectedAsset)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileSignature className="w-3 h-3" />
                    Draft contract
                  </button>
                </div>
              </div>
            )}

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 bg-[#F7F8FA]/55 space-y-4">
              {/* 1. Image Viewer */}
              {selectedAsset?.previewDataUrl?.startsWith('data:image/') && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl p-3 flex items-center justify-center">
                  <img
                    src={selectedAsset.previewDataUrl}
                    alt={selectedAsset.title}
                    className="max-h-[560px] w-auto rounded-lg object-contain"
                  />
                </div>
              )}

              {/* 2. Embedded PDF Viewer */}
              {selectedAsset?.previewDataUrl?.startsWith('data:application/pdf') && (
                <iframe
                  src={selectedAsset.previewDataUrl}
                  title={selectedAsset.title}
                  className="w-full h-[560px] rounded-xl border border-[#E4E7EC] bg-white"
                />
              )}

              {/* 3. CSV / Template Table + Raw Toggle */}
              {activeCsvText && parsedCsvPreview && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[#475569]">
                      Showing{' '}
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {parsedCsvPreview.rows.length}
                      </span>{' '}
                      row(s) ·{' '}
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {parsedCsvPreview.headers.length}
                      </span>{' '}
                      columns
                    </p>
                    <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setCsvViewMode('table')}
                        className={`px-3 py-1 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                          csvViewMode === 'table'
                            ? 'bg-[#0F5C4D] text-white'
                            : 'text-[#475569] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <Table2 className="w-3 h-3" />
                        Table view
                      </button>
                      <button
                        type="button"
                        onClick={() => setCsvViewMode('raw')}
                        className={`px-3 py-1 text-[11px] font-medium cursor-pointer ${
                          csvViewMode === 'raw'
                            ? 'bg-[#0F5C4D] text-white'
                            : 'text-[#475569] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        Raw CSV
                      </button>
                    </div>
                  </div>

                  {csvViewMode === 'table' ? (
                    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#475569]">
                            {parsedCsvPreview.headers.map((h, i) => (
                              <th
                                key={`${h}-${i}`}
                                className="px-3 py-2.5 font-semibold whitespace-nowrap"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4E7EC]">
                          {parsedCsvPreview.rows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={Math.max(1, parsedCsvPreview.headers.length)}
                                className="px-3 py-6 text-center text-[#64748B]"
                              >
                                Header-only template — no data rows yet.
                              </td>
                            </tr>
                          ) : (
                            parsedCsvPreview.rows.slice(0, 50).map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-[#F7F8FA]/60">
                                {parsedCsvPreview.headers.map((_, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="px-3 py-2 text-[#0F172A] whitespace-nowrap font-mono-num text-[11px]"
                                  >
                                    {row[cIdx] || '—'}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <pre className="bg-white border border-[#E4E7EC] rounded-xl p-4 text-[11px] font-mono-num text-[#0F172A] overflow-x-auto whitespace-pre leading-relaxed">
                      {activeCsvText}
                    </pre>
                  )}
                </div>
              )}

              {/* 4. Structured Readable Paper Sheet Preview (for seeded / non-inline PDFs) */}
              {activeDocSections.length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8 space-y-6">
                  <div className="pb-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-[#0F5C4D]">
                        {settings.businessName} · {profile.label}
                      </p>
                      <h3 className="font-display text-xl font-semibold text-[#0F172A] mt-1">
                        {selectedAsset?.title}
                      </h3>
                    </div>
                    <FileText className="w-6 h-6 text-[#94A3B8] shrink-0" />
                  </div>
                  {activeDocSections.map((sec) => (
                    <div key={sec.heading} className="space-y-2">
                      <h4 className="text-sm font-semibold text-[#0F172A]">{sec.heading}</h4>
                      <ul className="space-y-1.5 text-sm text-[#475569] leading-relaxed">
                        {sec.lines.map((line, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-[#0F5C4D] mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0F5C4D] shrink-0" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  <p className="pt-4 border-t border-[#E4E7EC] text-[11px] text-[#64748B]">
                    Structured in-app reader preview · {profile.privacyLaw} compliant archive.
                  </p>
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="px-6 py-4 border-t border-[#E4E7EC] bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              {previewTemplate ? (
                <>
                  <p className="text-[11px] text-[#64748B] truncate">{previewTemplate.description}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadBlankTemplate(previewTemplate)}
                      className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Blank CSV
                    </button>
                    {getTemplateLiveButton(previewTemplate) && (
                      <button
                        type="button"
                        onClick={() => handleExportLiveTemplate(previewTemplate)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {getTemplateLiveButton(previewTemplate)!.label}
                      </button>
                    )}
                  </div>
                </>
              ) : selectedAsset ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleDeleteAsset(selectedAsset)}
                    className="px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBumpVersion(selectedAsset)}
                      className="px-3 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      v+1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateShareLink(selectedAsset)}
                      className="px-3 py-2 text-xs font-medium text-[#0F5C4D] border border-[#0F5C4D]/35 hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Share 7-day link
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadAsset(selectedAsset)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

