import React, { useState } from 'react';
import { Code2, Presentation } from 'lucide-react';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import {
  CHAIR_ASSISTED_ONBOARD_PRICE,
  CHAIR_RENTER_PLANS,
  DIGITISATION_PACK_PRICES,
  DOMAIN_SETUP_FEE,
  EMAIL_ADDON_PRICE,
  HOSTING_FEES,
  SALON_PRICING,
  SCHOOL_PRICE_BANDS,
  SETUP_PACK_PRICES,
  getPlanComparisonRows,
  getSalonMonthlyPrice,
  getSchoolMonthlyPrice,
  inferSchoolBand,
  type SizeBand,
} from '../data/plansConfig';
import { WalletAddonsPanel } from './WalletAddonsPanel';
import type { WalletTopUpTab } from './WalletTopUpModal';
import type { OmniGrowData, PlanTier, WorkspaceTab } from '../types/omnigrow';

interface BillingViewProps {
  data: OmniGrowData;
  isSuperAdmin?: boolean;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  data,
  isSuperAdmin = false,
  onUpdateData,
  onNavigate,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const country = settings.country;
  const profile = COUNTRY_PROFILES[country];
  const count = isSchool ? data.learners.length : data.clients.length;
  const pct = Math.min(100, Math.round((count / settings.freeCap) * 100));
  const [quickModalTab, setQuickModalTab] = useState<WalletTopUpTab | null>(null);

  const [schoolBand, setSchoolBand] = useState<SizeBand>(
    settings.estimatedSize && settings.estimatedSize !== 'starter'
      ? settings.estimatedSize
      : inferSchoolBand(Math.max(count, 40)) === 'starter'
      ? 'small'
      : inferSchoolBand(count)
  );

  const chairCount = Math.max(SALON_PRICING.baseChairs, data.staff.length || SALON_PRICING.baseChairs);
  const salonPrice = getSalonMonthlyPrice(chairCount, country);
  const schoolPrice = getSchoolMonthlyPrice(schoolBand, country);
  const comparisonRows = getPlanComparisonRows(settings.sector, country);

  const selectPlan = (plan: PlanTier, label: string, nextSize?: SizeBand) => {
    const pilotEnd = new Date();
    pilotEnd.setDate(pilotEnd.getDate() + 90);
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        plan,
        estimatedSize: nextSize ?? prev.settings.estimatedSize,
        pilotEndsAt: plan === 'pilot' ? pilotEnd.toISOString().slice(0, 10) : undefined,
      },
    }));
    onNotify(`Workspace switched to ${label}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {profile.label} ({profile.currencyCode}) · Freemium pricing &amp; business model
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Profitable pricing &amp; plans
          </h1>
          <p className="text-sm text-[#475569]">
            Sustainable {profile.currencyCode} pricing with once-off onboarding fees, direct-to-platform chair renter subscriptions, and 0% cut on Yoco, iKhokho, Cash, or Mobile Money.
          </p>
        </div>
        {onNavigate && isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('pitch')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-3.5 h-3.5" />
              Pitch deck (PDF)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('devdocs')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              Backend docs
            </button>
          </div>
        )}
      </div>

      {/* Live usage bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[#0F172A] capitalize">
              Current plan: {settings.plan === 'pilot' ? '3-Month Pilot (Full Access)' : settings.plan}
            </p>
            {settings.plan === 'pilot' && settings.pilotEndsAt && (
              <p className="text-xs text-[#64748B] mt-0.5">
                Pilot ends <span className="font-mono-num">{settings.pilotEndsAt}</span> · Later price:{' '}
                <span className="font-mono-num text-[#0F172A]">
                  {formatMoney(isSchool ? schoolPrice : salonPrice, country)}/mo
                </span>
              </p>
            )}
          </div>
          <span className="font-mono-num text-sm text-[#0F172A]">
            {count}{' '}
            {settings.plan === 'free'
              ? `/ ${settings.freeCap} free ${isSchool ? 'learners' : 'clients'}`
              : `${isSchool ? 'learners' : 'clients'}`}
          </span>
        </div>

        {settings.plan === 'free' && (
          <div className="w-full h-2 bg-[#F2F4F7] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${pct >= 90 ? 'bg-[#B91C1C]' : 'bg-[#0F5C4D]'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>
            WhatsApp reminders:{' '}
            <span className="font-mono-num text-[#0F172A]">
              {settings.whatsappBundleRemaining.toLocaleString()}
            </span>
            {' · '}
            DocuSeal credits:{' '}
            <span className="font-mono-num text-[#0F172A]">
              {(settings.docusealCredits ?? 0).toLocaleString()}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setQuickModalTab('whatsapp')}
            className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
          >
            Top up wallet &amp; credits →
          </button>
        </div>
      </div>

      {/* Plan cards — fully country-aware (ZAR / UGX) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs text-[#64748B]">14-day evaluation</p>
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">Trial Starter</h2>
            <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
              {formatMoney(0, country)}{' '}
              <span className="text-xs font-sans font-normal text-[#64748B]">/ 14 days</span>
            </p>
            <ul className="space-y-2 text-sm text-[#475569] pt-2 border-t border-[#E4E7EC]">
              <li>Up to 15 {isSchool ? 'learners' : 'clients'} to test live workflows</li>
              <li>Log Cash, EFT, Mobile Money, Yoco &amp; iKhokho</li>
              <li>Converts to paid plan after 14 days</li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => selectPlan('free', 'Free plan')}
            className={`w-full py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              settings.plan === 'free'
                ? 'bg-[#F2F4F7] text-[#475569]'
                : 'border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
            }`}
          >
            {settings.plan === 'free' ? 'Current plan' : 'Switch to Free'}
          </button>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs text-[#64748B]">For salons &amp; chair renters</p>
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">Salon</h2>
            <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
              {formatMoney(salonPrice, country)}{' '}
              <span className="text-xs font-sans font-normal text-[#64748B]">
                / month ({chairCount} chairs)
              </span>
            </p>
            <ul className="space-y-2 text-sm text-[#475569] pt-2 border-t border-[#E4E7EC]">
              <li>
                {formatMoney(SALON_PRICING.baseMonthly[country], country)} base (2 chairs), +
                {formatMoney(SALON_PRICING.extraChairMonthly[country], country)} / extra chair
              </li>
              <li>Stylist owns diary, clients &amp; direct deposits</li>
              <li>Owner tracks chair rent &amp; WP + Woo shop</li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() =>
              selectPlan('salon', `Salon plan (${formatMoney(salonPrice, country)}/mo)`)
            }
            className={`w-full py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              settings.plan === 'salon'
                ? 'bg-[#F2F4F7] text-[#475569]'
                : 'border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
            }`}
          >
            {settings.plan === 'salon' ? 'Current plan' : 'Select Salon'}
          </button>
        </div>

        <div className="bg-white border border-[#0F5C4D] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs text-[#0F5C4D] font-medium">For schools &amp; crèches</p>
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">School</h2>
            <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
              {formatMoney(schoolPrice, country)}{' '}
              <span className="text-xs font-sans font-normal text-[#64748B]">/ month</span>
            </p>
            <div className="flex flex-wrap gap-1 pt-1">
              {SCHOOL_PRICE_BANDS.filter((b) => b.id !== 'starter').map((band) => (
                <button
                  key={band.id}
                  type="button"
                  onClick={() => setSchoolBand(band.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                    schoolBand === band.id
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                      : 'border-[#E4E7EC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {band.range.replace(' learners', '')}
                </button>
              ))}
            </div>
            <ul className="space-y-2 text-sm text-[#475569] pt-2 border-t border-[#E4E7EC]">
              <li>Fee invoicing, credit notes &amp; part payments</li>
              <li>Overdue WhatsApp reminders &amp; Bills/AP</li>
              <li>SA-SAMS / EMIS CSV mapping &amp; portals</li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() =>
              selectPlan(
                'school',
                `School plan (${formatMoney(schoolPrice, country)}/mo)`,
                schoolBand
              )
            }
            className={`w-full py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              settings.plan === 'school'
                ? 'bg-[#F2F4F7] text-[#475569]'
                : 'bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white'
            }`}
          >
            {settings.plan === 'school' ? 'Current plan' : 'Select School'}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#64748B] -mt-3">
        Plan buttons update this workspace&apos;s plan tier locally without charging a card or payment gateway. Connect and verify a live billing provider before self-service customer upgrades.
      </p>

      {/* Independent Chair Renter — Direct to Platform Billing */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Independent chair renter plans (paid directly to the platform)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Chair renters self-onboard, own their subdomain, business email, and customer data — they pay OmniGrow directly, not the salon owner.
            </p>
          </div>
          <p className="text-xs text-[#475569] shrink-0">
            Self-onboard: <strong className="text-[#0F5C4D]">{formatMoney(0, country)}</strong> · Assisted setup:{' '}
            <strong className="font-mono-num text-[#0F172A]">
              {formatMoney(CHAIR_ASSISTED_ONBOARD_PRICE[country], country)}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CHAIR_RENTER_PLANS.map((plan) => (
            <div
              key={plan.id}
              className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{plan.label}</p>
                <p className="font-mono-num text-xl font-semibold text-[#0F5C4D] mt-1">
                  {formatMoney(plan.monthly[country], country)}
                  <span className="text-xs font-sans font-normal text-[#64748B]"> / month</span>
                </p>
                <p className="text-xs text-[#475569] mt-1">{plan.tagline}</p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#475569] pt-2 border-t border-[#E4E7EC]">
                {plan.features.map((f) => (
                  <li key={f}>· {f}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="p-5 rounded-xl bg-[#EAF3F1]/45 border border-[#C6DDD7] space-y-2.5">
            <p className="text-sm font-semibold text-[#0F172A]">Custom email mailbox add-on</p>
            <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
              {formatMoney(EMAIL_ADDON_PRICE[country], country)}
              <span className="text-xs font-sans font-normal text-[#64748B]"> / mailbox / mo</span>
            </p>
            <p className="text-xs text-[#475569] leading-relaxed">
              Give salons, schools, or chair renters branded email (e.g. <strong>thandi@yourbrand</strong>) with guided MX, SPF &amp; DKIM DNS records right in onboarding.
            </p>
            <p className="text-[11px] text-[#0F5C4D] font-medium pt-1">
              Data portability guaranteed: leaving a salon transfers 100% of stylist-owned customers.
            </p>
          </div>
        </div>
      </section>

      {/* Default Subdomain vs Upfront Vanity Domain & Hosting */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Domain &amp; hosting pricing (subdomain default vs. vanity domain)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Every workspace starts on a free platform subdomain. Tenants who want their own vanity domain pay domain registration, DNS setup, and hosting upfront.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('site')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline shrink-0 cursor-pointer"
            >
              Configure site &amp; domain →
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#EAF3F1]/45 border border-[#C6DDD7] space-y-1">
            <p className="font-semibold text-[#0F5C4D]">Default subdomain</p>
            <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
              {formatMoney(0, country)}
            </p>
            <p className="text-[#475569]">
              <span className="font-mono-num">{settings.slug}.omnigrow365.com</span> with SSL included on every plan.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-1">
            <p className="font-semibold text-[#0F172A]">Vanity domain + DNS setup</p>
            <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
              +{formatMoney(DOMAIN_SETUP_FEE[country], country)}
              <span className="text-xs font-sans font-normal text-[#64748B]"> setup + TLD/yr</span>
            </p>
            <p className="text-[#475569]">
              Paid upfront before registration, SSL &amp; DNS provisioning.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-1">
            <p className="font-semibold text-[#0F172A]">Managed Enhance hosting</p>
            <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
              {formatMoney(HOSTING_FEES.monthly[country], country)}
              <span className="text-xs font-sans font-normal text-[#64748B]"> / mo</span>
            </p>
            <p className="text-[#475569]">
              Or <strong className="font-mono-num">{formatMoney(HOSTING_FEES.annual[country], country)}/yr</strong> paid upfront when launching a custom domain.
            </p>
          </div>
        </div>
      </section>

      {/* Comparison Matrix */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Plan comparison ({isSchool ? 'Schools' : 'Salons'} · {profile.currencyCode})
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Concrete limits across every stage from free onboarding to paid retainer.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="px-6 py-2.5 font-medium">Capability</th>
                <th className="px-4 py-2.5 font-medium">Free</th>
                <th className="px-4 py-2.5 font-medium">3-Month Pilot</th>
                <th className="px-6 py-2.5 font-medium text-[#0F5C4D]">Paid Plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {comparisonRows.map((row) => (
                <tr key={row.feature}>
                  <td className="px-6 py-3 font-medium text-[#0F172A]">{row.feature}</td>
                  <td className="px-4 py-3 text-[#475569]">{row.free}</td>
                  <td className="px-4 py-3 text-[#475569]">{row.pilot}</td>
                  <td className="px-6 py-3 font-medium text-[#0F172A]">{row.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Business Model Funnel Strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Revenue &amp; conversion flow
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Four stacked revenue streams so day-one setup costs are covered upfront.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-4 rounded-lg bg-[#F7F8FA] space-y-1">
            <p className="text-[#64748B]">01. Wedge entry</p>
            <p className="font-semibold text-[#0F172A]">Free cap or 90-day pilot</p>
            <p className="text-[#475569]">Removes friction to adopt the intake form &amp; CRM.</p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FA] space-y-1">
            <p className="text-[#64748B]">02. Once-off setup</p>
            <p className="font-mono-num font-semibold text-[#0F172A]">
              {formatMoney(SETUP_PACK_PRICES[settings.sector][country], country)} +{' '}
              {formatMoney(DIGITISATION_PACK_PRICES[country], country)}
            </p>
            <p className="text-[#475569]">Covers domain, WP/Woo launch, data import &amp; OCR setup.</p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FA] space-y-1">
            <p className="text-[#64748B]">03. Monthly retainer</p>
            <p className="font-mono-num font-semibold text-[#0F5C4D]">
              {formatMoney(isSchool ? schoolPrice : salonPrice, country)}/mo
            </p>
            <p className="text-[#475569]">Predictable recurring revenue by learner band or chair count.</p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FA] space-y-1">
            <p className="text-[#64748B]">04. Usage wallet</p>
            <p className="font-semibold text-[#0F172A]">Prepaid add-on margins</p>
            <p className="text-[#475569]">OCR scans, DocuSeal e-sign packs, WhatsApp API &amp; AI briefs.</p>
          </div>
        </div>
      </div>

      {/* Optional add-ons & prepaid usage wallet */}
      <WalletAddonsPanel
        data={data}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
        externalModalTab={quickModalTab}
        onClearExternalModal={() => setQuickModalTab(null)}
      />

      {/* Pilot & Add-ons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            3-month customer pilot
          </h3>
          <p className="text-sm text-[#475569] leading-relaxed">
            Give 3–5 early customers full access free for 90 days in exchange for feedback and a
            reference. Always state the later monthly price upfront (
            <span className="font-mono-num">
              {formatMoney(isSchool ? schoolPrice : salonPrice, country)}/mo
            </span>
            ).
          </p>
          <button
            type="button"
            onClick={() => selectPlan('pilot', '3-Month Pilot')}
            className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
          >
            {settings.plan === 'pilot' && settings.pilotEndsAt
              ? `Pilot active until ${settings.pilotEndsAt}`
              : 'Activate 3-month pilot'}
          </button>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Direct payments &amp; add-ons
          </h3>
          <ul className="space-y-1.5 text-sm text-[#475569]">
            <li>Fees and deposits settle straight into your own bank / Mobile Money account</li>
            <li>WhatsApp click-to-chat stays free; API bundles bill per usage</li>
            <li>Once-off pack for importing legacy spreadsheets and paper archives</li>
          </ul>
        </div>
      </div>

      {/* Once-off setup + narrow-first revenue planner */}
      <LaunchPricingPlanner isSchool={isSchool} country={country} />
    </div>
  );
};

interface LaunchPricingPlannerProps {
  isSchool: boolean;
  country: 'ZA' | 'UG';
}

const LaunchPricingPlanner: React.FC<LaunchPricingPlannerProps> = ({ isSchool, country }) => {
  const defaultSetup = SETUP_PACK_PRICES[isSchool ? 'school' : 'salon'][country];
  const defaultMonthly = isSchool
    ? getSchoolMonthlyPrice('small', country)
    : getSalonMonthlyPrice(SALON_PRICING.baseChairs, country);
  const defaultDigitise = DIGITISATION_PACK_PRICES[country];

  const [setupFee, setSetupFee] = React.useState(defaultSetup);
  const [monthlyFee, setMonthlyFee] = React.useState(defaultMonthly);
  const [includeDigitisation, setIncludeDigitisation] = React.useState(true);
  const [digitiseFee, setDigitiseFee] = React.useState(defaultDigitise);
  const [clientCount, setClientCount] = React.useState(10);

  const onceOffTotal = (setupFee + (includeDigitisation ? digitiseFee : 0)) * clientCount;
  const monthlyRecurring = monthlyFee * clientCount;

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
      <div>
        <h3 className="font-display text-base font-semibold text-[#0F172A]">
          Narrow-first launch &amp; pricing calculator
        </h3>
        <p className="text-xs text-[#64748B] mt-1">
          Test charging a once-off launch fee (covers domain, hosting &amp; setup time) plus recurring monthly revenue — and close the first 5–10 paying clients before automating every API.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1">
          <span className="text-xs text-[#475569]">Once-off setup fee</span>
          <input
            type="number"
            min={0}
            value={setupFee}
            onChange={(e) => setSetupFee(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-[#475569]">Monthly retainer</span>
          <input
            type="number"
            min={0}
            value={monthlyFee}
            onChange={(e) => setMonthlyFee(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-[#475569]">Paper-to-digital add-on</span>
          <input
            type="number"
            min={0}
            disabled={!includeDigitisation}
            value={digitiseFee}
            onChange={(e) => setDigitiseFee(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num disabled:bg-[#F7F8FA] disabled:text-[#94A3B8] focus:outline-none focus:border-[#0F5C4D]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-[#475569]">Paying {isSchool ? 'schools' : 'salons'}</span>
          <select
            value={clientCount}
            onChange={(e) => setClientCount(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white font-mono-num focus:outline-none focus:border-[#0F5C4D]"
          >
            <option value={5}>5 clients (validate)</option>
            <option value={10}>10 clients (first wedge)</option>
            <option value={25}>25 clients (scale)</option>
          </select>
        </label>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
        <input
          type="checkbox"
          checked={includeDigitisation}
          onChange={(e) => setIncludeDigitisation(e.target.checked)}
          className="accent-[#0F5C4D]"
        />
        Bundle Papermerge + DocuSeal digitisation pack into once-off launch fee
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E4E7EC]">
        <div className="p-3.5 rounded-lg bg-[#F7F8FA]">
          <p className="text-[11px] text-[#64748B]">Upfront setup cash</p>
          <p className="font-mono-num text-lg font-semibold text-[#0F172A] mt-0.5">
            {formatMoney(onceOffTotal, country)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-[#F7F8FA]">
          <p className="text-[11px] text-[#64748B]">Monthly recurring (MRR)</p>
          <p className="font-mono-num text-lg font-semibold text-[#0F5C4D] mt-0.5">
            {formatMoney(monthlyRecurring, country)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-[#F7F8FA]">
          <p className="text-[11px] text-[#64748B]">Year 1 gross (before hosting/WA)</p>
          <p className="font-mono-num text-lg font-semibold text-[#0F172A] mt-0.5">
            {formatMoney(onceOffTotal + monthlyRecurring * 12, country)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#475569] pt-1">
        <p>
          <strong className="text-[#0F172A]">1. Pick one wedge:</strong> Close 5–10{' '}
          {isSchool ? 'independent crèches/schools' : 'salons'} in one area first.
        </p>
        <p>
          <strong className="text-[#0F172A]">2. Charge upfront:</strong> Cover domain, hosting, and
          scanning time with a once-off setup fee.
        </p>
        <p>
          <strong className="text-[#0F172A]">3. Automate after renewal:</strong> Spin up the first
          sites with the blueprint before building full automation.
        </p>
      </div>
    </div>
  );
};
