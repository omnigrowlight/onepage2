import React, { useMemo } from 'react';
import { ArrowRight, Download, ShoppingBag, Globe, Database } from 'lucide-react';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import { downloadTextFile, todayIso } from '../store/storage';
import type { OmniGrowData } from '../types/omnigrow';
import { WooProductSyncPanel } from './WooProductSyncPanel';

interface WooCommerceFlowPanelProps {
  data: OmniGrowData;
  onSimulateOrder: (item: string, amount: number, sku: string, action: string) => void;
  onNotify: (msg: string) => void;
}

interface WooProductBlueprint {
  sku: string;
  name: string;
  type: 'Simple' | 'Virtual' | 'Subscription';
  category: string;
  price: Record<'ZA' | 'UG', number>;
  omniAction: string;
  webhookTarget: string;
  bookRule: string;
}

const getSchoolProducts = (): WooProductBlueprint[] => [
  {
    sku: 'OG-APP-FEE',
    name: 'Application & Assessment Fee',
    type: 'Virtual',
    category: 'Admissions',
    price: { ZA: 350, UG: 80000 },
    omniAction: 'Creates/updates learner CRM lead & logs application fee paid',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'Once-off checkout in WooCommerce; learner stays master record in OmniGrow',
  },
  {
    sku: 'OG-UNI-PACK',
    name: 'School Uniform & Stationery Pack',
    type: 'Simple',
    category: 'School Shop',
    price: { ZA: 850, UG: 180000 },
    omniAction: 'Records retail receipt linked to guardian phone (no duplicate tuition invoice)',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'WooCommerce tracks stock/shipping; OmniGrow links payment to family history',
  },
  {
    sku: 'OG-INV-PAY',
    name: 'School Fee Invoice Payment',
    type: 'Virtual',
    category: 'Tuition Fees',
    price: { ZA: 2400, UG: 550000 },
    omniAction: 'Matches OmniGrow INV-XXXX and records payment once (idempotent order ID)',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'OmniGrow owns invoices & balances — WooCommerce only processes checkout',
  },
  {
    sku: 'OG-MOODLE-COURSE',
    name: 'Holiday Camp / Paid Moodle Course',
    type: 'Virtual',
    category: 'Courses',
    price: { ZA: 499, UG: 110000 },
    omniAction: 'Queues n8n event → enrols learner via enrol_manual_enrol_users',
    webhookTarget: 'POST /api/webhooks/woo/order → n8n → Moodle',
    bookRule: 'Moodle delivers lessons; OmniGrow keeps learner & payment audit trail',
  },
];

const getSalonProducts = (): WooProductBlueprint[] => [
  {
    sku: 'OG-BOOK-DEP',
    name: 'Appointment Booking Deposit',
    type: 'Virtual',
    category: 'Deposits',
    price: { ZA: 200, UG: 50000 },
    omniAction: 'Marks booking depositStatus = paid & confirms booking (live)',
    webhookTarget: 'POST /api/webhooks/woo/order',
    bookRule: 'Matches omnigrow_booking_id meta or unique customer phone + amount + currency',
  },
  {
    sku: 'OG-RETAIL-CARE',
    name: 'Hair & Aftercare Retail Bundle',
    type: 'Simple',
    category: 'Salon Shop',
    price: { ZA: 420, UG: 95000 },
    omniAction: 'Logs retail product sale under client profile (separate from chair rent)',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'WooCommerce manages stock & delivery; OmniGrow tracks client history',
  },
  {
    sku: 'OG-CHAIR-RENT',
    name: 'Weekly / Monthly Chair Rent',
    type: 'Virtual',
    category: 'Chair Rentals',
    price: { ZA: 950, UG: 220000 },
    omniAction: 'Logs ChairRentPayment against the independent stylist’s chair label',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'Owner collects rent; stylist still owns their own clients & diary',
  },
  {
    sku: 'OG-WALLET-TOPUP',
    name: 'OmniGrow Credits (WA / DocuSeal)',
    type: 'Virtual',
    category: 'Platform Billing',
    price: { ZA: 200, UG: 44000 },
    omniAction: 'Credits tenant prepaid wallet or WhatsApp / DocuSeal bundle balance',
    webhookTarget: 'POST /api/webhooks/woo/order (planned auto-route)',
    bookRule: 'Platform owner sells plans, add-ons & credit packs via WooCommerce',
  },
];

export const WooCommerceFlowPanel: React.FC<WooCommerceFlowPanelProps> = ({
  data,
  onSimulateOrder,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const products = useMemo(
    () => (isSchool ? getSchoolProducts() : getSalonProducts()),
    [isSchool]
  );

  const handleExportWooCsv = () => {
    const header = [
      'Type',
      'SKU',
      'Name',
      'Published',
      'Regular price',
      'Categories',
      'Short description',
      'Meta: _omnigrow_webhook',
    ];
    const rows = products.map((p) =>
      [
        p.type.toLowerCase(),
        p.sku,
        p.name,
        1,
        p.price[settings.country],
        p.category,
        p.omniAction,
        p.webhookTarget,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const filename = `woocommerce-products-${settings.slug}-${todayIso(0)}.csv`;
    downloadTextFile(filename, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filename} ready for WooCommerce → Products → Import.`);
  };

  return (
    <>
    <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            WordPress frontend + WooCommerce products → OmniGrow backend
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tenants edit pages &amp; sell online in WordPress/WooCommerce, while OmniGrow stays the single ledger for records, balances, and roles.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportWooCsv}
          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          WooCommerce CSV
        </button>
      </div>

      <div className="p-6 space-y-5">
        {/* 3-step visual architecture strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0F5C4D]" />
                1. WordPress Frontend
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] hidden md:block" />
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Public site on <span className="font-mono-num">{settings.slug}.co</span>: pages, pricing, news, and{' '}
              <code className="font-mono-num text-[#0F172A]">[omnigrow_enquiry]</code> forms.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-[#0F5C4D]" />
                2. WooCommerce Checkout
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] hidden md:block" />
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Takes card / EFT / Mobile Money payment for products, deposits, or an OmniGrow invoice reference, then sends a signed webhook.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#EAF3F1]/40 border border-[#0F5C4D]/30 space-y-1.5">
            <span className="text-xs font-semibold text-[#0F5C4D] inline-flex items-center gap-1.5">
              <Database className="w-4 h-4" />
              3. OmniGrow Backend
            </span>
            <p className="text-xs text-[#475569] leading-relaxed">
              Checks HMAC signature + unique order ID, updates CRM, invoices, chair rent, or wallet credits once, and enforces staff roles.
            </p>
          </div>
        </div>

        {/* Sector-specific WooCommerce product mapping table */}
        <div className="overflow-x-auto border border-[#E4E7EC] rounded-xl">
          <table className="w-full text-xs border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="py-2.5 px-4 font-medium">WooCommerce product</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium text-right">Sample ({profile.currencyCode})</th>
                <th className="py-2.5 px-4 font-medium">What OmniGrow backend does on paid webhook</th>
                <th className="py-2.5 px-4 font-medium text-right">Test</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {products.map((item) => (
                <tr key={item.sku} className="hover:bg-[#F7F8FA]/60">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0F172A]">{item.name}</p>
                    <p className="font-mono-num text-[11px] text-[#64748B]">
                      SKU: {item.sku} · {item.category}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-[#475569] whitespace-nowrap">{item.type}</td>
                  <td className="py-3 px-3 text-right font-mono-num font-medium text-[#0F172A] whitespace-nowrap">
                    {formatMoney(item.price[settings.country], settings.country)}
                  </td>
                  <td className="py-3 px-4 space-y-0.5">
                    <p className="text-[#0F172A]">{item.omniAction}</p>
                    <p className="text-[11px] text-[#64748B]">{item.bookRule}</p>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        onSimulateOrder(
                          item.name,
                          item.price[settings.country],
                          item.sku,
                          item.omniAction
                        )
                      }
                      className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                    >
                      Simulate webhook
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-[#64748B] leading-relaxed">
          Live today: product batch push (<code className="font-mono-num">wc/v3/products/batch</code>), connection test, HMAC-verified paid order webhook (<code className="font-mono-num">/api/webhooks/woo/order?tenantSlug={settings.slug}</code>) for booking deposits, and error callbacks. Use <strong>Callback setup</strong> in WooCommerce sync status below to copy both webhook URLs and set your signing secret.
        </p>
      </div>
    </section>
    <div className="mt-5">
      <WooProductSyncPanel data={data} onNotify={onNotify} />
    </div>
    </>
  );
};
