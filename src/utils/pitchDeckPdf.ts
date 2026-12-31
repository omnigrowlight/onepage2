import { jsPDF } from 'jspdf';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import {
  DIGITISATION_PACK_PRICES,
  SALON_PRICING,
  SCHOOL_PRICE_BANDS,
  SETUP_PACK_PRICES,
  getSalonMonthlyPrice,
} from '../data/plansConfig';
import type { OmniGrowData } from '../types/omnigrow';

export interface PitchSlideData {
  index: number;
  kicker: string;
  title: string;
  subtitle?: string;
  theme: 'dark' | 'light' | 'accent';
  bullets?: { heading: string; detail: string }[];
  metrics?: { label: string; value: string; note?: string }[];
  columns?: { title: string; items: string[] }[];
  footerNote?: string;
}

export function buildPitchSlides(data: OmniGrowData): PitchSlideData[] {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const country = settings.country;
  const profile = COUNTRY_PROFILES[country];
  const setupFee = SETUP_PACK_PRICES[settings.sector][country];
  const digitiseFee = DIGITISATION_PACK_PRICES[country];
  const monthlyBase = isSchool
    ? SCHOOL_PRICE_BANDS[1].monthly[country]
    : getSalonMonthlyPrice(3, country);
  const wedge10Upfront = (setupFee + digitiseFee) * 10;
  const wedge10Mrr = monthlyBase * 10;
  const wedge25Mrr = monthlyBase * 25;
  const today = new Date().toISOString().slice(0, 10);

  return [
    {
      index: 1,
      kicker: `Investor & Partner Deck · ${profile.label} (${profile.currencyCode})`,
      title: 'OmniGrow',
      subtitle:
        'Intake-first CRM, fee billing, WordPress + WooCommerce websites, and AI document workflows for African schools and salons.',
      theme: 'dark',
      metrics: [
        { label: 'Focus markets', value: 'ZA & UG', note: 'POPIA & Uganda DPPA ready' },
        { label: 'Vertical wedges', value: '2', note: 'Schools & Salons' },
        { label: 'Prepared for', value: settings.businessName, note: today },
      ],
      footerNote: 'OmniGrow Platform Overview · Direct Payments · Zero Platform Lock-In',
    },
    {
      index: 2,
      kicker: '01. The Problem',
      title: 'Small schools and salons run on WhatsApp chaos and disconnected tools.',
      theme: 'light',
      bullets: [
        {
          heading: 'Enquiries leak across WhatsApp & paper',
          detail: 'Staff retype parent enrolment forms and salon bookings from screenshots, notebooks, and chats.',
        },
        {
          heading: 'Cash-flow & fee follow-ups take hours',
          detail: 'Part payments, EFT references, Mobile Money proofs, and chair rent live in spreadsheets with no audit trail.',
        },
        {
          heading: 'Websites and back-office don’t talk',
          detail: 'Agencies sell static WordPress brochures that never feed CRM leads, deposits, or Moodle courses.',
        },
        {
          heading: 'Compliance & paper overload',
          detail: 'Birth certificates, waivers, and supplier invoices sit in physical cabinets instead of searchable, consented archives.',
        },
      ],
      footerNote: 'Target: Independent crèches, primary schools, and multi-chair salons across South Africa & Uganda',
    },
    {
      index: 3,
      kicker: '02. The Solution',
      title: 'One linked record from public web form to paid receipt and archive.',
      subtitle:
        'Every form submission becomes a CRM record, invoice draft or booking slot, linked document, and WhatsApp follow-up.',
      theme: 'light',
      columns: [
        {
          title: 'Front door (Web & Intake)',
          items: [
            'Portal-aligned WordPress + WooCommerce theme (.zip)',
            'Custom Form Designer with extra & conditional fields',
            'AI document upload auto-fills forms from IDs or receipts',
            'Instant WhatsApp & QR share links for walk-ins',
          ],
        },
        {
          title: 'Core Ledger (OmniGrow CRM)',
          items: [
            'Schools: Learners, guardians, terms, fees & credit notes',
            'Salons: Clients, diaries, working days & chair rent',
            'Accounts Payable: Supplier bills, approvals & receipts',
            'Role-based portals: Owner, manager, clerk, staff & parent',
          ],
        },
        {
          title: 'Docs, AI & Automation',
          items: [
            'Papermerge OCR archive & DocuSeal e-sign packs',
            'BookStack SOPs & handbooks for non-technical teams',
            'Gemini-powered OCR extraction & operational briefings',
            'n8n webhooks to Moodle LMS & WooCommerce',
          ],
        },
      ],
    },
    {
      index: 4,
      kicker: '03. Product Snapshot',
      title: `Live workspace metrics: ${settings.businessName}`,
      subtitle: `Current ${isSchool ? 'school' : 'salon'} configuration in ${profile.label} (${profile.currencyCode}).`,
      theme: 'light',
      metrics: isSchool
        ? [
            { label: 'Learners in CRM', value: String(data.learners.length), note: `${data.guardians.length} guardians linked` },
            { label: 'Grades & classes', value: String(data.grades.length), note: `${data.feePlans.length} fee plans` },
            { label: 'Fee invoices', value: String(data.invoices.length), note: `${data.bills?.length ?? 0} AP supplier bills` },
            { label: 'Document entries', value: String(data.docs?.length ?? 0), note: 'Papermerge / DocuSeal / BookStack' },
          ]
        : [
            { label: 'Clients in CRM', value: String(data.clients.length), note: `${data.bookings.length} bookings logged` },
            { label: 'Services & menu', value: String(data.services.length), note: `${data.staff.length} stylists / chairs` },
            { label: 'AP supplier bills', value: String(data.bills?.length ?? 0), note: 'Approval workflow ready' },
            { label: 'Document entries', value: String(data.docs?.length ?? 0), note: 'Waivers, OCR & SOPs' },
          ],
      bullets: [
        {
          heading: 'Direct-to-bank payments',
          detail: `Fees and deposits settle directly into the ${isSchool ? 'school' : 'salon'} bank or Mobile Money account — zero payout delays.`,
        },
        {
          heading: 'Modular workspace presets',
          detail: 'Start with Essentials (Intake + CRM + Billing), then switch on Bills/AP, Docs/AI, and Website/Woo as teams mature.',
        },
      ],
    },
    {
      index: 5,
      kicker: '04. WordPress & WooCommerce Ecosystem',
      title: 'Tenants own their site & storefront. OmniGrow stays the source of truth.',
      theme: 'light',
      bullets: [
        {
          heading: 'Installable portal-aligned theme (.zip)',
          detail: 'Generated with matching Bricolage/DM Sans/IBM Plex Mono tokens, WooCommerce shop/cart/checkout styling, and [omnigrow_enquiry].',
        },
        {
          heading: 'Signed server-to-server webhooks',
          detail: 'Paid WooCommerce orders (uniforms, application fees, booking deposits, chair rent) verify HMAC-SHA256 & idempotent order IDs.',
        },
        {
          heading: 'Automated Enhance + WP-CLI provisioning',
          detail: 'Domain search, PHP 8.3 hosting, SSL, DNS records, WordPress core, and starter theme deploy cleanly via worker scripts.',
        },
      ],
      metrics: [
        { label: 'WP compatibility', value: '6.2–6.7', note: 'theme.json v2 + classic Woo' },
        { label: 'Payment model', value: 'Direct', note: 'EFT, Yoco, PayFast, pawaPay' },
        { label: 'API key posture', value: 'Server-only', note: 'No tokens in browser JS' },
      ],
    },
    {
      index: 6,
      kicker: '05. Business Model & Pricing',
      title: `Four stacked revenue layers localized for ${profile.label}.`,
      theme: 'accent',
      columns: [
        {
          title: '1. Free Wedge & Pilot',
          items: [
            `Free cap: ${formatMoney(0, country)}/mo (up to 30 records)`,
            '90-day full-access Pilot for 3–5 anchor clients',
            'Converts after real value & term-end billing',
          ],
        },
        {
          title: '2. Once-Off Setup Pack',
          items: [
            `Launch setup: ${formatMoney(setupFee, country)}`,
            `Paper-to-digital OCR pack: ${formatMoney(digitiseFee, country)}`,
            'Covers domain, WP/Woo install & CSV import',
          ],
        },
        {
          title: '3. Recurring + Usage Wallet',
          items: [
            isSchool
              ? `Schools: ${formatMoney(SCHOOL_PRICE_BANDS[1].monthly[country], country)}–${formatMoney(SCHOOL_PRICE_BANDS[3].monthly[country], country)}/mo`
              : `Salons: ${formatMoney(SALON_PRICING.baseMonthly[country], country)} (2 chairs) + ${formatMoney(SALON_PRICING.extraChairMonthly[country], country)}/chair`,
            'Prepaid wallet: OCR, DocuSeal API, WA API',
            'Add-on retainers: Papermerge, DocuSeal, BookStack',
          ],
        },
      ],
    },
    {
      index: 7,
      kicker: '06. Narrow-First Unit Economics',
      title: 'Cash-positive from the first 10 paying accounts.',
      subtitle: `Illustrative ${profile.currencyCode} gross projection before hosting and wholesale WhatsApp/DocuSeal pass-through costs.`,
      theme: 'light',
      metrics: [
        { label: '10-client setup cash', value: formatMoney(wedge10Upfront, country), note: 'Setup + digitisation pack' },
        { label: '10-client MRR', value: formatMoney(wedge10Mrr, country), note: 'Base recurring tier' },
        { label: '25-client MRR', value: formatMoney(wedge25Mrr, country), note: 'Before add-on retainers' },
        { label: 'Year 1 (10 clients)', value: formatMoney(wedge10Upfront + wedge10Mrr * 12, country), note: 'Upfront + 12 months' },
      ],
      bullets: [
        {
          heading: 'Why charge setup upfront?',
          detail: 'Funds domain registration, onboarding labour, spreadsheet cleaning, and initial document scanning immediately.',
        },
        {
          heading: 'High-margin usage expansions',
          detail: 'Every term-end fee run, consent pack, and bill scan pulls naturally from the tenant’s prepaid credit wallet.',
        },
      ],
    },
    {
      index: 8,
      kicker: '07. Architecture & Security Moat',
      title: 'Built for multi-tenant compliance, low bandwidth, and zero vendor lock-in.',
      theme: 'light',
      columns: [
        {
          title: 'Backend Core',
          items: [
            'Multi-tenant relational ledger (PostgreSQL / MySQL)',
            'Row-level tenant scoping & 4-role RBAC',
            'Idempotent webhook inbox (HMAC-SHA256 verified)',
            'OpenAPI 3.1 REST contracts & audit logs',
          ],
        },
        {
          title: 'Privacy & Trust',
          items: [
            `${profile.privacyLaw} consent timestamps on every intake`,
            'Human-in-the-loop review on AI OCR & bill flags',
            'Zero API keys or secrets exposed in client JS',
            'One-click JSON workspace backup & CSV exports',
          ],
        },
        {
          title: 'Connected Open Stack',
          items: [
            'Enhance API + WP-CLI for isolated hosting',
            'Papermerge 3.x (OCR archive) & BookStack (SOPs)',
            'DocuSeal (WhatsApp e-sign) & n8n (automation)',
            'Moodle LMS enrolment sync on paid fees',
          ],
        },
      ],
    },
    {
      index: 9,
      kicker: '08. 90-Day Go-To-Market Plan',
      title: 'Prove the wedge locally, then automate provisioning.',
      theme: 'light',
      columns: [
        {
          title: 'Days 1–30: Validate',
          items: [
            'Onboard 3–5 anchor pilot clients in one city',
            'Migrate CSV lists & deploy portal WP themes',
            'Capture weekly usage feedback & case studies',
          ],
        },
        {
          title: 'Days 31–60: Monetize',
          items: [
            'Charge setup + digitisation pack for next 5 clients',
            'Ship WhatsApp API bundles & DocuSeal packs',
            'Wire WooCommerce webhooks to production API',
          ],
        },
        {
          title: 'Days 61–90: Scale',
          items: [
            'Automate Enhance + WP-CLI worker provisioning',
            'Activate reseller referral loop with local IT agents',
            'Convert initial pilots to annual/monthly retainers',
          ],
        },
      ],
    },
    {
      index: 10,
      kicker: '09. Next Steps',
      title: 'Ready to launch our first cohort.',
      subtitle:
        'Full WordPress + WooCommerce theme package, interactive CRM workspace, AI OCR pipeline, and backend engineering specification are built and ready for pilot deployment.',
      theme: 'dark',
      metrics: [
        { label: 'Workspace', value: settings.businessName, note: `${profile.label} (${profile.currencyCode})` },
        { label: 'Direct contact', value: settings.whatsappNumber, note: settings.businessEmail || 'WhatsApp Business' },
        { label: 'Deliverables ready', value: '4 Core Kits', note: 'CRM · WP Theme · Pitch PDF · API Docs' },
      ],
      footerNote: 'Thank you · Built with OmniGrow',
    },
  ];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function downloadPitchDeckPdf(data: OmniGrowData): string {
  const slides = buildPitchSlides(data);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [297, 167],
  });

  const W = 297;
  const H = 167;
  const margin = 18;
  const accent: [number, number, number] = [15, 92, 77]; // #0F5C4D
  const ink: [number, number, number] = [15, 23, 42]; // #0F172A
  const muted: [number, number, number] = [100, 116, 139]; // #64748B
  const secondary: [number, number, number] = [71, 85, 105]; // #475569
  const canvas: [number, number, number] = [247, 248, 250]; // #F7F8FA
  const line: [number, number, number] = [228, 231, 236]; // #E4E7EC

  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage([W, H], 'landscape');

    // Background
    if (slide.theme === 'dark') {
      doc.setFillColor(...ink);
      doc.rect(0, 0, W, H, 'F');
    } else if (slide.theme === 'accent') {
      doc.setFillColor(...accent);
      doc.rect(0, 0, W, H, 'F');
    } else {
      doc.setFillColor(...canvas);
      doc.rect(0, 0, W, H, 'F');
    }

    const isDark = slide.theme === 'dark' || slide.theme === 'accent';
    const titleColor: [number, number, number] = isDark ? [255, 255, 255] : ink;
    const bodyColor: [number, number, number] = isDark ? [226, 232, 240] : secondary;
    const kickerColor: [number, number, number] =
      slide.theme === 'dark'
        ? [110, 231, 183]
        : slide.theme === 'accent'
        ? [209, 250, 229]
        : accent;

    // Top accent bar on light slides
    if (!isDark) {
      doc.setFillColor(...accent);
      doc.rect(0, 0, W, 2.2, 'F');
    }

    // Kicker
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...kickerColor);
    doc.text(slide.kicker, margin, 19);

    // Slide counter top-right
    doc.setFont('courier', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...(isDark ? ([148, 163, 184] as [number, number, number]) : muted));
    doc.text(`${String(slide.index).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`, W - margin, 19, {
      align: 'right',
    });

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(slide.index === 1 ? 42 : 24);
    doc.setTextColor(...titleColor);
    const titleLines = doc.splitTextToSize(slide.title, W - margin * 2);
    doc.text(titleLines, margin, slide.index === 1 ? 46 : 34);
    let cursorY = (slide.index === 1 ? 46 : 34) + titleLines.length * (slide.index === 1 ? 15 : 10);

    // Subtitle
    if (slide.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(slide.index === 1 ? 14 : 11);
      doc.setTextColor(...bodyColor);
      const subLines = doc.splitTextToSize(slide.subtitle, W - margin * 2 - 20);
      doc.text(subLines, margin, cursorY + 4);
      cursorY += subLines.length * 6 + 10;
    } else {
      cursorY += 6;
    }

    // Metrics strip
    if (slide.metrics && slide.metrics.length > 0) {
      const n = slide.metrics.length;
      const gap = 5;
      const cardW = (W - margin * 2 - gap * (n - 1)) / n;
      const cardH = 30;
      const y = slide.index === 1 || slide.index === 10 ? 108 : cursorY;

      slide.metrics.forEach((m, i) => {
        const x = margin + i * (cardW + gap);
        if (isDark) {
          doc.setFillColor(30, 41, 59);
          doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'F');
        } else {
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(...line);
          doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...(isDark ? ([148, 163, 184] as [number, number, number]) : muted));
        doc.text(m.label, x + 5, y + 8);

        doc.setFont('courier', 'bold');
        doc.setFontSize(m.value.length > 14 ? 11.5 : 14);
        doc.setTextColor(...titleColor);
        const valText = m.value.length > 22 ? `${m.value.slice(0, 21)}…` : m.value;
        doc.text(valText, x + 5, y + 17.5);

        if (m.note) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(...(isDark ? ([203, 213, 225] as [number, number, number]) : muted));
          doc.text(m.note.slice(0, 32), x + 5, y + 25);
        }
      });

      cursorY = y + cardH + 9;
    }

    // Columns
    if (slide.columns && slide.columns.length > 0) {
      const n = slide.columns.length;
      const gap = 6;
      const colW = (W - margin * 2 - gap * (n - 1)) / n;
      const colH = Math.max(58, H - cursorY - 22);

      slide.columns.forEach((col, i) => {
        const x = margin + i * (colW + gap);
        if (slide.theme === 'accent') {
          doc.setFillColor(...hexToRgb('#0B4A3E'));
          doc.roundedRect(x, cursorY, colW, colH, 3, 3, 'F');
        } else {
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(...line);
          doc.roundedRect(x, cursorY, colW, colH, 3, 3, 'FD');
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(...titleColor);
        doc.text(col.title, x + 6, cursorY + 11);

        doc.setDrawColor(...(slide.theme === 'accent' ? ([45, 130, 110] as [number, number, number]) : line));
        doc.line(x + 6, cursorY + 15, x + colW - 6, cursorY + 15);

        let iy = cursorY + 23;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(...bodyColor);
        col.items.forEach((item) => {
          const wrapped = doc.splitTextToSize(`• ${item}`, colW - 12);
          doc.text(wrapped, x + 6, iy);
          iy += wrapped.length * 4.8 + 3;
        });
      });
    }

    // Bullets grid (2x2 or stacked)
    if (slide.bullets && slide.bullets.length > 0 && !slide.columns) {
      const useTwoCols = slide.bullets.length >= 4;
      const gap = 6;
      const cardW = useTwoCols ? (W - margin * 2 - gap) / 2 : W - margin * 2;
      const rowH = useTwoCols ? 36 : 23;

      slide.bullets.forEach((b, i) => {
        const colIdx = useTwoCols ? i % 2 : 0;
        const rowIdx = useTwoCols ? Math.floor(i / 2) : i;
        const x = margin + colIdx * (cardW + gap);
        const y = cursorY + rowIdx * (rowH + 5);

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...line);
        doc.roundedRect(x, y, cardW, rowH, 2.5, 2.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(...ink);
        doc.text(b.heading, x + 6, y + 9);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...secondary);
        const detailLines = doc.splitTextToSize(b.detail, cardW - 12);
        doc.text(detailLines, x + 6, y + 16);
      });
    }

    // Footer
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...(isDark ? ([148, 163, 184] as [number, number, number]) : muted));
    doc.text(slide.footerNote ?? `OmniGrow · ${data.settings.businessName}`, margin, H - 9);
    doc.text('Confidential Overview', W - margin, H - 9, { align: 'right' });
  });

  const filename = `OmniGrow-Pitch-Deck-${data.settings.slug}.pdf`;
  doc.save(filename);
  return filename;
}
