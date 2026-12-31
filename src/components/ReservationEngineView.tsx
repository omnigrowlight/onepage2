import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Coins,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import {
  ALL_DAYS,
  computeBillingTotals,
  computeDepositAmount,
  createDefaultBillingEngine,
  createDefaultReservationEngine,
  formatGlobalMoney,
  generateAvailableSlots,
  GLOBAL_CURRENCIES,
  hasSlotConflict,
  mapTemplateCategoryToReservationSector,
  minutesToTime,
  RESERVATION_SECTOR_PRESETS,
  timeToMinutes,
} from '../data/enginesConfig';
import { diffDaysInclusive, getSectorCopy } from '../data/sectorCopy';
import { todayIso, uid } from '../store/storage';
import type {
  GlobalCurrencyCode,
  ReservationEngineState,
  ReservationOffering,
  ReservationRecord,
  ReservationResource,
  ReservationSectorId,
  ReservationStatus,
} from '../types/engines';
import type { PendingLedgerDraft } from '../types/customerLedger';
import type { OmniGrowData } from '../types/omnigrow';
import { PackagesEngineTab } from './PackagesEngineTab';
import { isModuleEnabled } from '../data/modulesConfig';

interface ReservationEngineViewProps {
  data: OmniGrowData;
  initialTab?: RsvTab | null;
  onClearInitialTab?: () => void;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenBillingEngine?: () => void;
  onSendToLedger?: (draft: PendingLedgerDraft) => void;
  onOpenWizard?: () => void;
  onNotify: (msg: string) => void;
}

type RsvTab = 'desk' | 'resources' | 'offerings' | 'packages' | 'selfbook';

export function ReservationEngineView({
  data,
  initialTab,
  onClearInitialTab,
  onUpdateData,
  onOpenBillingEngine,
  onSendToLedger,
  onOpenWizard,
  onNotify,
}: ReservationEngineViewProps) {
  const isSalon = data.settings.sector === 'salon';
  const eventsEnabled = isModuleEnabled(data.settings, 'reservations');

  const state: ReservationEngineState = useMemo(() => {
    const defaults = createDefaultReservationEngine(data.settings.sector, data.settings.country);
    const derivedSector = mapTemplateCategoryToReservationSector(
      data.settings.sectorTemplateCategory,
      data.settings.sector
    );
    const rawCfg = data.reservationEngine?.config ?? ({} as ReservationEngineState['config']);
    const salonResources: ReservationResource[] = isSalon
      ? data.staff.map((st) => ({
          id: st.id,
          name: st.name,
          kind: st.chairLabel || st.role || 'Stylist',
          capacity: 1,
          location: st.chairLabel || 'Main salon',
          workingDays:
            st.workingDays && st.workingDays.length > 0
              ? st.workingDays
              : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          startHour: st.startHour || '08:30',
          endHour: st.endHour || '17:30',
          active: true,
        }))
      : [];
    const salonOfferings: ReservationOffering[] = isSalon
      ? data.services
          .filter((svc) => !svc.archived)
          .map((svc) => ({
            id: svc.id,
            name: svc.name,
            durationMinutes: Math.max(15, svc.durationMinutes || 60),
            bufferMinutes: Math.max(0, svc.bufferMinutes ?? 10),
            capacityPerSlot: 1,
            price: Number(svc.price) || 0,
            depositType: svc.depositAmount > 0 ? 'fixed' : 'none',
            depositValue: Number(svc.depositAmount) || 0,
            resourceKind: 'Stylist',
            description: svc.description || '',
            active: !svc.isDraft,
          }))
      : [];

    if (!data.reservationEngine) {
      return {
        ...defaults,
        config: {
          ...defaults.config,
          activeSector: derivedSector,
          resources: isSalon ? salonResources : defaults.config.resources,
          offerings: isSalon ? salonOfferings : defaults.config.offerings,
        },
      };
    }
    return {
      config: {
        ...defaults.config,
        ...rawCfg,
        activeSector: rawCfg.activeSector || derivedSector,
        resources: isSalon
          ? salonResources
          : Array.isArray(rawCfg.resources)
            ? rawCfg.resources
            : defaults.config.resources,
        offerings: isSalon
          ? salonOfferings
          : Array.isArray(rawCfg.offerings)
            ? rawCfg.offerings
            : defaults.config.offerings,
      },
      reservations: Array.isArray(data.reservationEngine.reservations)
        ? data.reservationEngine.reservations
        : [],
      packages: Array.isArray(data.reservationEngine.packages)
        ? data.reservationEngine.packages
        : undefined,
      packageBookings: Array.isArray(data.reservationEngine.packageBookings)
        ? data.reservationEngine.packageBookings
        : undefined,
    };
  }, [
    data.reservationEngine,
    data.settings.sector,
    data.settings.country,
    data.settings.sectorTemplateCategory,
    data.staff,
    data.services,
    isSalon,
  ]);

  const preset =
    RESERVATION_SECTOR_PRESETS.find((p) => p.id === state.config.activeSector) ??
    RESERVATION_SECTOR_PRESETS[0];

  const [tab, setTab] = useState<RsvTab>(initialTab ?? 'desk');
  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      onClearInitialTab?.();
    }
  }, [initialTab, onClearInitialTab]);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReservationStatus>('all');
  const [showNewBooking, setShowNewBooking] = useState(false);

  // New booking & self-book form state
  const [selectedOfferingId, setSelectedOfferingId] = useState(
    state.config.offerings[0]?.id ?? ''
  );
  const [selectedResourceId, setSelectedResourceId] = useState(
    state.config.resources[0]?.id ?? ''
  );
  const sectorCopy = useMemo(() => getSectorCopy(data.settings), [data.settings]);
  const [bookingMode, setBookingMode] = useState<'single' | 'multi_day' | 'group'>(
    sectorCopy.isMultiDayDefault ? 'multi_day' : 'single'
  );
  const [bookDate, setBookDate] = useState(todayIso(0));
  const [bookEndDate, setBookEndDate] = useState(todayIso(sectorCopy.isMultiDayDefault ? 1 : 0));
  const [bookSlot, setBookSlot] = useState('');
  const [partySize, setPartySize] = useState(1);
  const [groupName, setGroupName] = useState('');
  const [guestNames, setGuestNames] = useState('');
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [bookNotes, setBookNotes] = useState('');

  // Add resource form
  const [resName, setResName] = useState('');
  const [resKind, setResKind] = useState(preset.resources[0]?.kind ?? 'Resource');
  const [resCapacity, setResCapacity] = useState(1);
  const [resLocation, setResLocation] = useState('');
  const [resStart, setResStart] = useState('08:30');
  const [resEnd, setResEnd] = useState('17:30');

  // Add offering form
  const [offName, setOffName] = useState('');
  const [offDuration, setOffDuration] = useState(60);
  const [offBuffer, setOffBuffer] = useState(15);
  const [offPrice, setOffPrice] = useState('0');
  const [offDepositType, setOffDepositType] = useState<'none' | 'percent' | 'fixed'>('percent');
  const [offDepositValue, setOffDepositValue] = useState('25');

  const updateEngine = (updater: (prev: ReservationEngineState) => ReservationEngineState) => {
    onUpdateData((prev) => {
      const current =
        prev.reservationEngine ??
        createDefaultReservationEngine(prev.settings.sector, prev.settings.country);
      return { ...prev, reservationEngine: updater(current) };
    });
  };

  const activeOffering =
    state.config.offerings.find((o) => o.id === selectedOfferingId) ?? state.config.offerings[0];
  const activeResource =
    state.config.resources.find((r) => r.id === selectedResourceId) ?? state.config.resources[0];

  const availableSlots = useMemo(() => {
    if (!activeOffering || !activeResource || !bookDate) return [];
    return generateAvailableSlots({
      resource: activeResource,
      offering: activeOffering,
      date: bookDate,
      slotStepMinutes: state.config.slotStepMinutes,
      existing: state.reservations,
      partySize,
    });
  }, [activeOffering, activeResource, bookDate, state.config.slotStepMinutes, state.reservations, partySize]);

  const filteredReservations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.reservations.filter((r) => {
      if (dateFilter && r.date !== dateFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reference.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.offeringName.toLowerCase().includes(q) ||
        r.resourceName.toLowerCase().includes(q)
      );
    });
  }, [state.reservations, search, dateFilter, statusFilter]);

  const handleSwitchSectorPreset = (sectorId: ReservationSectorId) => {
    const next = RESERVATION_SECTOR_PRESETS.find((p) => p.id === sectorId);
    if (!next) return;
    updateEngine((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        activeSector: sectorId,
        resources: next.resources.map((r) => ({ ...r })),
        offerings: next.offerings.map((o) => ({ ...o })),
      },
    }));
    setSelectedResourceId(next.resources[0]?.id ?? '');
    setSelectedOfferingId(next.offerings[0]?.id ?? '');
    setResKind(next.resources[0]?.kind ?? 'Resource');
    setBookSlot('');
    onNotify(`Loaded ${next.label} reservation preset.`);
  };

  const effectiveEndDate =
    bookingMode === 'multi_day'
      ? bookEndDate >= bookDate
        ? bookEndDate
        : bookDate
      : bookDate;
  const durationDays =
    bookingMode === 'multi_day' ? diffDaysInclusive(bookDate, effectiveEndDate) : 1;

  const handleCreateReservation = (e: React.FormEvent, isSelfBook = false) => {
    e.preventDefault();
    if (!activeOffering || !activeResource || !custName.trim()) return;
    const chosenStart =
      bookSlot || availableSlots.find((s) => s.available)?.startTime || (bookingMode === 'multi_day' ? '14:00' : '10:00');
    const endTime = minutesToTime(timeToMinutes(chosenStart) + activeOffering.durationMinutes);
    const maxCap = Math.min(
      activeResource.capacity,
      activeOffering.capacityPerSlot || activeResource.capacity
    );

    if (
      bookingMode !== 'multi_day' &&
      !state.config.allowOverbooking &&
      hasSlotConflict(
        state.reservations,
        activeResource.id,
        bookDate,
        chosenStart,
        endTime,
        Math.max(maxCap, partySize > maxCap ? maxCap : partySize),
        partySize
      )
    ) {
      onNotify('That time slot is already full. Pick another available slot.');
      return;
    }

    const daysMultiplier = bookingMode === 'multi_day' ? durationDays : 1;
    const totalAmount = Number((activeOffering.price * Math.max(1, partySize) * daysMultiplier).toFixed(2));
    const depositRequired = Number((computeDepositAmount(activeOffering, partySize) * daysMultiplier).toFixed(2));
    const parsedGuests = guestNames
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);

    const newRsv: ReservationRecord = {
      id: uid('rsv'),
      reference: `RES-${new Date().getFullYear()}-${String(state.reservations.length + 101)}`,
      sector: state.config.activeSector,
      resourceId: activeResource.id,
      resourceName: activeResource.name,
      offeringId: activeOffering.id,
      offeringName: activeOffering.name,
      customerName: custName.trim(),
      customerEmail: custEmail.trim() || undefined,
      customerPhone: custPhone.trim() || undefined,
      partySize: Math.max(1, partySize),
      bookingMode,
      date: bookDate,
      endDate: bookingMode === 'multi_day' ? effectiveEndDate : undefined,
      durationDays: bookingMode === 'multi_day' ? durationDays : 1,
      groupName: groupName.trim() || undefined,
      guestNames: parsedGuests.length > 0 ? parsedGuests : undefined,
      startTime: chosenStart,
      endTime,
      currency: state.config.defaultCurrency,
      unitPrice: activeOffering.price,
      totalAmount,
      depositRequired,
      depositPaid: 0,
      status: isSelfBook ? 'pending' : 'confirmed',
      notes: bookNotes.trim() || undefined,
      createdAt: todayIso(0),
    };

    updateEngine((prev) => ({
      ...prev,
      reservations: [newRsv, ...prev.reservations],
    }));
    setCustName('');
    setCustEmail('');
    setCustPhone('');
    setGroupName('');
    setGuestNames('');
    setBookNotes('');
    setBookSlot('');
    setPartySize(1);
    setShowNewBooking(false);
    const whenText =
      bookingMode === 'multi_day'
        ? `${bookDate} to ${effectiveEndDate} (${durationDays} ${
            durationDays === 1 ? sectorCopy.durationUnitSingular : sectorCopy.durationUnitPlural
          })`
        : `${chosenStart} on ${bookDate}`;
    onNotify(
      isSelfBook
        ? `Booking request received: ${newRsv.reference} (${whenText}).`
        : `Booked ${newRsv.reference} for ${newRsv.customerName} (${whenText}).`
    );
  };

  const handleStatusChange = (id: string, status: ReservationStatus) => {
    updateEngine((prev) => ({
      ...prev,
      reservations: prev.reservations.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
    onNotify(`Updated booking status to ${status.replace('_', ' ')}.`);
  };

  const handleSendToBilling = (rsv: ReservationRecord) => {
    if (rsv.invoiceId) {
      onOpenBillingEngine?.();
      return;
    }
    onUpdateData((prev) => {
      const billing =
        prev.billingEngine ??
        createDefaultBillingEngine(
          prev.settings.businessName,
          prev.settings.sector,
          prev.settings.country
        );
      const regime =
        billing.config.taxRegimes.find((t) => t.id === billing.config.activeTaxRegimeId) ??
        billing.config.taxRegimes[0];
      const days = rsv.durationDays ?? 1;
      const dateDesc = rsv.endDate ? `${rsv.date}→${rsv.endDate} (${days}d)` : `${rsv.date} ${rsv.startTime}`;
      const line = {
        id: uid('ln'),
        description: `${rsv.offeringName} · ${rsv.resourceName} (${dateDesc})${
          rsv.groupName ? ` — ${rsv.groupName}` : ''
        }`,
        qty: rsv.partySize * days,
        unitPrice: rsv.unitPrice,
        taxExempt: regime.ratePercent === 0,
      };
      const totals = computeBillingTotals({
        lines: [line],
        taxRatePercent: regime.ratePercent,
        taxMode: regime.mode,
      });
      const invoiceNumber = `${billing.config.invoicePrefix}${billing.config.nextInvoiceSeq}`;
      const newInvId = uid('ginv');
      const newInv = {
        id: newInvId,
        invoiceNumber,
        customerName: rsv.customerName,
        customerEmail: rsv.customerEmail,
        customerPhone: rsv.customerPhone,
        currency: rsv.currency,
        billingCycle: 'one_time' as const,
        status: 'issued' as const,
        issueDate: todayIso(0),
        dueDate: rsv.date >= todayIso(0) ? rsv.date : todayIso(7),
        taxRegimeLabel: regime.label,
        taxRatePercent: regime.ratePercent,
        taxMode: regime.mode,
        lines: [line],
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        amountPaid: 0,
        balanceDue: totals.total,
        instalments: [],
        payments: [],
        notes: `Linked to reservation ${rsv.reference}. ${billing.config.paymentInstructions}`,
        sourceReservationId: rsv.id,
        createdAt: todayIso(0),
      };
      const rsvState =
        prev.reservationEngine ??
        createDefaultReservationEngine(prev.settings.sector, prev.settings.country);
      return {
        ...prev,
        billingEngine: {
          config: { ...billing.config, nextInvoiceSeq: billing.config.nextInvoiceSeq + 1 },
          invoices: [newInv, ...billing.invoices],
        },
        reservationEngine: {
          ...rsvState,
          reservations: rsvState.reservations.map((x) =>
            x.id === rsv.id ? { ...x, invoiceId: newInvId } : x
          ),
        },
      };
    });
    onNotify(`Created invoice in Global Billing Engine for ${rsv.reference}.`);
    onOpenBillingEngine?.();
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    if (isSalon) {
      const id = uid('stf');
      onUpdateData((prev) => ({
        ...prev,
        staff: [
          ...prev.staff,
          {
            id,
            name: resName.trim(),
            role: resKind.trim() || 'Stylist',
            chairLabel: resLocation.trim() || `Chair ${prev.staff.length + 1}`,
            workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            startHour: resStart,
            endHour: resEnd,
          },
        ],
      }));
      setResName('');
      setResLocation('');
      onNotify(`Added stylist: ${resName.trim()}`);
      return;
    }
    const item: ReservationResource = {
      id: uid('res'),
      name: resName.trim(),
      kind: resKind.trim() || 'Resource',
      capacity: Math.max(1, resCapacity),
      location: resLocation.trim() || 'Main',
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      startHour: resStart,
      endHour: resEnd,
      active: true,
    };
    updateEngine((prev) => ({
      ...prev,
      config: { ...prev.config, resources: [...prev.config.resources, item] },
    }));
    setResName('');
    setResLocation('');
    onNotify(`Added resource: ${item.name}`);
  };

  const handleAddOffering = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offName.trim()) return;
    if (isSalon) {
      const priceNum = Math.max(0, Number(offPrice) || 0);
      const depositVal = Math.max(0, Number(offDepositValue) || 0);
      const depositAmount =
        offDepositType === 'none'
          ? 0
          : offDepositType === 'percent'
            ? Math.round((priceNum * depositVal) / 100)
            : depositVal;
      onUpdateData((prev) => ({
        ...prev,
        services: [
          ...prev.services,
          {
            id: uid('svc'),
            name: offName.trim(),
            durationMinutes: Math.max(15, offDuration),
            bufferMinutes: Math.max(0, offBuffer),
            price: priceNum,
            depositAmount,
            fulfillmentKind: 'service',
          },
        ],
      }));
      setOffName('');
      setOffPrice('0');
      onNotify(`Added service to Offerings: ${offName.trim()}`);
      return;
    }
    const item: ReservationOffering = {
      id: uid('off'),
      name: offName.trim(),
      durationMinutes: Math.max(15, offDuration),
      bufferMinutes: Math.max(0, offBuffer),
      capacityPerSlot: 1,
      price: Math.max(0, Number(offPrice) || 0),
      depositType: offDepositType,
      depositValue: Math.max(0, Number(offDepositValue) || 0),
      resourceKind: state.config.resources[0]?.kind ?? 'Resource',
      description: 'Custom bookable offering.',
      active: true,
    };
    updateEngine((prev) => ({
      ...prev,
      config: { ...prev.config, offerings: [...prev.config.offerings, item] },
    }));
    setOffName('');
    setOffPrice('0');
    onNotify(`Added service / package: ${item.name}`);
  };

  const toggleResourceDay = (resId: string, day: string) => {
    if (isSalon) {
      onUpdateData((prev) => ({
        ...prev,
        staff: prev.staff.map((st) => {
          if (st.id !== resId) return st;
          const base = st.workingDays && st.workingDays.length > 0
            ? st.workingDays
            : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
          const exists = base.includes(day);
          return {
            ...st,
            workingDays: exists ? base.filter((d) => d !== day) : [...base, day],
          };
        }),
      }));
      return;
    }
    updateEngine((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        resources: prev.config.resources.map((r) => {
          if (r.id !== resId) return r;
          const exists = r.workingDays.includes(day);
          const next = exists ? r.workingDays.filter((d) => d !== day) : [...r.workingDays, day];
          return { ...r, workingDays: next };
        }),
      },
    }));
  };

  const todayCount = state.reservations.filter((r) => r.date === todayIso(0) && r.status !== 'cancelled').length;
  const confirmedCount = state.reservations.filter((r) => r.status === 'confirmed' || r.status === 'checked_in').length;
  const pendingCount = state.reservations.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F5C4D] flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5" />
            Cross-Sector Booking &amp; Reservation Engine
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] mt-1">
            {preset.label} reservations
          </h1>
          <p className="text-xs text-[#64748B] mt-1">{preset.tagline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenWizard && (
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F5C4D] bg-white border border-[#0F5C4D] hover:bg-[#EAF3F1] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Setup wizard
            </button>
          )}
          {!isSalon && (
            <select
              aria-label="Switch booking sector preset"
              value={state.config.activeSector}
              onChange={(e) => handleSwitchSectorPreset(e.target.value as ReservationSectorId)}
              className="px-3 py-2 text-xs font-medium bg-white border border-[#E4E7EC] rounded-lg"
            >
              {RESERVATION_SECTOR_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  Sector: {p.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('desk');
              setShowNewBooking(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New booking
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E4E7EC] gap-1 overflow-x-auto">
        {(
          [
            { id: 'desk', label: 'Booking desk' },
            {
              id: 'resources',
              label: `${isSalon ? 'Stylists' : 'Resources'} (${state.config.resources.length})`,
            },
            {
              id: 'offerings',
              label: `${preset.offeringLabel}s (${state.config.offerings.length})`,
            },
            {
              id: 'packages',
              label: `${isSalon && !eventsEnabled ? 'Packages' : 'Packages & vendors'} (${(state.packages ?? []).length})`,
            },
            { id: 'selfbook', label: 'Customer booking preview' },
          ] as { id: RsvTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'border-[#0F5C4D] text-[#0F5C4D]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'desk' && (
        <div className="space-y-5">
          {/* KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Today</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {todayCount}
              </p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Confirmed / Active</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                {confirmedCount}
              </p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Pending approval</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#B45309] mt-1">
                {pendingCount}
              </p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">
                {isSalon ? 'Active stylists' : 'Active resources'}
              </p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {state.config.resources.filter((r) => r.active).length}
              </p>
            </div>
          </div>

          {showNewBooking && (
            <form
              onSubmit={(e) => handleCreateReservation(e, false)}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Create {preset.label.toLowerCase()} reservation
                  </h2>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Pick a service, resource, date, and open time slot.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewBooking(false)}
                  className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#475569]">Booking mode</span>
                <div className="inline-flex bg-[#F2F4F7] p-0.5 rounded-lg border border-[#E4E7EC]">
                  {(
                    [
                      { id: 'single', label: 'Single slot' },
                      { id: 'multi_day', label: `Multi-${sectorCopy.durationUnitSingular}` },
                      { id: 'group', label: 'Group booking' },
                    ] as { id: 'single' | 'multi_day' | 'group'; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setBookingMode(m.id);
                        if (m.id === 'multi_day' && bookEndDate <= bookDate) {
                          setBookEndDate(todayIso(1));
                        }
                        if (m.id === 'group') setPartySize((p) => (p < 2 ? 2 : p));
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                        bookingMode === m.id ? 'bg-white text-[#0F5C4D] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[#475569] mb-1">
                    {preset.offeringLabel}
                  </label>
                  <select
                    value={activeOffering?.id ?? ''}
                    onChange={(e) => {
                      setSelectedOfferingId(e.target.value);
                      setBookSlot('');
                    }}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
                  >
                    {state.config.offerings.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.durationMinutes}m · {formatGlobalMoney(o.price, state.config.defaultCurrency)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#475569] mb-1">
                    {preset.resourceLabel}
                  </label>
                  <select
                    value={activeResource?.id ?? ''}
                    onChange={(e) => {
                      setSelectedResourceId(e.target.value);
                      setBookSlot('');
                    }}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
                  >
                    {state.config.resources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} (cap {r.capacity})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#475569] mb-1">
                    {bookingMode === 'multi_day' ? sectorCopy.startDateLabel : 'Date'}
                  </label>
                  <input
                    type="date"
                    value={bookDate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBookDate(v);
                      if (bookingMode === 'multi_day' && bookEndDate < v) setBookEndDate(v);
                      setBookSlot('');
                    }}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                {bookingMode === 'multi_day' ? (
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      {sectorCopy.endDateLabel} ({durationDays}{' '}
                      {durationDays === 1 ? sectorCopy.durationUnitSingular : sectorCopy.durationUnitPlural})
                    </label>
                    <input
                      type="date"
                      min={bookDate}
                      value={effectiveEndDate}
                      onChange={(e) => setBookEndDate(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      Party / seats
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={bookingMode === 'group' ? 100 : activeResource?.capacity ?? 50}
                      value={partySize}
                      onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                      placeholder="Party / seats"
                      className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
                    />
                  </div>
                )}
              </div>

              {(bookingMode === 'multi_day' || bookingMode === 'group') && (
                <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg p-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      Party / group size
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={partySize}
                      onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-md font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      Group name (optional)
                    </label>
                    <input
                      type="text"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="e.g. Conference Team"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      Other names (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={guestNames}
                      onChange={(e) => setGuestNames(e.target.value)}
                      placeholder="Optional attendee list"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-md"
                    />
                  </div>
                </div>
              )}

              {/* Live Slot Picker (single & group) */}
              {bookingMode !== 'multi_day' && (
                <div>
                  <p className="text-[11px] font-medium text-[#475569] mb-2">
                    Available time slots ({state.config.timezoneLabel})
                  </p>
                  {availableSlots.length === 0 ? (
                    <p className="text-xs text-[#B45309]">
                      No slots open on this day for {activeResource?.name}. Try another date or adjust working days.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {availableSlots.slice(0, 18).map((s) => (
                        <button
                          key={s.startTime}
                          type="button"
                          disabled={!s.available}
                          onClick={() => setBookSlot(s.startTime)}
                          className={`px-2.5 py-1.5 text-xs font-mono-num border rounded-md cursor-pointer ${
                            bookSlot === s.startTime
                              ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                              : s.available
                              ? 'bg-white text-[#0F172A] border-[#E4E7EC] hover:border-[#0F5C4D]'
                              : 'bg-[#F7F8FA] text-[#CBD5E1] border-[#E4E7EC] line-through cursor-not-allowed'
                          }`}
                        >
                          {s.startTime}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder={`${preset.guestLabel} name *`}
                  className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="Phone / WhatsApp"
                  className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="email"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewBooking(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  Confirm reservation
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="flex flex-wrap gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reference, guest, resource, or service…"
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReservationStatus)}
              className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked in</option>
              <option value="completed">Completed</option>
              <option value="no_show">No-show</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                    <th className="py-2.5 px-4 font-medium">Reference</th>
                    <th className="py-2.5 px-3 font-medium">{preset.guestLabel}</th>
                    <th className="py-2.5 px-3 font-medium">{preset.offeringLabel} / {preset.resourceLabel}</th>
                    <th className="py-2.5 px-3 font-medium">Date &amp; time</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReservations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#64748B]">
                        No reservations found.
                      </td>
                    </tr>
                  ) : (
                    filteredReservations.map((r) => (
                      <tr key={r.id} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F7F8FA]/60">
                        <td className="py-3 px-4 font-mono-num font-semibold text-[#0F172A]">
                          {r.reference}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[#0F172A]">{r.customerName}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {r.customerPhone || r.customerEmail || `Party of ${r.partySize}`}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-[#0F172A]">{r.offeringName}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {r.resourceName} · {r.partySize} pax
                            {r.groupName ? ` · ${r.groupName}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-mono-num text-[#334155] whitespace-nowrap">
                          {r.endDate ? (
                            <>
                              {r.date} → {r.endDate}
                              <span className="block text-[10px] text-[#0F5C4D]">
                                {r.durationDays ?? 1}{' '}
                                {(r.durationDays ?? 1) === 1
                                  ? sectorCopy.durationUnitSingular
                                  : sectorCopy.durationUnitPlural}
                              </span>
                            </>
                          ) : (
                            `${r.date} · ${r.startTime}–${r.endTime}`
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <select
                            value={r.status}
                            onChange={(e) =>
                              handleStatusChange(r.id, e.target.value as ReservationStatus)
                            }
                            className="px-2 py-1 text-xs border border-[#E4E7EC] rounded-md bg-white"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="checked_in">Checked in</option>
                            <option value="completed">Completed</option>
                            <option value="no_show">No-show</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#0F172A]">
                          {formatGlobalMoney(r.totalAmount, r.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex justify-end gap-1.5">
                            {onSendToLedger && r.totalAmount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSendToLedger({
                                    source: 'reservation',
                                    contactName: r.customerName,
                                    contactPhone: r.customerPhone,
                                    contactEmail: r.customerEmail,
                                    contactSourceType: 'customer',
                                    contactExternalRef: `rsv_cust:${r.customerPhone || r.customerName}`,
                                    serviceName: r.offeringName || 'Reservation',
                                    description: `${r.offeringName || 'Booking'} (${r.date}${r.startTime ? ` ${r.startTime}` : ''})`,
                                    qty: 1,
                                    unitAmountCents: Math.round(Math.max(0, r.totalAmount) * 100),
                                    occurredAt: r.date,
                                    preferRedeemPack: true,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] border border-[#CBE0DB] rounded-md cursor-pointer whitespace-nowrap"
                                title="Send reservation to Customer Credits & Ledger usage queue"
                              >
                                <Coins className="w-3 h-3" />
                                Usage queue
                              </button>
                            )}
                            {r.totalAmount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleSendToBilling(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer whitespace-nowrap"
                              >
                                <Receipt className="w-3 h-3" />
                                {r.invoiceId ? 'View invoice' : 'Invoice'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'resources' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddResource}
            className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid sm:grid-cols-6 gap-3 items-end text-xs"
          >
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#475569] mb-1">Resource name</label>
              <input
                type="text"
                required
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder={`e.g. ${preset.resourceLabel} 4`}
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Kind</label>
              <input
                type="text"
                value={resKind}
                onChange={(e) => setResKind(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Capacity</label>
              <input
                type="number"
                min={1}
                value={resCapacity}
                onChange={(e) => setResCapacity(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Hours</label>
              <div className="flex gap-1">
                <input
                  type="time"
                  value={resStart}
                  onChange={(e) => setResStart(e.target.value)}
                  className="w-full px-1.5 py-2 border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="time"
                  value={resEnd}
                  onChange={(e) => setResEnd(e.target.value)}
                  className="w-full px-1.5 py-2 border border-[#E4E7EC] rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-3 py-2 font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Add resource
            </button>
          </form>

          <div className="grid md:grid-cols-2 gap-4">
            {state.config.resources.map((res) => (
              <div
                key={res.id}
                className="bg-white border border-[#E4E7EC] rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-[#0F172A] text-sm">{res.name}</p>
                    <p className="text-[#64748B]">
                      {res.kind} · Cap {res.capacity} · {res.startHour}–{res.endHour} · {res.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (isSalon) {
                        onUpdateData((prev) => ({
                          ...prev,
                          staff: prev.staff.filter((x) => x.id !== res.id),
                        }));
                        onNotify(`Removed stylist: ${res.name}`);
                        return;
                      }
                      updateEngine((prev) => ({
                        ...prev,
                        config: {
                          ...prev.config,
                          resources: prev.config.resources.filter((x) => x.id !== res.id),
                        },
                      }));
                    }}
                    className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const on = res.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleResourceDay(res.id, day)}
                        className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                          on
                            ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                            : 'bg-white border-[#E4E7EC] text-[#94A3B8]'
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

      {tab === 'offerings' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddOffering}
            className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid sm:grid-cols-6 gap-3 items-end text-xs"
          >
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#475569] mb-1">
                {preset.offeringLabel} name
              </label>
              <input
                type="text"
                required
                value={offName}
                onChange={(e) => setOffName(e.target.value)}
                placeholder="Name"
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Duration (m)</label>
              <input
                type="number"
                min={15}
                step={15}
                value={offDuration}
                onChange={(e) => setOffDuration(Number(e.target.value) || 60)}
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">
                Price ({state.config.defaultCurrency})
              </label>
              <input
                type="number"
                min={0}
                value={offPrice}
                onChange={(e) => setOffPrice(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Deposit</label>
              <div className="flex gap-1">
                <select
                  value={offDepositType}
                  onChange={(e) =>
                    setOffDepositType(e.target.value as 'none' | 'percent' | 'fixed')
                  }
                  className="px-1.5 py-2 border border-[#E4E7EC] rounded-lg bg-white"
                >
                  <option value="none">None</option>
                  <option value="percent">%</option>
                  <option value="fixed">Fix</option>
                </select>
                {offDepositType !== 'none' && (
                  <input
                    type="number"
                    min={0}
                    value={offDepositValue}
                    onChange={(e) => setOffDepositValue(e.target.value)}
                    className="w-full px-2 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
                  />
                )}
              </div>
            </div>
            <button
              type="submit"
              className="px-3 py-2 font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Add
            </button>
          </form>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                  <th className="py-2.5 px-4 font-medium">{preset.offeringLabel}</th>
                  <th className="py-2.5 px-4 font-medium">Duration &amp; buffer</th>
                  <th className="py-2.5 px-4 font-medium">Deposit rule</th>
                  <th className="py-2.5 px-4 font-medium text-right">Price</th>
                  <th className="py-2.5 px-4 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody>
                {state.config.offerings.map((o) => (
                  <tr key={o.id} className="border-b border-[#F1F5F9] last:border-0">
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{o.name}</td>
                    <td className="py-3 px-4 font-mono-num text-[#475569]">
                      {o.durationMinutes}m + {o.bufferMinutes}m buffer
                    </td>
                    <td className="py-3 px-4 text-[#64748B]">
                      {o.depositType === 'none'
                        ? 'No deposit'
                        : o.depositType === 'percent'
                        ? `${o.depositValue}% upfront`
                        : formatGlobalMoney(o.depositValue, state.config.defaultCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#0F172A]">
                      {formatGlobalMoney(o.price, state.config.defaultCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (isSalon) {
                            onUpdateData((prev) => ({
                              ...prev,
                              services: prev.services.map((x) =>
                                x.id === o.id ? { ...x, archived: true } : x
                              ),
                            }));
                            onNotify(`Archived service: ${o.name}`);
                            return;
                          }
                          updateEngine((prev) => ({
                            ...prev,
                            config: {
                              ...prev.config,
                              offerings: prev.config.offerings.filter((x) => x.id !== o.id),
                            },
                          }));
                        }}
                        className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'packages' && (
        <PackagesEngineTab
          packages={state.packages ?? []}
          packageBookings={state.packageBookings ?? []}
          isSalon={isSalon}
          eventsEnabled={eventsEnabled}
          defaultCurrency={data.settings.country === 'UG' ? 'UGX' : 'ZAR'}
          onChangePackages={(nextPackages) =>
            updateEngine((prev) => ({ ...prev, packages: nextPackages }))
          }
          onOpenPackageUrl={(slug) => {
            window.location.hash = `#/package/${encodeURIComponent(slug)}`;
          }}
          onSyncBookingToDesk={(sub) => {
            updateEngine((prev) => {
              const exists = prev.reservations.some((r) => r.reference === sub.reference);
              if (exists) return prev;
              const rec: ReservationRecord = {
                id: uid('rsv'),
                reference: sub.reference,
                sector: prev.config.activeSector,
                resourceId: '',
                resourceName: sub.hotelPreference || 'Concierge & Vendors',
                offeringId: '',
                offeringName: `${sub.packageTitle} (${sub.selectedServices.length} items)`,
                customerName: sub.fullName,
                customerEmail: sub.email,
                customerPhone: sub.phone,
                partySize: sub.guests,
                bookingMode: 'group',
                date: sub.arrivalDate || todayIso(0),
                endDate: sub.departureDate || undefined,
                startTime: '09:00',
                endTime: '17:00',
                currency: (sub.currency as GlobalCurrencyCode) || prev.config.defaultCurrency,
                unitPrice: Math.round(sub.total),
                totalAmount: Math.round(sub.total),
                depositRequired: 0,
                depositPaid: 0,
                status: 'pending',
                notes: `${sub.promoCodeApplied ? `Code ${sub.promoCodeApplied} · ` : ''}Flight: ${sub.flightNumber || 'TBD'}. ${sub.notes}`,
                createdAt: new Date().toISOString(),
              };
              const nextBookings = (prev.packageBookings ?? []).map((b) =>
                b.reference === sub.reference ? { ...b, status: 'synced_to_desk' as const } : b
              );
              return {
                ...prev,
                reservations: [rec, ...prev.reservations],
                packageBookings: nextBookings,
              };
            });
            setTab('desk');
            onNotify(`Sent ${sub.reference} (${sub.fullName}) to the Booking Desk.`);
          }}
          onNotify={onNotify}
        />
      )}

      {tab === 'selfbook' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => handleCreateReservation(e, true)}
            className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5C4D]">
                Public booking preview · {data.settings.businessName}
              </p>
              <h2 className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
                Reserve your {preset.offeringLabel.toLowerCase()}
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  1. Choose {preset.offeringLabel.toLowerCase()}
                </label>
                <select
                  value={activeOffering?.id ?? ''}
                  onChange={(e) => {
                    setSelectedOfferingId(e.target.value);
                    setBookSlot('');
                  }}
                  className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {state.config.offerings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} — {o.durationMinutes}m ({formatGlobalMoney(o.price, state.config.defaultCurrency)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  2. Choose {preset.resourceLabel.toLowerCase()}
                </label>
                <select
                  value={activeResource?.id ?? ''}
                  onChange={(e) => {
                    setSelectedResourceId(e.target.value);
                    setBookSlot('');
                  }}
                  className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {state.config.resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#334155]">Booking mode</span>
              <div className="inline-flex bg-[#F2F4F7] p-0.5 rounded-lg border border-[#E4E7EC]">
                {(
                  [
                    { id: 'single', label: 'Single slot' },
                    { id: 'multi_day', label: `Multi-${sectorCopy.durationUnitSingular}` },
                    { id: 'group', label: 'Group booking' },
                  ] as { id: 'single' | 'multi_day' | 'group'; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setBookingMode(m.id);
                      if (m.id === 'multi_day' && bookEndDate <= bookDate) setBookEndDate(todayIso(1));
                      if (m.id === 'group') setPartySize((p) => (p < 2 ? 2 : p));
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                      bookingMode === m.id ? 'bg-white text-[#0F5C4D] shadow-xs' : 'text-[#64748B]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`grid ${bookingMode === 'multi_day' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 text-xs`}>
              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  3. {bookingMode === 'multi_day' ? sectorCopy.startDateLabel : 'Pick date'}
                </label>
                <input
                  type="date"
                  value={bookDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBookDate(v);
                    if (bookingMode === 'multi_day' && bookEndDate < v) setBookEndDate(v);
                    setBookSlot('');
                  }}
                  className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
              </div>
              {bookingMode === 'multi_day' && (
                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    {sectorCopy.endDateLabel} ({durationDays}{' '}
                    {durationDays === 1 ? sectorCopy.durationUnitSingular : sectorCopy.durationUnitPlural})
                  </label>
                  <input
                    type="date"
                    min={bookDate}
                    value={effectiveEndDate}
                    onChange={(e) => setBookEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium text-[#334155] mb-1">Party / guests</label>
                <input
                  type="number"
                  min={1}
                  max={bookingMode === 'group' ? 100 : activeResource?.capacity ?? 50}
                  value={partySize}
                  onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
                />
              </div>
            </div>

            {(bookingMode === 'group' || partySize > 1) && (
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group / party name (optional)"
                  className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={guestNames}
                  onChange={(e) => setGuestNames(e.target.value)}
                  placeholder="Other guest names (comma-separated)"
                  className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                />
              </div>
            )}

            {bookingMode !== 'multi_day' && (
              <div>
                <p className="text-xs font-medium text-[#334155] mb-2">
                  4. Select an available time ({state.config.timezoneLabel})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availableSlots.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Closed on this day.</p>
                  ) : (
                    availableSlots.slice(0, 16).map((s) => (
                      <button
                        key={s.startTime}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setBookSlot(s.startTime)}
                        className={`px-3 py-1.5 text-xs font-mono-num border rounded-md cursor-pointer ${
                          bookSlot === s.startTime
                            ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                            : s.available
                            ? 'bg-white border-[#E4E7EC] hover:border-[#0F5C4D]'
                            : 'bg-[#F7F8FA] text-[#CBD5E1] line-through cursor-not-allowed'
                        }`}
                      >
                        {s.startTime}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Your full name *"
                className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
              <input
                type="tel"
                required
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="WhatsApp / phone *"
                className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0F5C4D] hover:bg-[#0B473C] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Request reservation
            </button>
          </form>

          <aside className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4 text-xs h-fit">
            <h3 className="text-sm font-semibold text-[#0F172A]">Engine rules</h3>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Booking currency</label>
              <select
                value={state.config.defaultCurrency}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, defaultCurrency: e.target.value as GlobalCurrencyCode },
                  }))
                }
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg bg-white"
              >
                {GLOBAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">Slot interval (minutes)</label>
              <select
                value={state.config.slotStepMinutes}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, slotStepMinutes: Number(e.target.value) },
                  }))
                }
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value={15}>Every 15 min</option>
                <option value={30}>Every 30 min</option>
                <option value={60}>Every 60 min</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#475569] mb-1">
                Free cancellation window (hours)
              </label>
              <input
                type="number"
                min={0}
                max={168}
                value={state.config.cancellationHours}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, cancellationHours: Number(e.target.value) || 24 },
                  }))
                }
                className="w-full px-2.5 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <label className="flex items-center gap-2 text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={state.config.allowOverbooking}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, allowOverbooking: e.target.checked },
                  }))
                }
                className="accent-[#0F5C4D]"
              />
              Allow overbooking beyond capacity
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}
