import React from 'react';
import { ArrowRight, CalendarCheck, Check, Copy, CreditCard, ExternalLink } from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import { isModuleEnabled } from '../data/modulesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { getInvoicePaidTotal } from '../store/storage';
import type { OmniGrowData, WorkspaceTab } from '../types/omnigrow';

interface ChecklistViewProps {
  data: OmniGrowData;
  onNavigate: (tab: WorkspaceTab) => void;
  onMarkShared: () => void;
  onCopyLink: () => void;
}

export const ChecklistView: React.FC<ChecklistViewProps> = ({
  data,
  onNavigate,
  onMarkShared,
  onCopyLink,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const copy = getSectorCopy(settings);
  const profile = COUNTRY_PROFILES[settings.country];
  const intakeUrl = `${window.location.origin}${window.location.pathname}#/intake/${settings.slug}`;

  const totalRecordCount = isSchool ? data.learners.length : data.clients.length;
  const freeCapPercent = Math.min(100, Math.round((totalRecordCount / settings.freeCap) * 100));

  const schoolHasSetup = Boolean(settings.setupReviewedAt) || data.feePlans.length > 0 && data.grades.length > 0 && settings.payments.bankName.trim().length > 0;
  const schoolHasPeople = data.learners.length > 0;
  const schoolHasShared = Boolean(settings.sharedLinkAt);
  const schoolHasFirstWin = data.invoices.some(
    (inv) => (inv.status === 'sent' || inv.status === 'part_paid' || inv.status === 'paid') && getInvoicePaidTotal(inv) > 0
  );

  const isSplitMode =
    settings.country === 'ZA' && settings.payments.collectionMode === 'omnigrow_split';
  const splitCommissionPct = settings.payments.paystackSplit?.commissionPercent ?? 5;
  const hasPayoutReady =
    isSplitMode
      ? Boolean(settings.payments.paystackSplit?.accountNumber)
      : settings.payments.bankName.trim().length > 0;
  const salonHasSetup =
    Boolean(settings.setupReviewedAt) ||
    (data.services.length > 0 && data.staff.length > 0 && hasPayoutReady);
  const salonHasPeople = data.clients.length > 0;
  const salonHasShared = Boolean(settings.sharedLinkAt);
  const salonHasFirstWin = data.bookings.some((b) => Boolean(b.confirmationSentAt));

  const tplName = settings.sectorTemplateName;
  const tplTerm = settings.sectorTemplateTerminology;
  const tplSteps = (settings.templateWizardSteps ?? [])
    .filter((s) => s.enabled)
    .sort((a, b) => a.order - b.order);
  const useTemplateSteps = Boolean(tplName && tplSteps.length > 0);
  const siteReady = Boolean(
    data.siteLaunch?.domainReserved &&
      data.siteLaunch?.hostingCreated &&
      data.siteLaunch?.wordpressInstalled
  );

  const steps = useTemplateSteps
    ? tplSteps.map((s, idx) => ({
        index: String(idx + 1).padStart(2, '0'),
        title: s.title,
        detail: s.description || `Open ${s.targetTab.replace('_', ' ')} to configure this step.`,
        done:
          (s.targetTab === 'site' && siteReady) ||
          (s.targetTab === 'share' && Boolean(settings.sharedLinkAt)) ||
          (s.targetTab === 'setup' && Boolean(settings.setupReviewedAt)),
        actionLabel: 'Open step',
        tab: s.targetTab,
        secondaryLabel: undefined as string | undefined,
        secondaryTab: undefined as WorkspaceTab | undefined,
      }))
    : isSchool
    ? [
        {
          index: '01',
          title: 'Set up grades, classes and fee schedule',
          detail: `${data.grades.length} classes and ${data.feePlans.length} fee plans configured for ${settings.currentTerm} (${profile.currencyCode}).`,
          done: schoolHasSetup,
          actionLabel: 'Review setup',
          tab: 'setup' as WorkspaceTab,
        },
        {
          index: '02',
          title: 'Bring learners in & share enrolment link',
          detail: 'Import a CSV of learners or share your WhatsApp enrolment link to create records and draft invoices automatically.',
          done: schoolHasPeople && schoolHasShared,
          actionLabel: 'Share link',
          tab: 'share' as WorkspaceTab,
          secondaryLabel: 'Import CSV',
          secondaryTab: 'import' as WorkspaceTab,
        },
        {
          index: '03',
          title: 'First win: send one invoice and record its payment',
          detail:
            profile.code === 'UG'
              ? 'Approve a draft invoice, send on WhatsApp, and record a cash, bank, or mobile money part payment.'
              : 'Approve a draft invoice, send on WhatsApp, and record cash or EFT from day one.',
          done: schoolHasFirstWin,
          actionLabel: 'Open invoices',
          tab: 'invoices' as WorkspaceTab,
        },
        {
          index: '04',
          title: 'Get your own domain (optional)',
          detail: siteReady && data.siteLaunch
            ? `${data.siteLaunch.selectedDomain} connected.`
            : `Your free ${settings.slug}.omnigrow365.com link works right away. Connect a custom domain or 5-page site anytime.`,
          done: siteReady,
          actionLabel: 'Domain options',
          tab: 'site' as WorkspaceTab,
        },
      ]
    : [
        {
          index: '01',
          title: `Set up ${copy.offeringLabel.toLowerCase()}, prices and ${copy.resourcePlural.toLowerCase()}`,
          detail: `${data.services.length} ${data.services.length === 1 ? 'service' : 'services'} · ${data.staff.length} ${copy.resourcePlural.toLowerCase()} ready${settings.requireDeposit ? ' with booking deposits enabled' : ''}.`,
          done: salonHasSetup,
          actionLabel: 'Review setup',
          tab: 'setup' as WorkspaceTab,
        },
        {
          index: '02',
          title: `Share your booking link & QR`,
          detail: `Share your link today on WhatsApp, Facebook, or TikTok — or import existing ${copy.customerLabelPlural.toLowerCase()}.`,
          done: salonHasPeople && salonHasShared,
          actionLabel: 'Share & QR',
          tab: 'share' as WorkspaceTab,
          secondaryLabel: 'Import CSV',
          secondaryTab: 'import' as WorkspaceTab,
        },
        {
          index: '03',
          title: `First win: take one ${copy.recordLabel.toLowerCase()} and confirm`,
          detail: `Confirm a ${copy.recordLabel.toLowerCase()}, mark the deposit received when paid, and message the ${copy.customerLabel.toLowerCase()} on WhatsApp.`,
          done: salonHasFirstWin,
          actionLabel: 'Open pipeline',
          tab: 'crm' as WorkspaceTab,
        },
        {
          index: '04',
          title: 'Get your own domain (optional)',
          detail: siteReady && data.siteLaunch
            ? `${data.siteLaunch.selectedDomain} connected.`
            : `Your free ${settings.slug}.omnigrow365.com booking link works right away. Add a custom domain or 5-page site anytime.`,
          done: siteReady,
          actionLabel: 'Domain options',
          tab: 'site' as WorkspaceTab,
        },
      ];

  const completedCount = steps.filter((s) => s.done).length;
  const customerPlural = tplTerm ? `${tplTerm.customerLabel}s` : isSchool ? 'Learners' : 'Clients';
  const waShareMessage = tplTerm
    ? `Hello! Please use our online ${tplTerm.bookingLabel.toLowerCase()} link for ${settings.businessName}: ${intakeUrl}`
    : isSchool
    ? `Hello parents! Please use our enrolment link to register your learner with ${settings.businessName}: ${intakeUrl}`
    : `Hi! Book your next appointment at ${settings.businessName} here: ${intakeUrl}`;
  const waUrl = buildWhatsAppUrl(settings.whatsappNumber, waShareMessage, profile.phoneCountryCode);

  // Summary numbers
  const schoolOutstanding = data.invoices
    .filter((i) => i.status !== 'draft')
    .reduce((sum, i) => sum + Math.max(0, i.amountDue - getInvoicePaidTotal(i)), 0);
  const schoolDrafts = data.invoices.filter((i) => i.status === 'draft').length;
  const salonUpcoming = data.bookings.filter((b) => b.stage === 'booked' || b.stage === 'confirmed').length;
  const salonDepositsPending = data.bookings.filter((b) => b.depositStatus === 'requested').length;
  const salonDepositsReceived = data.bookings.filter((b) => b.depositStatus === 'paid').length;
  const rsvCount = data.reservationEngine?.reservations?.length ?? 0;
  const rsvResourcesCount = data.reservationEngine?.config?.resources?.length ?? 0;
  const catalogCount = data.billingEngine?.config?.catalog?.length ?? 0;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-1">
          <p className="text-xs text-[#64748B]">
            {tplName
              ? `${tplName} · ${profile.label} (${profile.currencyCode}) · ${profile.privacyLaw}`
              : isSchool
              ? `${profile.label} · ${settings.currentTerm} ${settings.currentYear} · ${profile.privacyLaw}`
              : `Salon workspace · ${profile.currencyCode}`}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Launch checklist
          </h1>
          <p className="text-sm text-[#475569]">
            {completedCount} of {steps.length} steps complete. Every submission from your intake form creates the CRM record and next action automatically.
          </p>
        </div>
        <div className="lg:col-span-4 flex lg:justify-end gap-2">
          {isModuleEnabled(settings, 'intake') && (
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open intake form
            </button>
          )}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onMarkShared}
            className="px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            Share on WhatsApp
            <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" />
          </a>
        </div>
      </div>

      {/* Snapshot metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-xs text-[#64748B]">
            {customerPlural}
          </p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {totalRecordCount}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {settings.plan === 'free' ? `${freeCapPercent}% of ${settings.freeCap} free cap` : `${settings.plan} plan active`}
          </p>
        </div>
        {useTemplateSteps ? (
          <>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">
                {tplTerm ? `${tplTerm.bookingLabel}s` : 'Reservations'}
              </p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {rsvCount}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Reservation engine</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">
                {tplTerm ? tplTerm.resourceLabel : 'Resources'}
              </p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {rsvResourcesCount}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Configured assets</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">
                {tplTerm ? tplTerm.offeringLabel : 'Catalog'}
              </p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {catalogCount}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Billing SKUs</p>
            </div>
          </>
        ) : isSchool ? (
          <>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Draft invoices</p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {schoolDrafts}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Awaiting approval</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Outstanding fees</p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {formatMoney(schoolOutstanding, settings.country)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Sent &amp; part-paid</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Guardians</p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {data.guardians.length}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Linked by phone</p>
            </div>
          </>
        ) : (
          <>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Upcoming bookings</p>
              <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                {salonUpcoming}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Booked &amp; confirmed</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Deposits</p>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="font-mono-num text-xl font-semibold text-[#0F5C4D]">
                  {salonDepositsReceived} <span className="text-xs font-sans font-normal text-[#475569]">received</span>
                </span>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span className="font-mono-num text-xl font-semibold text-[#0F172A]">
                  {salonDepositsPending} <span className="text-xs font-sans font-normal text-[#64748B]">requested</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                {isSplitMode
                  ? `Split via Paystack · ${splitCommissionPct}% OmniGrow fee`
                  : `Direct to ${settings.businessName} · 0% fee`}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Active menu</p>
              <p className="mt-1 text-base sm:text-lg font-semibold text-[#0F172A] tabular-nums">
                {data.services.length} {data.services.length === 1 ? 'service' : 'services'} · {data.staff.length} staff
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Ready on your booking link</p>
            </div>
          </>
        )}
      </div>

      {/* Four-step checklist */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC]">
        {steps.map((step) => (
          <div
            key={step.index}
            className="p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              <div
                className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono-num font-medium shrink-0 border ${
                  step.done
                    ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                    : 'bg-white border-[#D0D5DD] text-[#475569]'
                }`}
                aria-label={step.done ? 'Completed' : 'Pending'}
              >
                {step.done ? <Check className="w-3.5 h-3.5" /> : step.index}
              </div>
              <div className="space-y-1">
                <h2 className={`text-sm font-semibold ${step.done ? 'text-[#475569]' : 'text-[#0F172A]'}`}>
                  {step.title}
                </h2>
                <p className="text-sm text-[#64748B] max-w-xl">{step.detail}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:shrink-0 pl-11 sm:pl-0">
              {step.secondaryLabel && step.secondaryTab && isModuleEnabled(settings, step.secondaryTab) && (
                <button
                  type="button"
                  onClick={() => onNavigate(step.secondaryTab!)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {step.secondaryLabel}
                </button>
              )}
              {isModuleEnabled(settings, step.tab) ? (
                <button
                  type="button"
                  onClick={() => onNavigate(step.tab)}
                  className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {step.done ? 'View' : step.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('setup')}
                  className="px-3.5 py-2 text-xs font-medium text-[#64748B] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Enable in Setup
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Ready-made intake link strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-semibold text-[#0F172A]">
            Ready-made{' '}
            {tplTerm
              ? `${tplTerm.customerLabel.toLowerCase()} ${tplTerm.bookingLabel.toLowerCase()}`
              : isSchool
              ? 'parent enrolment'
              : 'client booking'}{' '}
            link
          </p>
          <p className="font-mono-num text-xs text-[#475569] truncate">
            {intakeUrl}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCopyLink}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#64748B]" />
            Copy link
          </button>
          {isModuleEnabled(settings, 'share') && (
            <button
              type="button"
              onClick={() => onNavigate('share')}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSchool ? 'WhatsApp & QR' : 'QR code & share'}
            </button>
          )}
        </div>
      </div>

      {/* Verto Atlas global account card */}
      {isModuleEnabled(settings, 'embedded_finance') && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-[#0F172A]">
                Verto global account &amp; multi-currency wallets
              </p>
              <p className="text-xs text-[#64748B]">
                Request your business Verto Atlas account for ZAR, UGX, USD, GBP &amp; EUR wallets, virtual cards, and payouts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('embedded_finance')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Request / open Verto
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* School class attendance quick card */}
      {isSchool && isModuleEnabled(settings, 'attendance') && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-[#0F172A]">
                Class attendance &amp; roster digitization
              </p>
              <p className="text-xs text-[#64748B]">
                Take daily roll calls, upload class roster CSVs, or snap paper registers with AI OCR to digitize attendance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open attendance
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isSchool && (
        <p className="text-xs text-[#64748B] leading-relaxed max-w-3xl">
          {profile.guidanceNote}
        </p>
      )}
    </div>
  );
};
