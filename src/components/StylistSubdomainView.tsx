import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Mail,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  buildWhatsAppUrl,
  formatMoney,
  normalizePhone,
  slugifyBusinessName,
} from '../data/countryConfig';
import { CHAIR_RENTER_PLANS, EMAIL_ADDON_PRICE } from '../data/plansConfig';
import { downloadTextFile, todayIso, uid } from '../store/storage';
import type {
  OmniGrowData,
  PaymentMethod,
  SalonBooking,
  SalonClient,
  SalonStaff,
} from '../types/omnigrow';

const TIME_SLOTS = [
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function slotToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

export function getStylistSlug(staff: SalonStaff): string {
  const raw = staff.subdomainSlug?.trim() || staff.name.split(' ')[0] || staff.id;
  return slugifyBusinessName(raw) || staff.id;
}

export function getSalonBaseDomain(data: OmniGrowData): string {
  const configured = data.siteLaunch?.selectedDomain?.trim();
  if (configured) return configured.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return `${data.settings.slug}.omnigrow365.com`;
}

export function getStylistSubdomainHost(staff: SalonStaff, data: OmniGrowData): string {
  if (staff.customDomain?.trim()) {
    return staff.customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  }
  return `${getStylistSlug(staff)}.${getSalonBaseDomain(data)}`;
}

interface StylistSubdomainViewProps {
  data: OmniGrowData;
  initialStylistSlug: string;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onExit: () => void;
}

export const StylistSubdomainView: React.FC<StylistSubdomainViewProps> = ({
  data,
  initialStylistSlug,
  onUpdateData,
  onNotify,
  onExit,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];

  const [activeStaffId, setActiveStaffId] = useState<string>(() => {
    const match = data.staff.find(
      (s) => getStylistSlug(s) === initialStylistSlug || s.id === initialStylistSlug
    );
    return match?.id ?? data.staff[0]?.id ?? '';
  });

  useEffect(() => {
    const match = data.staff.find(
      (s) => getStylistSlug(s) === initialStylistSlug || s.id === initialStylistSlug
    );
    if (match) setActiveStaffId(match.id);
  }, [initialStylistSlug, data.staff]);

  const staff = data.staff.find((s) => s.id === activeStaffId) ?? data.staff[0];
  const isRenter = staff?.arrangement === 'chair_renter';
  const host = staff ? getStylistSubdomainHost(staff, data) : '';
  const baseDomain = getSalonBaseDomain(data);

  const [tab, setTab] = useState<'diary' | 'clients' | 'public_page' | 'money_domain' | 'portability'>('diary');
  const [clientSearch, setClientSearch] = useState('');
  const [showAddClient, setShowAddClient] = useState(false);

  // External POS / Cash / Mobile Money logging slide-over state
  const [loggingBooking, setLoggingBooking] = useState<SalonBooking | null>(null);
  const [logAmount, setLogAmount] = useState('');
  const [logMethod, setLogMethod] = useState<PaymentMethod>(
    settings.country === 'UG' ? 'mobile_money' : 'yoco'
  );
  const [logPosProvider, setLogPosProvider] = useState(
    staff?.preferredPos || (settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco')
  );
  const [logTerminalRef, setLogTerminalRef] = useState('');

  // Portability / Transfer to another salon state
  const [transferTargetType, setTransferTargetType] = useState<'new_salon' | 'solo'>('new_salon');
  const [transferSalonName, setTransferSalonName] = useState('');
  const [transferNote, setTransferNote] = useState('');

  // Add private client state
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientNotes, setNewClientNotes] = useState('');

  // Public booking page / quick self-booking state
  const [bookServiceId, setBookServiceId] = useState(data.services[0]?.id ?? '');
  const [bookDate, setBookDate] = useState(todayIso(1));
  const [bookTime, setBookTime] = useState('10:00');
  const [bookClientName, setBookClientName] = useState('');
  const [bookClientPhone, setBookClientPhone] = useState('');
  const [bookNote, setBookNote] = useState('');
  const [bookSuccess, setBookSuccess] = useState<string | null>(null);
  const [bookError, setBookError] = useState('');

  // Subdomain & brand settings state
  const [slugInput, setSlugInput] = useState(staff ? getStylistSlug(staff) : '');
  const [customDomainInput, setCustomDomainInput] = useState(staff?.customDomain ?? '');
  const [brandInput, setBrandInput] = useState(staff?.brandDisplayName ?? '');
  const [bioInput, setBioInput] = useState(staff?.bio ?? '');
  const [phoneInput, setPhoneInput] = useState(staff?.phone ?? '');
  const [payHandleInput, setPayHandleInput] = useState(staff?.paymentHandle ?? '');
  const [loginEmailInput, setLoginEmailInput] = useState(staff?.loginEmail ?? '');
  const [bizEmailInput, setBizEmailInput] = useState(staff?.businessEmail ?? '');
  const [emailStatusInput, setEmailStatusInput] = useState<'not_set' | 'dns_pending' | 'active'>(
    staff?.emailStatus ?? 'not_set'
  );
  const [preferredPosInput, setPreferredPosInput] = useState(
    staff?.preferredPos ?? (settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco')
  );
  const [posMerchantRefInput, setPosMerchantRefInput] = useState(staff?.posMerchantRef ?? '');
  const [platformPlanInput, setPlatformPlanInput] = useState<'chair_solo' | 'chair_pro'>(
    staff?.platformPlanId ?? 'chair_solo'
  );

  useEffect(() => {
    if (!staff) return;
    setSlugInput(getStylistSlug(staff));
    setCustomDomainInput(staff.customDomain ?? '');
    setBrandInput(staff.brandDisplayName ?? '');
    setBioInput(staff.bio ?? '');
    setPhoneInput(staff.phone ?? '');
    setPayHandleInput(staff.paymentHandle ?? '');
    setLoginEmailInput(staff.loginEmail ?? '');
    setBizEmailInput(staff.businessEmail ?? `${getStylistSlug(staff)}@${baseDomain}`);
    setEmailStatusInput(staff.emailStatus ?? 'not_set');
    setPreferredPosInput(staff.preferredPos ?? (settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'));
    setPosMerchantRefInput(staff.posMerchantRef ?? '');
    setPlatformPlanInput(staff.platformPlanId ?? 'chair_solo');
    setBookSuccess(null);
    setBookError('');
  }, [staff?.id]);

  // Private isolation: ONLY bookings & clients belonging to this stylist
  const myBookings = useMemo(() => {
    if (!staff) return [];
    return data.bookings
      .filter((b) => b.staffId === staff.id)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [data.bookings, staff]);

  const myClientIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of myBookings) ids.add(b.clientId);
    return ids;
  }, [myBookings]);

  const myClients = useMemo(() => {
    if (!staff) return [];
    const q = clientSearch.trim().toLowerCase();
    return data.clients.filter((c) => {
      const belongs = c.ownerStaffId === staff.id || (!c.ownerStaffId && myClientIds.has(c.id));
      if (!belongs) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.clients, staff, myClientIds, clientSearch]);

  const selectedService = data.services.find((s) => s.id === bookServiceId) ?? data.services[0];
  const serviceDuration = selectedService?.durationMinutes ?? 60;

  // Live overlap-aware slot availability for this stylist's own subdomain
  const daySlots = useMemo(() => {
    if (!staff || !bookDate) return { isOffDay: false, dayShort: '', slots: [] as { time: string; available: boolean; reason: string | null }[] };
    const d = new Date(`${bookDate}T00:00:00`);
    const dayShort = Number.isNaN(d.getTime()) ? '' : WEEKDAY_SHORT[d.getDay()];
    const working = staff.workingDays ?? [];
    const isOffDay = Boolean(dayShort && working.length > 0 && !working.includes(dayShort));
    const serviceDurById = new Map(data.services.map((s) => [s.id, s.durationMinutes || 60]));
    const activeDayBookings = myBookings.filter((b) => b.date === bookDate && b.stage !== 'rebook');

    const slots = TIME_SLOTS.map((time) => {
      const start = slotToMinutes(time);
      const end = start + Math.max(30, serviceDuration);
      if (activeDayBookings.some((b) => b.time === time)) {
        return { time, available: false, reason: 'Booked' };
      }
      const overlaps = activeDayBookings.some((b) => {
        const bStart = slotToMinutes(b.time);
        const bEnd = bStart + (serviceDurById.get(b.serviceId) ?? 60);
        return start < bEnd && end > bStart;
      });
      if (overlaps) return { time, available: false, reason: 'Overlap' };
      return { time, available: !isOffDay, reason: isOffDay ? 'Day off' : null };
    });
    return { isOffDay, dayShort, slots };
  }, [staff, bookDate, myBookings, data.services, serviceDuration]);

  const openSlots = useMemo(() => daySlots.slots.filter((s) => s.available), [daySlots]);

  useEffect(() => {
    if (openSlots.length > 0 && !openSlots.some((s) => s.time === bookTime)) {
      setBookTime(openSlots[0].time);
    }
  }, [openSlots, bookTime]);

  if (!staff) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 max-w-md text-center space-y-4">
          <p className="text-sm text-[#475569]">No stylists or chair renters configured yet.</p>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
          >
            Back to workspace
          </button>
        </div>
      </div>
    );
  }

  // Financials scoped strictly to this stylist
  const totalReceived = myBookings.reduce(
    (sum, b) => sum + b.payments.reduce((ps, p) => ps + p.amount, 0),
    0
  );
  const commissionRate = staff.commissionRate ?? settings.commissionRate ?? 40;
  const commissionEarned = Math.round(totalReceived * commissionRate) / 100;
  const myPayouts = (data.staffPayouts ?? []).filter((p) => p.staffId === staff.id);
  const totalPaidOut = myPayouts.reduce((sum, p) => sum + p.amount, 0);
  const myRentPayments = (data.chairRentPayments ?? []).filter((r) => r.staffId === staff.id);
  const totalRentPaid = myRentPayments.reduce((sum, r) => sum + r.amount, 0);

  // Payment breakdown by rail (Yoco, iKhokho, Cash, Mobile Money, EFT, Card POS)
  const totalsByRail = myBookings.reduce<Record<string, number>>((acc, b) => {
    for (const p of b.payments) {
      acc[p.method] = (acc[p.method] ?? 0) + p.amount;
    }
    return acc;
  }, {});

  const currentHostSalon = staff.hostSalonName || settings.businessName;
  const hostStatusLabel =
    staff.hostStatus === 'solo_independent'
      ? 'Solo independent'
      : staff.hostStatus === 'leaving_notice'
      ? 'Notice period'
      : staff.hostStatus === 'transferred'
      ? 'Transferred'
      : 'Active at salon';

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/stylist/${getStylistSlug(staff)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`Copied ${host} link to clipboard.`);
    } catch {
      onNotify(`Link ready: https://${host}`);
    }
  };

  const handleAddPrivateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    const norm = normalizePhone(newClientPhone, profile.phoneCountryCode);
    const client: SalonClient = {
      id: uid('cli'),
      fullName: newClientName.trim(),
      phone: newClientPhone.trim(),
      normalizedPhone: norm,
      email: newClientEmail.trim() || undefined,
      notes: newClientNotes.trim() || undefined,
      ownerStaffId: staff.id,
      createdAt: todayIso(0),
    };
    onUpdateData((prev) => ({
      ...prev,
      clients: [client, ...prev.clients],
    }));
    setNewClientName('');
    setNewClientPhone('');
    setNewClientEmail('');
    setNewClientNotes('');
    setShowAddClient(false);
    onNotify(`Added ${client.fullName} to ${staff.name}'s private client book.`);
  };

  const handleUpdateBookingStage = (bookingId: string, stage: SalonBooking['stage']) => {
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === bookingId ? { ...b, stage } : b)),
    }));
    onNotify(`Booking marked ${stage}.`);
  };

  const openPaymentDrawer = (booking: SalonBooking) => {
    const paid = booking.payments.reduce((s, p) => s + p.amount, 0);
    const balance = Math.max(0, booking.price - paid);
    if (balance <= 0) return;
    setLoggingBooking(booking);
    setLogAmount(String(balance));
    setLogPosProvider(staff.preferredPos || (settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'));
    setLogMethod(
      staff.preferredPos?.toLowerCase().includes('yoco')
        ? 'yoco'
        : staff.preferredPos?.toLowerCase().includes('ikhokho')
        ? 'ikhokho'
        : settings.country === 'UG'
        ? 'mobile_money'
        : 'cash'
    );
    setLogTerminalRef('');
  };

  const handleConfirmExternalPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggingBooking) return;
    const amt = Number(logAmount);
    if (!amt || amt <= 0) return;
    const paid = loggingBooking.payments.reduce((s, p) => s + p.amount, 0);
    const balance = Math.max(0, loggingBooking.price - paid);
    const applied = Math.min(amt, balance || amt);
    const ref =
      logTerminalRef.trim() || `${logMethod.toUpperCase()}-${uid('').slice(1, 6).toUpperCase()}`;

    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === loggingBooking.id
          ? {
              ...b,
              stage: b.stage === 'booked' ? 'confirmed' : b.stage,
              depositStatus: 'paid',
              payments: [
                ...b.payments,
                {
                  id: uid('pay'),
                  amount: applied,
                  method: logMethod,
                  reference: ref,
                  posProvider: logPosProvider.trim() || undefined,
                  terminalRef: logTerminalRef.trim() || undefined,
                  date: todayIso(0),
                  recordedAt: new Date().toISOString(),
                  note: `${PAYMENT_METHOD_LABELS[logMethod]} (${logPosProvider || 'external POS'}) — 0% platform fee`,
                },
              ],
            }
          : b
      ),
    }));
    onNotify(
      `Recorded ${formatMoney(applied, settings.country)} via ${PAYMENT_METHOD_LABELS[logMethod]} on ${loggingBooking.serviceName}.`
    );
    setLoggingBooking(null);
  };

  const handleExportPortableClientsCsv = () => {
    const header = 'FullName,Phone,Email,Notes,BookingsCount,TotalPaid,CreatedAt';
    const rows = myClients.map((c) => {
      const cb = myBookings.filter((b) => b.clientId === c.id);
      const paid = cb.reduce((s, b) => s + b.payments.reduce((ps, p) => ps + p.amount, 0), 0);
      const esc = (v: string | number | undefined) => {
        const s = String(v ?? '');
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      return [c.fullName, c.phone, c.email || '', c.notes || '', cb.length, paid, c.createdAt]
        .map(esc)
        .join(',');
    });
    downloadTextFile(
      `${getStylistSlug(staff)}-portable-clients.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
    onNotify(`Exported ${myClients.length} portable customer records (CSV).`);
  };

  const handleExportPortableBundleJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      owner: {
        name: staff.name,
        subdomain: host,
        customDomain: staff.customDomain,
        businessEmail: staff.businessEmail,
        loginEmail: staff.loginEmail,
        billingPayer: staff.billingPayer ?? 'platform_direct',
        platformPlanId: staff.platformPlanId ?? 'chair_solo',
        preferredPos: staff.preferredPos,
        previousHostSalon: currentHostSalon,
      },
      clients: myClients,
      bookings: myBookings,
      transferHistory: staff.transferHistory ?? [],
    };
    downloadTextFile(
      `${getStylistSlug(staff)}-portable-workspace.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8;'
    );
    onNotify(`Downloaded full portable bundle (${myClients.length} clients, ${myBookings.length} bookings).`);
  };

  const handleTransferHostSalon = (e: React.FormEvent) => {
    e.preventDefault();
    const targetLabel =
      transferTargetType === 'solo'
        ? `${staff.name} Solo Studio`
        : transferSalonName.trim();
    if (!targetLabel) {
      onNotify('Enter the new host salon name or choose Go Solo.');
      return;
    }
    const event = {
      date: todayIso(0),
      fromSalon: currentHostSalon,
      toSalon: targetLabel,
      clientsMoved: myClients.length,
      note: transferNote.trim() || undefined,
    };
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === staff.id
          ? {
              ...s,
              hostSalonName: targetLabel,
              hostStatus: transferTargetType === 'solo' ? 'solo_independent' : 'transferred',
              billingPayer: 'platform_direct',
              transferHistory: [event, ...(s.transferHistory ?? [])],
            }
          : s
      ),
    }));
    setTransferSalonName('');
    setTransferNote('');
    onNotify(
      `Moved workspace to ${targetLabel} — all ${myClients.length} customers, subdomain & email kept intact.`
    );
  };

  const handleSubdomainBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookClientName.trim() || !bookClientPhone.trim()) {
      setBookError('Enter your name and WhatsApp number.');
      return;
    }
    if (!selectedService) {
      setBookError('No services configured yet.');
      return;
    }
    if (openSlots.length === 0) {
      setBookError('No open slots on this date — pick another day.');
      return;
    }
    setBookError('');
    const norm = normalizePhone(bookClientPhone, profile.phoneCountryCode);
    const existing = data.clients.find(
      (c) => c.normalizedPhone === norm && (!c.ownerStaffId || c.ownerStaffId === staff.id)
    );
    const client: SalonClient = existing ?? {
      id: uid('cli'),
      fullName: bookClientName.trim(),
      phone: bookClientPhone.trim(),
      normalizedPhone: norm,
      notes: bookNote.trim() || undefined,
      ownerStaffId: staff.id,
      createdAt: todayIso(0),
    };
    const booking: SalonBooking = {
      id: uid('bk'),
      clientId: client.id,
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      staffId: staff.id,
      staffName: staff.name,
      date: bookDate,
      time: bookTime,
      price: selectedService.price,
      depositRequired: selectedService.depositAmount,
      depositStatus: selectedService.depositAmount > 0 ? 'requested' : 'none',
      stage: 'booked',
      payments: [],
      createdAt: todayIso(0),
    };

    onUpdateData((prev) => ({
      ...prev,
      clients: existing ? prev.clients : [client, ...prev.clients],
      bookings: [booking, ...prev.bookings],
    }));

    setBookSuccess(
      `Booked ${selectedService.name} on ${bookDate} at ${bookTime} directly with ${staff.name}.`
    );
    setBookClientName('');
    setBookClientPhone('');
    setBookNote('');
    onNotify(`New subdomain booking for ${staff.name} (${bookDate} ${bookTime}).`);
  };

  const handleSaveBrandSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSlug = slugifyBusinessName(slugInput) || getStylistSlug(staff);
    const duplicate = data.staff.some(
      (s) => s.id !== staff.id && getStylistSlug(s) === cleanedSlug
    );
    if (duplicate) {
      onNotify(`Subdomain "${cleanedSlug}" is already taken by another stylist.`);
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === staff.id
          ? {
              ...s,
              subdomainSlug: cleanedSlug,
              customDomain: customDomainInput.trim() || undefined,
              brandDisplayName: brandInput.trim() || undefined,
              bio: bioInput.trim() || undefined,
              phone: phoneInput.trim() || undefined,
              paymentHandle: payHandleInput.trim() || undefined,
              loginEmail: loginEmailInput.trim() || undefined,
              businessEmail: bizEmailInput.trim() || undefined,
              emailStatus: bizEmailInput.trim() ? emailStatusInput : 'not_set',
              preferredPos: preferredPosInput,
              posMerchantRef: posMerchantRefInput.trim() || undefined,
              billingPayer: 'platform_direct',
              platformPlanId: platformPlanInput,
              independentAccess: true,
            }
          : s
      ),
    }));
    window.location.hash = `#/stylist/${cleanedSlug}`;
    onNotify(`Saved subdomain, business email & POS settings for ${cleanedSlug}.${baseDomain}.`);
  };

  const displayBrand = staff.brandDisplayName?.trim() || `${staff.name} Studio`;

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      {/* Standalone preview switcher bar */}
      <div className="bg-[#0F172A] text-white px-4 md:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-white/90 hover:text-white font-medium cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Salon workspace
          </button>
          <span className="text-white/30">|</span>
          <span className="inline-flex items-center gap-1.5 font-mono-num text-white/85 truncate">
            <Globe className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
            https://{host}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={staff.id}
            onChange={(e) => {
              const next = data.staff.find((s) => s.id === e.target.value);
              if (next) {
                setActiveStaffId(next.id);
                window.location.hash = `#/stylist/${getStylistSlug(next)}`;
              }
            }}
            aria-label="Switch stylist subdomain"
            className="bg-white/10 border border-white/20 rounded-md px-2 py-1 text-white text-xs cursor-pointer"
          >
            {data.staff.map((s) => (
              <option key={s.id} value={s.id} className="text-[#0F172A]">
                {s.name} ({s.arrangement === 'chair_renter' ? 'Chair renter' : 'Commission'})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="px-2.5 py-1 bg-white/10 hover:bg-white/20 border border-white/20 rounded-md inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            Copy link
          </button>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 md:px-6 py-8 space-y-6">
        {/* Independent brand header */}
        <header className="bg-white border border-[#E4E7EC] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-[#0F5C4D] font-medium">
              {isRenter
                ? 'Independent chair renter · Own subdomain & private clients'
                : 'Commission stylist · Own booking subdomain & client book'}
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
              {displayBrand}
            </h1>
            <p className="text-xs text-[#64748B]">
              {staff.chairLabel || staff.role} at {settings.businessName} · Working{' '}
              <span className="font-mono-num">
                {(staff.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']).join(', ')}
              </span>
            </p>
            {staff.bio && <p className="text-xs text-[#475569] pt-1 max-w-xl">{staff.bio}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab('public_page')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Client booking view
            </button>
            <a
              href={buildWhatsAppUrl(
                staff.phone || settings.whatsappNumber,
                `Hi ${staff.name}, I found you on ${host}.`,
                profile.phoneCountryCode
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5"
            >
              WhatsApp
              <ExternalLink className="w-3 h-3 text-[#64748B]" />
            </a>
          </div>
        </header>

        {/* Privacy guarantee strip */}
        <div className="px-4 py-3 rounded-xl bg-[#EAF3F1]/50 border border-[#C6DDD7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F5C4D]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {isRenter
              ? 'Isolated workspace: manage your own customers, bookings, and direct payments without the salon owner.'
              : 'Personal stylist view: manage your own bookings, customer notes, and live commission balance.'}
          </span>
          <span className="font-mono-num text-[11px]">{host}</span>
        </div>

        {/* Navigation tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECEF] rounded-xl w-fit">
          {(
            [
              { id: 'diary', label: `My diary (${myBookings.length})`, icon: Calendar },
              { id: 'clients', label: `My customers (${myClients.length})`, icon: Users },
              { id: 'public_page', label: 'Public booking page', icon: Globe },
              { id: 'money_domain', label: 'Billing, email & POS', icon: Wallet },
              { id: 'portability', label: 'Portability & exit', icon: ArrowRightLeft },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: MY DIARY */}
        {tab === 'diary' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y md:divide-y-0 md:divide-x divide-[#E4E7EC]">
              <div className="p-4">
                <p className="text-xs text-[#64748B]">My bookings</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">{myBookings.length}</p>
              </div>
              <div className="p-4">
                <p className="text-xs text-[#64748B]">My customers</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">{myClients.length}</p>
              </div>
              <div className="p-4">
                <p className="text-xs text-[#64748B]">
                  {isRenter ? 'Direct payments kept' : `Commission (${commissionRate}%)`}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">
                  {formatMoney(isRenter ? totalReceived : commissionEarned, settings.country)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-[#64748B]">
                  {isRenter ? 'Chair rent rate' : 'Payout balance'}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
                  {formatMoney(
                    isRenter ? staff.rentAmount ?? 0 : Math.max(0, commissionEarned - totalPaidOut),
                    settings.country
                  )}
                </p>
              </div>
            </div>

            {Object.keys(totalsByRail).length > 0 && (
              <div className="bg-white border border-[#E4E7EC] rounded-xl px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                <span className="font-semibold text-[#0F172A]">Recorded by rail (0% fee):</span>
                {Object.entries(totalsByRail).map(([method, amt]) => (
                  <span key={method} className="text-[#475569]">
                    {PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method}:{' '}
                    <strong className="font-mono-num text-[#0F5C4D]">
                      {formatMoney(amt, settings.country)}
                    </strong>
                  </span>
                ))}
              </div>
            )}

            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F172A]">Private appointment diary</h2>
                <button
                  type="button"
                  onClick={() => setTab('public_page')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New booking
                </button>
              </div>
              {myBookings.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#64748B]">
                  No bookings in your diary yet. Share <strong>https://{host}</strong> or add a booking on the public page tab.
                </p>
              ) : (
                <div className="divide-y divide-[#E4E7EC]">
                  {myBookings.map((b) => {
                    const client = data.clients.find((c) => c.id === b.clientId);
                    const paid = b.payments.reduce((s, p) => s + p.amount, 0);
                    const bal = Math.max(0, b.price - paid);
                    return (
                      <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A]">
                            {client?.fullName ?? 'Client'} — {b.serviceName}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono-num mt-0.5">
                            {b.date} at {b.time} · Stage: <span className="capitalize">{b.stage}</span> ·{' '}
                            {formatMoney(b.price, settings.country)}
                            {bal > 0 ? ` (${formatMoney(bal, settings.country)} due)` : ' (Paid)'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {b.stage === 'booked' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBookingStage(b.id, 'confirmed')}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg cursor-pointer"
                            >
                              Confirm
                            </button>
                          )}
                          {b.stage === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBookingStage(b.id, 'visited')}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg cursor-pointer"
                            >
                              Mark visited
                            </button>
                          )}
                          {bal > 0 && (
                            <button
                              type="button"
                              onClick={() => openPaymentDrawer(b)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              Log POS / Cash / MoMo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MY PRIVATE CUSTOMERS */}
        {tab === 'clients' && (
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  {isRenter ? 'Private customer book' : 'My assigned customers'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isRenter
                    ? 'Customers you add here belong to you and stay isolated from other chairs.'
                    : 'View and follow up with clients who booked with you.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClient(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add customer
              </button>
            </div>
            <div className="px-5 py-3 border-b border-[#F1F5F9]">
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search my customers..."
                  className="w-full h-9 pl-9 pr-3 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
            </div>
            {myClients.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#64748B]">
                No customers in your book yet. Click <strong>Add customer</strong> or share your booking subdomain.
              </p>
            ) : (
              <div className="divide-y divide-[#E4E7EC]">
                {myClients.map((c) => {
                  const visits = myBookings.filter((b) => b.clientId === c.id).length;
                  return (
                    <div key={c.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{c.fullName}</p>
                        <p className="text-xs text-[#64748B] font-mono-num">
                          {c.phone || 'No phone'} · {visits} booking{visits === 1 ? '' : 's'}
                          {c.email ? ` · ${c.email}` : ''}
                        </p>
                        {c.notes && <p className="text-xs text-[#475569] mt-0.5">{c.notes}</p>}
                      </div>
                      {c.phone && (
                        <a
                          href={buildWhatsAppUrl(
                            c.phone,
                            `Hi ${c.fullName}, this is ${staff.name} (${displayBrand}). Book your next slot anytime at https://${host}`,
                            profile.phoneCountryCode
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1"
                        >
                          WhatsApp
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PUBLIC SUBDOMAIN BOOKING PAGE */}
        {tab === 'public_page' && (
          <form
            onSubmit={handleSubdomainBook}
            className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5 max-w-2xl"
          >
            <div className="space-y-1">
              <p className="text-xs font-mono-num text-[#0F5C4D]">https://{host}</p>
              <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                Book directly with {staff.name}
              </h2>
              <p className="text-xs text-[#475569]">
                {isRenter
                  ? `Direct booking & deposits go straight to ${staff.name}${staff.paymentHandle ? ` (${staff.paymentHandle})` : ''}.`
                  : `Choose an open slot with ${staff.name} at ${settings.businessName}.`}
              </p>
            </div>

            {bookSuccess && (
              <div className="p-3.5 rounded-lg bg-[#EAF3F1] border border-[#C6DDD7] text-xs text-[#0F5C4D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {bookSuccess}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#0F172A]">Service</span>
                <select
                  value={bookServiceId}
                  onChange={(e) => setBookServiceId(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                >
                  {data.services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {formatMoney(s.price, settings.country)} ({s.durationMinutes} min)
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#0F172A]">Date</span>
                <input
                  type="date"
                  value={bookDate}
                  onChange={(e) => setBookDate(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#0F172A]">Available time slots</span>
                <span className="text-[#64748B]">
                  {daySlots.isOffDay
                    ? `${staff.name} is off on ${daySlots.dayShort}`
                    : `${openSlots.length} of ${TIME_SLOTS.length} open`}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {daySlots.slots.map((slot) => {
                  const selected = slot.available && bookTime === slot.time;
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setBookTime(slot.time)}
                      className={`py-2 rounded-lg border text-xs font-mono-num transition-colors ${
                        selected
                          ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white cursor-pointer'
                          : slot.available
                          ? 'bg-white border-[#D0D5DD] text-[#0F172A] hover:border-[#0F5C4D] cursor-pointer'
                          : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#94A3B8] line-through cursor-not-allowed'
                      }`}
                    >
                      {slot.time}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#0F172A]">Your name</span>
                <input
                  type="text"
                  required
                  value={bookClientName}
                  onChange={(e) => setBookClientName(e.target.value)}
                  placeholder="Full name"
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#0F172A]">WhatsApp number</span>
                <input
                  type="tel"
                  required
                  value={bookClientPhone}
                  onChange={(e) => setBookClientPhone(e.target.value)}
                  placeholder={profile.phonePlaceholder}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-[#0F172A]">Notes (optional)</span>
                <input
                  type="text"
                  value={bookNote}
                  onChange={(e) => setBookNote(e.target.value)}
                  placeholder="Hair length, style preference, allergies"
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                />
              </label>
            </div>

            {bookError && <p className="text-xs text-[#B91C1C]">{bookError}</p>}

            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Book {bookTime} with {staff.name}
            </button>
          </form>
        )}

        {/* TAB 4: MONEY & SUBDOMAIN SETTINGS */}
        {tab === 'money_domain' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveBrandSettings}
              className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Subdomain &amp; independent branding
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Share your own booking link with clients without going through the salon owner.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569]">Subdomain slug</span>
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={slugInput}
                      onChange={(e) => setSlugInput(e.target.value)}
                      className="flex-1 h-9 px-3 border border-[#D0D5DD] rounded-l-lg font-mono-num text-sm"
                    />
                    <span className="h-9 px-3 inline-flex items-center bg-[#F7F8FA] border border-l-0 border-[#D0D5DD] rounded-r-lg font-mono-num text-[#64748B]">
                      .{baseDomain}
                    </span>
                  </div>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569]">Custom domain (optional)</span>
                  <input
                    type="text"
                    value={customDomainInput}
                    onChange={(e) => setCustomDomainInput(e.target.value)}
                    placeholder="e.g. bookings.thandihair.co.za"
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg font-mono-num text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Studio display name</span>
                  <input
                    type="text"
                    value={brandInput}
                    onChange={(e) => setBrandInput(e.target.value)}
                    placeholder={`${staff.name} Studio`}
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Direct WhatsApp number</span>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder={profile.phonePlaceholder}
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg font-mono-num text-sm"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569]">Direct payment / deposit handle</span>
                  <input
                    type="text"
                    value={payHandleInput}
                    onChange={(e) => setPayHandleInput(e.target.value)}
                    placeholder="Bank / EFT / Mobile Money details shown to your clients"
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg text-sm"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569]">Short bio</span>
                  <textarea
                    rows={2}
                    value={bioInput}
                    onChange={(e) => setBioInput(e.target.value)}
                    placeholder="Specialising in knotless braids, silk press & bridal styling."
                    className="w-full p-3 border border-[#D0D5DD] rounded-lg text-sm"
                  />
                </label>

                {/* Login & Business Email setup */}
                <div className="sm:col-span-2 pt-3 border-t border-[#E4E7EC]">
                  <p className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 mb-2">
                    <Mail className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    Own login, business email &amp; external POS
                  </p>
                </div>
                <label className="space-y-1">
                  <span className="text-[#475569]">Panel login email</span>
                  <input
                    type="email"
                    value={loginEmailInput}
                    onChange={(e) => setLoginEmailInput(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Business email mailbox</span>
                  <input
                    type="email"
                    value={bizEmailInput}
                    onChange={(e) => setBizEmailInput(e.target.value)}
                    placeholder={`${getStylistSlug(staff)}@${baseDomain}`}
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg font-mono-num text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Mailbox status</span>
                  <select
                    value={emailStatusInput}
                    onChange={(e) =>
                      setEmailStatusInput(e.target.value as 'not_set' | 'dns_pending' | 'active')
                    }
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg bg-white text-sm"
                  >
                    <option value="not_set">Not set yet</option>
                    <option value="dns_pending">DNS pending (MX / SPF / DKIM)</option>
                    <option value="active">Active mailbox</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Own POS / card machine</span>
                  <select
                    value={preferredPosInput}
                    onChange={(e) => setPreferredPosInput(e.target.value)}
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg bg-white text-sm"
                  >
                    {POS_PROVIDER_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569]">POS merchant / terminal ID (optional)</span>
                  <input
                    type="text"
                    value={posMerchantRefInput}
                    onChange={(e) => setPosMerchantRefInput(e.target.value)}
                    placeholder="e.g. Yoco #YK-8821 or iKhokho #IK-409 (records stay here, 0% platform cut)"
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg font-mono-num text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Save subdomain, email &amp; POS
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold text-[#0F172A]">DNS record for subdomain</h3>
                <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] font-mono-num space-y-1 text-[11px] text-[#0F172A]">
                  <p>Type: <strong>CNAME</strong></p>
                  <p>Host: <strong>{getStylistSlug(staff)}</strong></p>
                  <p>Target: <strong>edge.omnigrow365.com</strong></p>
                </div>
                <p className="text-[#64748B]">
                  Add this CNAME record (or wildcard <code>*.{baseDomain}</code>) once on your DNS provider — SSL provisions automatically per chair renter.
                </p>
              </div>

              <div className="bg-white border border-[#0F5C4D]/35 rounded-xl p-5 space-y-3 text-xs">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Platform-direct subscription</h3>
                  <p className="text-[#64748B] mt-0.5">
                    You pay OmniGrow directly — never the salon owner. Keeps your subdomain, email &amp; clients yours forever.
                  </p>
                </div>
                <div className="space-y-2">
                  {CHAIR_RENTER_PLANS.map((pl) => {
                    const selected = platformPlanInput === pl.id;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setPlatformPlanInput(pl.id)}
                        className={`w-full text-left p-3 rounded-lg border cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#0F5C4D] bg-[#EAF3F1]/55'
                            : 'border-[#E4E7EC] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F172A]">{pl.label}</span>
                          <span className="font-mono-num font-semibold text-[#0F5C4D]">
                            {formatMoney(pl.monthly[settings.country], settings.country)}/mo
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Extra mailbox add-on: {formatMoney(EMAIL_ADDON_PRICE[settings.country], settings.country)}/mo.
                </p>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-2 text-xs">
                <h3 className="text-sm font-semibold text-[#0F172A]">Email DNS setup (MX / SPF / DKIM)</h3>
                <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] font-mono-num space-y-1 text-[11px] text-[#0F172A]">
                  <p>MX &nbsp;@ → <strong>mx.omnigrow-mail.app</strong> (10)</p>
                  <p>TXT @ → <strong>v=spf1 include:mail.omnigrow365.com ~all</strong></p>
                  <p>CNAME mail → <strong>edge.omnigrow365.com</strong></p>
                </div>
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-2 text-xs">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {isRenter ? 'Chair rent summary' : 'Commission summary'}
                </h3>
                {isRenter ? (
                  <>
                    <p className="text-[#475569]">
                      Agreed rent:{' '}
                      <strong className="font-mono-num text-[#0F172A]">
                        {formatMoney(staff.rentAmount ?? 0, settings.country)} / {staff.rentCadence ?? 'week'}
                      </strong>
                    </p>
                    <p className="text-[#475569]">
                      Total rent paid:{' '}
                      <strong className="font-mono-num text-[#0F5C4D]">
                        {formatMoney(totalRentPaid, settings.country)}
                      </strong>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[#475569]">
                      Rate: <strong className="font-mono-num text-[#0F172A]">{commissionRate}%</strong> of money received
                    </p>
                    <p className="text-[#475569]">
                      Earned:{' '}
                      <strong className="font-mono-num text-[#0F5C4D]">
                        {formatMoney(commissionEarned, settings.country)}
                      </strong>{' '}
                      · Paid out:{' '}
                      <strong className="font-mono-num text-[#0F172A]">
                        {formatMoney(totalPaidOut, settings.country)}
                      </strong>
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: DATA PORTABILITY & LEAVING A SALON */}
        {tab === 'portability' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    What happens if you leave {currentHostSalon}?
                  </h2>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                    Because you pay the platform directly, your customer book, notes, booking history, business email, and subdomain belong to <strong>you</strong> — never locked inside a salon owner&apos;s tenant.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg bg-[#EAF3F1]/55 border border-[#C6DDD7] space-y-1">
                    <p className="font-semibold text-[#0F5C4D]">Moves with you</p>
                    <ul className="space-y-1 text-[#0F172A]">
                      <li>· All {myClients.length} private customer records &amp; notes</li>
                      <li>· Your booking history &amp; POS payment logs</li>
                      <li>· Your subdomain ({host}) &amp; business email</li>
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] space-y-1">
                    <p className="font-semibold text-[#0F172A]">Stays with the old salon</p>
                    <ul className="space-y-1 text-[#475569]">
                      <li>· Past chair rent receipts for accounting</li>
                      <li>· Physical chair calendar slots you vacated</li>
                      <li>· Salon-owned walk-ins you did not add</li>
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleExportPortableClientsCsv}
                    className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export customers (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPortableBundleJson}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download full portable bundle (JSON)
                  </button>
                </div>
              </div>

              {(staff.transferHistory ?? []).length > 0 && (
                <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Transfer history</h3>
                  <div className="divide-y divide-[#E4E7EC] text-xs">
                    {(staff.transferHistory ?? []).map((ev, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-[#0F172A]">
                            {ev.fromSalon} → {ev.toSalon}
                          </p>
                          <p className="text-[#64748B]">
                            {ev.clientsMoved} customers moved{ev.note ? ` · ${ev.note}` : ''}
                          </p>
                        </div>
                        <span className="font-mono-num text-[#64748B] shrink-0">{ev.date}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleTransferHostSalon}
              className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-xs"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Move to another salon or go solo
                </h3>
                <p className="text-[#64748B] mt-0.5">
                  Current status: <strong className="text-[#0F5C4D]">{hostStatusLabel}</strong> ({currentHostSalon})
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTransferTargetType('new_salon')}
                  className={`py-2 px-3 rounded-lg border font-medium cursor-pointer ${
                    transferTargetType === 'new_salon'
                      ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                      : 'border-[#E4E7EC] text-[#475569]'
                  }`}
                >
                  New host salon
                </button>
                <button
                  type="button"
                  onClick={() => setTransferTargetType('solo')}
                  className={`py-2 px-3 rounded-lg border font-medium cursor-pointer ${
                    transferTargetType === 'solo'
                      ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                      : 'border-[#E4E7EC] text-[#475569]'
                  }`}
                >
                  Go solo studio
                </button>
              </div>
              {transferTargetType === 'new_salon' && (
                <label className="block space-y-1">
                  <span className="text-[#475569]">New host salon name / slug</span>
                  <input
                    type="text"
                    required
                    value={transferSalonName}
                    onChange={(e) => setTransferSalonName(e.target.value)}
                    placeholder="e.g. Velvet Crown Studio"
                    className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg text-sm"
                  />
                </label>
              )}
              <label className="block space-y-1">
                <span className="text-[#475569]">Handover / notice note (optional)</span>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="e.g. 30-day notice completed, chair vacated"
                  className="w-full h-9 px-3 border border-[#D0D5DD] rounded-lg text-sm"
                />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                {transferTargetType === 'solo'
                  ? 'Detach & run solo studio'
                  : 'Transfer with all customer data'}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* External POS / Cash / Mobile Money Payment Slide-Over */}
      {loggingBooking && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setLoggingBooking(null)}
        >
          <form
            onSubmit={handleConfirmExternalPayment}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] flex flex-col p-6 space-y-4 overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Log external POS / Cash / MoMo
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {loggingBooking.serviceName} · 0% platform transaction fee
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoggingBooking(null)}
                className="p-1.5 text-[#64748B] hover:bg-[#F2F4F7] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Amount ({profile.currencyCode})</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={logAmount}
                  onChange={(e) => setLogAmount(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Payment method / rail</span>
                <select
                  value={logMethod}
                  onChange={(e) => setLogMethod(e.target.value as PaymentMethod)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                >
                  {profile.paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Your POS / provider</span>
                <select
                  value={logPosProvider}
                  onChange={(e) => setLogPosProvider(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg bg-white"
                >
                  {POS_PROVIDER_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Receipt / terminal reference (optional)</span>
                <input
                  type="text"
                  value={logTerminalRef}
                  onChange={(e) => setLogTerminalRef(e.target.value)}
                  placeholder="e.g. YOCO-4410, IK-991, MOMO-8821"
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Save payment record
            </button>
          </form>
        </div>
      )}

      {/* Add Private Client Slide-Over Drawer */}
      {showAddClient && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setShowAddClient(false)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">Add customer</h2>
              <button
                type="button"
                onClick={() => setShowAddClient(false)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPrivateClient} className="p-6 space-y-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Full name</span>
                <input
                  type="text"
                  required
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">WhatsApp / phone</span>
                <input
                  type="tel"
                  required
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  placeholder={profile.phonePlaceholder}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Email (optional)</span>
                <input
                  type="email"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#0F172A]">Private notes (colour formula, preferences)</span>
                <textarea
                  rows={3}
                  value={newClientNotes}
                  onChange={(e) => setNewClientNotes(e.target.value)}
                  className="w-full p-3 text-sm border border-[#D0D5DD] rounded-lg"
                />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Save to my customer book
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
