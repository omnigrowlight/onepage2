import React, { useState } from 'react';
import { COUNTRY_PROFILES } from '../../data/countryConfig';
import { ALL_DAYS, timeToMinutes } from '../../data/enginesConfig';
import type { OmniGrowData, StaffRoleKey, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame, type WizardStepDef } from './WizardFrame';
import { getReservationEngine, INPUT_CLS, LABEL_CLS, SELECT_CLS } from './wizardUtils';

interface ScheduleHoursWizardProps {
  data: OmniGrowData;
  activeRole: StaffRoleKey;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const ScheduleHoursWizard: React.FC<ScheduleHoursWizardProps> = ({
  data,
  activeRole,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const isSchool = data.settings.sector === 'school';
  const profile = COUNTRY_PROFILES[data.settings.country];
  const engine = getReservationEngine(data);
  const cfg = engine.config;
  const canEditGlobal = activeRole === 'owner' || activeRole === 'manager' || activeRole === 'clerk';

  const [step, setStep] = useState(0);
  const [bulkStart, setBulkStart] = useState('08:30');
  const [bulkEnd, setBulkEnd] = useState('17:30');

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

  const toggleResourceDay = (resourceId: string, day: string) => {
    updateResConfig({
      resources: cfg.resources.map((r) => {
        if (r.id !== resourceId) return r;
        const has = r.workingDays.includes(day);
        const next = has
          ? r.workingDays.filter((d) => d !== day)
          : ALL_DAYS.filter((d) => d === day || r.workingDays.includes(d));
        return { ...r, workingDays: next };
      }),
    });
  };

  const toggleStaffDay = (staffId: string, day: string) => {
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((st) => {
        if (st.id !== staffId) return st;
        const curr = st.workingDays ?? [];
        const next = curr.includes(day)
          ? curr.filter((d) => d !== day)
          : ALL_DAYS.filter((d) => d === day || curr.includes(d));
        return { ...st, workingDays: next };
      }),
    }));
  };

  const applyBulkHours = () => {
    if (timeToMinutes(bulkEnd) <= timeToMinutes(bulkStart)) {
      onNotify('Closing time must be after opening time.');
      return;
    }
    updateResConfig({
      resources: cfg.resources.map((r) => ({ ...r, startHour: bulkStart, endHour: bulkEnd })),
    });
    onNotify(`Applied ${bulkStart}–${bulkEnd} to all bookable resources.`);
  };

  const steps: WizardStepDef[] = [
    {
      id: 'hours',
      label: 'Opening hours',
      title: 'Set working days & opening hours',
      description:
        'Toggle the days each resource is bookable and adjust opening/closing times. Changes feed live slot availability.',
      complete: cfg.resources.some((r) => r.active && r.workingDays.length > 0),
    },
    {
      id: 'team',
      label: isSchool ? 'Term & rooms' : 'Stylists & chairs',
      title: isSchool ? 'Confirm active school term & rooms' : 'Assign stylist days & chairs',
      description: isSchool
        ? 'Select the active academic term used for new enrolments and campus schedules.'
        : 'Keep each stylist or chair renter’s working days aligned with their diary.',
      complete: isSchool ? Boolean(data.settings.currentTerm) : data.staff.length > 0,
    },
    {
      id: 'cadence',
      label: 'Slot cadence',
      title: 'Tune slot spacing & daily capacity',
      description:
        'Choose how frequently open slots appear in booking pickers to avoid awkward gaps.',
      complete: cfg.slotStepMinutes >= 15,
    },
    {
      id: 'review',
      label: 'Review',
      title: 'Weekly availability snapshot',
      description: 'Verify every active day before opening the live calendar.',
      complete: true,
    },
  ];

  return (
    <WizardFrame
      groupLabel="Team & schedules"
      title={isSchool ? 'Term, rooms & staff schedule' : 'Hours, chairs & team schedule'}
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => {
        onNotify('Schedule & hours saved.');
        onNavigate(!isSchool ? 'schedule' : 'reservations');
      }}
      finishLabel={!isSchool ? 'Finish & open Appointments' : 'Finish & open Reservations'}
    >
      {step === 0 && (
        <div className="space-y-4">
          {canEditGlobal && (
            <div className="p-4 bg-[#F7F8FA] rounded-xl flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="wiz-bulk-start" className={LABEL_CLS}>
                  Bulk open
                </label>
                <input
                  id="wiz-bulk-start"
                  type="time"
                  value={bulkStart}
                  onChange={(e) => setBulkStart(e.target.value)}
                  className="h-10 px-3 text-sm bg-white border border-[#D0D5DD] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="wiz-bulk-end" className={LABEL_CLS}>
                  Bulk close
                </label>
                <input
                  id="wiz-bulk-end"
                  type="time"
                  value={bulkEnd}
                  onChange={(e) => setBulkEnd(e.target.value)}
                  className="h-10 px-3 text-sm bg-white border border-[#D0D5DD] rounded-lg tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={applyBulkHours}
                className="min-h-[40px] px-4 text-xs font-semibold text-[#0F5C4D] bg-white border border-[#0F5C4D] hover:bg-[#EAF3F1] rounded-lg cursor-pointer"
              >
                Apply to all resources
              </button>
            </div>
          )}

          <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
            {cfg.resources.map((res) => (
              <div key={res.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{res.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {res.kind} · {res.location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      aria-label={`${res.name} opening time`}
                      value={res.startHour}
                      onChange={(e) =>
                        updateResConfig({
                          resources: cfg.resources.map((x) =>
                            x.id === res.id ? { ...x, startHour: e.target.value } : x
                          ),
                        })
                      }
                      className="h-9 px-2.5 text-xs bg-white border border-[#D0D5DD] rounded-lg tabular-nums"
                    />
                    <span className="text-xs text-[#64748B]">to</span>
                    <input
                      type="time"
                      aria-label={`${res.name} closing time`}
                      value={res.endHour}
                      onChange={(e) =>
                        updateResConfig({
                          resources: cfg.resources.map((x) =>
                            x.id === res.id ? { ...x, endHour: e.target.value } : x
                          ),
                        })
                      }
                      className="h-9 px-2.5 text-xs bg-white border border-[#D0D5DD] rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${res.name} working days`}>
                  {ALL_DAYS.map((day) => {
                    const active = res.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleResourceDay(res.id, day)}
                        className={`min-h-[36px] px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                            : 'bg-white text-[#475569] border-[#D0D5DD] hover:border-[#0F5C4D]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === 1 && !isSchool && (
        <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
          {data.staff.map((st) => {
            const days = st.workingDays ?? [];
            return (
              <div key={st.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{st.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {st.role} · {st.arrangement === 'chair_renter' ? 'Chair renter' : 'Commission'}
                      {st.chairLabel ? ` · ${st.chairLabel}` : ''}
                    </p>
                  </div>
                  <input
                    type="text"
                    aria-label={`${st.name} chair label`}
                    value={st.chairLabel ?? ''}
                    placeholder="e.g. Chair 1"
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        staff: prev.staff.map((x) =>
                          x.id === st.id ? { ...x, chairLabel: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-32 h-9 px-2.5 text-xs bg-white border border-[#D0D5DD] rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${st.name} working days`}>
                  {ALL_DAYS.map((day) => {
                    const active = days.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleStaffDay(st.id, day)}
                        className={`min-h-[36px] px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                            : 'bg-white text-[#475569] border-[#D0D5DD] hover:border-[#0F5C4D]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {step === 1 && isSchool && (
        <div className="max-w-md space-y-4">
          <div>
            <label htmlFor="wiz-school-term" className={LABEL_CLS}>
              Active term / academic period
            </label>
            <select
              id="wiz-school-term"
              value={data.settings.currentTerm}
              onChange={(e) =>
                onUpdateData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, currentTerm: e.target.value },
                }))
              }
              className={SELECT_CLS}
            >
              {profile.terms.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wiz-school-tz" className={LABEL_CLS}>
              Schedule timezone label
            </label>
            <input
              id="wiz-school-tz"
              type="text"
              value={cfg.timezoneLabel}
              onChange={(e) => updateResConfig({ timezoneLabel: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="max-w-xs">
            <label htmlFor="wiz-sched-step" className={LABEL_CLS}>
              Slot start interval
            </label>
            <select
              id="wiz-sched-step"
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

          <div className="overflow-x-auto border border-[#E4E7EC] rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] text-[#475569]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Resource</th>
                  <th className="py-2.5 px-4 font-semibold">Hours</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Slots / open day</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {cfg.resources.map((r) => {
                  const span = Math.max(0, timeToMinutes(r.endHour) - timeToMinutes(r.startHour));
                  const slotsPerDay = Math.floor(span / Math.max(15, cfg.slotStepMinutes));
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-medium text-[#0F172A]">{r.name}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#475569]">
                        {r.startHour}–{r.endHour}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#0F172A]">
                        {slotsPerDay}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="overflow-x-auto border border-[#E4E7EC] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F8FA] text-[#475569]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Resource</th>
                {ALL_DAYS.map((d) => (
                  <th key={d} className="py-2.5 px-2 font-semibold text-center">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {cfg.resources.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                    {r.name}
                  </td>
                  {ALL_DAYS.map((d) => (
                    <td key={d} className="py-2.5 px-2 text-center font-mono">
                      {r.workingDays.includes(d) ? (
                        <span className="text-[#0F5C4D] font-semibold">Open</span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WizardFrame>
  );
};
