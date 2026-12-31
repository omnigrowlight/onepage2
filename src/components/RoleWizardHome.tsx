import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSignature,
  Globe,
  Receipt,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl, formatMoney } from '../data/countryConfig';
import { isModuleEnabled } from '../data/modulesConfig';
import { canSettingsRoleAccessTab, getEffectiveRoleDefinition } from '../data/rolesConfig';
import { getInvoicePaidTotal } from '../store/storage';
import { getStylistSlug, getStylistSubdomainHost } from './StylistSubdomainView';
import type { OmniGrowData, StaffRoleKey, WorkspaceTab } from '../types/omnigrow';

interface RoleWizardHomeProps {
  data: OmniGrowData;
  activeRole: StaffRoleKey;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenPackagesTab?: () => void;
  onOpenStylistSubdomain?: (slug: string) => void;
  pendingApprovalsCount?: number;
}

export const RoleWizardHome: React.FC<RoleWizardHomeProps> = ({
  data,
  activeRole,
  onNavigate,
  onOpenPackagesTab,
  onOpenStylistSubdomain,
  pendingApprovalsCount = 0,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const roleDef = getEffectiveRoleDefinition(settings, activeRole);

  const [activeStep, setActiveStep] = useState(0);
  const [search, setSearch] = useState('');

  const canGo = (tab: WorkspaceTab) =>
    isModuleEnabled(settings, tab) && canSettingsRoleAccessTab(settings, activeRole, tab);

  // Live metrics focused strictly on clients / learners
  const unconfirmedBookings = useMemo(
    () => data.bookings.filter((b) => b.stage === 'booked'),
    [data.bookings]
  );
  const openInvoices = useMemo(
    () =>
      data.invoices.filter((inv) => {
        const paid = getInvoicePaidTotal(inv);
        const credits = (inv.creditNotes ?? []).reduce((s, c) => s + c.amount, 0);
        return Math.max(0, inv.amountDue - paid - credits) > 0;
      }),
    [data.invoices]
  );
  const awaitingDocs = useMemo(
    () => (data.docs ?? []).filter((d) => d.status === 'awaiting_signature').length,
    [data.docs]
  );

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (isSchool) {
      return data.learners
        .filter(
          (l) =>
            !q ||
            l.fullName.toLowerCase().includes(q) ||
            l.payerName.toLowerCase().includes(q) ||
            l.payerPhone.toLowerCase().includes(q)
        )
        .slice(0, 5)
        .map((l) => ({
          id: l.id,
          name: l.fullName,
          sub: `${l.payerName} · ${l.payerPhone}`,
          stage: l.stage,
          phone: l.payerPhone,
        }));
    }
    return data.clients
      .filter(
        (c) =>
          !q ||
          c.fullName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      )
      .slice(0, 5)
      .map((c) => {
        const latest = data.bookings.find((b) => b.clientId === c.id);
        return {
          id: c.id,
          name: c.fullName,
          sub: latest
            ? `${latest.serviceName} · ${latest.date} ${latest.time}`
            : c.phone || 'No phone on file',
          stage: latest?.stage ?? 'new',
          phone: c.phone,
        };
      });
  }, [isSchool, data.learners, data.clients, data.bookings, search]);

  const primaryStylist = data.staff[0];

  const steps = isSchool
    ? [
        {
          id: 'find',
          label: '01. Find or enrol learner',
          title: 'Start with the learner & guardian',
          description:
            'Look up an existing learner to avoid duplicates, or capture a new enrolment with consent and documents.',
          done: data.learners.length > 0,
          primaryLabel: canGo('intake') ? 'Open enrolment form' : 'View learner pipeline',
          primaryTab: (canGo('intake') ? 'intake' : 'crm') as WorkspaceTab,
          secondaryLabel: canGo('import') ? 'Import CSV list' : undefined,
          secondaryTab: (canGo('import') ? 'import' : undefined) as WorkspaceTab | undefined,
        },
        {
          id: 'place',
          label: '02. Place & schedule',
          title: 'Move enquiries forward & book campus visits',
          description:
            'Review applicants inside the pipeline, confirm class placement, or schedule a parent tour or interview.',
          done: data.learners.some((l) => l.stage !== 'applied'),
          primaryLabel: 'Open CRM pipeline',
          primaryTab: 'crm' as WorkspaceTab,
          secondaryLabel: canGo('reservations') ? 'Open reservations' : undefined,
          secondaryTab: (canGo('reservations') ? 'reservations' : undefined) as WorkspaceTab | undefined,
        },
        {
          id: 'follow',
          label: '03. Follow up & file docs',
          title: 'Keep families informed and records signed',
          description: `${openInvoices.length} unpaid invoice${openInvoices.length === 1 ? '' : 's'} and ${awaitingDocs} document${awaitingDocs === 1 ? '' : 's'} awaiting signature.`,
          done: openInvoices.length === 0 && awaitingDocs === 0 && data.learners.length > 0,
          primaryLabel: canGo('invoices') ? 'Open invoices & AR' : canGo('docs') ? 'Open docs & signing' : 'Open CRM pipeline',
          primaryTab: (canGo('invoices') ? 'invoices' : canGo('docs') ? 'docs' : 'crm') as WorkspaceTab,
          secondaryLabel: canGo('contracts') ? 'Open contracts' : canGo('docs') ? 'Open docs & signing' : undefined,
          secondaryTab: (canGo('contracts') ? 'contracts' : canGo('docs') ? 'docs' : undefined) as WorkspaceTab | undefined,
        },
      ]
    : [
        {
          id: 'find',
          label: '01. Welcome client',
          title: 'Find an existing client or add a walk-in',
          description:
            'Search by name or WhatsApp number before creating a booking so client history and preferences stay together.',
          done: data.clients.length > 0,
          primaryLabel: canGo('intake') ? 'Book open time slot' : 'View client pipeline',
          primaryTab: (canGo('intake') ? 'intake' : 'crm') as WorkspaceTab,
          secondaryLabel: canGo('share') ? 'Share booking link / QR' : undefined,
          secondaryTab: (canGo('share') ? 'share' : undefined) as WorkspaceTab | undefined,
        },
        {
          id: 'book',
          label: '02. Confirm diary',
          title: 'Keep today’s appointments running smoothly',
          description: `${unconfirmedBookings.length} booking${unconfirmedBookings.length === 1 ? '' : 's'} awaiting confirmation across ${data.staff.length} active resource${data.staff.length === 1 ? '' : 's'}.`,
          done: unconfirmedBookings.length === 0 && data.bookings.length > 0,
          primaryLabel: canGo('schedule') ? 'Open bookings' : 'Open CRM pipeline',
          primaryTab: (canGo('schedule') ? 'schedule' : 'crm') as WorkspaceTab,
          secondaryLabel: canGo('reservations') ? 'Reservation engine' : undefined,
          secondaryTab: (canGo('reservations') ? 'reservations' : undefined) as WorkspaceTab | undefined,
        },
        {
          id: 'follow',
          label: '03. Docs, deposits & follow-ups',
          title: 'Collect documents, contracts & deposits',
          description: `${awaitingDocs} document pack${awaitingDocs === 1 ? '' : 's'} awaiting signature. Send quick WhatsApp reminders straight from the queue below.`,
          done: awaitingDocs === 0 && data.bookings.length > 0,
          primaryLabel: canGo('docs') ? 'Open docs & signing' : 'Open CRM pipeline',
          primaryTab: (canGo('docs') ? 'docs' : 'crm') as WorkspaceTab,
          secondaryLabel: canGo('contracts') ? 'Contracts & agreements' : canGo('embedded_finance') ? 'Verto global account' : undefined,
          secondaryTab: (canGo('contracts') ? 'contracts' : canGo('embedded_finance') ? 'embedded_finance' : undefined) as WorkspaceTab | undefined,
        },
      ];

  const currentStep = steps[activeStep] ?? steps[0];

  return (
    <div className="space-y-6">
      {/* Client-focused header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#0F5C4D] font-medium">
            {roleDef.label} · {settings.businessName}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            {isSchool ? 'Learner & family desk' : 'Client & booking desk'}
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            A guided daily wizard focused on {isSchool ? 'learners, parents, and fee follow-ups' : 'clients, open time slots, and quick rebookings'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isSchool && activeRole === 'staff' && primaryStylist && onOpenStylistSubdomain && (
            <button
              type="button"
              onClick={() => onOpenStylistSubdomain(getStylistSlug(primaryStylist))}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              My subdomain
            </button>
          )}
          {canGo('intake') && (
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {isSchool ? 'New enrolment' : 'New booking'}
            </button>
          )}
        </div>
      </div>

      {/* Pending Approvals banner */}
      {pendingApprovalsCount > 0 && canGo('crm') && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#92400E]">
            <p className="font-semibold text-[#78350F]">
              {pendingApprovalsCount} pending {pendingApprovalsCount === 1 ? 'approval' : 'approvals'} waiting
            </p>
            <p className="mt-0.5">
              Review checkout orders, membership payments, and event tickets in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('crm')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            Open approvals inbox
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live focus snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">{isSchool ? 'Learners' : 'Clients'}</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {isSchool ? data.learners.length : data.clients.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">
            {isSchool ? 'Open fee invoices' : 'Bookings to confirm'}
          </p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#B45309]">
            {isSchool ? openInvoices.length : unconfirmedBookings.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Docs awaiting sign</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">
            {awaitingDocs}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">{isSchool ? 'Active term' : 'Total bookings'}</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {isSchool ? settings.currentTerm : data.bookings.length}
          </p>
        </div>
      </div>

      {/* Guided 3-step Client Wizard */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
        {/* Stepper bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 border-b border-[#E4E7EC] divide-y md:divide-y-0 md:divide-x divide-[#E4E7EC]">
          {steps.map((step, idx) => {
            const isActive = idx === activeStep;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={`p-4 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  isActive ? 'bg-[#EAF3F1]/55' : 'bg-white hover:bg-[#F7F8FA]'
                }`}
              >
                <div className="min-w-0">
                  <p className={`text-[11px] font-mono-num ${isActive ? 'text-[#0F5C4D] font-semibold' : 'text-[#64748B]'}`}>
                    {step.label}
                  </p>
                  <p className="text-xs font-semibold text-[#0F172A] truncate mt-0.5">
                    {step.title}
                  </p>
                </div>
                {step.done && <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Active wizard step body */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono-num text-[#0F5C4D] font-medium">
              Step {activeStep + 1} of {steps.length}
            </p>
            <h2 className="font-display text-xl md:text-2xl font-semibold text-[#0F172A]">
              {currentStep.title}
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">{currentStep.description}</p>
          </div>

          {/* Step 1 includes live inline lookup */}
          {activeStep === 0 && (
            <div className="max-w-xl space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isSchool
                      ? 'Search learner or guardian name / phone...'
                      : 'Search client name or WhatsApp number...'
                  }
                  className="w-full h-11 pl-10 pr-4 text-sm border border-[#D0D5DD] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]"
                />
              </div>
              {filteredDirectory.length > 0 && (
                <div className="divide-y divide-[#F1F5F9] border border-[#E4E7EC] rounded-xl overflow-hidden">
                  {filteredDirectory.map((person) => (
                    <div
                      key={person.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-[#F7F8FA] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A] truncate">{person.name}</p>
                        <p className="text-[#64748B] truncate font-mono-num">{person.sub}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-[#64748B] capitalize">{person.stage}</span>
                        {person.phone && (
                          <a
                            href={buildWhatsAppUrl(
                              person.phone,
                              `Hello ${person.name}, this is ${settings.businessName}.`,
                              profile.phoneCountryCode
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-md inline-flex items-center gap-1"
                          >
                            WhatsApp
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#F1F5F9]">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(currentStep.primaryTab)}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {currentStep.primaryLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {currentStep.secondaryLabel && currentStep.secondaryTab && (
                <button
                  type="button"
                  onClick={() => onNavigate(currentStep.secondaryTab!)}
                  className="px-4 py-2.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  {currentStep.secondaryLabel}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeStep === 0}
                onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
                className="px-3 py-2 text-xs font-medium text-[#475569] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              {activeStep < steps.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveStep((s) => Math.min(steps.length - 1, s + 1))}
                  className="px-3 py-2 text-xs font-semibold text-[#0F5C4D] hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  Next step
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick role shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {canGo('crm') && (
          <button
            type="button"
            onClick={() => onNavigate('crm')}
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            <Users className="w-4 h-4 text-[#0F5C4D]" />
            <p className="text-sm font-semibold text-[#0F172A]">
              {isSchool ? 'Learner pipeline' : 'Client pipeline'}
            </p>
            <p className="text-xs text-[#64748B]">
              {isSchool ? 'Track admissions & statuses' : 'View client history & rebook'}
            </p>
          </button>
        )}
        {(canGo('schedule') || canGo('reservations')) && (
          <button
            type="button"
            onClick={() => onNavigate(canGo('schedule') ? 'schedule' : 'reservations')}
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            <Calendar className="w-4 h-4 text-[#0F5C4D]" />
            <p className="text-sm font-semibold text-[#0F172A]">
              {canGo('schedule') ? 'Appointments & slots' : 'Reservations desk'}
            </p>
            <p className="text-xs text-[#64748B]">Confirm bookings and avoid conflicts</p>
          </button>
        )}
        {(canGo('invoices') || canGo('contracts') || canGo('docs')) && (
          <button
            type="button"
            onClick={() =>
              onNavigate(canGo('invoices') ? 'invoices' : canGo('contracts') ? 'contracts' : 'docs')
            }
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            {canGo('invoices') ? (
              <Receipt className="w-4 h-4 text-[#0F5C4D]" />
            ) : (
              <FileSignature className="w-4 h-4 text-[#0F5C4D]" />
            )}
            <p className="text-sm font-semibold text-[#0F172A]">
              {canGo('invoices')
                ? 'Invoices & reminders'
                : canGo('contracts')
                ? 'Contracts & signing'
                : 'Docs & waivers'}
            </p>
            <p className="text-xs text-[#64748B]">
              {canGo('invoices')
                ? `${openInvoices.length} unpaid · ${formatMoney(openInvoices.reduce((s, i) => s + Math.max(0, i.amountDue - getInvoicePaidTotal(i)), 0), settings.country)}`
                : `${awaitingDocs} awaiting signature`}
            </p>
          </button>
        )}
        {canGo('memberships') && (
          <button
            type="button"
            onClick={() => onNavigate('memberships')}
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            <CheckCircle2 className="w-4 h-4 text-[#0F5C4D]" />
            <p className="text-sm font-semibold text-[#0F172A]">Membership tiers</p>
            <p className="text-xs text-[#64748B]">
              {(data.membershipTiers ?? []).filter((t) => t.active).length} active plan{(data.membershipTiers ?? []).filter((t) => t.active).length === 1 ? '' : 's'} · certs &amp; perks
            </p>
          </button>
        )}
        {canGo('reservations') && onOpenPackagesTab && (
          <button
            type="button"
            onClick={onOpenPackagesTab}
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            <Globe className="w-4 h-4 text-[#0F5C4D]" />
            <p className="text-sm font-semibold text-[#0F172A]">Packages &amp; vendors</p>
            <p className="text-xs text-[#64748B]">
              {(data.reservationEngine?.packages ?? []).filter((p) => p.active).length} published package{(data.reservationEngine?.packages ?? []).filter((p) => p.active).length === 1 ? '' : 's'}
            </p>
          </button>
        )}
        {canGo('portals') && (
          <button
            type="button"
            onClick={() => onNavigate('portals')}
            className="text-left p-4 bg-white border border-[#E4E7EC] hover:border-[#0F5C4D]/50 rounded-xl transition-colors cursor-pointer space-y-1"
          >
            <ExternalLink className="w-4 h-4 text-[#0F5C4D]" />
            <p className="text-sm font-semibold text-[#0F172A]">Portals &amp; public links</p>
            <p className="text-xs text-[#64748B]">Checkout, member directory, gate &amp; site</p>
          </button>
        )}
      </div>

      {/* Stylist self-service subdomain highlight */}
      {!isSchool && primaryStylist && onOpenStylistSubdomain && activeRole === 'staff' && (
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#0F172A]">
              Your private subdomain: <span className="font-mono-num text-[#0F5C4D]">{getStylistSubdomainHost(primaryStylist, data)}</span>
            </p>
            <p className="text-xs text-[#64748B]">
              Manage your own customers, open slots, and direct bookings independently.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenStylistSubdomain(getStylistSlug(primaryStylist))}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
          >
            Open my workspace
          </button>
        </div>
      )}
    </div>
  );
};
