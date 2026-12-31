import React, { useEffect, useState } from 'react';
import { Copy, Download, FileJson, FileText, ShieldAlert } from 'lucide-react';
import { downloadTextFile } from '../store/storage';
import { getAuthToken } from '../utils/saasApi';
import {
  API_ENDPOINTS,
  DB_TABLES,
  ENV_EXAMPLE_CONTENT,
  HMAC_NODE_SNIPPET,
  IDEMPOTENCY_SQL_SNIPPET,
  SYSTEM_BOUNDARIES,
  buildBackendDocsMarkdown,
  buildOpenApiJson,
  downloadBackendDocsPdf,
} from '../utils/backendDocsData';
import type { OmniGrowData } from '../types/omnigrow';

interface BackendDocsViewProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

type DocSectionKey = 'architecture' | 'database' | 'api' | 'webhooks' | 'env';

export const BackendDocsView: React.FC<BackendDocsViewProps> = ({ data, onNotify }) => {
  const [section, setSection] = useState<DocSectionKey>('architecture');
  const [authState, setAuthState] = useState<'checking' | 'authorized' | 'denied'>('checking');

  useEffect(() => {
    let cancelled = false;
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch('/api/saas/admin/backend-docs', { headers, credentials: 'include' })
      .then((res) => {
        if (cancelled) return;
        setAuthState(res.ok ? 'authorized' : 'denied');
      })
      .catch(() => {
        if (!cancelled) setAuthState('denied');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (authState === 'checking') {
    return (
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-sm text-[#64748B]">
        Verifying Super Admin access...
      </div>
    );
  }

  if (authState === 'denied') {
    return (
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 space-y-2 max-w-xl">
        <div className="inline-flex items-center gap-2 text-[#B91C1C] text-sm font-semibold">
          <ShieldAlert className="w-4 h-4" />
          Super Admin access required
        </div>
        <p className="text-sm text-[#475569]">
          Internal API documentation and deployment specifications are restricted to platform Super Admins and blocked on the server for business owner accounts.
        </p>
      </div>
    );
  }

  const copySnippet = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const handleDownloadPdf = () => {
    const filename = downloadBackendDocsPdf(data.settings.businessName);
    onNotify(`Downloaded ${filename}`);
  };

  const handleDownloadMd = () => {
    const md = buildBackendDocsMarkdown(data.settings.businessName);
    downloadTextFile('omnigrow-backend-docs.md', md, 'text/markdown;charset=utf-8;');
    onNotify('Downloaded omnigrow-backend-docs.md');
  };

  const handleDownloadOpenApi = () => {
    const json = JSON.stringify(buildOpenApiJson(), null, 2);
    downloadTextFile('omnigrow-openapi.json', json, 'application/json;charset=utf-8;');
    onNotify('Downloaded omnigrow-openapi.json');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            Engineering handoff · Multi-tenant API, database &amp; webhook specs
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Backend developer docs
          </h1>
          <p className="text-sm text-[#475569]">
            Complete blueprint to move from browser-local preview to production PostgreSQL/MySQL, Enhance API, WooCommerce, and n8n.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadOpenApi}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            OpenAPI JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Markdown
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#E4E7EC] pb-3">
        {(
          [
            { id: 'architecture', label: 'Architecture' },
            { id: 'database', label: 'Database schema' },
            { id: 'api', label: 'REST API' },
            { id: 'webhooks', label: 'Webhooks & HMAC' },
            { id: 'env', label: 'Environment vars' },
          ] as { id: DocSectionKey; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
              section === tab.id
                ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Architecture */}
      {section === 'architecture' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E7EC]">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                System responsibility boundaries
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Clear ownership avoids duplicate invoices, stale balances, and exposed API tokens.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                    <th className="px-6 py-2.5 font-medium">Layer</th>
                    <th className="px-4 py-2.5 font-medium">Owns</th>
                    <th className="px-6 py-2.5 font-medium">Does not own</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {SYSTEM_BOUNDARIES.map((b) => (
                    <tr key={b.layer}>
                      <td className="px-6 py-3 font-semibold text-[#0F172A] whitespace-nowrap">
                        {b.layer}
                      </td>
                      <td className="px-4 py-3 text-[#475569]">{b.owns}</td>
                      <td className="px-6 py-3 text-[#64748B]">{b.doesNotOwn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-1.5">
              <p className="font-semibold text-[#0F172A]">Recommended stack</p>
              <p className="text-[#475569] leading-relaxed">
                Node.js / Express (or Laravel 11 + Sanctum) + PostgreSQL 16 + Redis queue for Enhance API, WP-CLI, and WhatsApp dispatch jobs.
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-1.5">
              <p className="font-semibold text-[#0F172A]">Multi-tenancy rule</p>
              <p className="text-[#475569] leading-relaxed">
                Every query and index MUST include <code className="font-mono-num text-[#0F172A]">tenant_id</code>. Enforce RBAC in middleware before touching controllers or files.
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-1.5">
              <p className="font-semibold text-[#0F172A]">File storage note</p>
              <p className="text-[#475569] leading-relaxed">
                Store uploaded intake files, receipts, and signed PDFs in S3-compatible object storage (or Papermerge/DocuSeal), never inside base64 DB columns.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Database schema */}
      {section === 'database' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Core relational tables (PostgreSQL / MySQL)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Store money as integer cents to prevent floating-point drift across ZAR and UGX.
            </p>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {DB_TABLES.map((t) => (
              <div key={t.name} className="p-5 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono-num text-sm font-semibold text-[#0F172A]">{t.name}</p>
                  <span className="font-mono-num text-[11px] text-[#0F5C4D]">{t.indexes}</span>
                </div>
                <p className="text-xs text-[#475569]">{t.purpose}</p>
                <p className="font-mono-num text-[11px] text-[#64748B] leading-relaxed">
                  {t.keyColumns}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REST API */}
      {section === 'api' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              REST API endpoints
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Existing live AI/OCR proxy routes (<code className="font-mono-num">/api/ocr-scan</code>, <code className="font-mono-num">/api/ai/*</code>) run inside <code className="font-mono-num">server.ts</code> today.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                  <th className="px-5 py-2.5 font-medium">Method</th>
                  <th className="px-4 py-2.5 font-medium">Endpoint</th>
                  <th className="px-4 py-2.5 font-medium">Auth</th>
                  <th className="px-5 py-2.5 font-medium">Behavior</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {API_ENDPOINTS.map((ep) => (
                  <tr key={`${ep.method}-${ep.path}`} className="hover:bg-[#F7F8FA]/60">
                    <td className="px-5 py-3 font-mono-num font-semibold text-[#0F5C4D] whitespace-nowrap">
                      {ep.method}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-[#0F172A] whitespace-nowrap">
                      {ep.path}
                    </td>
                    <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{ep.auth}</td>
                    <td className="px-5 py-3 text-[#475569]">
                      <p>{ep.summary}</p>
                      {ep.bodyHint && (
                        <p className="font-mono-num text-[11px] text-[#64748B] mt-0.5">
                          Body: {ep.bodyHint}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Webhooks & HMAC */}
      {section === 'webhooks' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  WooCommerce HMAC-SHA256 verification (Node.js / Express)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Capture the raw request body before JSON parsing and compare digests with <code className="font-mono-num">timingSafeEqual</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copySnippet(HMAC_NODE_SNIPPET, 'HMAC verification snippet')}
                className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
            <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono-num overflow-x-auto leading-relaxed">
              {HMAC_NODE_SNIPPET}
            </pre>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Idempotent order processing (PostgreSQL)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Guarantees retries from WooCommerce or DocuSeal never credit a wallet or invoice twice.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copySnippet(IDEMPOTENCY_SQL_SNIPPET, 'idempotency SQL')}
                className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
            <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono-num overflow-x-auto leading-relaxed">
              {IDEMPOTENCY_SQL_SNIPPET}
            </pre>
          </div>
        </div>
      )}

      {/* Environment vars */}
      {section === 'env' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Production <code className="font-mono-num">.env.example</code> checklist
              </h2>
              <p className="text-xs text-[#64748B]">
                Keep all API keys, bearer tokens, and webhook secrets strictly server-side. Never prefix secrets with <code className="font-mono-num">VITE_</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => copySnippet(ENV_EXAMPLE_CONTENT, '.env.example')}
              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
          <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono-num overflow-x-auto leading-relaxed">
            {ENV_EXAMPLE_CONTENT}
          </pre>
        </div>
      )}
    </div>
  );
};
