import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  ALL_DAYS,
  RESERVATION_SECTOR_PRESETS,
  formatGlobalMoney,
} from '../../data/enginesConfig';
import { uid } from '../../store/storage';
import type { ReservationSectorId } from '../../types/engines';
import type { OmniGrowData, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame, type WizardStepDef } from './WizardFrame';
import { getReservationEngine, INPUT_CLS, LABEL_CLS, SELECT_CLS } from './wizardUtils';

interface BookingsEngineWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const BookingsEngineWizard: React.FC<BookingsEngineWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const isSchool = data.settings.sector === 'school';
  const engine = getReservationEngine(data);
  const cfg = engine.config;
  const preset =
    RESERVATION_SECTOR_PRESETS.find((p) => p.id === cfg.activeSector) ??
    RESERVATION_SECTOR_PRESETS[0];
  const [step, setStep] = useState(0);

  // Add resource state
  const [resName, setResName] = useState('');
  const [resKind, setResKind] = useState(preset.resourceLabel);
  const [resCap, setResCap] = useState('1');
  const [resLoc, setResLoc] = useState('Main floor');

  // Add offering state
  const [offName, setOffName] = useState('');
  const [offDuration, setOffDuration] = useState('60');
  const [offBuffer, setOffBuffer] = useState('10');
  const [offPrice, setOffPrice] = useState('');
  const [offDepType, setOffDepType] = useState<'none' | 'percent' | 'fixed'>('none');
  const [offDepVal, setOffDepVal] = useState('0');

  const updateResConfig = (patch: Partial<typeof cfg>) => {
    onUpdateData((prev) => {
      const current = getReservationEngine(prev);
      return {
        ...prev,
        reservationEngine: {
          ...current,
          config: { ...current.config, ...patch },
        },
      };
    });
  };

  const applySectorPreset = (sectorId: ReservationSectorId) => {
    const nextPreset = RESERVATION_SECTOR_PRESETS.find((p) => p.id === sectorId);
    if (!nextPreset) return;
    updateResConfig({
      activeSector: sectorId,
      resources: nextPreset.resources.map((r) => ({ ...r, id: uid('res') })),
      offerings: nextPreset.offerings.map((o) => ({ ...o, id: uid('off') })),
    });
    setResKind(nextPreset.resourceLabel);
    onNotify(`Applied ${nextPreset.label} preset.`);
  };

  const handleAddResource = () => {
    if (!resName.trim()) return;
    updateResConfig({
      resources: [
        ...cfg.resources,
        {
          id: uid('res'),
          name: resName.trim(),
          kind: resKind.trim() || preset.resourceLabel,
          capacity: Math.max(1, Number(resCap) || 1),
          location: resLoc.trim() || 'Main floor',
          workingDays: ALL_DAYS.slice(0, 6),
          startHour: '08:30',
          endHour: '17:30',
          active: true,
        },
      ],
    });
    setResName('');
    onNotify('Bookable resource added.');
  };

  const handleAddOffering = () => {
    if (!offName.trim()) return;
    updateResConfig({
      offerings: [
        ...cfg.offerings,
        {
          id: uid('off'),
          name: offName.trim(),
          durationMinutes: Math.max(15, Number(offDuration) || 60),
          bufferMinutes: Math.max(0, Number(offBuffer) || 0),
          capacityPerSlot: 1,
          price: Math.max(0, Number(offPrice) || 0),
          depositType: offDepType,
          depositValue: Math.max(0, Number(offDepVal) || 0),
          resourceKind: preset.resourceLabel,
          description: '',
          active: true,
        },
      ],
    });
    setOffName('');
    setOffPrice('');
    onNotify('Bookable offering added.');
  };

  const activeResources = cfg.resources.filter((r) => r.active);
  const activeOfferings = cfg.offerings.filter((o) => o.active);

  const steps: WizardStepDef[] = [
    {
      id: 'rules',
      label: 'Sector & rules',
      title: 'Choose booking mode & conflict rules',
      description:
        'Pick your reservation preset, slot step interval, cancellation window, and invoice automation.',
      complete: cfg.slotStepMinutes >= 15,
    },
    {
      id: 'resources',
      label: `${preset.resourceLabel}s`,
      title: `Configure bookable ${preset.resourceLabel.toLowerCase()}s & capacity`,
      description:
        'Add chairs, rooms, stylists, labs, or tables that prevent double-booking automatically.',
      complete: activeResources.length > 0,
    },
    {
      id: 'offerings',
      label: `${preset.offeringLabel}s`,
      title: `Configure ${preset.offeringLabel.toLowerCase()}s, durations & deposits`,
      description:
        'Set duration, turnaround buffer, price, and optional deposit policy for each bookable option.',
      complete: activeOfferings.length > 0,
    },
    {
      id: 'review',
      label: 'Review',
      title: 'Booking engine ready',
      description: 'Open Reservations to test live slot availability and customer self-booking.',
      complete: true,
    },
  ];

  return (
    <WizardFrame
      groupLabel="Front office & ops"
      title={isSchool ? 'Campus bookings & tours engine' : 'Bookings & reservations engine'}
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => {
        onNotify('Booking engine wizard saved.');
        onNavigate('reservations');
      }}
      finishLabel="Finish & open Reservations"
    >
      {step === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wiz-rsv-sector" className={LABEL_CLS}>
              Booking sector preset
            </label>
            <select
              id="wiz-rsv-sector"
              value={cfg.activeSector}
              onChange={(e) => applySectorPreset(e.target.value as ReservationSectorId)}
              className={SELECT_CLS}
            >
              {RESERVATION_SECTOR_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.resourceLabel} / {p.offeringLabel})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wiz-rsv-step" className={LABEL_CLS}>
              Slot interval (minutes)
            </label>
            <select
              id="wiz-rsv-step"
              value={cfg.slotStepMinutes}
              onChange={(e) => updateResConfig({ slotStepMinutes: Number(e.target.value) })}
              className={SELECT_CLS}
            >
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={45}>Every 45 minutes</option>
              <option value={60}>Every 60 minutes</option>
            </select>
          </div>
          <div>
            <label htmlFor="wiz-rsv-cancel" className={LABEL_CLS}>
              Free cancellation window (hours)
            </label>
            <input
              id="wiz-rsv-cancel"
              type="number"
              min={0}
              max={168}
              value={cfg.cancellationHours}
              onChange={(e) =>
                updateResConfig({ cancellationHours: Math.max(0, Number(e.target.value) || 0) })
              }
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="wiz-rsv-tz" className={LABEL_CLS}>
              Timezone label
            </label>
            <input
              id="wiz-rsv-tz"
              type="text"
              value={cfg.timezoneLabel}
              onChange={(e) => updateResConfig({ timezoneLabel: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="md:col-span-2 pt-2 border-t border-[#F1F5F9] flex flex-wrap gap-6 text-sm text-[#0F172A]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!cfg.allowOverbooking}
                onChange={(e) => updateResConfig({ allowOverbooking: !e.target.checked })}
                className="w-4 h-4 accent-[#0F5C4D]"
              />
              Block double-bookings automatically
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoCreateInvoiceDraft}
                onChange={(e) => updateResConfig({ autoCreateInvoiceDraft: e.target.checked })}
                className="w-4 h-4 accent-[#0F5C4D]"
              />
              Auto-create invoice draft on confirmation
            </label>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
            {cfg.resources.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#0F172A] truncate">{r.name}</p>
                  <p className="text-xs text-[#64748B] font-mono tabular-nums">
                    {r.kind} · Cap {r.capacity} · {r.location} · {r.startHour}–{r.endHour}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.active}
                      onChange={(e) =>
                        updateResConfig({
                          resources: cfg.resources.map((x) =>
                            x.id === r.id ? { ...x, active: e.target.checked } : x
                          ),
                        })
                      }
                      className="accent-[#0F5C4D]"
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${r.name}`}
                    onClick={() =>
                      updateResConfig({
                        resources: cfg.resources.filter((x) => x.id !== r.id),
                      })
                    }
                    className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input
              type="text"
              placeholder={`${preset.resourceLabel} name`}
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="text"
              placeholder="Location"
              value={resLoc}
              onChange={(e) => setResLoc(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              type="number"
              min={1}
              placeholder="Capacity"
              value={resCap}
              onChange={(e) => setResCap(e.target.value)}
              className={`${INPUT_CLS} tabular-nums`}
            />
            <button
              type="button"
              onClick={handleAddResource}
              className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
            {cfg.offerings.map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#0F172A] truncate">{o.name}</p>
                  <p className="text-xs text-[#64748B] font-mono tabular-nums">
                    {o.durationMinutes} min · Buffer {o.bufferMinutes} min · Deposit:{' '}
                    {o.depositType === 'none'
                      ? 'None'
                      : o.depositType === 'percent'
                      ? `${o.depositValue}%`
                      : formatGlobalMoney(o.depositValue, cfg.defaultCurrency)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                    {formatGlobalMoney(o.price, cfg.defaultCurrency)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${o.name}`}
                    onClick={() =>
                      updateResConfig({
                        offerings: cfg.offerings.filter((x) => x.id !== o.id),
                      })
                    }
                    className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input
              type="text"
              placeholder={`${preset.offeringLabel} name`}
              value={offName}
              onChange={(e) => setOffName(e.target.value)}
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="number"
              min={15}
              placeholder="Duration (m)"
              value={offDuration}
              onChange={(e) => setOffDuration(e.target.value)}
              className={`${INPUT_CLS} tabular-nums`}
            />
            <input
              type="number"
              min={0}
              placeholder="Price"
              value={offPrice}
              onChange={(e) => setOffPrice(e.target.value)}
              className={`${INPUT_CLS} tabular-nums`}
            />
            <button
              type="button"
              onClick={handleAddOffering}
              className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
            <label className="inline-flex items-center gap-2">
              Buffer (min)
              <input
                type="number"
                min={0}
                value={offBuffer}
                onChange={(e) => setOffBuffer(e.target.value)}
                className="w-16 h-8 px-2 border border-[#D0D5DD] rounded-md tabular-nums bg-white"
              />
            </label>
            <label className="inline-flex items-center gap-2">
              Deposit
              <select
                value={offDepType}
                onChange={(e) => setOffDepType(e.target.value as 'none' | 'percent' | 'fixed')}
                className="h-8 px-2 border border-[#D0D5DD] rounded-md bg-white"
              >
                <option value="none">None</option>
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
            {offDepType !== 'none' && (
              <input
                type="number"
                min={0}
                value={offDepVal}
                onChange={(e) => setOffDepVal(e.target.value)}
                aria-label="Deposit amount"
                className="w-24 h-8 px-2 border border-[#D0D5DD] rounded-md tabular-nums bg-white"
              />
            )}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Mode</p>
              <p className="mt-1 text-base font-semibold text-[#0F172A]">{preset.label}</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Active {preset.resourceLabel.toLowerCase()}s</p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                {activeResources.length}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Active {preset.offeringLabel.toLowerCase()}s</p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                {activeOfferings.length}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Slot step</p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F5C4D]">
                {cfg.slotStepMinutes} min
              </p>
            </div>
          </div>
          <p className="text-sm text-[#475569]">
            Double-booking protection is{' '}
            <span className="font-semibold text-[#0F172A]">
              {cfg.allowOverbooking ? 'off (overbooking allowed)' : 'enabled'}
            </span>
            . Free cancellation window is{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
              {cfg.cancellationHours}h
            </span>
            .
          </p>
        </div>
      )}
    </WizardFrame>
  );
};
