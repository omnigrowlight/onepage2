import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  Plus,
  Users,
  Webhook,
} from 'lucide-react';
import {
  ADDON_PLANS,
  USAGE_UNIT_RATES,
  formatWalletMoney,
  getEnabledAddons,
} from '../data/addonPricing';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import { createDefaultDocs, downloadTextFile, todayIso, uid } from '../store/storage';
import type { DigitisedDocRecord, OmniGrowData } from '../types/omnigrow';

interface DocuSealPacksPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onOpenBilling?: () => void;
}

interface EsignTemplatePack {
  id: string;
  title: string;
  category: string;
  department: string;
  signers: string;
  tags: string[];
  description: string;
  audience: 'learners' | 'staff' | 'clients' | 'renters';
}

const SCHOOL_PACKS: EsignTemplatePack[] = [
  {
    id: 'school-enrolment',
    title: 'Admissions & Enrolment Consent Pack',
    category: 'Enrolment / Consent',
    department: 'Admissions',
    signers: '1. Parent / Guardian → 2. Admissions Admin',
    tags: ['{{learner_name}}', '{{grade_class}}', '{{guardian_name}}', '{{privacy_consent}}'],
    description:
      'Digital enrolment form, code of conduct acknowledgement, and privacy consent replacing multi-page paper packs.',
    audience: 'learners',
  },
  {
    id: 'school-fee-agreement',
    title: 'Tuition & Fee Payment Agreement',
    category: 'Enrolment / Consent',
    department: 'Bursar / Finance',
    signers: '1. Fee Payer → 2. Bursar',
    tags: ['{{payer_name}}', '{{fee_plan}}', '{{term_amount}}', '{{due_date}}'],
    description:
      'Termly or monthly fee schedule undertaking with signed payment dates before issuing invoices in OmniGrow.',
    audience: 'learners',
  },
  {
    id: 'school-trip-medical',
    title: 'Field Trip & Medical Release Slip',
    category: 'Enrolment / Consent',
    department: 'Parental Consent',
    signers: '1. Parent / Guardian',
    tags: ['{{learner_name}}', '{{trip_date}}', '{{emergency_phone}}', '{{allergies}}'],
    description:
      'Mobile-first permission slip for excursions, sports, and medical authorization — sent over WhatsApp or bulk CSV.',
    audience: 'learners',
  },
  {
    id: 'school-staff-hr',
    title: 'Staff & Teacher Onboarding Pack',
    category: 'Policy / Handbook',
    department: 'Staff & HR',
    signers: '1. Staff Member → 2. Principal / Owner',
    tags: ['{{staff_name}}', '{{role_title}}', '{{start_date}}', '{{safeguarding_ack}}'],
    description:
      'Employment contract, offer letter, and safeguarding policy sign-off with complete audit trail.',
    audience: 'staff',
  },
];

const SALON_PACKS: EsignTemplatePack[] = [
  {
    id: 'salon-patch-waiver',
    title: 'Patch-Test & Allergy Consent Waiver',
    category: 'Booking Waiver',
    department: 'Client Intake',
    signers: '1. Client',
    tags: ['{{client_name}}', '{{service_name}}', '{{allergies}}', '{{signature_date}}'],
    description:
      'Mobile waiver clients sign before colour, chemical, or braiding appointments — linked back to client notes.',
    audience: 'clients',
  },
  {
    id: 'salon-chair-agreement',
    title: 'Chair-Renter Terms & Schedule Agreement',
    category: 'Staff Contract',
    department: 'Chair Rentals',
    signers: '1. Independent Stylist → 2. Salon Owner',
    tags: ['{{stylist_name}}', '{{chair_label}}', '{{working_days}}', '{{rent_amount}}'],
    description:
      'Covers chair days, rent cadence, client ownership, and direct deposit rules for independent stylists.',
    audience: 'renters',
  },
  {
    id: 'salon-staff-commission',
    title: 'Commission Stylist Onboarding Contract',
    category: 'Staff Contract',
    department: 'Staff & HR',
    signers: '1. Stylist → 2. Salon Owner',
    tags: ['{{staff_name}}', '{{commission_rate}}', '{{start_date}}', '{{hygiene_sop}}'],
    description:
      'Signed commission percentage agreement and salon hygiene SOP acknowledgement before first shift.',
    audience: 'staff',
  },
];

export const DocuSealPacksPanel: React.FC<DocuSealPacksPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
  onOpenBilling,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const addonActive = getEnabledAddons(data).docuseal;
  const addonPlan = ADDON_PLANS.find((p) => p.key === 'docuseal')!;
  const esignRate = USAGE_UNIT_RATES.esign_completion.price[settings.country];
  const packs = isSchool ? SCHOOL_PACKS : SALON_PACKS;

  const [showWebhook, setShowWebhook] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addedPackId, setAddedPackId] = useState<string | null>(null);

  const webhookSpec = useMemo(
    () =>
      JSON.stringify(
        {
          event_type: 'form.completed',
          source: 'docuseal_self_hosted',
          target_webhook: `https://n8n.yourdomain.com/webhook/omnigrow-docuseal`,
          workspace_slug: settings.slug,
          privacy_law: profile.privacyLaw,
          on_completed_actions: [
            'Match OmniGrow doc record by metadata.reference_code',
            'Update doc status -> signed_archived',
            isSchool
              ? 'Set learner.consentCaptured = true and log audit timestamp'
              : 'Append signed waiver timestamp to client notes',
            'Archive signed PDF + audit trail in Papermerge / DocuSeal',
          ],
          sample_payload: {
            event_type: 'form.completed',
            data: {
              template: { name: packs[0].title },
              submitters: [{ name: isSchool ? 'Parent / Guardian' : 'Client', role: 'First Party', completed_at: new Date().toISOString() }],
              metadata: { workspace: settings.slug, reference_code: 'DOC-104' },
            },
          },
        },
        null,
        2
      ),
    [isSchool, packs, profile.privacyLaw, settings.slug]
  );

  const handleQueuePack = (pack: EsignTemplatePack) => {
    const today = todayIso(0);
    onUpdateData((prev) => {
      const currentDocs =
        prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
      const refNum = 100 + currentDocs.length + 1;
      const record: DigitisedDocRecord = {
        id: uid('doc'),
        referenceCode: `DOC-${refNum}`,
        title: pack.title,
        category: pack.category,
        linkedName: `${pack.department} template`,
        sourceFormat: 'E-sign form',
        recommendedTool: 'DocuSeal',
        status: 'awaiting_signature',
        retentionNote: `Multi-party flow: ${pack.signers}. Fields: ${pack.tags.join(' ')}. Self-hosted audit trail under ${profile.privacyLaw}.`,
        createdAt: today,
      };
      return { ...prev, docs: [record, ...currentDocs] };
    });
    setAddedPackId(pack.id);
    window.setTimeout(() => setAddedPackId((c) => (c === pack.id ? null : c)), 2500);
    onNotify(`Queued "${pack.title}" in the document register for DocuSeal.`);
  };

  const handleExportBulkCsv = (pack: EsignTemplatePack) => {
    const header = ['name', 'phone', 'role', 'reference', 'template'];
    let rows: string[][] = [];

    if (pack.audience === 'learners') {
      rows = data.learners.map((l) => [
        l.payerName || l.fullName,
        l.payerPhone || '',
        'Parent / Guardian',
        l.fullName,
        pack.title,
      ]);
    } else if (pack.audience === 'clients') {
      rows = data.clients.map((c) => [c.fullName, c.phone || '', 'Client', c.id, pack.title]);
    } else if (pack.audience === 'renters') {
      rows = data.staff
        .filter((s) => s.arrangement === 'chair_renter')
        .map((s) => [s.name, s.paymentHandle || '', 'Independent Stylist', s.chairLabel || s.name, pack.title]);
    } else {
      rows = data.staff.map((s) => [s.name, '', s.role || 'Staff', s.id, pack.title]);
    }

    if (rows.length === 0) {
      rows = [
        [
          isSchool ? 'Sample Parent Name' : 'Sample Recipient',
          profile.phonePlaceholder,
          pack.signers.split('→')[0].replace(/^\d+\.\s*/, '').trim(),
          'REF-001',
          pack.title,
        ],
      ];
    }

    const csv = [
      header.join(','),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const filename = `docuseal-bulk-${pack.id}-${todayIso(0)}.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8;');
    onNotify(`Exported DocuSeal bulk-send CSV (${rows.length} row${rows.length === 1 ? '' : 's'}).`);
  };

  const handleCopyWebhook = () => {
    navigator.clipboard?.writeText(webhookSpec).catch(() => {});
    setCopiedId('webhook');
    window.setTimeout(() => setCopiedId(null), 2000);
    onNotify('Copied DocuSeal → n8n webhook specification.');
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <FileSignature className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              DocuSeal e-sign packs &amp; bulk dispatch
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Multi-party signing templates &amp; bulk dispatch ({profile.privacyLaw} ready).{' '}
              {onOpenBilling ? (
                <button
                  type="button"
                  onClick={onOpenBilling}
                  className={`font-medium hover:underline cursor-pointer ${
                    addonActive ? 'text-[#0F5C4D]' : 'text-[#475569]'
                  }`}
                >
                  {addonActive
                    ? `Active · ${(settings.docusealCredits ?? 0).toLocaleString()} credits · ${formatWalletMoney(esignRate, settings.country)}/doc`
                    : `Optional · ${formatWalletMoney(addonPlan.monthlyPrice[settings.country], settings.country)}/mo · ${(settings.docusealCredits ?? 0).toLocaleString()} credits`}
                </button>
              ) : (
                <span className="font-mono-num">
                  {formatWalletMoney(esignRate, settings.country)}/signed API doc
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowWebhook((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Webhook className="w-3.5 h-3.5 text-[#0F5C4D]" />
            {showWebhook ? 'Hide webhook' : 'Webhook / n8n'}
          </button>
          <a
            href={
              isSchool
                ? 'https://www.docuseal.com/solutions/education'
                : 'https://www.docuseal.com'
            }
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1"
          >
            DocuSeal guide
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {packs.map((pack) => {
            const added = addedPackId === pack.id;
            return (
              <div
                key={pack.id}
                className="border border-[#E4E7EC] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#0F5C4D]">
                      {pack.department}
                    </span>
                    <span className="text-[11px] text-[#64748B] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {pack.signers.split('→').length} signer{pack.signers.includes('→') ? 's' : ''}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{pack.title}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{pack.description}</p>
                  <p className="text-[11px] text-[#64748B]">
                    <strong className="text-[#0F172A]">Flow:</strong> {pack.signers}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {pack.tags.map((tag) => (
                      <code
                        key={tag}
                        className="px-1.5 py-0.5 text-[11px] font-mono-num bg-[#F7F8FA] border border-[#E4E7EC] rounded text-[#475569]"
                      >
                        {tag}
                      </code>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => handleQueuePack(pack)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {added ? 'Added to register' : 'Add to register'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportBulkCsv(pack)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    title="Download CSV ready for DocuSeal bulk send"
                  >
                    <Download className="w-3.5 h-3.5 text-[#64748B]" />
                    Bulk send CSV
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Prototype note: DocuSeal templates and CSV exports prepare your pack locally. Connect your self-hosted DocuSeal server URL inside n8n to dispatch live e-signature links and automatically mark records as signed.
        </p>

        {showWebhook && (
          <div className="border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#0F172A]">
                DocuSeal <code className="font-mono-num">form.completed</code> → n8n → OmniGrow webhook blueprint
              </span>
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'webhook' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedId === 'webhook' ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono-num text-[#334155] bg-[#FAFAFA] overflow-x-auto max-h-64">
              {webhookSpec}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
