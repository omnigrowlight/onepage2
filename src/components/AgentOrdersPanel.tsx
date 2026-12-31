import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  buildWhatsAppUrl,
  formatMoney,
  normalizePhone,
} from '../data/countryConfig';
import { nextInvoiceNumber, todayIso, uid } from '../store/storage';
import type {
  AgentOrderRecord,
  Invoice,
  Learner,
  OmniGrowData,
  PaymentMethod,
  RewardLedgerEntry,
  RewardsState,
  SalonBooking,
  SalonClient,
} from '../types/omnigrow';

interface AgentOrdersPanelProps {
  data: OmniGrowData;
  rewards: RewardsState;
  updateRewards: (fn: (curr: RewardsState) => RewardsState) => void;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

interface CatalogCheckSummary {
  ok: boolean;
  offersCount: number;
  promosCount: number;
  couponsCount: number;
  updatedAt?: string;
  error?: string;
}

export function AgentOrdersPanel({
  data,
  rewards,
  updateRewards,
  onUpdateData,
  onNotify,
}: AgentOrdersPanelProps) {
  const isSchool = data.settings.sector === 'school';
  const country = data.settings.country;
  const profile = COUNTRY_PROFILES[country];
  const slug = data.settings.slug;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const catalogUrl = `${origin}/api/agent/${slug}/catalog`;
  const ordersUrl = `${origin}/api/agent/${slug}/orders`;

  const requireApproval = rewards.agentRequireApproval !== false;
  const allowCoupons = rewards.agentAllowCoupons !== false;
  const allowEwallet = rewards.agentAllowEwallet !== false;
  const allowVouchers = rewards.agentAllowVouchers !== false;

  const catalogItems = useMemo(() => {
    if (isSchool) {
      return data.feePlans.map((fp) => ({
        id: fp.id,
        name: fp.name,
        description: fp.description || `${fp.cadence ?? 'term'} tuition plan`,
        price: fp.amount,
      }));
    }
    return data.services.map((svc) => ({
      id: svc.id,
      name: svc.name,
      description: `${svc.durationMinutes} min service`,
      price: svc.price,
    }));
  }, [isSchool, data.feePlans, data.services]);

  const [orders, setOrders] = useState<AgentOrderRecord[]>(rewards.agentOrders ?? []);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [checkSummary, setCheckSummary] = useState<CatalogCheckSummary | null>(null);

  // Simulator form state
  const [simItemId, setSimItemId] = useState(catalogItems[0]?.id ?? '');
  const [simName, setSimName] = useState(country === 'UG' ? 'Grace Kato' : 'Naledi Maseko');
  const [simPhone, setSimPhone] = useState(
    country === 'UG' ? '+256 772 555 012' : '+27 82 555 0142'
  );
  const [simQty, setSimQty] = useState('1');
  const [simPromo, setSimPromo] = useState('');
  const [simMethod, setSimMethod] = useState<PaymentMethod | 'ewallet' | 'voucher'>(
    profile.paymentMethods[0] ?? 'eft'
  );
  const [simDate, setSimDate] = useState(todayIso(1));
  const [simTime, setSimTime] = useState('10:00');
  const [simSource, setSimSource] = useState('WhatsApp AI Assistant');
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  useEffect(() => {
    if (!simItemId && catalogItems[0]) {
      setSimItemId(catalogItems[0].id);
    }
  }, [catalogItems, simItemId]);

  const buildSyncPayload = useCallback(() => {
    const rails = [
      ...profile.paymentMethods.map((m) => PAYMENT_METHOD_LABELS[m]),
      ...(allowEwallet ? ['Customer eWallet'] : []),
      ...(allowVouchers ? ['Gift / Fee Voucher'] : []),
    ];
    return {
      slug,
      businessName: data.settings.businessName,
      sector: data.settings.sector,
      country: data.settings.country,
      enabled: rewards.agentCatalogEnabled,
      requireApproval,
      allowCoupons,
      allowEwallet,
      allowVouchers,
      acceptedPaymentRails: rails,
      bookingEndpoint: `${origin}/#/intake/${slug}`,
      offers: catalogItems,
      promotions: rewards.promotions.map((p) => ({
        code: p.code,
        title: p.title,
        discountType: p.discountType,
        value: p.value,
        minSpend: p.minSpend,
        validThrough: p.endsAt,
        active: p.active,
      })),
      coupons: rewards.coupons.map((c) => ({
        code: c.code,
        title: c.label,
        discountType: c.discountType,
        value: c.value,
        minSpend: c.minSpend,
        validThrough: c.expiresAt,
        active: c.active,
      })),
      loyaltyProgram: {
        pointsPerHundredSpend: rewards.pointsPerHundred,
        currencyValuePerPoint: rewards.currencyPerPoint,
      },
    };
  }, [
    slug,
    data.settings.businessName,
    data.settings.sector,
    data.settings.country,
    rewards.agentCatalogEnabled,
    rewards.promotions,
    rewards.coupons,
    rewards.pointsPerHundred,
    rewards.currencyPerPoint,
    requireApproval,
    allowCoupons,
    allowEwallet,
    allowVouchers,
    profile.paymentMethods,
    origin,
    catalogItems,
  ]);

  const syncCatalog = useCallback(
    async (silent = false) => {
      setSyncing(true);
      try {
        const res = await fetch(`/api/agent/${encodeURIComponent(slug)}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildSyncPayload()),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Could not sync live catalog.');
        }
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setLastSyncedAt(now);
        if (!silent) onNotify('Live store catalog published for AI agents.');
      } catch (err) {
        if (!silent) {
          onNotify(err instanceof Error ? err.message : 'Failed to sync catalog.');
        }
      } finally {
        setSyncing(false);
      }
    },
    [slug, buildSyncPayload, onNotify]
  );

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch(`/api/agent/${encodeURIComponent(slug)}/orders`);
      if (!res.ok) return;
      const json = (await res.json()) as { orders?: AgentOrderRecord[] };
      if (Array.isArray(json.orders)) {
        setOrders(json.orders);
      }
    } catch {
      // keep existing local list
    }
  }, [slug]);

  useEffect(() => {
    void syncCatalog(true);
    void loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const handleVerifyEndpoint = async () => {
    try {
      const res = await fetch(`/api/agent/${encodeURIComponent(slug)}/catalog`);
      const json = (await res.json()) as {
        error?: string;
        offers?: unknown[];
        activePromotions?: unknown[];
        activeCoupons?: unknown[];
        updatedAt?: string;
      };
      if (!res.ok) {
        setCheckSummary({
          ok: false,
          offersCount: 0,
          promosCount: 0,
          couponsCount: 0,
          error: json.error || 'Catalog endpoint returned an error.',
        });
        return;
      }
      setCheckSummary({
        ok: true,
        offersCount: json.offers?.length ?? 0,
        promosCount: json.activePromotions?.length ?? 0,
        couponsCount: json.activeCoupons?.length ?? 0,
        updatedAt: json.updatedAt,
      });
      onNotify('Live endpoint verified and responding.');
    } catch {
      setCheckSummary({
        ok: false,
        offersCount: 0,
        promosCount: 0,
        couponsCount: 0,
        error: 'Could not reach the live catalog endpoint.',
      });
    }
  };

  const handleCopyPlainMenu = () => {
    const activePromos = rewards.promotions.filter((p) => p.active);
    const activeCoupons = rewards.coupons.filter((c) => c.active);
    const lines: string[] = [
      `${data.settings.businessName} — Live Price List & Booking Info`,
      `Book online: ${origin}/#/intake/${slug}`,
      '',
      isSchool ? 'Fee Plans:' : 'Services:',
      ...catalogItems.map((i) => `- ${i.name}: ${formatMoney(i.price, country)}`),
    ];
    if (activePromos.length || activeCoupons.length) {
      lines.push('', 'Active Promos & Coupons:');
      for (const p of activePromos) {
        lines.push(`- ${p.code}: ${p.title} (until ${p.endsAt})`);
      }
      for (const c of activeCoupons) {
        lines.push(`- ${c.code}: ${c.label} (until ${c.expiresAt})`);
      }
    }
    lines.push(
      '',
      `Accepted payments: ${[
        ...profile.paymentMethods.map((m) => PAYMENT_METHOD_LABELS[m]),
        ...(allowEwallet ? ['eWallet'] : []),
        ...(allowVouchers ? ['Vouchers'] : []),
      ].join(', ')}`
    );
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    onNotify('Copied plain-English price list for WhatsApp & AI chats.');
  };

  const handleSubmitTestOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimError(null);
    const picked = catalogItems.find((i) => i.id === simItemId) ?? catalogItems[0];
    if (!picked) {
      setSimError(`Add at least one ${isSchool ? 'fee plan' : 'service'} first.`);
      return;
    }
    setSimSubmitting(true);
    try {
      // Ensure latest guardrails/promos are published before placing test order
      await fetch(`/api/agent/${encodeURIComponent(slug)}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSyncPayload()),
      });

      const res = await fetch(`/api/agent/${encodeURIComponent(slug)}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentSource: simSource,
          customerName: simName.trim(),
          customerPhone: simPhone.trim(),
          itemId: picked.id,
          itemName: picked.name,
          quantity: Math.max(1, Number(simQty) || 1),
          promoCode: simPromo.trim() || undefined,
          paymentMethod: simMethod,
          preferredDate: simDate,
          preferredTime: simTime,
        }),
      });
      const json = (await res.json()) as { order?: AgentOrderRecord; error?: string };
      if (!res.ok || !json.order) {
        setSimError(json.error || 'Could not submit AI order.');
        return;
      }
      const created = json.order;
      setOrders((prev) => [created, ...prev.filter((o) => o.id !== created.id)]);
      updateRewards((curr) => ({
        ...curr,
        agentOrders: [created, ...(curr.agentOrders ?? []).filter((o) => o.id !== created.id)],
      }));
      setSimPromo('');
      onNotify(
        `Received ${created.orderRef} (${formatMoney(created.totalAmount, country)}) from ${created.agentSource}.`
      );
    } catch {
      setSimError('Network error submitting test order.');
    } finally {
      setSimSubmitting(false);
    }
  };

  const handleConfirmAndConvert = async (order: AgentOrderRecord) => {
    try {
      await fetch(
        `/api/agent/${encodeURIComponent(slug)}/orders/${encodeURIComponent(order.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'confirmed' }),
        }
      );
    } catch {
      // still update workspace state
    }

    const today = todayIso(0);
    const isSalon = data.settings.sector === 'salon';
    const bookingDate = order.preferredDate || todayIso(1);
    const bookingTime = order.preferredTime || '10:00';
    const convertedRef = isSalon
      ? `Booking ${bookingDate} ${bookingTime}`
      : nextInvoiceNumber(data.invoices, data.settings.currentYear);

    onUpdateData((prev) => {
      const baseOrders = prev.rewards?.agentOrders ?? orders;
      const nextRewards: RewardsState = {
        ...(prev.rewards ?? rewards),
        agentOrders: baseOrders.map((o) =>
          o.id === order.id ? { ...o, status: 'confirmed', convertedRef } : o
        ),
      };

      // Increment coupon/promo redemption count + ledger if used
      if (order.promoCode) {
        const codeUpper = order.promoCode.toUpperCase();
        nextRewards.coupons = nextRewards.coupons.map((c) =>
          c.code.toUpperCase() === codeUpper ? { ...c, usedCount: c.usedCount + 1 } : c
        );
        nextRewards.promotions = nextRewards.promotions.map((p) =>
          p.code.toUpperCase() === codeUpper ? { ...p, redemptions: p.redemptions + 1 } : p
        );
        const led: RewardLedgerEntry = {
          id: uid('led'),
          type: 'coupon_redeem',
          customerName: order.customerName,
          label: `AI order ${order.orderRef} used ${order.promoCode}`,
          amount: -order.discountAmount,
          unit: 'currency',
          reference: order.orderRef,
          createdAt: today,
        };
        nextRewards.ledger = [led, ...nextRewards.ledger];
      }

      if (prev.settings.sector === 'salon') {
        const norm = normalizePhone(order.customerPhone, prev.settings.country);
        let client = prev.clients.find(
          (c) => (norm && c.normalizedPhone === norm) || c.fullName.toLowerCase() === order.customerName.toLowerCase()
        );
        const nextClients = [...prev.clients];
        if (!client) {
          client = {
            id: uid('cli'),
            fullName: order.customerName,
            phone: order.customerPhone,
            normalizedPhone: norm,
            notes: `Booked via ${order.agentSource} (${order.orderRef})`,
            createdAt: today,
          } satisfies SalonClient;
          nextClients.unshift(client);
        }
        const matchedSvc = prev.services.find((s) => s.id === order.itemId) ?? prev.services[0];
        const staff = prev.staff[0];
        const booking: SalonBooking = {
          id: uid('bk'),
          clientId: client.id,
          serviceId: matchedSvc?.id ?? order.itemId ?? 'svc_agent',
          serviceName: order.itemName,
          staffId: staff?.id ?? 'stf_any',
          staffName: staff?.name ?? 'First available',
          date: bookingDate,
          time: bookingTime,
          price: order.totalAmount,
          depositRequired: matchedSvc?.depositAmount ?? 0,
          depositStatus: 'requested',
          stage: 'confirmed',
          payments: [],
          createdAt: today,
        };
        return {
          ...prev,
          clients: nextClients,
          bookings: [booking, ...prev.bookings],
          rewards: nextRewards,
        };
      }

      // School: create Learner enquiry + Fee Invoice
      const invNum = nextInvoiceNumber(prev.invoices, prev.settings.currentYear);
      const learner: Learner = {
        id: uid('lrn'),
        fullName: order.customerName,
        stage: 'invoiced',
        guardianIds: [],
        payerName: order.customerName,
        payerPhone: order.customerPhone,
        consentCaptured: false,
        consentLaw: prev.settings.country === 'UG' ? 'Uganda DPPA' : 'POPIA',
        notes: `Submitted via ${order.agentSource} (${order.orderRef})`,
        createdAt: today,
      };
      const invoice: Invoice = {
        id: uid('inv'),
        invoiceNumber: invNum,
        learnerId: learner.id,
        enrolmentId: '',
        payerName: order.customerName,
        payerPhone: order.customerPhone,
        description: `${order.itemName} (AI order ${order.orderRef}${
          order.promoCode ? ` · ${order.promoCode}` : ''
        })`,
        term: prev.settings.currentTerm,
        year: prev.settings.currentYear,
        amountDue: order.totalAmount,
        dueDate: order.preferredDate || todayIso(14),
        status: 'sent',
        payments: [],
        createdAt: today,
        sentAt: today,
      };
      nextRewards.agentOrders = (nextRewards.agentOrders ?? []).map((o) =>
        o.id === order.id ? { ...o, status: 'confirmed', convertedRef: invNum } : o
      );
      return {
        ...prev,
        learners: [learner, ...prev.learners],
        invoices: [invoice, ...prev.invoices],
        rewards: nextRewards,
      };
    });

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: 'confirmed', convertedRef } : o))
    );
    onNotify(
      isSchool
        ? `Confirmed ${order.orderRef} and created invoice ${convertedRef}.`
        : `Confirmed ${order.orderRef} and added booking to Appointments.`
    );
  };

  const handleDeclineOrder = async (order: AgentOrderRecord) => {
    try {
      await fetch(
        `/api/agent/${encodeURIComponent(slug)}/orders/${encodeURIComponent(order.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'rejected' }),
        }
      );
    } catch {
      // ignore offline
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: 'rejected' } : o))
    );
    updateRewards((curr) => ({
      ...curr,
      agentOrders: (curr.agentOrders ?? orders).map((o) =>
        o.id === order.id ? { ...o, status: 'rejected' } : o
      ),
    }));
    onNotify(`Declined ${order.orderRef}.`);
  };

  const copyText = (text: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    onNotify(msg);
  };

  const pendingCount = orders.filter((o) => o.status === 'pending_review').length;

  return (
    <div className="space-y-5">
      {/* Hero Banner with Practical Live Actions (no forced JSON download) */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 bg-[#021242] flex items-center justify-center">
          <img
            src="/assets/aistudio/image_4b909597.png"
            alt="AI Orders Get Real — Agents are buying. Is your store ready to sell?"
            className="w-full h-full object-cover min-h-[170px]"
          />
        </div>
        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Live AI Order Desk
              </h2>
              <span
                className={`text-xs font-semibold ${
                  rewards.agentCatalogEnabled ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                }`}
              >
                {rewards.agentCatalogEnabled ? 'Accepting AI orders' : 'Paused'}
                {lastSyncedAt ? ` · Synced ${lastSyncedAt}` : ''}
              </span>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Your {isSchool ? 'tuition plans' : 'services'}, promotions, coupons, and accepted
              local payment rails are published to a live store endpoint. Incoming orders land in
              your queue below so you can convert them into real{' '}
              {isSchool ? 'learner invoices' : 'bookings'} with one click.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E4E7EC]">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={rewards.agentCatalogEnabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  updateRewards((curr) => ({ ...curr, agentCatalogEnabled: enabled }));
                  void fetch(`/api/agent/${encodeURIComponent(slug)}/sync`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...buildSyncPayload(), enabled }),
                  });
                  onNotify(enabled ? 'AI orders enabled.' : 'AI orders paused.');
                }}
                className="w-4 h-4 accent-[#0F5C4D] rounded cursor-pointer"
              />
              Accept AI orders
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPlainMenu}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy price list
              </button>
              <button
                type="button"
                onClick={handleVerifyEndpoint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Test live endpoint
              </button>
              <button
                type="button"
                onClick={() => void syncCatalog(false)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync catalog'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Endpoint test result */}
      {checkSummary && (
        <div
          className={`p-4 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            checkSummary.ok
              ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F172A]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {checkSummary.ok ? (
            <span>
              <strong className="text-[#0F5C4D]">Live catalog is healthy:</strong>{' '}
              {checkSummary.offersCount} offers, {checkSummary.promosCount} active promotions, and{' '}
              {checkSummary.couponsCount} active coupons ready for AI agents to quote.
            </span>
          ) : (
            <span>{checkSummary.error}</span>
          )}
          <button
            type="button"
            onClick={() => setCheckSummary(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Practical Guardrails */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {[
          {
            label: 'Require staff approval',
            sub: 'Hold orders in review first',
            checked: requireApproval,
            key: 'agentRequireApproval' as const,
          },
          {
            label: 'Allow promo & coupon codes',
            sub: 'Auto-validated on server',
            checked: allowCoupons,
            key: 'agentAllowCoupons' as const,
          },
          {
            label: 'Allow customer eWallet',
            sub: 'Pay from prepaid credit',
            checked: allowEwallet,
            key: 'agentAllowEwallet' as const,
          },
          {
            label: 'Allow gift / fee vouchers',
            sub: 'Accept VCH codes',
            checked: allowVouchers,
            key: 'agentAllowVouchers' as const,
          },
        ].map((rule) => (
          <label
            key={rule.key}
            className="bg-white border border-[#E4E7EC] rounded-xl p-3.5 flex items-start gap-2.5 cursor-pointer hover:border-[#CBD5E1]"
          >
            <input
              type="checkbox"
              checked={rule.checked}
              onChange={(e) => {
                const nextVal = e.target.checked;
                updateRewards((curr) => ({ ...curr, [rule.key]: nextVal }));
                void syncCatalog(true);
              }}
              className="mt-0.5 accent-[#0F5C4D] cursor-pointer"
            />
            <span>
              <span className="font-semibold text-[#0F172A] block">{rule.label}</span>
              <span className="text-[11px] text-[#64748B]">{rule.sub}</span>
            </span>
          </label>
        ))}
      </div>

      {/* Main Practical Workspace: Incoming Queue + Live Test Order Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Incoming AI Orders Queue */}
        <div className="xl:col-span-7 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#0F5C4D]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Incoming AI orders ({orders.length})
              </h3>
              {pendingCount > 0 && (
                <span className="text-[11px] font-semibold text-[#B45309]">
                  · {pendingCount} pending review
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Refresh
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#0F172A]">No AI orders received yet</p>
              <p className="text-xs text-[#64748B]">
                Use the live test form on the right to simulate an order from a WhatsApp or shopping
                agent, or connect an assistant to your live endpoint URL.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {orders.map((ord) => {
                const waMsg = `${data.settings.businessName}: Your order ${ord.orderRef} for ${
                  ord.itemName
                } (${formatMoney(ord.totalAmount, country)}) is ${
                  ord.status === 'confirmed'
                    ? 'confirmed'
                    : ord.status === 'rejected'
                    ? 'declined'
                    : 'received and under review'
                }${ord.preferredDate ? ` for ${ord.preferredDate}` : ''}${
                  ord.preferredTime ? ` at ${ord.preferredTime}` : ''
                }.`;
                const methodLabel =
                  ord.paymentMethod === 'ewallet'
                    ? 'Customer eWallet'
                    : ord.paymentMethod === 'voucher'
                    ? 'Gift / Fee Voucher'
                    : PAYMENT_METHOD_LABELS[ord.paymentMethod as PaymentMethod] ??
                      ord.paymentMethod;
                return (
                  <div key={ord.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {ord.customerName}{' '}
                          <span className="font-mono-num text-xs font-normal text-[#64748B]">
                            · {ord.orderRef}
                          </span>
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {ord.agentSource}
                          {ord.customerPhone ? ` · ${ord.customerPhone}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          ord.status === 'confirmed'
                            ? 'text-[#0F5C4D]'
                            : ord.status === 'rejected'
                            ? 'text-red-600'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {ord.status === 'pending_review'
                          ? 'Pending review'
                          : ord.status === 'confirmed'
                          ? 'Confirmed'
                          : 'Declined'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3 py-2">
                      <span className="text-[#0F172A]">
                        <strong>
                          {ord.quantity}× {ord.itemName}
                        </strong>
                        {ord.preferredDate ? ` · ${ord.preferredDate}` : ''}
                        {ord.preferredTime ? ` ${ord.preferredTime}` : ''}
                        <span className="text-[#64748B]"> · {methodLabel}</span>
                      </span>
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {ord.discountAmount > 0 && (
                          <span className="text-[#0F5C4D] font-normal mr-2">
                            {ord.promoCode} (-{formatMoney(ord.discountAmount, country)})
                          </span>
                        )}
                        {formatMoney(ord.totalAmount, country)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={buildWhatsAppUrl(ord.customerPhone, waMsg, country)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C4D] hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Send WhatsApp update
                      </a>

                      <div className="flex items-center gap-2">
                        {ord.status === 'pending_review' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeclineOrder(ord)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-red-600 cursor-pointer"
                            >
                              Decline
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConfirmAndConvert(ord)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isSchool ? 'Confirm & invoice' : 'Confirm & book'}
                            </button>
                          </>
                        ) : ord.convertedRef ? (
                          <span className="text-[11px] text-[#64748B] font-mono-num">
                            Linked: {ord.convertedRef}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Live Test Order Simulator */}
        <form
          onSubmit={handleSubmitTestOrder}
          className="xl:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3.5"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Place a live test AI order</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Submits straight to <span className="font-mono-num">/api/agent/{slug}/orders</span>{' '}
              with live coupon validation.
            </p>
          </div>

          <label className="block text-xs font-medium text-[#475569]">
            {isSchool ? 'Fee plan / item' : 'Service'}
            <select
              value={simItemId}
              onChange={(e) => setSimItemId(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
            >
              {catalogItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} — {formatMoney(item.price, country)}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block text-xs font-medium text-[#475569]">
              Customer name
              <input
                required
                value={simName}
                onChange={(e) => setSimName(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              WhatsApp / phone
              <input
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block text-xs font-medium text-[#475569]">
              Promo / coupon code
              <input
                value={simPromo}
                onChange={(e) => setSimPromo(e.target.value.toUpperCase())}
                placeholder={isSchool ? 'e.g. WELCOME5' : 'e.g. FIRST10'}
                className="mt-1 w-full h-9 px-2.5 text-xs font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Payment method
              <select
                value={simMethod}
                onChange={(e) =>
                  setSimMethod(e.target.value as PaymentMethod | 'ewallet' | 'voucher')
                }
                className="mt-1 w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {profile.paymentMethods.map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS[pm]}
                  </option>
                ))}
                <option value="ewallet">Customer eWallet</option>
                <option value="voucher">Gift / Fee Voucher</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block text-xs font-medium text-[#475569]">
              Qty
              <input
                type="number"
                min="1"
                max="50"
                value={simQty}
                onChange={(e) => setSimQty(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 text-xs font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Date
              <input
                type="date"
                value={simDate}
                onChange={(e) => setSimDate(e.target.value)}
                className="mt-1 w-full h-9 px-2 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Time
              <input
                type="time"
                value={simTime}
                onChange={(e) => setSimTime(e.target.value)}
                className="mt-1 w-full h-9 px-2 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[#475569]">
            Agent source
            <select
              value={simSource}
              onChange={(e) => setSimSource(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 text-xs border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
            >
              <option>WhatsApp AI Assistant</option>
              <option>ChatGPT Shopping Agent</option>
              <option>Google Assistant Booking</option>
              <option>Partner Bot API</option>
            </select>
          </label>

          {simError && (
            <p className="text-xs text-red-700 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {simError}
            </p>
          )}

          <button
            type="submit"
            disabled={simSubmitting}
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {simSubmitting ? 'Submitting live order...' : 'Send test agent order'}
          </button>
        </form>
      </div>

      {/* Collapsible developer connection details (optional, not shoved in the user's face) */}
      <details className="bg-white border border-[#E4E7EC] rounded-xl px-5 py-3.5 text-xs">
        <summary className="font-semibold text-[#0F172A] cursor-pointer">
          Developer connection URLs (optional — for bots &amp; external agents)
        </summary>
        <div className="mt-3 space-y-2.5 pt-3 border-t border-[#E4E7EC]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[#64748B]">GET Live Catalog</p>
              <p className="font-mono-num text-[#0F172A] break-all">{catalogUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => copyText(catalogUrl, 'Copied live catalog URL.')}
              className="px-2.5 py-1 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-md cursor-pointer"
            >
              Copy URL
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[#64748B]">POST Submit Order</p>
              <p className="font-mono-num text-[#0F172A] break-all">{ordersUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => copyText(ordersUrl, 'Copied live order endpoint URL.')}
              className="px-2.5 py-1 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-md cursor-pointer"
            >
              Copy URL
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
