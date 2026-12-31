import { jsPDF } from 'jspdf';

export interface ApiEndpointDoc {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  auth: string;
  summary: string;
  bodyHint?: string;
}

export interface DbTableDoc {
  name: string;
  purpose: string;
  keyColumns: string;
  indexes: string;
}

export const SYSTEM_BOUNDARIES = [
  {
    layer: 'WordPress Frontend',
    owns: 'Marketing pages, SEO, news/blog, [omnigrow_enquiry] shortcode, custom logo & public theme.',
    doesNotOwn: 'Learner/client balances, invoice numbers, payment audit trail, API keys in JS.',
  },
  {
    layer: 'WooCommerce Checkout',
    owns: 'Online cart, card/EFT/Mobile Money checkout, retail stock & shipping, product SKUs.',
    doesNotOwn: 'Tuition ledgers, chair-renter ownership, role permissions (sends signed webhooks only).',
  },
  {
    layer: 'OmniGrow Core API',
    owns: 'Tenants, RBAC, CRM records, invoices/credit notes, chair rent, Bills/AP, wallet ledger, consent audit.',
    doesNotOwn: 'Static CMS page layout or raw card PAN data (gateways handle checkout).',
  },
  {
    layer: 'Connected Services',
    owns: 'Enhance (hosting/WP), Papermerge (OCR archive), DocuSeal (e-sign), BookStack (SOPs), n8n (workflows), Moodle (LMS).',
    doesNotOwn: 'Master tenant IDs — all external records link back to OmniGrow reference codes.',
  },
];

export const DB_TABLES: DbTableDoc[] = [
  {
    name: 'tenants',
    purpose: 'Multi-tenant organization root (school or salon).',
    keyColumns: 'id (uuid PK), slug (unique), sector (school|salon), country (ZA|UG), plan (free|pilot|salon|school), pilot_ends_at, estimated_size, launch_goal, wallet_balance_cents, wa_credits, docuseal_credits',
    indexes: 'UNIQUE(slug)',
  },
  {
    name: 'users & role_assignments',
    purpose: 'Staff authentication and 4-role RBAC scoped per tenant.',
    keyColumns: 'user_id, tenant_id, role (owner|manager|clerk|staff), password_hash, email, phone, active',
    indexes: 'UNIQUE(tenant_id, user_id), INDEX(email)',
  },
  {
    name: 'guardians & learners',
    purpose: 'School CRM master records with POPIA / Uganda DPPA consent timestamps.',
    keyColumns: 'id, tenant_id, full_name, external_id, dob, stage, payer_guardian_id, consent_captured, consent_law, consent_at, custom_fields (jsonb), attached_doc_refs (jsonb)',
    indexes: 'INDEX(tenant_id, stage), INDEX(tenant_id, normalized_phone)',
  },
  {
    name: 'enrolments, invoices, payments, credit_notes',
    purpose: 'Termly/monthly school fee ledger supporting part payments and reversals.',
    keyColumns: 'invoice_number (unique per tenant), learner_id, amount_due_cents, due_date, status (draft|sent|part_paid|paid), payment method/reference/date',
    indexes: 'UNIQUE(tenant_id, invoice_number), INDEX(tenant_id, status, due_date)',
  },
  {
    name: 'salon_clients, staff, bookings, chair_rent_payments',
    purpose: 'Salon CRM, stylist working days, direct deposits & chair rent ledger.',
    keyColumns: 'client_id, staff_id, chair_label, client_owner (salon|stylist), deposit_status, stage, rent_amount_cents',
    indexes: 'INDEX(tenant_id, date, staff_id)',
  },
  {
    name: 'payable_bills & digitised_docs',
    purpose: 'Accounts Payable approval queue linked to OCR / e-sign document register.',
    keyColumns: 'bill_number, supplier_name, amount_cents, status (pending_approval|approved|part_paid|paid), captured_by, approved_by, source_doc_ref, recommended_tool',
    indexes: 'UNIQUE(tenant_id, bill_number), UNIQUE(tenant_id, reference_code)',
  },
  {
    name: 'wallet_transactions',
    purpose: 'Immutable prepaid ledger for cash top-ups, WhatsApp bundles, DocuSeal & OCR deductions.',
    keyColumns: 'id, tenant_id, type (topup|usage), credit_pool (wallet|whatsapp|docuseal), amount_cents, credit_units, balance_after_cents, reference',
    indexes: 'INDEX(tenant_id, created_at DESC)',
  },
  {
    name: 'webhook_receipts & integration_events',
    purpose: 'Idempotent inbound webhook dedupe log + outbound n8n/Moodle outbox.',
    keyColumns: 'delivery_id (PK), source (woo|docuseal|wp), event_type, payload (jsonb), signature_valid, processed_at, status',
    indexes: 'UNIQUE(source, delivery_id), INDEX(tenant_id, status)',
  },
];

export const API_ENDPOINTS: ApiEndpointDoc[] = [
  { method: 'POST', path: '/api/v1/auth/login', auth: 'Public', summary: 'Exchange email/password for scoped session token (HttpOnly cookie or Sanctum/JWT bearer).' },
  { method: 'GET', path: '/api/v1/tenant/bootstrap', auth: 'Bearer (tenant)', summary: 'Returns settings, plan, enabled modules, role permissions, and active counts.' },
  { method: 'POST', path: '/api/v1/public/:slug/intake', auth: 'Public + Rate limit + Honeypot', summary: 'Accepts intake form + optional uploaded documents; creates CRM record, linked docs, and optional invoice draft.' },
  { method: 'POST', path: '/api/ocr-scan', auth: 'Bearer / Server proxy', summary: 'Proxies JPG/PNG/WebP/PDF base64 payload (≤10 MB) to Gemini Interactions API; returns structured JSON extraction.', bodyHint: '{ mimeType, base64Data, documentHint, sector, country }' },
  { method: 'POST', path: '/api/ai/workspace-action', auth: 'Bearer (manager+)', summary: 'Runs grounded briefings, follow-up drafts, doc triage, or bill audits against tenant snapshot.' },
  { method: 'POST', path: '/api/ai/record-brief', auth: 'Bearer (staff+)', summary: 'Generates concise summary, priority, next action, and WhatsApp draft for one learner or client.' },
  { method: 'GET', path: '/api/v1/invoices', auth: 'Bearer (manager+)', summary: 'List paginated school fee invoices with paid totals, credit notes, and overdue filter.' },
  { method: 'POST', path: '/api/v1/invoices/:id/payments', auth: 'Bearer (clerk+)', summary: 'Record cash/EFT/Mobile Money part payment and update invoice status atomically.' },
  { method: 'POST', path: '/api/v1/bills/:id/approve', auth: 'Bearer (owner/manager)', summary: 'Enforces separation of duties (approver ≠ capturer when configured) and timestamps approval.' },
  { method: 'POST', path: '/api/v1/wallet/topup', auth: 'Bearer (owner)', summary: 'Creates pending top-up reference; final credit applies only after verified payment webhook.' },
  { method: 'POST', path: '/api/v1/provisioning/stage', auth: 'Bearer (owner)', summary: 'Queues Enhance API website creation, WordPress core install, and WP-CLI theme/plugin worker job.' },
  { method: 'POST', path: '/api/webhooks/woo/order-paid', auth: 'HMAC-SHA256', summary: 'Verifies X-WC-Webhook-Signature, checks unique order_id in webhook_receipts, updates CRM/invoice/wallet.' },
  { method: 'POST', path: '/api/webhooks/docuseal/completed', auth: 'HMAC-SHA256', summary: 'Marks DOC-XXX record signed_archived, stores signed PDF URL, logs consent timestamp.' },
];

export const HMAC_NODE_SNIPPET = `import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export function verifyWooWebhook(req: Request & { rawBody?: Buffer }, res: Response, next: NextFunction) {
  const secret = process.env.WOO_WEBHOOK_SECRET;
  const sig = req.get('x-wc-webhook-signature') ?? '';
  if (!secret || !req.rawBody || !sig) {
    return res.status(401).json({ error: 'Missing webhook signature configuration.' });
  }
  const digest = crypto.createHmac('sha256', secret).update(req.rawBody).digest('base64');
  const a = Buffer.from(digest, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Invalid HMAC signature.' });
  }
  return next();
}`;

export const IDEMPOTENCY_SQL_SNIPPET = `-- Run inside a DB transaction on every paid WooCommerce webhook
INSERT INTO webhook_receipts (source, delivery_id, event_type, payload, signature_valid)
VALUES ('woo', $1, 'order.paid', $2, true)
ON CONFLICT (source, delivery_id) DO NOTHING
RETURNING delivery_id;

-- If no row returned, this order was already processed -> return HTTP 200 immediately.`;

export const ENV_EXAMPLE_CONTENT = `# Core Runtime
PORT=3000
NODE_ENV=production
APP_URL=https://portal.example.co.za
DATABASE_URL=postgresql://user:pass@localhost:5432/omnigrow
SESSION_SECRET=<generate-64-char-random>

# AI OCR & Operations Copilot (server-side only — never expose to browser)
GEMINI_API_KEY=<your-gemini-api-key>

# Provisioning & External Integrations (server-side worker only)
ENHANCE_API_BASE_URL=https://cp.example.com/api
ENHANCE_API_TOKEN=<enhance-bearer-token>
WOO_WEBHOOK_SECRET=<shared-hmac-secret>
WP_ENQUIRY_WEBHOOK_SECRET=<shared-hmac-secret>
DOCUSEAL_API_KEY=<docuseal-api-key>
DOCUSEAL_WEBHOOK_SECRET=<docuseal-hmac-secret>
PAPERMERGE_API_URL=https://docs.example.com
PAPERMERGE_API_TOKEN=<papermerge-token>
N8N_WEBHOOK_BASE_URL=https://n8n.example.com/webhook
MOODLE_WS_URL=https://lms.example.com/webservice/rest/server.php
MOODLE_WS_TOKEN=<moodle-token>
WHATSAPP_CLOUD_TOKEN=<meta-whatsapp-token>
WHATSAPP_PHONE_NUMBER_ID=<phone-number-id>`;

export function buildOpenApiJson() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'OmniGrow Platform API',
      version: '1.0.0',
      description:
        'Multi-tenant backend API contract for OmniGrow (schools & salons in South Africa and Uganda), WordPress/WooCommerce webhooks, Enhance provisioning, and Gemini OCR.',
    },
    servers: [{ url: 'https://api.omnigrow.example' }],
    paths: Object.fromEntries(
      API_ENDPOINTS.map((ep) => [
        ep.path,
        {
          [ep.method.toLowerCase()]: {
            summary: ep.summary,
            security: ep.auth.startsWith('Public') ? [] : [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'OK' },
              '400': { description: 'Validation error' },
              '401': { description: 'Unauthorized / Invalid signature' },
            },
          },
        },
      ])
    ),
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
        },
      },
    },
  };
}

export function buildBackendDocsMarkdown(businessName: string): string {
  const lines: string[] = [
    `# OmniGrow Backend Developer Documentation`,
    ``,
    `Reference architecture & API handoff prepared from workspace **${businessName}**.`,
    ``,
    `## 1. System Responsibility Boundaries`,
    `| Layer | Owns | Does Not Own |`,
    `| --- | --- | --- |`,
    ...SYSTEM_BOUNDARIES.map((b) => `| ${b.layer} | ${b.owns} | ${b.doesNotOwn} |`),
    ``,
    `## 2. Multi-Tenant Database Schema`,
    ...DB_TABLES.map(
      (t) =>
        `### \`${t.name}\`\n- **Purpose:** ${t.purpose}\n- **Columns:** ${t.keyColumns}\n- **Indexes:** \`${t.indexes}\`\n`
    ),
    `## 3. REST API Endpoints`,
    `| Method | Path | Auth | Summary |`,
    `| --- | --- | --- | --- |`,
    ...API_ENDPOINTS.map((e) => `| \`${e.method}\` | \`${e.path}\` | ${e.auth} | ${e.summary} |`),
    ``,
    `## 4. Webhook Verification (HMAC-SHA256)`,
    `\`\`\`ts`,
    HMAC_NODE_SNIPPET,
    `\`\`\``,
    ``,
    `## 5. Idempotency Pattern (PostgreSQL)`,
    `\`\`\`sql`,
    IDEMPOTENCY_SQL_SNIPPET,
    `\`\`\``,
    ``,
    `## 6. Environment Variables (\`.env.example\`)`,
    `\`\`\`env`,
    ENV_EXAMPLE_CONTENT,
    `\`\`\``,
  ];
  return lines.join('\n');
}

export function downloadBackendDocsPdf(businessName: string): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const margin = 16;
  const ink: [number, number, number] = [15, 23, 42];
  const accent: [number, number, number] = [15, 92, 77];
  const muted: [number, number, number] = [100, 116, 139];
  const body: [number, number, number] = [51, 65, 85];

  let y = 20;
  const ensureSpace = (needed: number) => {
    if (y + needed > H - 18) {
      doc.addPage();
      y = 20;
    }
  };

  // Cover Header
  doc.setFillColor(...accent);
  doc.rect(0, 0, W, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...ink);
  doc.text('OmniGrow Backend Developer Docs', margin, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...muted);
  doc.text(
    `Architecture, Database Schema, REST API & Webhook Handoff · ${businessName}`,
    margin,
    y + 13
  );
  y += 24;

  // Section 1: Boundaries
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...accent);
  doc.text('1. System Responsibility Boundaries', margin, y);
  y += 7;
  for (const b of SYSTEM_BOUNDARIES) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...ink);
    doc.text(b.layer, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...body);
    const owns = doc.splitTextToSize(`Owns: ${b.owns}`, W - margin * 2 - 4);
    doc.text(owns, margin + 2, y + 4.5);
    y += owns.length * 4 + 7;
  }

  // Section 2: DB Tables
  ensureSpace(18);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...accent);
  doc.text('2. Multi-Tenant Database Schema', margin, y);
  y += 7;
  for (const t of DB_TABLES) {
    ensureSpace(18);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...ink);
    doc.text(t.name, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...body);
    const detail = doc.splitTextToSize(`${t.purpose} Columns: ${t.keyColumns} [${t.indexes}]`, W - margin * 2 - 2);
    doc.text(detail, margin + 2, y + 4.2);
    y += detail.length * 3.8 + 6;
  }

  // Section 3: REST API
  ensureSpace(18);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...accent);
  doc.text('3. REST API & Webhook Endpoints', margin, y);
  y += 7;
  for (const ep of API_ENDPOINTS) {
    ensureSpace(13);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...accent);
    doc.text(`${ep.method.padEnd(6, ' ')} ${ep.path}`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...body);
    const line = doc.splitTextToSize(`${ep.summary} (Auth: ${ep.auth})`, W - margin * 2 - 4);
    doc.text(line, margin + 2, y + 3.8);
    y += line.length * 3.6 + 5;
  }

  // Section 4: Env checklist
  ensureSpace(45);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...accent);
  doc.text('4. Server-Side Environment Variables', margin, y);
  y += 6;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...ink);
  for (const envLine of ENV_EXAMPLE_CONTENT.split('\n')) {
    ensureSpace(5);
    doc.text(envLine.slice(0, 95), margin, y);
    y += 3.7;
  }

  // Page numbers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text(`OmniGrow Backend Docs · ${businessName}`, margin, H - 9);
    doc.text(`Page ${p} of ${pageCount}`, W - margin, H - 9, { align: 'right' });
  }

  const filename = `OmniGrow-Backend-Developer-Docs.pdf`;
  doc.save(filename);
  return filename;
}
