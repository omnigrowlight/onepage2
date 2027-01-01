import React, { useState } from 'react';
import { Check, Code2, Globe, Mail, Presentation, Sparkles } from 'lucide-react';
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
  const pct = Math.min(100, Math.round((count / Math.max(1, settings.freeCap)) * 100));
  const [quickModalTab, setQuickModalTab] = useState<WalletTopUpTab | null>(null);

  const [schoolBand, setSchoolBand] = useState<SizeBand>(
    settings.estimatedSize && settings.estimatedSize !== 'starter'
      ? settings.estimatedSize
      : inferSchoolBand(Math.max(count, 40)) === 'starter'
        ? 'small'
        : inferSchoolBand(count)
  );

  const chairCount = Math.max(
    SALON_PRICING.baseChairs,
    data.staff.length || SALON_PRICING.baseChairs
  );
  const salonPrice = getSalonMonthlyPrice(chairCount, country);
  const schoolPrice = getSchoolMonthlyPrice(schoolBand, country);
  const comparisonRows = getPlanComparisonRows(settings.sector, country);

  const currentPlanLabel =
    settings.plan === 'pilot'
      ? '3-month free trial'
      : settings.plan === 'salon'
        ? 'Salon plan'
        : settings.plan === 'school'
          ? 'School plan'
          : 'Free starter';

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
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#64748B]">
            {profile.label} ({profile.currencyCode})
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Plan &amp; usage
          </h1>
          <p className="text-sm text-[#475569] max-w-2xl">
            See your current plan, check how many {isSchool ? 'learners' : 'clients'} and message credits you have left, and choose optional extras anytime.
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

      {/* Clean current usage summary */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#64748B]">
              Current plan
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl font-bold text-[#0F172A]">{currentPlanLabel}</h2>
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#EAF3F1] text-[#0F5C4D]">
                Active
              </span>
            </div>
            {settings.plan === 'pilot' && settings.pilotEndsAt && (
              <p className="text-xs text-[#64748B]">
                Trial ends <span className="font-mono-num text-[#0F172A]">{settings.pilotEndsAt}</span> · Monthly price after trial:{' '}
                <span className="font-mono-num font-medium text-[#0F172A]">
                  {formatMoney(isSchool ? schoolPrice : salonPrice, country)}/mo
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setQuickModalTab('whatsapp')}
            className="self-start sm:self-auto px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
          >
            Add credits
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-2">
            <p className="text-xs text-[#64748B]">{isSchool ? 'Learners' : 'Clients'}</p>
            <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A]">
              {count}
              {settings.plan === 'free' && (
                <span className="text-xs font-sans font-normal text-[#64748B]">
                  {' '}/ {settings.freeCap} free
                </span>
              )}
            </p>
            {settings.plan === 'free' && (
              <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${pct >= 90 ? 'bg-[#B91C1C]' : 'bg-[#0F5C4D]'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-2">
            <p className="text-xs text-[#64748B]">WhatsApp messages left</p>
            <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A]">
              {settings.whatsappBundleRemaining.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#64748B]">Used for automatic reminders</p>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-2">
            <p className="text-xs text-[#64748B]">E-sign documents left</p>
            <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A]">
              {(settings.docusealCredits ?? 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-[#64748B]">Used for signed consent &amp; contracts</p>
          </div>
        </div>
      </section>

      {/* Plans tailored to this business */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Choose a plan</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Start free and upgrade only when your {isSchool ? 'school' : 'business'} grows.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 items-stretch ${
            isSuperAdmin ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {/* Free Starter */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#64748B]">Try it out</p>
              <h3 className="font-display text-xl font-bold text-[#0F172A]">Free starter</h3>
              <p className="font-mono-num text-3xl font-bold text-[#0F172A]">
                {formatMoney(0, country)}
                <span className="text-xs font-sans font-normal text-[#64748B]"> / month</span>
              </p>
              <ul className="space-y-2 text-sm text-[#475569] pt-3 border-t border-[#E4E7EC]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <span>Up to {settings.freeCap} {isSchool ? 'learners' : 'clients'}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <span>Free one-page booking link &amp; WhatsApp button</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <span>Track cash, EFT, card, and Mobile Money payments</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => selectPlan('free', 'Free starter')}
              className={`w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                settings.plan === 'free'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                  : 'border border-[#D0D5DD] text-[#0F172A] hover:border-[#0F5C4D]'
              }`}
            >
              {settings.plan === 'free' ? 'Your current plan' : 'Switch to Free'}
            </button>
          </div>

          {/* Salon Plan (shown to salons & super admin) */}
          {(!isSchool || isSuperAdmin) && (
            <div className="bg-white border-2 border-[#0F5C4D] rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F5C4D]">Best for growing salons</p>
                  <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#EAF3F1] text-[#0F5C4D]">
                    Recommended
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold text-[#0F172A]">Salon plan</h3>
                <p className="font-mono-num text-3xl font-bold text-[#0F172A]">
                  {formatMoney(salonPrice, country)}
                  <span className="text-xs font-sans font-normal text-[#64748B]">
                    {' '}/ month ({chairCount} {chairCount === 1 ? 'stylist' : 'stylists'})
                  </span>
                </p>
                <ul className="space-y-2 text-sm text-[#475569] pt-3 border-t border-[#E4E7EC]">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>
                      {formatMoney(SALON_PRICING.baseMonthly[country], country)} base (includes 2 chairs), +{formatMoney(SALON_PRICING.extraChairMonthly[country], country)} per extra chair
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Unlimited clients, bookings &amp; WhatsApp reminders</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Staff commissions, chair rent &amp; online shop</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() =>
                  selectPlan('salon', `Salon plan (${formatMoney(salonPrice, country)}/mo)`)
                }
                className={`w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  settings.plan === 'salon'
                    ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                    : 'bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white'
                }`}
              >
                {settings.plan === 'salon' ? 'Your current plan' : 'Choose Salon plan'}
              </button>
            </div>
          )}

          {/* School Plan (shown to schools & super admin) */}
          {(isSchool || isSuperAdmin) && (
            <div className="bg-white border-2 border-[#0F5C4D] rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#0F5C4D]">For schools &amp; crèches</p>
                <h3 className="font-display text-xl font-bold text-[#0F172A]">School plan</h3>
                <p className="font-mono-num text-3xl font-bold text-[#0F172A]">
                  {formatMoney(schoolPrice, country)}
                  <span className="text-xs font-sans font-normal text-[#64748B]"> / month</span>
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {SCHOOL_PRICE_BANDS.filter((b) => b.id !== 'starter').map((band) => (
                    <button
                      key={band.id}
                      type="button"
                      onClick={() => setSchoolBand(band.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                        schoolBand === band.id
                          ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                          : 'border-[#E4E7EC] text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {band.range.replace(' learners', '')}
                    </button>
                  ))}
                </div>
                <ul className="space-y-2 text-sm text-[#475569] pt-3 border-t border-[#E4E7EC]">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Fee invoices, part payments &amp; family statements</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Overdue WhatsApp reminders &amp; bills tracking</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Class attendance, parent portal &amp; CSV imports</span>
                  </li>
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
                className={`w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  settings.plan === 'school'
                    ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                    : 'bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white'
                }`}
              >
                {settings.plan === 'school' ? 'Your current plan' : 'Choose School plan'}
              </button>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#64748B]">
          Switching plans here updates your workspace preview without charging your card.
        </p>
      </section>

      {/* Optional add-ons & prepaid credits wallet */}
      <WalletAddonsPanel
        data={data}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
        externalModalTab={quickModalTab}
        onClearExternalModal={() => setQuickModalTab(null)}
      />

      {/* Web address & email — plain language */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A] inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0F5C4D]" />
              Your web address &amp; email
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Every business gets a free web address. You can add your own custom domain (like yourname.{country === 'UG' ? 'co.ug' : 'co.za'}) whenever you are ready.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('site')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline shrink-0 cursor-pointer"
            >
              Manage website →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#EAF3F1]/45 border border-[#C6DDD7] space-y-1.5">
            <p className="font-semibold text-[#0F5C4D]">Free web address</p>
            <p className="font-mono-num text-xl font-bold text-[#0F172A]">{formatMoney(0, country)}</p>
            <p className="text-[#475569] break-all">
              <span className="font-mono-num">{settings.slug}.omnigrow365.com</span> — included free on every plan.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Your own domain name</p>
            <p className="font-mono-num text-xl font-bold text-[#0F172A]">
              +{formatMoney(DOMAIN_SETUP_FEE[country], country)}
              <span className="text-xs font-sans font-normal text-[#64748B]"> once-off setup</span>
            </p>
            <p className="text-[#475569]">
              Plus annual domain registration. We handle setup and security certificates for you.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Full website hosting</p>
            <p className="font-mono-num text-xl font-bold text-[#0F172A]">
              {formatMoney(HOSTING_FEES.monthly[country], country)}
              <span className="text-xs font-sans font-normal text-[#64748B]"> / mo</span>
            </p>
            <p className="text-[#475569]">
              Or <strong className="font-mono-num">{formatMoney(HOSTING_FEES.annual[country], country)}/year</strong> when upgrading to a multi-page website.
            </p>
          </div>
        </div>
      </section>

      {/* Independent chair renters — salons only */}
      {!isSchool && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F5C4D]" />
                Options for independent stylists
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Stylists who rent a chair can get their own booking page, client list, and business email.
              </p>
            </div>
            <p className="text-xs text-[#475569] shrink-0">
              Self setup: <strong className="text-[#0F5C4D]">{formatMoney(0, country)}</strong> · Guided setup:{' '}
              <strong className="font-mono-num text-[#0F172A]">
                {formatMoney(CHAIR_ASSISTED_ONBOARD_PRICE[country], country)}
              </strong>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CHAIR_RENTER_PLANS.map((plan) => (
              <div
                key={plan.id}
                className="p-5 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">{plan.label}</p>
                  <p className="font-mono-num text-xl font-bold text-[#0F5C4D] mt-1">
                    {formatMoney(plan.monthly[country], country)}
                    <span className="text-xs font-sans font-normal text-[#64748B]"> / mo</span>
                  </p>
                  <p className="text-xs text-[#475569] mt-1">{plan.tagline}</p>
                </div>
                <ul className="space-y-1.5 text-xs text-[#475569] pt-2 border-t border-[#E4E7EC]">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="p-5 rounded-xl bg-[#EAF3F1]/45 border border-[#C6DDD7] space-y-2.5">
              <p className="text-sm font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-[#0F5C4D]" />
                Branded email address
              </p>
              <p className="font-mono-num text-xl font-bold text-[#0F172A]">
                {formatMoney(EMAIL_ADDON_PRICE[country], country)}
                <span className="text-xs font-sans font-normal text-[#64748B]"> / mailbox / mo</span>
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Look professional with an email like <strong>name@yourbrand</strong>. If a stylist moves on, they can take their own client list with them.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Simple comparison table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            What&apos;s included
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Compare the Free starter, 3-month trial, and paid {isSchool ? 'School' : 'Salon'} plan.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[560px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="px-5 sm:px-6 py-3 font-medium">Feature</th>
                <th className="px-4 py-3 font-medium">Free starter</th>
                <th className="px-4 py-3 font-medium">3-month trial</th>
                <th className="px-5 sm:px-6 py-3 font-medium text-[#0F5C4D]">Paid plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {comparisonRows.map((row) => (
                <tr key={row.feature}>
                  <td className="px-5 sm:px-6 py-3 font-medium text-[#0F172A]">{row.feature}</td>
                  <td className="px-4 py-3 text-[#475569]">{row.free}</td>
                  <td className="px-4 py-3 text-[#475569]">{row.pilot}</td>
                  <td className="px-5 sm:px-6 py-3 font-medium text-[#0F172A]">{row.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Super Admin only: internal business model, pilot playbook & launch calculator */}
      {isSuperAdmin && (
        <div className="space-y-6 pt-4 border-t border-dashed border-[#CBD5E1]">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748B]">
            Platform admin tools (hidden from customers)
          </p>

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
                <p className="text-[#475569]">OCR scans, e-sign packs, WhatsApp API &amp; AI briefs.</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              3-month customer pilot
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Give 3–5 early customers full access free for 90 days in exchange for feedback and a
              reference. State the later monthly price upfront (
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

          <LaunchPricingPlanner isSchool={isSchool} country={country} />
        </div>
      )}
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
          Launch &amp; pricing calculator
        </h3>
        <p className="text-xs text-[#64748B] mt-1">
          Model a once-off launch fee plus recurring monthly revenue across your first paying customers.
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
            <option value={5}>5 clients</option>
            <option value={10}>10 clients</option>
            <option value={25}>25 clients</option>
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
        Include document digitisation pack in once-off launch fee
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E4E7EC]">
        <div className="p-3.5 rounded-lg bg-[#F7F8FA]">
          <p className="text-[11px] text-[#64748B]">Upfront setup revenue</p>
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
          <p className="text-[11px] text-[#64748B]">Year 1 total (gross)</p>
          <p className="font-mono-num text-lg font-semibold text-[#0F172A] mt-0.5">
            {formatMoney(onceOffTotal + monthlyRecurring * 12, country)}
          </p>
        </div>
      </div>
    </div>
  );
};
