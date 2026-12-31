import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { ADDON_PLANS, formatWalletMoney, getEnabledAddons } from '../data/addonPricing';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import { createDefaultDocs, downloadTextFile, todayIso, uid } from '../store/storage';
import type { DigitisedDocRecord, OmniGrowData } from '../types/omnigrow';
import { SelfHostedDocsPanel } from './SelfHostedDocsPanel';

interface BookStackPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onOpenBilling?: () => void;
}

interface BookBlueprint {
  id: string;
  shelf: string;
  title: string;
  accessRole: string;
  chapters: string[];
  summary: string;
  markdownBody: (businessName: string, privacyLaw: string, currencyCode: string) => string;
}

const SCHOOL_BOOKS: BookBlueprint[] = [
  {
    id: 'school-parent-handbook',
    shelf: 'School Operations',
    title: 'Parent & Learner Handbook',
    accessRole: 'Public / Parents (read-only)',
    chapters: ['Term dates & hours', 'Uniform & stationery', 'Drop-off & pick-up', 'Communication rules'],
    summary:
      'Shareable guide reducing repetitive WhatsApp questions for enrolled families and new applicants.',
    markdownBody: (businessName, privacyLaw) => `# Parent & Learner Handbook — ${businessName}

## 1. Term Dates & Daily Hours
- Arrival window: [Insert morning drop-off time]
- Dismissal window: [Insert afternoon pick-up time]
- Late collection policy: [Insert fee or contact procedure]

## 2. Uniform, Stationery & Meals
- Required uniform items: [List items]
- Stationery pack list: [Link or attach PDF]

## 3. Attendance & Communication
- Report absences via WhatsApp before [Insert cut-off time].
- Official notices are shared through our parent link and enrolment email.

## 4. Privacy & Records
- Learner and guardian records are handled under **${privacyLaw}**.
`,
  },
  {
    id: 'school-finance-sop',
    shelf: 'Finance & Admin',
    title: 'Fee Billing & Bills/AP Playbook',
    accessRole: 'Bursar / Manager & Owner only',
    chapters: ['Fee schedules & invoicing', 'WhatsApp reminder cadence', 'Supplier bill capture (OCR)', 'Approval separation rules'],
    summary:
      'Internal finance SOP linking fee receivables, automated WhatsApp reminders, and two-role supplier bill approval.',
    markdownBody: (businessName, _privacyLaw, currencyCode) => `# Fee Billing & Bills/AP Playbook — ${businessName}

## 1. Accounts Receivable (Fees)
- Generate termly or monthly invoices in OmniGrow (${currencyCode}).
- Record part payments with EFT, Cash, or Mobile Money references.
- Send WhatsApp fee reminders in order: 3 days before due → 1 day overdue → 14 days → 30 days.
- Never suspend a learner automatically over unpaid fees without owner review.

## 2. Accounts Payable (Suppliers & Expenses)
1. Scan every supplier invoice or receipt in **Docs, OCR & signing**.
2. Verify supplier name, invoice ref, tax/VAT, and total before saving.
3. For supplier bills, the **Front desk / Clerk** captures and a **Bursar / Owner** approves before payment.
4. Petty cash / paid receipts can be logged directly as **Direct expenses**.
`,
  },
  {
    id: 'school-safeguarding-sop',
    shelf: 'Staff & HR',
    title: 'Staff Onboarding & Safeguarding SOP',
    accessRole: 'All Staff (read), Principal (edit)',
    chapters: ['First-week checklist', 'Safeguarding & emergencies', 'Incident reporting', 'Data handling'],
    summary:
      'Essential procedures for teachers and front-desk staff covering emergencies, consent checks, and record privacy.',
    markdownBody: (businessName, privacyLaw) => `# Staff Onboarding & Safeguarding SOP — ${businessName}

## 1. First-Week Checklist
- Sign employment contract & safeguarding acknowledgement via **DocuSeal**.
- Review emergency assembly points and first-aid kit location.

## 2. Learner Consent & Privacy
- Collect only minimum required personal fields under **${privacyLaw}**.
- Store signed trip slips, medical releases, and birth certificates in **Papermerge / DocuSeal** — never personal phone galleries.

## 3. Incident Reporting
- Record incidents the same day and notify leadership immediately.
`,
  },
];

const SALON_BOOKS: BookBlueprint[] = [
  {
    id: 'salon-service-book',
    shelf: 'Salon Operations',
    title: 'Service Menu, Pricing & Hygiene Book',
    accessRole: 'All Stylists (read), Owner (edit)',
    chapters: ['Service durations & deposits', 'Patch-test & allergy checks', 'Opening / closing checklist', 'Sanitation SOP'],
    summary:
      'Single source of truth for treatments, prep times, patch-test rules, and daily chair sanitation.',
    markdownBody: (businessName, privacyLaw, currencyCode) => `# Service Menu & Hygiene SOP — ${businessName}

## 1. Bookings & Deposits (${currencyCode})
- Clients select their stylist's working days using the public booking link.
- Confirm patch-test and allergy consent waivers via **DocuSeal** prior to colour or chemical work.

## 2. Opening & Closing Checklist
- Sanitise stations, tools, basins, and waiting area before first appointment.
- Record end-of-day stock usage and scan cash receipts into **Bills & AP**.

## 3. Client Privacy
- Store client contact details and allergy notes strictly under **${privacyLaw}**.
`,
  },
  {
    id: 'salon-chair-rules',
    shelf: 'Salon Operations',
    title: 'Chair-Rental & House Rules',
    accessRole: 'Independent Stylists & Owner',
    chapters: ['Working days & chair swap', 'Rent due dates', 'Direct client payments', 'Client ownership'],
    summary:
      'Clear written rules preventing rent disputes, double-booked chairs, and confusion over who owns each client.',
    markdownBody: (businessName, _privacyLaw, currencyCode) => `# Chair-Rental & House Rules — ${businessName}

## 1. Roles & Ownership
- **Stylist:** Manages own diary, clients, and keeps direct client payments/deposits.
- **Salon Owner:** Manages chairs, working days, and collects chair rent (${currencyCode}).

## 2. Chair Rent & Schedule
- Rent due cadence follows each renter's signed **DocuSeal** Chair-Renter Agreement.
- Off-day changes must be updated in the Chairs & rent schedule ahead of time.
`,
  },
  {
    id: 'salon-expenses-sop',
    shelf: 'Finance & Admin',
    title: 'Stock Ordering, Expenses & AP Guide',
    accessRole: 'Reception / Manager & Owner only',
    chapters: ['Supplier reordering', 'Scanning receipts (OCR)', 'Approval separation', 'Commission reconciliation'],
    summary:
      'How to scan hair/nail supplier invoices, separate expense capture from approval, and reconcile stylist payouts.',
    markdownBody: (businessName, _privacyLaw, currencyCode) => `# Stock Ordering & AP Guide — ${businessName}

## 1. Supplier Bills & Receipts (${currencyCode})
1. Scan every supplier invoice or cash receipt in **Docs, OCR & signing**.
2. Verify vendor, invoice reference, VAT/tax, and total amount.
3. Unpaid supplier invoices require second-role approval inside **Bills & AP** before EFT/Mobile Money payout.

## 2. Commissions & Chair Rent
- Commission stylists are calculated on money actually received.
- Chair renters are tracked separately in **Chairs & rent**.
`,
  },
];

export const BookStackPanel: React.FC<BookStackPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
  onOpenBilling,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const addonActive = getEnabledAddons(data).bookstack;
  const addonPlan = ADDON_PLANS.find((p) => p.key === 'bookstack')!;
  const books = isSchool ? SCHOOL_BOOKS : SALON_BOOKS;

  const [showApiSeed, setShowApiSeed] = useState(false);
  const [copiedApi, setCopiedApi] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const apiSeedJson = useMemo(
    () =>
      JSON.stringify(
        {
          target: 'https://docs.yourdomain.com/api',
          auth: 'Authorization: Token <BOOKSTACK_TOKEN_ID>:<BOOKSTACK_TOKEN_SECRET>',
          tenant: { name: settings.businessName, slug: settings.slug, privacyLaw: profile.privacyLaw },
          shelves: Array.from(new Set(books.map((b) => b.shelf))).map((shelfName) => ({
            endpoint: 'POST /api/shelves',
            name: shelfName,
            books: books
              .filter((b) => b.shelf === shelfName)
              .map((b) => ({
                endpoint: 'POST /api/books',
                name: b.title,
                description: b.summary,
                role_access: b.accessRole,
                chapters: b.chapters.map((ch) => ({
                  endpoint: 'POST /api/chapters',
                  name: ch,
                })),
              })),
          })),
          export_formats: ['pdf', 'html', 'markdown', 'plaintext', 'zip'],
        },
        null,
        2
      ),
    [books, profile.privacyLaw, settings.businessName, settings.slug]
  );

  const handleQueueBook = (book: BookBlueprint) => {
    const today = todayIso(0);
    onUpdateData((prev) => {
      const currentDocs =
        prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
      const refNum = 100 + currentDocs.length + 1;
      const record: DigitisedDocRecord = {
        id: uid('doc'),
        referenceCode: `DOC-${refNum}`,
        title: book.title,
        category: 'Policy / Handbook',
        linkedName: `Shelf: ${book.shelf}`,
        sourceFormat: 'PDF upload',
        recommendedTool: 'BookStack',
        status: 'to_scan',
        retentionNote: `BookStack hierarchy: ${book.shelf} → ${book.title} (${book.chapters.length} chapters). Access: ${book.accessRole}.`,
        createdAt: today,
      };
      return { ...prev, docs: [record, ...currentDocs] };
    });
    setAddedId(book.id);
    window.setTimeout(() => setAddedId((c) => (c === book.id ? null : c)), 2500);
    onNotify(`Added "${book.title}" to the register for BookStack.`);
  };

  const handleDownloadMarkdown = (book: BookBlueprint) => {
    const md = book.markdownBody(settings.businessName, profile.privacyLaw, profile.currencyCode);
    const filename = `${book.id}-${todayIso(0)}.md`;
    downloadTextFile(filename, md, 'text/markdown;charset=utf-8;');
    onNotify(`Downloaded ${filename} (ready for BookStack Markdown import).`);
  };

  const handleCopyApiSeed = () => {
    navigator.clipboard?.writeText(apiSeedJson).catch(() => {});
    setCopiedApi(true);
    window.setTimeout(() => setCopiedApi(false), 2000);
    onNotify('Copied BookStack REST API seed blueprint.');
  };

  return (
    <>
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BookOpen className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              BookStack handbooks &amp; SOP library
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              <strong className="text-[#0F172A]">Shelf → Book → Chapter → Page</strong> manual with RBAC &amp; Markdown exports.{' '}
              {onOpenBilling ? (
                <button
                  type="button"
                  onClick={onOpenBilling}
                  className={`font-medium hover:underline cursor-pointer ${
                    addonActive ? 'text-[#0F5C4D]' : 'text-[#475569]'
                  }`}
                >
                  {addonActive
                    ? 'Add-on active (flat fee)'
                    : `Optional add-on · ${formatWalletMoney(addonPlan.monthlyPrice[settings.country], settings.country)}/mo`}
                </button>
              ) : (
                <span className="font-mono-num">
                  Optional · {formatWalletMoney(addonPlan.monthlyPrice[settings.country], settings.country)}/mo
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowApiSeed((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#0F5C4D]" />
            {showApiSeed ? 'Hide API seed' : 'REST API seed'}
          </button>
          <a
            href="https://www.bookstackapp.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1"
          >
            BookStack site
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {books.map((book) => {
            const added = addedId === book.id;
            return (
              <div
                key={book.id}
                className="border border-[#E4E7EC] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-[#0F5C4D]">
                    Shelf: {book.shelf}
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{book.title}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{book.summary}</p>
                  <div className="space-y-1 pt-1">
                    <p className="text-[11px] font-medium text-[#64748B]">Starter chapters:</p>
                    <ul className="text-xs text-[#475569] space-y-0.5 list-disc pl-4">
                      {book.chapters.map((ch) => (
                        <li key={ch}>{ch}</li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-[11px] text-[#64748B] pt-1">
                    <strong className="text-[#0F172A]">Access:</strong> {book.accessRole}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => handleQueueBook(book)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {added ? 'Added' : 'Add to register'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadMarkdown(book)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#64748B]" />
                    Starter .md
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          BookStack supports WYSIWYG and Markdown editing, diagrams.net flowcharts, reusable page templates, granular RBAC overrides per shelf/book/page, and exports to PDF, HTML, Markdown, Plain Text, and portable ZIP.
        </p>

        {showApiSeed && (
          <div className="border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#0F172A]">
                BookStack REST API tenant seed blueprint (<code className="font-mono-num">/api/shelves</code>, <code className="font-mono-num">/api/books</code>, <code className="font-mono-num">/api/chapters</code>)
              </span>
              <button
                type="button"
                onClick={handleCopyApiSeed}
                className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedApi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedApi ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono-num text-[#334155] bg-[#FAFAFA] overflow-x-auto max-h-64">
              {apiSeedJson}
            </pre>
          </div>
        )}
      </div>
    </div>
    <div className="mt-5">
      <SelfHostedDocsPanel data={data} onNotify={onNotify} />
    </div>
    </>
  );
};
