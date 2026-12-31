import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  CalendarCheck,
  ClipboardList,
  Clock,
  CreditCard,
  Layers,
  Receipt,
  Search,
  Ticket,
} from 'lucide-react';
import { isModuleEnabled } from '../data/modulesConfig';
import { getRoleDefinition } from '../data/rolesConfig';
import { getSectorCopy } from '../data/sectorCopy';
import type { OmniGrowData, StaffRoleKey, WorkspaceTab } from '../types/omnigrow';
import { FormBuilder } from './FormBuilder';
import { BookingsEngineWizard } from './wizards/BookingsEngineWizard';
import { EventsWizard } from './wizards/EventsWizard';
import { FeeEngineWizard } from './wizards/FeeEngineWizard';
import { MembershipsPackagesWizard } from './wizards/MembershipsPackagesWizard';
import { PaymentsSetupWizard } from './wizards/PaymentsSetupWizard';
import { ProductsServicesWizard } from './wizards/ProductsServicesWizard';
import { ScheduleHoursWizard } from './wizards/ScheduleHoursWizard';
import { TicketsWizard } from './wizards/TicketsWizard';
import {
  type ConfigWizardKey,
  getWizardDefinitions,
  getWizardReadiness,
} from './wizards/wizardUtils';

interface ConfigWizardsViewProps {
  data: OmniGrowData;
  activeRole: StaffRoleKey;
  initialWizard?: ConfigWizardKey | null;
  onClearInitialWizard?: () => void;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenPackagesTab?: () => void;
  onNotify: (msg: string) => void;
  tenantId?: string;
}

const ICONS: Record<ConfigWizardKey, React.FC<{ className?: string }>> = {
  events: Calendar,
  tickets: Ticket,
  memberships_packages: Award,
  payments: CreditCard,
  fee_engine: Receipt,
  bookings_engine: CalendarCheck,
  catalog: Layers,
  schedule: Clock,
};

export const ConfigWizardsView: React.FC<ConfigWizardsViewProps> = ({
  data,
  activeRole,
  initialWizard,
  onClearInitialWizard,
  onUpdateData,
  onNavigate,
  onOpenPackagesTab,
  onNotify,
  tenantId,
}) => {
  const roleDef = getRoleDefinition(data.settings.sector, activeRole);
  const copy = getSectorCopy(data.settings);
  const eventsModuleEnabled = isModuleEnabled(data.settings, 'reservations');
  const ticketsModuleEnabled = isModuleEnabled(data.settings, 'card_studio');
  const allWizards = useMemo(
    () =>
      getWizardDefinitions(data.settings.sector).filter((w) => {
        if (w.key === 'events' && !eventsModuleEnabled) return false;
        if (w.key === 'tickets' && !ticketsModuleEnabled) return false;
        return true;
      }),
    [data.settings.sector, eventsModuleEnabled, ticketsModuleEnabled]
  );
  const accessibleWizards = useMemo(
    () => allWizards.filter((w) => w.allowedRoles.includes(activeRole)),
    [allWizards, activeRole]
  );
  const restrictedCount = allWizards.length - accessibleWizards.length;

  const [selected, setSelected] = useState<ConfigWizardKey | null>(
    initialWizard && accessibleWizards.some((w) => w.key === initialWizard) ? initialWizard : null
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (initialWizard && accessibleWizards.some((w) => w.key === initialWizard)) {
      setSelected(initialWizard);
      onClearInitialWizard?.();
    }
  }, [initialWizard, accessibleWizards, onClearInitialWizard]);

  useEffect(() => {
    if (selected && !accessibleWizards.some((w) => w.key === selected)) {
      setSelected(null);
    }
  }, [activeRole, selected, accessibleWizards]);

  const handleBack = () => setSelected(null);
  const [formStep, setFormStep] = useState(0);
  const canSetUpForms = Boolean(tenantId) && accessibleWizards.some((w) => w.key === 'fee_engine');

  if (formStep && canSetUpForms) {
    const steps = ['Choose a form', 'What you sell', 'How customers pay', 'Share it'];
    const nav = 'min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#D0D5DD] bg-white cursor-pointer';
    return (
      <div className="space-y-4">
        <button
          type="button"
          className="text-xs font-semibold text-[#0F5C4D] cursor-pointer hover:underline"
          onClick={() => setFormStep(0)}
        >
          ← Back to setup wizards
        </button>
        <h1 className="font-display text-2xl font-semibold text-[#0F172A]">{steps[formStep - 1]}</h1>
        <p className="text-sm text-[#475569]">Step {formStep} of 4. Click Save forms before you leave this wizard.</p>
        <FormBuilder
          tenantId={tenantId!}
          step={formStep}
          catalog={[...(data.services ?? []), ...(data.feePlans ?? []).map((p) => ({ name: p.name, price: p.amount }))]}
        />
        <div className="flex gap-2">
          {formStep > 1 && (
            <button type="button" className={nav} onClick={() => setFormStep(formStep - 1)}>
              Back
            </button>
          )}
          {formStep < 4 && (
            <button
              type="button"
              className={`${nav} !bg-[#0F5C4D] !border-[#0F5C4D] text-white`}
              onClick={() => setFormStep(formStep + 1)}
            >
              Next
            </button>
          )}
        </div>
      </div>
    );
  }

  if (selected === 'events') {
    return (
      <EventsWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onOpenPackagesTab={onOpenPackagesTab}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'tickets') {
    return (
      <TicketsWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'payments') {
    return (
      <PaymentsSetupWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'memberships_packages') {
    return (
      <MembershipsPackagesWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onOpenPackagesTab={onOpenPackagesTab}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'fee_engine') {
    return (
      <FeeEngineWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'bookings_engine') {
    return (
      <BookingsEngineWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'catalog') {
    return (
      <ProductsServicesWizard
        data={data}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (selected === 'schedule') {
    return (
      <ScheduleHoursWizard
        data={data}
        activeRole={activeRole}
        onUpdateData={onUpdateData}
        onBackToHub={handleBack}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  const q = query.trim().toLowerCase();
  const filtered = accessibleWizards.filter(
    (w) =>
      !q ||
      w.title.toLowerCase().includes(q) ||
      w.summary.toLowerCase().includes(q) ||
      w.groupLabel.toLowerCase().includes(q)
  );
  const sellWizards = filtered.filter((w) => w.section === 'sell');
  const opsWizards = filtered.filter((w) => w.section === 'ops');
  const showFormsCard =
    canSetUpForms &&
    (!q ||
      'forms payments kyc event membership'.includes(q) ||
      'build booking membership event and kyc forms'.includes(q));

  const renderRow = (w: (typeof accessibleWizards)[number]) => {
    const Icon = ICONS[w.key];
    const readiness = getWizardReadiness(w.key, data);
    return (
      <button
        key={w.key}
        type="button"
        onClick={() => setSelected(w.key)}
        className="w-full text-left px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#F7F8FA] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F5C4D]/30"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#F2F4F7] flex items-center justify-center shrink-0 mt-0.5">
            <Icon className="w-4 h-4 text-[#0F5C4D]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F172A]">{w.title}</p>
            <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{w.summary}</p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-12 sm:pl-0">
          <span className="text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
            {readiness.statusLabel} <span aria-hidden="true">·</span> {w.durationLabel}
          </span>
          <span className="text-xs font-semibold text-[#0F5C4D] inline-flex items-center gap-1 whitespace-nowrap">
            Open
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {copy.setupMenuLabel} <span aria-hidden="true">·</span> {roleDef.label}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Setup wizards
          </h1>
          <p className="text-sm text-[#475569] max-w-2xl">
            Step-by-step setup for events, tickets, memberships, payments, and daily operations—everything in one place.
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search wizards..."
            aria-label="Search setup wizards"
            className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#D0D5DD] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]"
          />
        </div>
      </div>

      {(sellWizards.length > 0 || showFormsCard) && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold text-[#475569]">Sell &amp; engage</h2>
          <div className="border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#E4E7EC] bg-white">
            {sellWizards.map(renderRow)}
            {showFormsCard && (
              <button
                type="button"
                onClick={() => setFormStep(1)}
                className="w-full text-left px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#F7F8FA] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#F2F4F7] flex items-center justify-center shrink-0 mt-0.5">
                    <ClipboardList className="w-4 h-4 text-[#0F5C4D]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">Forms &amp; payment links</p>
                    <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                      Build booking, membership, event, and KYC forms, choose payment channels, and share links.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#0F5C4D] inline-flex items-center gap-1 whitespace-nowrap pl-12 sm:pl-0 shrink-0">
                  Open
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {opsWizards.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold text-[#475569]">Operations &amp; billing</h2>
          <div className="border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#E4E7EC] bg-white">
            {opsWizards.map(renderRow)}
          </div>
        </section>
      )}

      {filtered.length === 0 && !showFormsCard && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#0F172A]">No matching wizards</p>
          <p className="text-xs text-[#64748B]">Try searching for events, tickets, memberships, or payments.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-2 px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] border border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            Clear search
          </button>
        </div>
      )}

      {restrictedCount > 0 && (
        <p className="text-xs text-[#64748B]">
          {restrictedCount} additional wizard{restrictedCount === 1 ? ' is' : 's are'} hidden for{' '}
          {roleDef.label}. Ask an Owner or Manager to change restricted billing or payment settings.
        </p>
      )}
    </div>
  );
};
