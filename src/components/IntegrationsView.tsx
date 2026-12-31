import React, { useState } from 'react';
import { Copy, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { downloadTextFile, uid } from '../store/storage';
import { ShopifyWebhookSyncPanel } from './ShopifyWebhookSyncPanel';
import { StorefrontApiPanel } from './StorefrontApiPanel';
import { WooCommerceFlowPanel } from './WooCommerceFlowPanel';
import { WooSyncStatusPanel } from './WooSyncStatusPanel';
import { ZapierWebhooksPanel } from './ZapierWebhooksPanel';
import type { IntegrationEvent, OmniGrowData } from '../types/omnigrow';

interface IntegrationsViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

const SYSTEM_ROLES = [
  { system: 'WordPress', job: 'Public website: pages, pricing, news, enquiry & enrolment forms ([omnigrow_enquiry])' },
  { system: 'WooCommerce', job: 'Online checkout for once-off items (uniforms, books, deposits, salon products, paid Moodle courses, SaaS subscriptions)' },
  { system: 'OmniGrow', job: 'Master record for contacts, bookings, fees, balances, payables, credit notes, and roles' },
  { system: 'Moodle', job: 'Courses, lessons, and learning delivery (no duplicate fee accounting)' },
  { system: 'n8n', job: 'Event bridge passing signed webhooks between OmniGrow, Moodle, WooCommerce, and accounting' },
];

const N8N_EVENT_MAP = [
  { event: 'Learner enrolled', action: 'Create or update Moodle user (core_user_create_users, core_user_update_users)' },
  { event: 'Class assigned', action: 'Enrol learner in course (enrol_manual_enrol_users)' },
  { event: 'Learner leaves', action: 'Suspend user or remove enrolment (manual review recommended)' },
  { event: 'Invoice overdue', action: 'Draft reminder message for bursar to approve before sending' },
  { event: 'Payment confirmed', action: 'Send receipt and sync to accounting system' },
];

const SAFEGUARDS = [
  'Sign webhooks with HMAC and attach a unique eventId so retries never create duplicate users or payments.',
  'Use a restricted Moodle service account and token; send only the minimum learner fields Moodle needs.',
  'Keep API keys on the WordPress server — never expose tokens in browser JavaScript.',
  'Keep balances, invoices, and permissions inside OmniGrow, not inside n8n workflows.',
  'Do not auto-suspend a learner’s Moodle access over unpaid fees — schools must decide within legal obligations.',
  'Check n8n’s commercial license before embedding it inside a hosted product you sell.',
];

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  data,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const events = data.integrationEvents ?? [];
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [embedPlatform, setEmbedPlatform] = useState<'wordpress' | 'shopify' | 'wix'>('wordpress');
  const originBase = `${window.location.origin}${window.location.pathname}`;
  const checkoutUrl = `${originBase}#/checkout/${settings.slug}`;
  const portalUrl = `${originBase}#/portal/customer?tenant=${encodeURIComponent(settings.slug)}`;
  const enquiryUrl = `${originBase}#/intake/${settings.slug}`;
  const embedSnippet =
    embedPlatform === 'wordpress'
      ? `<!-- Paste into a WordPress Custom HTML block or use [omnigrow_checkout] -->\n<iframe src="${checkoutUrl}" width="100%" height="920" style="border:0;border-radius:12px;" title="${settings.businessName} Checkout"></iframe>`
      : embedPlatform === 'shopify'
      ? `<!-- Paste into a Shopify Custom Liquid section -->\n<div style="width:100%;max-width:1040px;margin:0 auto;">\n  <iframe src="${checkoutUrl}" width="100%" height="920" style="border:0;border-radius:12px;" loading="lazy" title="${settings.businessName} Checkout"></iframe>\n</div>`
      : `<!-- Wix: Add Elements → Embed Code → Embed HTML -->\n<iframe src="${checkoutUrl}" width="100%" height="920" frameborder="0" style="border:0;width:100%;" title="${settings.businessName} Checkout"></iframe>`;
  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const enqueueSampleEvent = (
    eventType: IntegrationEvent['eventType'],
    summary: string,
    targetAction: string,
    payload: Record<string, string | number | boolean | undefined>
  ) => {
    const evt: IntegrationEvent = {
      id: uid('evt'),
      eventType,
      summary,
      targetAction,
      payload,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({
      ...prev,
      integrationEvents: [evt, ...(prev.integrationEvents ?? [])].slice(0, 30),
    }));
    setSelectedEventId(evt.id);
    onNotify(`Queued webhook payload: ${eventType} (${evt.id}).`);
  };

  const downloadN8nStarter = () => {
    const workflow = {
      name: `OmniGrow — Learner Enrolled to Moodle (${settings.businessName})`,
      nodes: [
        {
          id: '1',
          name: 'OmniGrow Webhook',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [240, 300],
          parameters: {
            httpMethod: 'POST',
            path: 'omnigrow-learner-enrolled',
            options: {},
          },
        },
        {
          id: '2',
          name: 'Check Event ID (Idempotency)',
          type: 'n8n-nodes-base.code',
          typeVersion: 2,
          position: [480, 300],
          parameters: {
            jsCode:
              '// Verify X-OmniGrow-Signature HMAC and skip duplicate eventId before calling Moodle.\nreturn $input.all();',
          },
        },
        {
          id: '3',
          name: 'Moodle Create User',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [720, 300],
          parameters: {
            method: 'POST',
            url: 'https://YOUR-MOODLE-SITE/webservice/rest/server.php',
            sendQuery: true,
            queryParameters: {
              parameters: [
                { name: 'wstoken', value: '={{ $env.MOODLE_SERVICE_TOKEN }}' },
                { name: 'wsfunction', value: 'core_user_create_users' },
                { name: 'moodlewsrestformat', value: 'json' },
              ],
            },
          },
        },
      ],
      connections: {
        'OmniGrow Webhook': {
          main: [[{ node: 'Check Event ID (Idempotency)', type: 'main', index: 0 }]],
        },
        'Check Event ID (Idempotency)': {
          main: [[{ node: 'Moodle Create User', type: 'main', index: 0 }]],
        },
      },
    };
    downloadTextFile(
      'omnigrow-n8n-moodle-starter.json',
      JSON.stringify(workflow, null, 2),
      'application/json;charset=utf-8;'
    );
    onNotify('Downloaded n8n Moodle starter workflow JSON.');
  };

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {isSchool
              ? 'Architecture · WordPress · WooCommerce · Moodle · n8n'
              : 'Architecture · WordPress · WooCommerce · n8n'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Integrations &amp; events
          </h1>
          <p className="text-sm text-[#475569]">
            One job per system, so WordPress and WooCommerce never compete with OmniGrow’s books.
          </p>
        </div>
        {isSchool && (
          <button
            type="button"
            onClick={downloadN8nStarter}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            n8n Moodle workflow JSON
          </button>
        )}
      </div>

      {/* Plug-in Storefront Hub: WordPress, Shopify, Wix & One-Page Checkout */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Connect WordPress, Shopify, Wix &amp; One-Page Checkout
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Use OmniGrow as your CRM, booking desk, and express checkout behind any website builder.
            </p>
          </div>
          <div className="flex gap-1 p-1 bg-[#F2F4F7] rounded-lg shrink-0">
            {(
              [
                ['wordpress', 'WordPress'],
                ['shopify', 'Shopify'],
                ['wix', 'Wix'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setEmbedPlatform(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  embedPlatform === k ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { label: 'One-page checkout', url: checkoutUrl, hint: 'Services, packages & deposits in 1 screen' },
            { label: 'Customer portal', url: portalUrl, hint: 'Self-service logins, orders & 6-digit code' },
            { label: 'Live availability form', url: enquiryUrl, hint: 'Room/slot requests straight into CRM' },
          ].map((item) => (
            <div key={item.label} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-2">
              <div>
                <p className="text-xs font-semibold text-[#0F172A]">{item.label}</p>
                <p className="text-[11px] text-[#64748B]">{item.hint}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(item.url, item.label)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy link
                </button>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg"
                >
                  Open
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#334155]">
              {embedPlatform === 'wordpress'
                ? 'WordPress Gutenberg / HTML embed snippet'
                : embedPlatform === 'shopify'
                ? 'Shopify Custom Liquid embed snippet'
                : 'Wix Embed HTML snippet'}
            </span>
            <button
              type="button"
              onClick={() => copyText(embedSnippet, `${embedPlatform} embed snippet`)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy code
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono overflow-x-auto leading-relaxed">
            {embedSnippet}
          </pre>
        </div>
      </section>

      {/* Positioning: Local layer behind external channels */}
      <section className="bg-[#EAF3F1] border border-[#C6DDD7] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#0F5C4D]">
            The local operations layer behind your storefronts
          </p>
          <p className="text-xs text-[#334155] leading-relaxed">
            Keep selling on Shopify, Wix, WooCommerce, or TikTok — when an order starts anywhere, OmniGrow handles deposits &amp; lay-by, Mobile Money, pin or pickup delivery, follow-up, and CRM.
          </p>
        </div>
        <span className="text-[11px] font-medium text-[#0F5C4D] shrink-0">
          Pilot focus: Deposit / Lay-by · MoMo · Pin / Pickup
        </span>
      </section>

      {/* Shopify Webhook Sync: Orders & Customer Profiles */}
      <ShopifyWebhookSyncPanel tenantSlug={settings.slug} onNotify={onNotify} />

      {/* Storefront Payment API Integrations: Shopify, Wix & WooCommerce */}
      <StorefrontApiPanel tenantSlug={settings.slug} onNotify={onNotify} />

      {/* System Role Matrix */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[600px]">
          <thead>
            <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
              <th className="py-3 px-4 w-44">System</th>
              <th className="py-3 px-4">Single responsibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E7EC]">
            {SYSTEM_ROLES.filter((row) => isSchool || row.system !== 'Moodle').map((row) => (
              <tr key={row.system}>
                <td className="py-3 px-4 font-semibold text-[#0F172A]">{row.system}</td>
                <td className="py-3 px-4 text-[#475569]">{row.job}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* WordPress Frontend + WooCommerce Products → OmniGrow Backend */}
      <WooCommerceFlowPanel
        data={data}
        onNotify={onNotify}
        onSimulateOrder={(item, amount, sku, action) =>
          enqueueSampleEvent('woo.order_paid', `WooCommerce paid: ${item}`, action, {
            tenantSlug: settings.slug,
            orderId: `WC-${Math.floor(1000 + Math.random() * 9000)}`,
            sku,
            item,
            amount,
            currency: settings.country === 'UG' ? 'UGX' : 'ZAR',
            signatureVerified: true,
          })
        }
      />

      {/* Real-time WooCommerce Product Push Logs & Error Callbacks */}
      <WooSyncStatusPanel data={data} onNotify={onNotify} />

      {/* Zapier Webhooks triggered on intake form submissions */}
      <ZapierWebhooksPanel tenantSlug={settings.slug} onNotify={onNotify} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* n8n & Moodle Event Map */}
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            {isSchool ? 'n8n & Moodle event map' : 'n8n automation event map'}
          </h2>
          <div className="divide-y divide-[#E4E7EC]">
            {(isSchool
              ? N8N_EVENT_MAP
              : [
                  { event: 'Booking deposit paid', action: 'Confirm stylist slot and send WhatsApp receipt' },
                  { event: 'Chair rent paid', action: 'Log ChairRentPayment and notify salon owner' },
                  { event: 'Waiver completed', action: 'Mark DocuSeal consent signed on client profile' },
                  { event: 'Retail order paid', action: 'Attach WooCommerce receipt to client history' },
                ]
            ).map((row) => (
              <div key={row.event} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-sm">
                <span className="font-medium text-[#0F172A] shrink-0">{row.event}</span>
                <span className="text-xs text-[#64748B] sm:text-right">{row.action}</span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-[#E4E7EC] space-y-2">
            <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Required safeguards before going live
            </p>
            <ul className="space-y-1.5 text-xs text-[#475569]">
              {SAFEGUARDS.map((s) => (
                <li key={s}>• {s}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* WordPress / WooCommerce Connector Card */}
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            WordPress &amp; WooCommerce connector
          </h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            Use the <span className="font-mono text-[#0F172A]">[omnigrow_enquiry]</span> shortcode on
            your WordPress site so enquiries submit server-side to your OmniGrow API with the API token
            kept off the browser.
          </p>
          <p className="text-xs text-[#475569] leading-relaxed">
            School fees remain authoritative inside OmniGrow. WooCommerce can take payment for an invoice,
            uniform, deposit, or course and post a signed webhook back to OmniGrow once paid.
          </p>
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[#64748B]">Test sample event payloads</p>
            <div className="flex flex-col gap-2">
              {isSchool && (
                <button
                  type="button"
                  onClick={() =>
                    enqueueSampleEvent(
                      'learner.enrolled',
                      'Learner enrolled → create Moodle user',
                      'n8n → core_user_create_users',
                      {
                        tenantSlug: settings.slug,
                        learnerName: 'Amahle Ndlovu',
                        grade: 'Grade 4 - A',
                        country: settings.country,
                      }
                    )
                  }
                  className="px-3 py-2 text-xs font-medium text-left text-[#0F172A] bg-[#F7F8FA] hover:bg-[#EAF3F1] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  Simulate: Learner enrolled (Moodle)
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  enqueueSampleEvent(
                    'wp.enquiry_received',
                    'WordPress [omnigrow_enquiry] submission',
                    'OmniGrow API → create CRM lead',
                    {
                      tenantSlug: settings.slug,
                      name: 'Thabo Moyo',
                      phone: settings.country === 'UG' ? '+256772555091' : '+27825550191',
                      source: 'wordpress_shortcode',
                    }
                  )
                }
                className="px-3 py-2 text-xs font-medium text-left text-[#0F172A] bg-[#F7F8FA] hover:bg-[#EAF3F1] border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Simulate: WordPress enquiry form
              </button>
              <button
                type="button"
                onClick={() =>
                  enqueueSampleEvent(
                    'woo.order_paid',
                    'WooCommerce paid order webhook',
                    'OmniGrow → mark invoice/order paid once',
                    {
                      tenantSlug: settings.slug,
                      orderId: `WC-${Math.floor(1000 + Math.random() * 9000)}`,
                      item: 'Term 1 Uniform Pack',
                      amount: settings.country === 'UG' ? 180000 : 850,
                      currency: settings.country === 'UG' ? 'UGX' : 'ZAR',
                      signatureVerified: true,
                    }
                  )
                }
                className="px-3 py-2 text-xs font-medium text-left text-[#0F172A] bg-[#F7F8FA] hover:bg-[#EAF3F1] border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Simulate: WooCommerce paid order
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Local Event Outbox Preview */}
      {events.length > 0 && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Event outbox preview ({events.length})
            </h2>
            {selectedEvent && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(JSON.stringify(selectedEvent, null, 2))
                    .catch(() => {});
                  onNotify('Copied webhook JSON payload.');
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                Copy payload
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg overflow-hidden">
              {events.map((evt) => (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => setSelectedEventId(evt.id)}
                  className={`w-full text-left p-3 text-xs cursor-pointer transition-colors ${
                    selectedEvent?.id === evt.id ? 'bg-[#EAF3F1]' : 'bg-white hover:bg-[#F7F8FA]'
                  }`}
                >
                  <div className="font-mono-num font-semibold text-[#0F172A]">{evt.eventType}</div>
                  <div className="text-[#475569] mt-0.5">{evt.summary}</div>
                  <div className="text-[11px] text-[#94A3B8] font-mono-num mt-0.5">
                    idempotency: {evt.id}
                  </div>
                </button>
              ))}
            </div>
            <pre className="lg:col-span-7 bg-[#0F172A] text-[#E2E8F0] p-4 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
              {selectedEvent ? JSON.stringify(selectedEvent, null, 2) : ''}
            </pre>
          </div>
        </section>
      )}
    </div>
  );
};
