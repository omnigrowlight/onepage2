import React from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Minus,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { isModuleEnabled } from '../data/modulesConfig';
import { getApRoleLabel, getEffectiveRoles } from '../data/rolesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import type { OmniGrowData, PortalKind, StaffRoleKey, WorkspaceTab } from '../types/omnigrow';

interface PortalsViewProps {
  data: OmniGrowData;
  activeRole: StaffRoleKey;
  onSelectRole: (role: StaffRoleKey) => void;
  onOpenPortal: (kind: PortalKind) => void;
  onOpenIntakePreview: () => void;
  onOpenSitePreview?: () => void;
  onNavigate?: (tab: WorkspaceTab) => void;
  onOpenPackagesTab?: () => void;
  onOpenMembershipsWizard?: () => void;
  onNotify: (msg: string) => void;
}

const SCHOOL_MATRIX_TABS: { tab: WorkspaceTab; label: string }[] = [
  { tab: 'checklist', label: 'Launch checklist (Owner)' },
  { tab: 'wizard', label: 'Client wizard' },
  { tab: 'intake', label: 'Enrolment form' },
  { tab: 'crm', label: 'CRM pipeline' },
  { tab: 'attendance', label: 'Class attendance' },
  { tab: 'reservations', label: 'Reservations & packages' },
  { tab: 'memberships', label: 'Membership tiers' },
  { tab: 'invoices', label: 'Invoices & AR' },
  { tab: 'payables', label: 'Bills & AP' },
  { tab: 'docs', label: 'Docs & OCR' },
  { tab: 'ai', label: 'AI workbench' },
  { tab: 'portals', label: 'Portals & roles' },
  { tab: 'integrations', label: 'Integrations' },
  { tab: 'site', label: 'Site & domain' },
  { tab: 'config_wizards', label: 'Setup wizards' },
  { tab: 'setup', label: 'School setup' },
  { tab: 'plans', label: 'Plan & usage' },
];

const SALON_MATRIX_TABS: { tab: WorkspaceTab; label: string }[] = [
  { tab: 'checklist', label: 'Launch checklist (Owner)' },
  { tab: 'wizard', label: 'Client wizard' },
  { tab: 'intake', label: 'Booking form' },
  { tab: 'crm', label: 'Client pipeline' },
  { tab: 'schedule', label: 'Appointments' },
  { tab: 'reservations', label: 'Reservations & packages' },
  { tab: 'memberships', label: 'Membership tiers' },
  { tab: 'chairs', label: 'Chairs & rent' },
  { tab: 'payables', label: 'Bills & AP' },
  { tab: 'docs', label: 'Docs & OCR' },
  { tab: 'ai', label: 'AI workbench' },
  { tab: 'portals', label: 'Portals & roles' },
  { tab: 'integrations', label: 'Integrations' },
  { tab: 'site', label: 'Site & domain' },
  { tab: 'config_wizards', label: 'Setup wizards' },
  { tab: 'setup', label: 'Salon setup' },
  { tab: 'plans', label: 'Plan & usage' },
];

export const PortalsView: React.FC<PortalsViewProps> = ({
  data,
  activeRole,
  onSelectRole,
  onOpenPortal,
  onOpenIntakePreview,
  onOpenSitePreview,
  onNavigate,
  onOpenPackagesTab,
  onOpenMembershipsWizard,
  onNotify,
}) => {
  const { settings } = data;
  const activeTiers = (data.membershipTiers ?? []).filter((t) => t.active);
  const activePackages = (data.reservationEngine?.packages ?? []).filter((p) => p.active);
  const copy = getSectorCopy(settings);
  const isSchool = copy.isSchool;
  const roles = getEffectiveRoles(settings);
  const matrixTabs: { tab: WorkspaceTab; label: string }[] = isSchool
    ? SCHOOL_MATRIX_TABS
    : SALON_MATRIX_TABS.map((row) => {
        if (row.tab === 'intake') return { ...row, label: `${copy.recordLabel} form` };
        if (row.tab === 'crm') return { ...row, label: `${copy.customerLabel} pipeline` };
        if (row.tab === 'schedule') return { ...row, label: copy.scheduleHeading };
        if (row.tab === 'chairs')
          return {
            ...row,
            label: copy.categoryKey === 'salon' ? 'Chairs & rent' : copy.resourcePlural,
          };
        if (row.tab === 'setup') return { ...row, label: copy.setupMenuLabel };
        return row;
      });

  const copyUrl = (hash: string, label: string) => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onNotify(`Copied ${label} link.`);
  };

  const portalCards: {
    id: string;
    title: string;
    audience: string;
    description: string;
    hash: string;
    actionLabel: string;
    onOpen: () => void;
    meta: string;
  }[] = isSchool
    ? [
        {
          id: 'parent-portal',
          title: 'Parent & Guardian Portal',
          audience: `${data.learners.length} families in workspace`,
          description:
            'Parents see their learner stage, termly/monthly fee invoices, part-payment balance, bank/Mobile Money pay instructions, and consent status.',
          hash: `#/portal/parent?tenant=${encodeURIComponent(settings.slug)}`,
          actionLabel: 'Preview parent portal',
          onOpen: () => onOpenPortal('parent'),
          meta: 'No access to other families or staff AP bills',
        },
        {
          id: 'admissions-portal',
          title: 'Public Admissions Form',
          audience: 'Prospective parents',
          description:
            'Standalone mobile-first enrolment enquiry link that feeds straight into the CRM pipeline with consent capture.',
          hash: `#/intake/${settings.slug}`,
          actionLabel: 'Preview intake form',
          onOpen: onOpenIntakePreview,
          meta: 'Shareable on WhatsApp & WordPress',
        },
      ]
    : [
        {
          id: 'customer-portal',
          title: copy.portalName,
          audience: `${data.clients.length} ${copy.customerLabelPlural.toLowerCase()} on file`,
          description: `Full self-service account portal where ${copy.customerLabelPlural.toLowerCase()} sign in, book single/multi-${copy.durationUnitSingular}/group stays, reschedule or cancel, pay invoices, print receipts, upload documents, e-sign contracts, and manage their profile.`,
          hash: `#/portal/customer?tenant=${encodeURIComponent(settings.slug)}`,
          actionLabel: `Open ${copy.customerLabel.toLowerCase()} portal`,
          onOpen: () => onOpenPortal('customer'),
          meta: `Sign-in, registration & private session per ${copy.customerLabel.toLowerCase()}`,
        },
        {
          id: 'stylist-portal',
          title: copy.staffPortalName,
          audience: `${data.staff.length} ${copy.resourcePlural.toLowerCase()}`,
          description: `Each ${copy.resourceLabel.toLowerCase()} sees only their own schedule, working days, and payout or rent terms — keeping everyone else’s ${copy.customerLabelPlural.toLowerCase()} private.`,
          hash: `#/portal/stylist?tenant=${encodeURIComponent(settings.slug)}`,
          actionLabel: 'Preview team portal',
          onOpen: () => onOpenPortal('stylist'),
          meta: 'Tenant-isolated private view',
        },
        {
          id: 'booking-portal',
          title: `Public ${copy.recordLabel} Form`,
          audience: `New & returning ${copy.customerLabelPlural.toLowerCase()}`,
          description: `Supports single-slot, multi-${copy.durationUnitSingular}, and group requests with dynamic AI document upload linked directly to your CRM.`,
          hash: `#/intake/${settings.slug}`,
          actionLabel: 'Preview booking form',
          onOpen: onOpenIntakePreview,
          meta: 'Shareable on WhatsApp, QR & WordPress',
        },
      ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs text-[#64748B]">
          Role-based access &amp; self-service portals · Tenant-isolated design
        </p>
        <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
          Roles &amp; portals
        </h1>
        <p className="text-sm text-[#475569]">
          Preview dedicated self-service portals for{' '}
          {isSchool
            ? 'parents and prospective families'
            : `${copy.customerLabelPlural.toLowerCase()} and ${copy.resourcePlural.toLowerCase()}`}
          , and test internal staff permissions live using the role switcher.
        </p>
      </div>

      {/* External & self-service portals */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          ...portalCards,
          {
            id: 'one-page-checkout',
            title: 'One-Page Checkout',
            audience: 'Public express checkout',
            description:
              'Single-page checkout for services, fee plans, and deposits with automatic order reference and portal access code.',
            hash: `#/checkout/${encodeURIComponent(settings.slug)}`,
            actionLabel: 'Open checkout',
            onOpen: () => {
              window.location.hash = `#/checkout/${encodeURIComponent(settings.slug)}`;
            },
            meta: 'Embeddable on WordPress, Shopify & Wix',
          },
          {
            id: 'member-directory',
            title: 'Member Directory & Access Gate',
            audience: `${activeTiers.length} active tier${activeTiers.length === 1 ? '' : 's'}`,
            description:
              'Public searchable directory of verified active members plus instant check-in verification gate (?mode=gate).',
            hash: `#/members/${encodeURIComponent(settings.slug)}`,
            actionLabel: 'Open directory',
            onOpen: () => {
              window.location.hash = `#/members/${encodeURIComponent(settings.slug)}`;
            },
            meta: 'Add ?mode=gate for front-desk check-in verification',
          },
          {
            id: 'public-website',
            title: 'Public Website & Storefront',
            audience: 'All visitors',
            description:
              'Live storefront showing offerings, published membership tiers, dynamic packages, and direct portal & booking links.',
            hash: `#/site/${encodeURIComponent(settings.slug)}`,
            actionLabel: 'Open website',
            onOpen: () => {
              if (onOpenSitePreview) onOpenSitePreview();
              else window.location.hash = `#/site/${encodeURIComponent(settings.slug)}`;
            },
            meta: 'Synced directly from your workspace',
          },
        ].map((card) => (
          <div
            key={card.id}
            className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#0F5C4D] inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {card.audience}
                </span>
              </div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">{card.title}</h2>
              <p className="text-xs text-[#475569] leading-relaxed">{card.description}</p>
              <p className="text-[11px] text-[#64748B] pt-1">{card.meta}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={card.onOpen}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {card.actionLabel}
              </button>
              <button
                type="button"
                onClick={() => copyUrl(card.hash, card.title)}
                className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3 text-[#64748B]" />
                Copy link
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Membership & Package Configuration Shortcuts */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Memberships, packages &amp; setup access
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Quickly configure what appears on your public portals, website, and checkout — currently{' '}
              <strong className="text-[#0F172A]">{activeTiers.length}</strong> active membership tier
              {activeTiers.length === 1 ? '' : 's'} and{' '}
              <strong className="text-[#0F172A]">{activePackages.length}</strong> published package
              {activePackages.length === 1 ? '' : 's'}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenMembershipsWizard && (
              <button
                type="button"
                onClick={onOpenMembershipsWizard}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Open setup wizard
              </button>
            )}
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('memberships')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Configure membership tiers
              </button>
            )}
            {onOpenPackagesTab && (
              <button
                type="button"
                onClick={onOpenPackagesTab}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Configure packages &amp; vendors
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                window.location.hash = `#/members/${encodeURIComponent(settings.slug)}?mode=gate`;
              }}
              className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              Open access gate
            </button>
          </div>
        </div>

        {activePackages.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#F1F5F9]">
            {activePackages.map((pkg) => {
              const pkgHash = `#/package/${encodeURIComponent(pkg.slug)}`;
              return (
                <div
                  key={pkg.id}
                  className="p-3.5 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA]/60 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F172A] truncate">{pkg.title}</p>
                    <p className="text-[11px] font-mono-num text-[#64748B] truncate">{pkgHash}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        window.location.hash = pkgHash;
                      }}
                      className="px-2.5 py-1 rounded bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] font-medium text-[#0F172A] cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => copyUrl(pkgHash, pkg.title)}
                      aria-label={`Copy ${pkg.title} link`}
                      className="p-1.5 text-[#64748B] hover:text-[#0F5C4D] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Internal Role Switcher Cards */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Internal staff roles (live workspace preview)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Switching roles updates the sidebar menu immediately and links straight into Bills &amp; AP approval separation.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {roles.map((role) => {
            const isCurrent = activeRole === role.key;
            return (
              <div
                key={role.key}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  isCurrent ? 'border-[#0F5C4D] bg-[#EAF3F1]/25' : 'border-[#E4E7EC]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{role.label}</h3>
                    {isCurrent && <UserCheck className="w-4 h-4 text-[#0F5C4D] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{role.shortDesc}</p>
                  <p className="text-[11px] font-mono-num text-[#64748B]">
                    {role.allowedTabs.filter((t) => isModuleEnabled(settings, t)).length} active modules · AP:{' '}
                    {getApRoleLabel(settings, role.apRole)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectRole(role.key)}
                  className={`w-full py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    isCurrent
                      ? 'bg-[#0F5C4D] text-white'
                      : 'bg-white border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
                  }`}
                >
                  {isCurrent ? 'Active view' : 'View as this role'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Permissions Matrix */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="text-sm font-semibold text-[#0F172A]">Module access matrix</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Preview-only browser RBAC today; enforce the exact same policies server-side in your Laravel Sanctum / tenant API before production launch.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="px-6 py-3 font-medium">Module</th>
                {roles.map((r) => (
                  <th
                    key={r.key}
                    className={`px-4 py-3 font-medium text-center ${
                      activeRole === r.key ? 'text-[#0F5C4D]' : ''
                    }`}
                  >
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {matrixTabs.map((row) => {
                const modEnabled = isModuleEnabled(settings, row.tab);
                return (
                  <tr
                    key={row.tab}
                    className={modEnabled ? 'hover:bg-[#F7F8FA]/60' : 'bg-[#F7F8FA]/70 opacity-65'}
                  >
                    <td className="px-6 py-2.5 font-medium text-[#0F172A]">
                      <span>{row.label}</span>
                      {!modEnabled && (
                        <span className="ml-2 text-[10px] font-mono-num uppercase text-[#64748B]">
                          Off
                        </span>
                      )}
                    </td>
                    {roles.map((r) => {
                      const allowed = r.allowedTabs.includes(row.tab) && modEnabled;
                      return (
                        <td key={r.key} className="px-4 py-2.5 text-center">
                          {allowed ? (
                            <Check className="w-4 h-4 text-[#0F5C4D] mx-auto" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 text-[#CBD5E1] mx-auto" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
