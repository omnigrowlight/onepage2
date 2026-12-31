import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderTree,
  ScanLine,
} from 'lucide-react';
import { ADDON_PLANS, formatWalletMoney, getEnabledAddons } from '../data/addonPricing';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import { downloadTextFile, todayIso } from '../store/storage';
import type { OmniGrowData } from '../types/omnigrow';
import type { OcrDocumentKind } from '../types/ocr';

interface PapermergePanelProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
  onScanType?: (kind: OcrDocumentKind) => void;
  onOpenBilling?: () => void;
}

interface PapermergeCustomField {
  name: string;
  type: 'text' | 'monetary' | 'date';
}

interface PapermergeDocType {
  id: string;
  name: string;
  ocrKind: OcrDocumentKind;
  pathTemplate: string;
  tags: string[];
  customFields: PapermergeCustomField[];
  purpose: string;
}

const getDocTypes = (isSchool: boolean): PapermergeDocType[] => {
  const shared: PapermergeDocType[] = [
    {
      id: 'supplier-invoice',
      name: 'Supplier Invoice',
      ocrKind: 'supplier_bill',
      pathTemplate: '/home/Finance/Invoices/{year}/',
      tags: ['ap-bill', 'pending-approval', 'tax'],
      customFields: [
        { name: 'Supplier', type: 'text' },
        { name: 'Invoice Ref', type: 'text' },
        { name: 'Due Date', type: 'date' },
        { name: 'Tax / VAT', type: 'monetary' },
        { name: 'Total', type: 'monetary' },
      ],
      purpose: 'Feeds directly into Bills & AP for second-role approval and payment tracking.',
    },
    {
      id: 'expense-receipt',
      name: 'Expense Receipt',
      ocrKind: 'expense_receipt',
      pathTemplate: '/home/Finance/Receipts/{year}/',
      tags: ['expense', 'paid', 'receipt'],
      customFields: [
        { name: 'Vendor', type: 'text' },
        { name: 'Receipt Ref', type: 'text' },
        { name: 'Purchase Date', type: 'date' },
        { name: 'Total', type: 'monetary' },
      ],
      purpose: 'Cash slips, petty cash, and card receipts archived for tax and category reporting.',
    },
  ];

  if (isSchool) {
    return [
      ...shared,
      {
        id: 'learner-id',
        name: 'ID / Birth Certificate',
        ocrKind: 'id_document',
        pathTemplate: '/home/Learners/Identity/{year}/',
        tags: ['identity', 'restricted'],
        customFields: [
          { name: 'Learner Name', type: 'text' },
          { name: 'Date of Birth', type: 'date' },
          { name: 'Ref Number', type: 'text' },
        ],
        purpose: 'Access-controlled identity archive kept separate from general parent sharing.',
      },
      {
        id: 'report-card',
        name: 'Paper Report Card',
        ocrKind: 'report_card',
        pathTemplate: '/home/Learners/Reports/{year}/',
        tags: ['academics', 'ocr-indexed'],
        customFields: [
          { name: 'Learner Name', type: 'text' },
          { name: 'Grade / Class', type: 'text' },
          { name: 'Term', type: 'text' },
        ],
        purpose: 'Digitises transfer cards and past term marks into searchable PDF records.',
      },
    ];
  }

  return [
    ...shared,
    {
      id: 'salon-waiver-scan',
      name: 'Signed Paper Waiver',
      ocrKind: 'salon_consent',
      pathTemplate: '/home/Clients/Waivers/{year}/',
      tags: ['consent', 'allergy-check'],
      customFields: [
        { name: 'Client Name', type: 'text' },
        { name: 'Service', type: 'text' },
        { name: 'Signed Date', type: 'date' },
      ],
      purpose: 'Phone photos of handwritten allergy or treatment consent slips filed with OCR text.',
    },
    {
      id: 'supplier-safety',
      name: 'Safety & Product Sheet',
      ocrKind: 'auto',
      pathTemplate: '/home/Compliance/ProductSheets/{year}/',
      tags: ['hygiene', 'compliance'],
      customFields: [
        { name: 'Supplier', type: 'text' },
        { name: 'Product Name', type: 'text' },
        { name: 'Effective Date', type: 'date' },
      ],
      purpose: 'Manufacturer ingredient and safety data sheets kept searchable for inspections.',
    },
  ];
};

export const PapermergePanel: React.FC<PapermergePanelProps> = ({
  data,
  onNotify,
  onScanType,
  onOpenBilling,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const addonActive = getEnabledAddons(data).papermerge;
  const addonPlan = ADDON_PLANS.find((p) => p.key === 'papermerge')!;
  const docTypes = useMemo(() => getDocTypes(isSchool), [isSchool]);

  const [showSchema, setShowSchema] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);

  const schemaJson = useMemo(
    () =>
      JSON.stringify(
        {
          target: 'https://archive.yourdomain.com/api',
          docs_ref: 'https://docs.papermerge.io/3.1/',
          tenant: { name: settings.businessName, slug: settings.slug, currency: profile.currencyCode },
          ingestion: {
            inbox_folder: '/inbox',
            ocr_formats: ['pdf', 'jpeg', 'png', 'tiff'],
            privacy_law: profile.privacyLaw,
            note: 'Auto-filing path_template syntax varies slightly by 3.x minor release (verify against your deployed instance).',
          },
          document_types: docTypes.map((dt) => ({
            name: dt.name,
            path_template: dt.pathTemplate,
            default_tags: dt.tags,
            custom_fields: dt.customFields.map((cf) => ({
              name: cf.name,
              type: cf.type,
              ...(cf.type === 'monetary' ? { config: { currency: profile.currencyCode } } : {}),
            })),
          })),
        },
        null,
        2
      ),
    [docTypes, profile.currencyCode, profile.privacyLaw, settings.businessName, settings.slug]
  );

  const handleCopySchema = () => {
    navigator.clipboard?.writeText(schemaJson).catch(() => {});
    setCopiedSchema(true);
    window.setTimeout(() => setCopiedSchema(false), 2000);
    onNotify('Copied Papermerge Document Types & Custom Fields schema JSON.');
  };

  const handleDownloadSchema = () => {
    const filename = `papermerge-schema-${settings.slug}-${todayIso(0)}.json`;
    downloadTextFile(filename, schemaJson, 'application/json;charset=utf-8;');
    onNotify(`Downloaded ${filename}`);
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Archive className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Papermerge 3.x archive &amp; metadata schema
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Document types, custom fields (<code className="font-mono-num">text</code>,{' '}
              <code className="font-mono-num">monetary</code> in {profile.currencyCode},{' '}
              <code className="font-mono-num">date</code>), and folder filing paths.{' '}
              {onOpenBilling ? (
                <button
                  type="button"
                  onClick={onOpenBilling}
                  className={`font-medium hover:underline cursor-pointer ${
                    addonActive ? 'text-[#0F5C4D]' : 'text-[#475569]'
                  }`}
                >
                  {addonActive
                    ? 'Add-on active'
                    : `Optional add-on · ${formatWalletMoney(addonPlan.monthlyPrice[settings.country], settings.country)}/mo`}
                </button>
              ) : (
                <span className="font-mono-num">
                  {addonActive
                    ? 'Add-on active'
                    : `Optional · ${formatWalletMoney(addonPlan.monthlyPrice[settings.country], settings.country)}/mo`}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSchema((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#0F5C4D]" />
            {showSchema ? 'Hide schema' : 'API schema JSON'}
          </button>
          <a
            href="https://docs.papermerge.io/3.1/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1"
          >
            Papermerge docs
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {docTypes.map((dt) => (
            <div
              key={dt.id}
              className="border border-[#E4E7EC] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0F172A]">{dt.name}</h3>
                  <span className="text-[11px] text-[#64748B] font-mono-num shrink-0">
                    {dt.customFields.length} fields
                  </span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{dt.purpose}</p>
                <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                  <FolderTree className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
                  <code className="font-mono-num text-[#0F172A] truncate">{dt.pathTemplate}</code>
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {dt.customFields.map((cf) => (
                    <span
                      key={cf.name}
                      className="px-1.5 py-0.5 text-[11px] bg-[#F7F8FA] border border-[#E4E7EC] rounded text-[#475569]"
                    >
                      {cf.name}{' '}
                      <span className="font-mono-num text-[#94A3B8]">({cf.type})</span>
                    </span>
                  ))}
                </div>
              </div>

              {onScanType && (
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
                  <span className="text-[11px] text-[#64748B]">
                    Tags: {dt.tags.join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onScanType(dt.ocrKind)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    Scan this type
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Papermerge ingests PDF, JPEG, PNG, and TIFF scans into an <strong className="text-[#0F172A]">Inbox</strong>, applies Tesseract OCR for full-text search, supports page split/merge/reorder, and organizes files under group permissions aligned with <strong>{profile.privacyLaw}</strong>.
        </p>

        {showSchema && (
          <div className="border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#0F172A]">
                Papermerge Document Types &amp; Custom Fields JSON ({profile.currencyCode})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSchema}
                  className="px-2.5 py-1 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-[#64748B]" />
                  Download .json
                </button>
                <button
                  type="button"
                  onClick={handleCopySchema}
                  className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedSchema ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedSchema ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
            </div>
            <pre className="p-4 text-[11px] font-mono-num text-[#334155] bg-[#FAFAFA] overflow-x-auto max-h-64">
              {schemaJson}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
