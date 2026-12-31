import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  ExternalLink,
  Globe,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  buildWhatsAppUrl,
  formatMoney,
  slugifyBusinessName,
} from '../data/countryConfig';
import {
  CHAIR_RENTER_PLANS,
  SALON_PRICING,
  getSalonMonthlyPrice,
} from '../data/plansConfig';
import { todayIso, uid } from '../store/storage';
import { getSalonBaseDomain, getStylistSlug, getStylistSubdomainHost } from './StylistSubdomainView';
import type {
  ChairRentPayment,
  OmniGrowData,
  PaymentMethod,
  SalonStaff,
} from '../types/omnigrow';

interface ChairsViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onOpenStylistSubdomain?: (slug: string) => void;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function calcChairMonthlyPrice(chairCount: number): number {
  if (chairCount <= 2) return 199;
  return 199 + (chairCount - 2) * 50;
}

export const ChairsView: React.FC<ChairsViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  onOpenStylistSubdomain,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const rentPayments = data.chairRentPayments ?? [];
  const baseDomain = getSalonBaseDomain(data);

  const [showAddChair, setShowAddChair] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Independent Stylist');
  const [newChairLabel, setNewChairLabel] = useState(`Chair ${data.staff.length + 1}`);
  const [newArrangement, setNewArrangement] = useState<'chair_renter' | 'commission'>('chair_renter');
  const [newRentAmount, setNewRentAmount] = useState(settings.country === 'UG' ? '250000' : '1200');
  const [newRentCadence, setNewRentCadence] = useState<'week' | 'month'>('week');
  const [newPaymentHandle, setNewPaymentHandle] = useState('');
  const [newSubdomain, setNewSubdomain] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLoginEmail, setNewLoginEmail] = useState('');
  const [newBusinessEmail, setNewBusinessEmail] = useState('');
  const [newPlatformPlan, setNewPlatformPlan] = useState<'chair_solo' | 'chair_pro'>('chair_solo');
  const [newPreferredPos, setNewPreferredPos] = useState<string>(
    settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [newBillingPayer, setNewBillingPayer] = useState<'platform_direct' | 'salon_owner'>(
    'platform_direct'
  );

  const [diaryStaffId, setDiaryStaffId] = useState<string>(data.staff[0]?.id ?? '');
  const [payingStaffId, setPayingStaffId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payPeriod, setPayPeriod] = useState('This week');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('eft');

  const chairRenters = useMemo(
    () => data.staff.filter((st) => st.arrangement === 'chair_renter'),
    [data.staff]
  );

  const totalChairDays = data.staff.length * WEEK_DAYS.length;
  const occupiedChairDays = data.staff.reduce(
    (sum, st) => sum + (st.workingDays?.length ?? 0),
    0
  );
  const freeChairDays = Math.max(0, totalChairDays - occupiedChairDays);
  const estSoftwarePrice = getSalonMonthlyPrice(data.staff.length, settings.country);

  const selectedDiaryStaff = data.staff.find((s) => s.id === diaryStaffId) ?? data.staff[0];
  const diaryBookings = useMemo(() => {
    if (!selectedDiaryStaff) return [];
    return data.bookings
      .filter((b) => b.staffId === selectedDiaryStaff.id)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [data.bookings, selectedDiaryStaff]);

  const toggleWorkingDay = (staffId: string, day: string) => {
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((st) => {
        if (st.id !== staffId) return st;
        const curr = st.workingDays ?? [];
        const next = curr.includes(day) ? curr.filter((d) => d !== day) : [...curr, day];
        return { ...st, workingDays: WEEK_DAYS.filter((d) => next.includes(d)) };
      }),
    }));
  };

  const toggleArrangement = (staff: SalonStaff) => {
    const nextArrangement = staff.arrangement === 'chair_renter' ? 'commission' : 'chair_renter';
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((st) =>
        st.id === staff.id
          ? {
              ...st,
              arrangement: nextArrangement,
              clientOwner: nextArrangement === 'chair_renter' ? 'stylist' : 'salon',
              rentAmount:
                nextArrangement === 'chair_renter'
                  ? st.rentAmount || (settings.country === 'UG' ? 250000 : 1200)
                  : st.rentAmount,
              rentCadence: st.rentCadence ?? 'week',
            }
          : st
      ),
    }));
    onNotify(
      `${staff.name} set to ${nextArrangement === 'chair_renter' ? 'Chair renter (keeps client payments)' : 'Commission stylist'}.`
    );
  };

  const handleUpdatePaymentHandle = (staffId: string, value: string) => {
    onUpdateData((prev) => ({
      ...prev,
      staff: prev.staff.map((st) => (st.id === staffId ? { ...st, paymentHandle: value } : st)),
    }));
  };

  const handleCopySubdomain = async (st: SalonStaff) => {
    const slug = getStylistSlug(st);
    const url = `${window.location.origin}${window.location.pathname}#/stylist/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`Copied ${getStylistSubdomainHost(st, data)} booking link.`);
    } catch {
      onNotify(`Subdomain ready: https://${getStylistSubdomainHost(st, data)}`);
    }
  };

  const handleAddChair = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const autoSlug = slugifyBusinessName(newSubdomain.trim() || newName.trim().split(' ')[0]);
    const staff: SalonStaff = {
      id: uid('stf'),
      name: newName.trim(),
      role: newRole.trim() || 'Stylist',
      chairLabel: newChairLabel.trim() || `Chair ${data.staff.length + 1}`,
      arrangement: newArrangement,
      workingDays: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      rentAmount: newArrangement === 'chair_renter' ? Math.max(0, Number(newRentAmount) || 0) : undefined,
      rentCadence: newArrangement === 'chair_renter' ? newRentCadence : undefined,
      paymentHandle: newPaymentHandle.trim() || undefined,
      clientOwner: newArrangement === 'chair_renter' ? 'stylist' : 'salon',
      commissionRate: newArrangement === 'commission' ? settings.commissionRate : undefined,
      subdomainSlug: autoSlug || undefined,
      phone: newPhone.trim() || undefined,
      independentAccess: true,
      billingPayer: newArrangement === 'chair_renter' ? newBillingPayer : 'salon_owner',
      platformPlanId: newArrangement === 'chair_renter' ? newPlatformPlan : undefined,
      loginEmail: newLoginEmail.trim() || undefined,
      businessEmail: newBusinessEmail.trim() || (autoSlug ? `${autoSlug}@${baseDomain}` : undefined),
      emailStatus: newBusinessEmail.trim() ? 'dns_pending' : 'not_set',
      preferredPos: newPreferredPos,
      hostSalonName: settings.businessName,
      hostStatus: 'active_at_salon',
    };
    onUpdateData((prev) => ({ ...prev, staff: [...prev.staff, staff] }));
    setNewName('');
    setNewPaymentHandle('');
    setNewSubdomain('');
    setNewPhone('');
    setNewLoginEmail('');
    setNewBusinessEmail('');
    setNewChairLabel(`Chair ${data.staff.length + 2}`);
    setDiaryStaffId(staff.id);
    setShowAddChair(false);
    onNotify(`Onboarded ${staff.name} (${autoSlug}.${baseDomain}) — portable client book active.`);
  };

  const handleRecordRent = (e: React.FormEvent) => {
    e.preventDefault();
    const staff = data.staff.find((s) => s.id === payingStaffId);
    const amount = Number(payAmount) || 0;
    if (!staff || amount <= 0) return;

    const payment: ChairRentPayment = {
      id: uid('rent'),
      staffId: staff.id,
      staffName: staff.name,
      chairLabel: staff.chairLabel || 'Chair',
      amount,
      periodLabel: payPeriod.trim() || 'Current period',
      method: payMethod,
      reference: `RENT-${uid('').slice(1, 7).toUpperCase()}`,
      date: todayIso(0),
    };

    onUpdateData((prev) => ({
      ...prev,
      chairRentPayments: [payment, ...(prev.chairRentPayments ?? [])],
    }));
    setPayingStaffId(null);
    setPayAmount('');
    onNotify(`Recorded ${formatMoney(amount, settings.country)} rent from ${staff.name}.`);
  };

  const handleDeleteRent = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      chairRentPayments: (prev.chairRentPayments ?? []).filter((r) => r.id !== id),
    }));
    onNotify('Removed rent payment entry.');
  };

  const openRentModal = (staff: SalonStaff) => {
    setPayingStaffId(staff.id);
    setPayAmount(String(staff.rentAmount ?? (settings.country === 'UG' ? 250000 : 1200)));
    setPayPeriod(staff.rentCadence === 'month' ? 'This month' : 'This week');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#64748B]">
            Your chair, your clients, your money · Prototype (takes no live payments yet)
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Chairs &amp; rent
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Track chair days, independent stylist diaries, client ownership, and rent collection without chasing chats.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddChair((v) => !v)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add chair / stylist
        </button>
      </div>

      {/* Role clarity strip matching the deck */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3 bg-[#F7F8FA] border-b border-[#E4E7EC] text-xs font-semibold text-[#0F172A]">
          Everyone knows their part
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E4E7EC] text-sm">
          <div className="p-4 space-y-0.5">
            <p className="font-semibold text-[#0F172A]">Stylist</p>
            <p className="text-xs text-[#475569]">Own diary and clients · Keeps client payments &amp; deposits</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="font-semibold text-[#0F172A]">Salon owner</p>
            <p className="text-xs text-[#475569]">Manages chairs and open days · Collects chair rent</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="font-semibold text-[#0F5C4D]">OmniGrow (Platform-Direct)</p>
            <p className="text-xs text-[#475569]">
              Chair renters pay platform directly from{' '}
              <strong className="font-mono-num text-[#0F172A]">
                {formatMoney(CHAIR_RENTER_PLANS[0].monthly[settings.country], settings.country)}/mo
              </strong>{' '}
              · Salon base:{' '}
              <strong className="font-mono-num text-[#0F172A]">
                {formatMoney(estSoftwarePrice, settings.country)}/mo
              </strong>
            </p>
          </div>
        </div>
      </div>

      {/* Snapshot numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Active chairs</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">{data.staff.length}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Chair renters</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F5C4D]">{chairRenters.length}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Free chair-days / wk</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#B45309]">{freeChairDays}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Rent collected</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#0F172A]">
            {formatMoney(rentPayments.reduce((s, r) => s + r.amount, 0), settings.country)}
          </p>
        </div>
      </div>

      {/* Add Chair / Renter Form */}
      {showAddChair && (
        <form
          onSubmit={handleAddChair}
          className="bg-white border border-[#0F5C4D]/40 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#0F172A]">Add chair &amp; stylist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#475569]">Chair label</span>
              <input
                type="text"
                value={newChairLabel}
                onChange={(e) => setNewChairLabel(e.target.value)}
                placeholder="Chair 4"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Stylist name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Lindiwe Dube"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Speciality / role</span>
              <input
                type="text"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder="Braiding & silk press"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Arrangement</span>
              <select
                value={newArrangement}
                onChange={(e) => setNewArrangement(e.target.value as 'chair_renter' | 'commission')}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                <option value="chair_renter">Chair renter (keeps client payments)</option>
                <option value="commission">Commission stylist (salon collects)</option>
              </select>
            </label>
            {newArrangement === 'chair_renter' && (
              <>
                <label className="space-y-1">
                  <span className="text-[#475569]">Rent amount &amp; cadence</span>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      value={newRentAmount}
                      onChange={(e) => setNewRentAmount(e.target.value)}
                      className="flex-1 px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                    />
                    <select
                      value={newRentCadence}
                      onChange={(e) => setNewRentCadence(e.target.value as 'week' | 'month')}
                      className="px-2.5 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white"
                    >
                      <option value="week">/ wk</option>
                      <option value="month">/ mo</option>
                    </select>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Stylist deposit account (optional)</span>
                  <input
                    type="text"
                    value={newPaymentHandle}
                    onChange={(e) => setNewPaymentHandle(e.target.value)}
                    placeholder="e.g. Capitec / FNB / WhatsApp ref"
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </>
            )}
            <label className="space-y-1">
              <span className="text-[#475569]">Independent subdomain</span>
              <div className="flex items-center">
                <input
                  type="text"
                  value={newSubdomain}
                  onChange={(e) => setNewSubdomain(e.target.value)}
                  placeholder="e.g. lindiwe"
                  className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#E4E7EC] rounded-l-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                />
                <span className="px-2.5 py-2 text-[11px] bg-[#F7F8FA] border border-l-0 border-[#E4E7EC] rounded-r-lg font-mono-num text-[#64748B] truncate max-w-[130px]">
                  .{baseDomain}
                </span>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Stylist WhatsApp (optional)</span>
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder={profile.phonePlaceholder}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Login email (own panel access)</span>
              <input
                type="email"
                value={newLoginEmail}
                onChange={(e) => setNewLoginEmail(e.target.value)}
                placeholder="thandi@gmail.com"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">New business email (optional)</span>
              <input
                type="email"
                value={newBusinessEmail}
                onChange={(e) => setNewBusinessEmail(e.target.value)}
                placeholder={`bookings@${baseDomain}`}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475569]">Own POS / payment machine</span>
              <select
                value={newPreferredPos}
                onChange={(e) => setNewPreferredPos(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {POS_PROVIDER_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            {newArrangement === 'chair_renter' && (
              <>
                <label className="space-y-1">
                  <span className="text-[#475569]">Who pays the platform subscription?</span>
                  <select
                    value={newBillingPayer}
                    onChange={(e) =>
                      setNewBillingPayer(e.target.value as 'platform_direct' | 'salon_owner')
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    <option value="platform_direct">Chair renter pays platform directly</option>
                    <option value="salon_owner">Bundled on salon owner bill</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569]">Chair renter plan</span>
                  <select
                    value={newPlatformPlan}
                    onChange={(e) =>
                      setNewPlatformPlan(e.target.value as 'chair_solo' | 'chair_pro')
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    {CHAIR_RENTER_PLANS.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.label} — {formatMoney(pl.monthly[settings.country], settings.country)}/mo
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          <p className="text-[11px] text-[#0F5C4D]">
            Portable by default: chair renter owns their customer book, subdomain, and email even if they later move to another salon.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddChair(false)}
              className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Save chair
            </button>
          </div>
        </form>
      )}

      {/* Weekly chair schedule grid */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Chair availability by day</h2>
            <p className="text-xs text-[#64748B]">Click any day to mark that chair booked or open for renting.</p>
          </div>
          <span className="text-xs text-[#64748B] font-mono-num">
            {occupiedChairDays} occupied · {freeChairDays} free
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                <th className="px-5 py-2.5 font-medium min-w-[200px]">Chair &amp; stylist</th>
                <th className="px-3 py-2.5 font-medium">Mode / client owner</th>
                <th className="px-3 py-2.5 font-medium min-w-[210px]">Own subdomain &amp; portal</th>
                {WEEK_DAYS.map((day) => (
                  <th key={day} className="px-2 py-2.5 font-medium text-center w-14">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {data.staff.map((st, idx) => {
                const days = st.workingDays ?? [];
                const isRenter = st.arrangement === 'chair_renter';
                const slug = getStylistSlug(st);
                const host = getStylistSubdomainHost(st, data);
                const privateClients = data.clients.filter(
                  (c) =>
                    c.ownerStaffId === st.id ||
                    data.bookings.some((b) => b.staffId === st.id && b.clientId === c.id)
                ).length;
                return (
                  <tr key={st.id} className="hover:bg-[#F7F8FA]/50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#0F172A] text-sm">
                        {st.chairLabel || `Chair ${idx + 1}`} · {st.name}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {st.role} · {privateClients} client{privateClients === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleArrangement(st)}
                        className="text-left cursor-pointer group"
                        title="Click to switch between Chair Renter and Commission"
                      >
                        <span className={`font-semibold block ${isRenter ? 'text-[#0F5C4D]' : 'text-[#475569]'}`}>
                          {isRenter ? 'Chair renter' : 'Commission'}
                        </span>
                        <span className="text-[11px] text-[#64748B] group-hover:underline">
                          {isRenter ? 'Stylist owns clients' : 'Salon owns clients'}
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="space-y-1">
                        <p className="font-mono-num text-[11px] text-[#0F172A] truncate max-w-[200px]" title={host}>
                          {host}
                        </p>
                        <div className="flex items-center gap-2">
                          {onOpenStylistSubdomain && (
                            <button
                              type="button"
                              onClick={() => onOpenStylistSubdomain(slug)}
                              className="text-[11px] font-semibold text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Globe className="w-3 h-3" />
                              Open workspace
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopySubdomain(st)}
                            className="text-[11px] text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Copy
                          </button>
                        </div>
                      </div>
                    </td>
                    {WEEK_DAYS.map((day) => {
                      const active = days.includes(day);
                      return (
                        <td key={day} className="px-1.5 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => toggleWorkingDay(st.id, day)}
                            className={`w-10 h-8 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0F5C4D] text-white'
                                : 'bg-[#F2F4F7] text-[#94A3B8] hover:text-[#0F172A]'
                            }`}
                            aria-label={`${st.name} ${day}: ${active ? 'Working' : 'Free'}`}
                          >
                            {active ? 'In' : 'Free'}
                          </button>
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

      {/* Rent collection ledger + Stylist diary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Rent collection */}
        <div className="xl:col-span-7 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC]">
            <h2 className="text-sm font-semibold text-[#0F172A]">Chair rent collection</h2>
            <p className="text-xs text-[#64748B]">
              Record rent from independent stylists and keep their direct deposit destination on file.
            </p>
          </div>

          {chairRenters.length === 0 ? (
            <p className="p-6 text-xs text-[#64748B]">
              No chair renters yet. Click any stylist’s mode above to switch them to <strong>Chair renter</strong>.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {chairRenters.map((st) => {
                const paidForStaff = rentPayments
                  .filter((r) => r.staffId === st.id)
                  .reduce((sum, r) => sum + r.amount, 0);
                const rentAmt = st.rentAmount ?? 0;
                const waMsg = `Hi ${st.name}, friendly reminder for ${st.chairLabel || 'your chair'} rent of ${formatMoney(rentAmt, settings.country)} (${st.rentCadence === 'month' ? 'monthly' : 'weekly'}) at ${settings.businessName}.`;
                const waUrl = buildWhatsAppUrl(settings.whatsappNumber, waMsg, profile.phoneCountryCode);
                return (
                  <div key={st.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {st.chairLabel} · {st.name}
                        </p>
                        <p className="text-xs text-[#64748B] font-mono-num">
                          Rent: {formatMoney(rentAmt, settings.country)} / {st.rentCadence === 'month' ? 'month' : 'week'} · Paid logged:{' '}
                          <span className="text-[#0F5C4D] font-semibold">
                            {formatMoney(paidForStaff, settings.country)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 text-xs text-[#475569] hover:text-[#0F5C4D] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1"
                        >
                          Remind
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => openRentModal(st)}
                          className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          Record rent
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">
                        Stylist’s own deposit account (shown to clients booking this chair)
                      </span>
                      <input
                        type="text"
                        value={st.paymentHandle ?? ''}
                        onChange={(e) => handleUpdatePaymentHandle(st.id, e.target.value)}
                        placeholder="e.g. EFT / Bank name & ref — deposits go straight to stylist"
                        className="w-full px-3 py-1.5 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {payingStaffId && (
            <form
              onSubmit={handleRecordRent}
              className="p-5 bg-[#F7F8FA] border-t border-[#E4E7EC] space-y-3"
            >
              <p className="text-xs font-semibold text-[#0F172A]">
                Record rent payment — {data.staff.find((s) => s.id === payingStaffId)?.name}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount"
                  className="px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                />
                <input
                  type="text"
                  value={payPeriod}
                  onChange={(e) => setPayPeriod(e.target.value)}
                  placeholder="Period (e.g. Week 1 Jan)"
                  className="px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
                >
                  {profile.paymentMethods.map((m) => (
                    <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingStaffId(null)}
                  className="px-3 py-1.5 text-xs text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Save rent payment
                </button>
              </div>
            </form>
          )}

          {rentPayments.length > 0 && (
            <div className="border-t border-[#E4E7EC] px-5 py-3.5 space-y-2">
              <p className="text-[11px] font-semibold text-[#64748B]">Recent rent receipts</p>
              <div className="divide-y divide-[#F1F5F9]">
                {rentPayments.slice(0, 6).map((rp) => (
                  <div key={rp.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-[#0F172A]">{rp.staffName}</span>
                      <span className="text-[#64748B]">
                        {' '}· {rp.chairLabel} · {rp.periodLabel} · {rp.date}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-semibold text-[#0F5C4D]">
                        {formatMoney(rp.amount, settings.country)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteRent(rp.id)}
                        aria-label="Delete rent receipt"
                        className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Individual stylist diary preview */}
        <div className="xl:col-span-5 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0F5C4D]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Stylist diary</h2>
            </div>
            <select
              value={selectedDiaryStaff?.id ?? ''}
              onChange={(e) => setDiaryStaffId(e.target.value)}
              aria-label="Select stylist diary"
              className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-lg bg-white"
            >
              {data.staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          {selectedDiaryStaff && (
            <div className="p-5 space-y-4">
              <div className="text-xs text-[#475569] space-y-1 pb-3 border-b border-[#E4E7EC]">
                <p>
                  <strong className="text-[#0F172A]">{selectedDiaryStaff.chairLabel}</strong> · Working days:{' '}
                  <span className="font-mono-num">
                    {(selectedDiaryStaff.workingDays ?? []).join(', ') || 'None set'}
                  </span>
                </p>
                <p>
                  {selectedDiaryStaff.arrangement === 'chair_renter'
                    ? 'Client ownership: Stylist-owned. Deposits settle directly to this stylist.'
                    : 'Client ownership: Salon-owned. Payments settle to the salon account.'}
                </p>
              </div>

              {diaryBookings.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  No bookings assigned to {selectedDiaryStaff.name} yet.
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {diaryBookings.map((bk) => {
                    const client = data.clients.find((c) => c.id === bk.clientId);
                    return (
                      <div key={bk.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                        <div>
                          <p className="font-medium text-[#0F172A]">{client?.fullName ?? 'Client'}</p>
                          <p className="text-[#64748B]">{bk.serviceName}</p>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <p className="text-[#0F172A]">{bk.date}</p>
                          <p className="text-[#64748B]">{bk.time}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Wildcard subdomain routing card */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-[#0F5C4D]" />
            Independent chair &amp; stylist subdomains
          </h3>
          <p className="text-xs text-[#475569] max-w-2xl">
            Every chair renter or commission stylist gets their own booking link and private workspace so they can manage customers, slots, and direct payments without the salon owner. Add one wildcard DNS record to activate all chairs at once:
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] font-mono-num text-[11px] text-[#0F172A] shrink-0">
          CNAME &nbsp;<strong>*</strong> &nbsp;→&nbsp; <strong>edge.omnigrow365.com</strong> &nbsp;({baseDomain})
        </div>
      </div>

      {/* Pilot footer */}
      <p className="text-xs text-[#64748B]">
        Salon Studio pricing:{' '}
        <span className="font-mono-num text-[#0F172A]">
          {formatMoney(SALON_PRICING.baseMonthly[settings.country], settings.country)}/mo
        </span>{' '}
        for {SALON_PRICING.baseChairs} chairs, then{' '}
        <span className="font-mono-num text-[#0F172A]">
          {formatMoney(SALON_PRICING.extraChairMonthly[settings.country], settings.country)}
        </span>{' '}
        / extra chair. Independent chair renters can also self-onboard and pay OmniGrow directly from{' '}
        <span className="font-mono-num text-[#0F172A]">
          {formatMoney(CHAIR_RENTER_PLANS[0].monthly[settings.country], settings.country)}/mo
        </span>{' '}
        with 0% cut on Yoco, iKhokho, Cash, or Mobile Money.
      </p>
    </div>
  );
};
