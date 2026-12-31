import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Globe,
  Package,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import { getSectorCopy } from '../data/sectorCopy';
import type { OmniGrowData, PortalKind } from '../types/omnigrow';
import { CustomerPortalView } from './CustomerPortalView';
import { ParentPortalView } from './ParentPortalView';
import { getStylistSlug, getStylistSubdomainHost } from './StylistSubdomainView';
import { getAuthToken } from '../utils/saasApi';

interface PortalPreviewProps {
  data: OmniGrowData;
  portalKind: PortalKind;
  initialContractId?: string | null;
  initialLearnerId?: string | null;
  initialClientId?: string | null;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onExit: () => void;
  onOpenBookingForm: () => void;
  onOpenStylistSubdomain?: (slug: string) => void;
}

export const PortalPreview: React.FC<PortalPreviewProps> = ({
  data,
  portalKind,
  initialContractId,
  initialLearnerId,
  initialClientId,
  onUpdateData,
  onNotify,
  onExit,
  onOpenBookingForm,
  onOpenStylistSubdomain,
}) => {
  const { settings } = data;
  const copy = useMemo(() => getSectorCopy(settings), [settings]);
  const profile = COUNTRY_PROFILES[settings.country];

  // Selector state for previewing real records from workspace
  const [selectedLearnerId, setSelectedLearnerId] = useState(
    (initialLearnerId && data.learners.some((l) => l.id === initialLearnerId)
      ? initialLearnerId
      : data.learners[0]?.id) ?? ''
  );
  const [selectedClientId, setSelectedClientId] = useState(
    (initialClientId && data.clients.some((c) => c.id === initialClientId)
      ? initialClientId
      : data.clients[0]?.id) ?? ''
  );
  const [selectedStaffId, setSelectedStaffId] = useState(
    data.staff[0]?.id ?? ''
  );
  const [staffPreviewClientId, setStaffPreviewClientId] = useState<string | null>(null);
  const [staffPreviewBusy, setStaffPreviewBusy] = useState(false);
  const staffToken = getAuthToken();
  const isStaffSignedIn = Boolean(staffToken);

  const handleStaffPreviewClient = async (nextClientId: string) => {
    if (!nextClientId) {
      setStaffPreviewClientId(null);
      return;
    }
    const token = getAuthToken();
    if (!token) {
      onNotify('Staff sign-in is required to preview a client account.');
      return;
    }
    setStaffPreviewBusy(true);
    try {
      const res = await fetch('/api/staff/portal-preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenant: settings.slug,
          clientId: nextClientId,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(out?.error || 'Could not start staff preview. Sign in again.');
        return;
      }
      setSelectedClientId(nextClientId);
      setStaffPreviewClientId(nextClientId);
      onNotify('Staff preview started (access logged).');
    } catch {
      onNotify('Network error starting staff preview.');
    } finally {
      setStaffPreviewBusy(false);
    }
  };

  const selectedLearner =
    data.learners.find((l) => l.id === selectedLearnerId) ?? data.learners[0];
  const selectedClient =
    data.clients.find((c) => c.id === selectedClientId) ?? data.clients[0];
  const selectedStaff =
    data.staff.find((s) => s.id === selectedStaffId) ?? data.staff[0];

  const isCustomerView = portalKind === 'client' || portalKind === 'customer';
  const portalTitle =
    portalKind === 'parent'
      ? copy.portalName
      : portalKind === 'stylist'
      ? copy.staffPortalName
      : copy.portalName;

  const whatsappContactUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello ${settings.businessName}, I am messaging from my ${portalTitle}.`,
    profile.phoneCountryCode
  );

  // Stylist Portal metrics
  const stylistBookings = selectedStaff
    ? data.bookings.filter((b) => b.staffId === selectedStaff.id)
    : [];
  const stylistReceived = stylistBookings.reduce(
    (s, b) => s + b.payments.reduce((ps, p) => ps + p.amount, 0),
    0
  );
  const stylistRate = selectedStaff?.commissionRate ?? settings.commissionRate ?? 40;
  const stylistCommissionEarned = Math.round(stylistReceived * stylistRate) / 100;
  const stylistPayouts = (data.staffPayouts ?? []).filter(
    (p) => p.staffId === selectedStaff?.id
  );
  const stylistPaidOut = stylistPayouts.reduce((s, p) => s + p.amount, 0);
  const stylistRentPayments = (data.chairRentPayments ?? []).filter(
    (r) => r.staffId === selectedStaff?.id
  );
  const isChairRenter = selectedStaff?.arrangement === 'chair_renter';

  // Full-page standalone integrated Customer / Guest self-service portal
  if (isCustomerView) {
    const activePreviewClient = staffPreviewClientId
      ? data.clients.find((c) => c.id === staffPreviewClientId)
      : selectedClient;
    return (
      <div className="min-h-screen flex flex-col">
        {isStaffSignedIn && data.clients.length > 0 && (
          <div className="bg-[#0F172A] text-white px-4 md:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7]" />
              <span>Staff-only preview · views are recorded in the audit log</span>
            </div>
            <label className="flex items-center gap-2 text-white/85">
              <span>View client:</span>
              <select
                value={staffPreviewClientId ?? ''}
                disabled={staffPreviewBusy}
                onChange={(e) => {
                  void handleStaffPreviewClient(e.target.value);
                }}
                className="bg-[#1E293B] text-white border border-white/20 rounded-md px-2.5 py-1 text-xs cursor-pointer"
              >
                <option value="">Customer sign-in screen</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}{c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="flex-1">
          <CustomerPortalView
            data={data}
            selectedClient={activePreviewClient}
            onSelectClientId={setSelectedClientId}
            initialContractId={initialContractId}
            hasExplicitClientParam={Boolean(staffPreviewClientId)}
            staffPreviewAuthenticated={Boolean(staffPreviewClientId && isStaffSignedIn)}
            onUpdateData={onUpdateData}
            onNotify={onNotify}
            onExit={onExit}
            onOpenBookingForm={onOpenBookingForm}
          />
        </div>
      </div>
    );
  }

  // Full-page standalone integrated Parent / Family self-service portal
  if (portalKind === 'parent') {
    return (
      <ParentPortalView
        data={data}
        selectedLearner={selectedLearner}
        onSelectLearnerId={setSelectedLearnerId}
        initialContractId={initialContractId}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
        onExit={onExit}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      {/* Preview chrome bar */}
      <div className="bg-[#0F172A] text-white px-4 md:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-white/90 hover:text-white font-medium cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to workspace
          </button>
          <span className="text-white/30">|</span>
          <span className="text-white/80">
            Previewing: <strong className="text-white">{portalTitle}</strong>
          </span>
        </div>

        {portalKind === 'stylist' && data.staff.length > 0 && (
          <label className="flex items-center gap-2 text-white/80">
            <span>View {copy.resourceLabel.toLowerCase()}:</span>
            <select
              value={selectedStaff?.id ?? ''}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="bg-white/10 border border-white/20 rounded-md px-2 py-1 text-white text-xs cursor-pointer focus:outline-none"
            >
              {data.staff.map((s) => (
                <option key={s.id} value={s.id} className="text-[#0F172A]">
                  {s.name}
                  {s.arrangement === 'chair_renter' ? ' (Independent)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Portal body */}
      <main className="max-w-4xl mx-auto px-4 md:px-6 py-8 space-y-6">
        {/* Tenant header */}
        <header className="bg-white border border-[#E4E7EC] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F5C4D]">{portalTitle}</p>
            <h1 className="font-display text-2xl font-semibold text-[#0F172A] mt-0.5">
              {settings.businessName}
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              Your private {copy.resourceLabel.toLowerCase()} schedule, assigned bookings, and payout summary.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {portalKind === 'stylist' && selectedStaff && onOpenStylistSubdomain && (
              <button
                type="button"
                onClick={() => onOpenStylistSubdomain(getStylistSlug(selectedStaff))}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Open {getStylistSubdomainHost(selectedStaff, data)}
              </button>
            )}
            <a
              href={whatsappContactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5"
            >
              WhatsApp {settings.businessName}
              <ExternalLink className="w-3 h-3 text-[#64748B]" />
            </a>
          </div>
        </header>

        {/* TEAM / STAFF / RESOURCE PORTAL */}
        {portalKind === 'stylist' && (
          !selectedStaff ? (
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-10 text-center text-sm text-[#475569]">
              No {copy.resourcePlural.toLowerCase()} configured yet. Add them in {copy.setupMenuLabel} to preview their personal portal.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E4E7EC] rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
                <div className="p-5">
                  <p className="text-xs text-[#64748B] inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    {isChairRenter ? 'Independent operator' : copy.resourceLabel}
                  </p>
                  <p className="text-base font-semibold text-[#0F172A] mt-1">{selectedStaff.name}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {selectedStaff.chairLabel || selectedStaff.role} ·{' '}
                    {(selectedStaff.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']).join(', ')}
                  </p>
                </div>

                {isChairRenter ? (
                  <>
                    <div className="p-5">
                      <p className="text-xs text-[#64748B]">{copy.customerLabel} payments kept directly</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F5C4D] mt-1">
                        {formatMoney(stylistReceived, settings.country)}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Direct handle: {selectedStaff.paymentHandle || 'Set in Team & commissions'}
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="text-xs text-[#64748B]">Rent / fee rate</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
                        {formatMoney(selectedStaff.rentAmount ?? 0, settings.country)}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 capitalize">
                        Per {selectedStaff.rentCadence ?? 'week'} · {stylistRentPayments.length} paid
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-5">
                      <p className="text-xs text-[#64748B]">Commission earned ({stylistRate}%)</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F5C4D] mt-1">
                        {formatMoney(stylistCommissionEarned, settings.country)}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 font-mono-num">
                        On {formatMoney(stylistReceived, settings.country)} received
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="text-xs text-[#64748B]">Payouts balance owed</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
                        {formatMoney(Math.max(0, stylistCommissionEarned - stylistPaidOut), settings.country)}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0F5C4D]" />
                    <h2 className="text-sm font-semibold text-[#0F172A]">Your schedule (private view)</h2>
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    Other team members&apos; bookings are hidden
                  </span>
                </div>
                {stylistBookings.length === 0 ? (
                  <p className="p-5 text-xs text-[#64748B]">
                    No {copy.scheduleHeading.toLowerCase()} assigned to {selectedStaff.name} yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4E7EC]">
                    {stylistBookings.map((b) => {
                      const client = data.clients.find((c) => c.id === b.clientId);
                      return (
                        <div key={b.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-medium text-[#0F172A]">
                              {client?.fullName ?? copy.customerLabel} — {b.serviceName}
                            </p>
                            <p className="text-xs text-[#64748B] font-mono-num mt-0.5">
                              {b.endDate ? `${b.date} → ${b.endDate}` : `${b.date} at ${b.time}`}
                              {(b.partySize ?? 1) > 1 ? ` · ${b.partySize} pax` : ''} · Stage: {b.stage}
                            </p>
                          </div>
                          <div className="text-right font-mono-num text-xs">
                            <p className="font-semibold text-[#0F172A]">
                              {formatMoney(b.price, settings.country)}
                            </p>
                            <p className={b.depositStatus === 'paid' ? 'text-[#15803D]' : 'text-[#B45309]'}>
                              Deposit: {b.depositStatus}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
                <p className="text-xs font-semibold text-[#0F172A]">Quick portal &amp; verification links</p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <a
                    href={`#/members/${encodeURIComponent(settings.slug)}?mode=gate`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] font-medium"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Member access gate
                  </a>
                  <a
                    href={`#/intake/${encodeURIComponent(settings.slug)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] font-medium"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Booking form
                  </a>
                  <a
                    href={`#/site/${encodeURIComponent(settings.slug)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] font-medium"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Public website
                  </a>
                  {(data.reservationEngine?.packages ?? [])
                    .filter((p) => p.active)
                    .map((pkg) => (
                      <a
                        key={pkg.id}
                        href={`#/package/${encodeURIComponent(pkg.slug)}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF3F1] text-[#0F5C4D] font-medium hover:bg-[#DCECE8]"
                      >
                        <Package className="w-3.5 h-3.5" />
                        {pkg.title}
                      </a>
                    ))}
                </div>
              </div>
            </div>
          )
        )}

        <p className="text-center text-[11px] text-[#94A3B8]">
          Self-service portal preview · Powered by {settings.businessName} · Protected under {profile.privacyLaw}
        </p>
      </main>
    </div>
  );
};
