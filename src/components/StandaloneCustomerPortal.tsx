import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  ExternalLink,
  FileSignature,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Package,
  Receipt,
  Send,
  ShoppingBag,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';

interface CustomerTicket {
  id: string;
  event: string;
  type: string;
  date: string;
  venue: string;
  number: string;
  code: string;
  checkedInAt?: string;
}

interface CustomerMembershipSummary {
  memberNumber?: string;
  certificateNumber?: string;
  category?: string;
  status?: string;
  joinDate?: string;
  validUntil?: string;
  expiresAt?: string;
  discountPercent?: number;
  discountCode?: string;
  pointsAwarded?: number;
}

interface CustomerSessionTier {
  id: string;
  name: string;
  description?: string;
  billingInterval: 'monthly' | 'annual' | 'lifetime';
  monthlyFee: number;
  annualFee: number;
  discountPercent?: number;
  welcomePoints?: number;
  autoIssueCertificate?: boolean;
  checkoutUrl?: string;
  promoCode?: string;
}

interface CustomerSessionPackage {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  location?: string;
  dateLabel?: string;
  defaultCurrency?: string;
  discountPercent?: number;
  discountCode?: string;
}

interface CustomerSession {
  businessName: string;
  slug: string;
  currency: string;
  whatsappNumber: string;
  accessCode?: string;
  client: {
    id: string;
    fullName: string;
    phone: string;
    email: string;
  };
  membership?: CustomerMembershipSummary | null;
  membershipTiers?: CustomerSessionTier[];
  packages?: CustomerSessionPackage[];
  bookings: Array<{
    id: string;
    serviceName: string;
    date: string;
    endDate?: string;
    stage: string;
    price: number;
    depositRequired: number;
    depositStatus: string;
    source: string;
  }>;
  tickets?: CustomerTicket[];
}

function money(amount: number, currency: string) {
  return `${currency === 'UGX' ? 'UGX ' : 'R'}${Math.round(amount).toLocaleString('en-ZA')}`;
}

export const StandaloneCustomerPortal: React.FC<{
  slug: string;
  businessName?: string;
  initialAccessCode?: string;
  onOpenCheckout: (slug: string, promoCode?: string) => void;
  onOpenStaffSignIn: () => void;
  onExit: () => void;
}> = ({ slug, businessName, initialAccessCode = '', onOpenCheckout, onOpenStaffSignIn, onExit }) => {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [accountTab, setAccountTab] = useState<'overview' | 'orders' | 'tickets' | 'membership' | 'events'>('overview');
  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');
  const [accessCode, setAccessCode] = useState(initialAccessCode.replace(/\D/g, '').slice(0, 6));
  const [codeNotice, setCodeNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<CustomerSession | null>(null);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const handleRequestCode = async () => {
    const raw = identifier.trim();
    if (!raw) {
      setError('Enter your phone number or email address first.');
      return;
    }
    setError('');
    setCodeNotice('');
    setSendingCode(true);
    try {
      const res = await fetch('/api/public/portal/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant: slug, identifier: raw, channel }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d?.error || 'Could not send a code right now. Please try again.');
        return;
      }
      setCodeNotice(
        d?.message ||
          'If that phone number or email is registered with us, a one-time 6-digit code has been sent. It expires in 10 minutes.'
      );
      setCooldown(Number(d?.cooldownSeconds) || 60);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSendingCode(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/public/portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: slug,
          identifier: identifier.trim(),
          accessCode: accessCode.replace(/\D/g, '').trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d?.error || 'Invalid or expired code. Check the code or tap "Send me a code" for a new one.');
        return;
      }
      setSession(d as CustomerSession);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCodeNotice('');
    if (!consent) {
      setError('Please confirm consent to continue.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/public/portal/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: slug,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          consent: true,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d?.error || 'Could not submit your request. Please try again.');
        return;
      }
      setIdentifier(email.trim() || phone.trim());
      setMode('signin');
      setCodeNotice(
        d?.message ||
          'If this contact is new, your profile has been prepared. Tap "Send me a code" to verify your phone number or email.'
      );
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base font-semibold text-[#0F172A] truncate">
            {session?.businessName || businessName || slug}
          </span>
          <span className="hidden sm:inline text-xs text-[#64748B]">· Customer Portal</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenStaffSignIn}
            className="text-xs text-[#64748B] hover:text-[#0F172A] px-2.5 py-1.5 cursor-pointer"
          >
            Staff sign in
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        {session ? (
          <div className="space-y-6">
            {/* Shopify Customer Account header */}
            <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
              <div>
                <p className="text-xs text-[#64748B]">Customer account</p>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  {session.client.fullName}
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {session.client.phone}{session.client.email ? ` · ${session.client.email}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCheckout(session.slug)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  New order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSession(null);
                    setAccountTab('overview');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#475569] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>

            {/* Clean Shopify Account Tab Navigation */}
            <nav
              aria-label="Customer account menu"
              className="flex items-center gap-1 overflow-x-auto border-b border-[#E4E7EC]"
            >
              {(
                [
                  { id: 'overview' as const, label: 'Overview' },
                  { id: 'orders' as const, label: `Orders (${session.bookings.length})` },
                  { id: 'tickets' as const, label: `Tickets (${session.tickets?.length ?? 0})` },
                  { id: 'membership' as const, label: 'Membership' },
                  { id: 'events' as const, label: 'Events & packages' },
                ] as const
              ).map((t) => {
                const active = accountTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setAccountTab(t.id)}
                    className={`px-3.5 py-2.5 text-xs whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A] font-medium'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Overview summary strip */}
            {accountTab === 'overview' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E4E7EC] rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setAccountTab('orders')}
                  className="p-5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Orders &amp; bookings</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
                    {session.bookings.length}
                  </p>
                  <p className="text-xs font-medium text-[#0F5C4D] mt-2">View history →</p>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountTab('tickets')}
                  className="p-5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Issued QR tickets</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
                    {session.tickets?.length ?? 0}
                  </p>
                  <p className="text-xs font-medium text-[#0F5C4D] mt-2">Open tickets →</p>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountTab('membership')}
                  className="p-5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#64748B]">Membership</p>
                  <p className="text-lg font-semibold text-[#0F172A] mt-1.5 truncate">
                    {session.membership?.category || 'Not joined yet'}
                  </p>
                  <p className="text-xs font-medium text-[#0F5C4D] mt-2">
                    {session.membership ? 'View card & perks →' : 'Browse tiers →'}
                  </p>
                </button>
              </div>
            )}

            {(accountTab === 'overview' || accountTab === 'membership') && session.membership && (
              <section className="bg-gradient-to-br from-[#0F5C4D] to-[#0B3B31] text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#C7E4DD] inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    Member status: {(session.membership.status || 'Active').replace(/_/g, ' ')}
                  </p>
                  <h2 className="font-display text-xl font-semibold">
                    {session.membership.category || 'Member'}
                  </h2>
                  <p className="text-xs text-[#C7E4DD] font-mono">
                    {[
                      session.membership.memberNumber || '',
                      session.membership.certificateNumber ? `Cert ${session.membership.certificateNumber}` : '',
                      session.membership.expiresAt || session.membership.validUntil
                        ? `Valid until ${session.membership.expiresAt || session.membership.validUntil}`
                        : '',
                      session.membership.discountPercent ? `${session.membership.discountPercent}% off` : '',
                      session.membership.discountCode ? `Code ${session.membership.discountCode}` : '',
                      session.membership.pointsAwarded ? `${session.membership.pointsAwarded} pts` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Active membership'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {session.membership.certificateNumber && (
                    <a
                      href={`#/verify/${encodeURIComponent(session.membership.certificateNumber)}`}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Award className="w-3.5 h-3.5" />
                      Verify certificate
                    </a>
                  )}
                  <a
                    href={`#/members/${encodeURIComponent(session.slug)}`}
                    className="px-3.5 py-2 text-xs font-semibold text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Member directory
                  </a>
                </div>
              </section>
            )}

            {(accountTab === 'overview' || accountTab === 'tickets') && (session.tickets?.length ?? 0) > 0 && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#0F5C4D]" />
                  Your event QR tickets ({session.tickets!.length})
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {session.tickets!.map((tk) => (
                    <div
                      key={tk.id}
                      className="border border-[#E4E7EC] rounded-xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-[#0F172A]">{tk.event}</p>
                          {tk.checkedInAt && (
                            <span className="text-[11px] font-medium text-[#15803D] shrink-0">Checked in</span>
                          )}
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {[tk.type, tk.date, tk.venue].filter(Boolean).join(' · ')}
                        </p>
                        <p className="text-[11px] font-mono text-[#0F5C4D] font-semibold">
                          {tk.number}
                        </p>
                      </div>
                      <a
                        href={`#/ticket/${encodeURIComponent(tk.code)}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        Open QR ticket
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {accountTab === 'tickets' && (session.tickets?.length ?? 0) === 0 && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#0F172A]">No QR tickets issued yet</p>
                <p className="text-xs text-[#64748B]">
                  Once your event ticket payment is approved, your scannable QR ticket will appear right here.
                </p>
                <button
                  type="button"
                  onClick={() => setAccountTab('events')}
                  className="mt-2 min-h-[38px] px-4 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  Browse events &amp; packages
                </button>
              </section>
            )}

            {(accountTab === 'overview' || accountTab === 'orders') && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#0F5C4D]" />
                  Your bookings &amp; orders ({session.bookings.length})
                </h2>
              </div>
              {session.bookings.length === 0 ? (
                <p className="text-xs text-[#64748B]">No orders or bookings yet. Click <strong>New order / booking</strong> above to get started.</p>
              ) : (
                <div className="divide-y divide-[#E4E7EC]">
                  {session.bookings.map((b) => (
                    <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#0F172A]">{b.serviceName}</p>
                        <p className="text-[#64748B] font-mono mt-0.5">
                          {b.date}{b.endDate ? ` → ${b.endDate}` : ''} · {b.stage}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className="font-semibold text-[#0F172A]">{money(b.price, session.currency)}</p>
                        {b.depositRequired > 0 && (
                          <p className="text-[11px] text-[#0F5C4D]">
                            Deposit {money(b.depositRequired, session.currency)} ({b.depositStatus})
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              </section>
            )}

            {accountTab === 'membership' && !session.membership && (session.membershipTiers?.length ?? 0) === 0 && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#0F172A]">No membership plans available yet</p>
                <p className="text-xs text-[#64748B]">
                  Check back soon or start a new booking from the button above.
                </p>
              </section>
            )}

            {(accountTab === 'membership') && (session.membershipTiers?.length ?? 0) > 0 && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0F5C4D]" />
                    Membership tiers
                  </h2>
                  <button
                    type="button"
                    onClick={() => onOpenCheckout(session.slug)}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Go to checkout →
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {session.membershipTiers!.map((tier) => {
                    const price = tier.billingInterval === 'annual' && tier.annualFee > 0 ? tier.annualFee : tier.monthlyFee || tier.annualFee;
                    return (
                      <div key={tier.id} className="border border-[#E4E7EC] rounded-xl p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0F172A]">{tier.name}</p>
                            <span className="text-[11px] capitalize text-[#64748B]">{tier.billingInterval}</span>
                          </div>
                          {tier.description && <p className="text-xs text-[#64748B]">{tier.description}</p>}
                          <p className="font-mono text-sm font-semibold text-[#0F5C4D]">
                            {money(price, session.currency)}
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            {[
                              tier.discountPercent ? `${tier.discountPercent}% discount` : '',
                              tier.welcomePoints ? `${tier.welcomePoints} welcome pts` : '',
                              tier.autoIssueCertificate ? 'Digital certificate' : '',
                            ].filter(Boolean).join(' · ') || 'Member access & perks'}
                          </p>
                        </div>
                        {tier.checkoutUrl ? (
                          <a
                            href={tier.checkoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg"
                          >
                            Join / renew
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenCheckout(session.slug, tier.promoCode || undefined)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                          >
                            {tier.promoCode ? `Select (${tier.promoCode})` : 'Select in checkout'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {accountTab === 'events' && (session.packages?.length ?? 0) > 0 && (
              <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#0F5C4D]" />
                  Packages &amp; events
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {session.packages!.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-xl p-4 flex flex-col justify-between gap-2.5 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{pkg.title}</p>
                        {pkg.subtitle && <p className="text-xs text-[#64748B] mt-0.5">{pkg.subtitle}</p>}
                        {(pkg.location || pkg.dateLabel) && (
                          <p className="text-[11px] text-[#475569] mt-1">
                            {[pkg.dateLabel, pkg.location].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <a
                          href={`#/package/${encodeURIComponent(pkg.slug)}`}
                          className="text-[#0F5C4D] hover:underline"
                        >
                          View package →
                        </a>
                        {pkg.discountCode && (
                          <button
                            type="button"
                            onClick={() => onOpenCheckout(session.slug, pkg.discountCode)}
                            className="text-[#475569] hover:text-[#0F5C4D] hover:underline cursor-pointer"
                          >
                            Checkout ({pkg.discountCode})
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#475569] pt-1">
              <a href={`#/members/${encodeURIComponent(session.slug)}`} className="inline-flex items-center gap-1 hover:text-[#0F5C4D]">
                <Users className="w-3.5 h-3.5" />
                Member directory
              </a>
              <button type="button" onClick={() => onOpenCheckout(session.slug)} className="inline-flex items-center gap-1 hover:text-[#0F5C4D] cursor-pointer">
                <ShoppingBag className="w-3.5 h-3.5" />
                One-page checkout
              </button>
              <a href={`#/intake/${encodeURIComponent(session.slug)}`} className="inline-flex items-center gap-1 hover:text-[#0F5C4D]">
                <Calendar className="w-3.5 h-3.5" />
                Booking form
              </a>
              <a href={`#/site/${encodeURIComponent(session.slug)}`} className="inline-flex items-center gap-1 hover:text-[#0F5C4D]">
                <Globe className="w-3.5 h-3.5" />
                Public website
              </a>
            </div>

            {session.whatsappNumber && (
              <div className="text-center">
                <a
                  href={`https://wa.me/${session.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${session.businessName}, I am ${session.client.fullName} checking on my account.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C4D] hover:underline"
                >
                  Need help? Chat with {session.businessName} on WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center py-2 lg:py-8">
            {/* Value overview — BELOW sign-in box on phones */}
            <div className="order-2 lg:order-1 lg:col-span-6 space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#0F5C4D]">Self-service account</p>
                <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0F172A] leading-tight">
                  Your bookings and receipts in one place.
                </h1>
                <p className="text-sm text-[#475569] leading-relaxed max-w-lg">
                  Sign in with a one-time 6-digit code sent to your phone or email on file with {businessName || slug}. Codes expire after 10 minutes and work once.
                </p>
              </div>
              <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC] text-xs">
                <div className="py-3.5 flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F172A]">Online booking &amp; changes</p>
                    <p className="text-[#64748B] mt-0.5">Book appointments or orders and check upcoming dates online.</p>
                  </div>
                </div>
                <div className="py-3.5 flex items-start gap-3">
                  <Receipt className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F172A]">Invoices, receipts &amp; payment proofs</p>
                    <p className="text-[#64748B] mt-0.5">
                      View live balances, print statements, copy bank or Mobile Money details, and submit EFT references (payments stay pending until confirmed).
                    </p>
                  </div>
                </div>
                <div className="py-3.5 flex items-start gap-3">
                  <FileSignature className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F172A]">Documents &amp; electronic signing</p>
                    <p className="text-[#64748B] mt-0.5">
                      Upload required files and review or sign agreements with consent timestamps saved when you sign.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Sign-in card — ABOVE feature list on phones */}
            <div className="order-1 lg:order-2 lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto lg:mr-0 bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex p-1 bg-[#F2F4F7] rounded-lg" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => { setMode('signin'); setError(''); }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${mode === 'signin' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'}`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => { setMode('register'); setError(''); setCodeNotice(''); }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${mode === 'register' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'}`}
                >
                  Create account
                </button>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              {codeNotice && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#EAF3F1] border border-[#C6DDD7] text-xs text-[#0F5C4D]">
                  {codeNotice}
                </div>
              )}

              {mode === 'signin' ? (
                <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold text-[#0F172A]">Access your account</h2>
                    <p className="text-xs text-[#64748B]">Enter your phone number or email, then request a one-time code.</p>
                  </div>
                  <div className="space-y-2">
                    <label className="block">
                      <span className="font-medium text-[#334155]">Phone number or email</span>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => {
                          const v = e.target.value;
                          setIdentifier(v);
                          if (v.includes('@') && channel !== 'email') setChannel('email');
                        }}
                        placeholder="+27 82 000 0000 or you@example.com"
                        className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-[11px] text-[#64748B]">
                        <span>Via:</span>
                        {(['whatsapp', 'sms', 'email'] as const).map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => setChannel(ch)}
                            className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                              channel === ch
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'border-[#E4E7EC] bg-white text-[#475569]'
                            }`}
                          >
                            {ch === 'sms' ? 'SMS' : ch === 'whatsapp' ? 'WhatsApp' : 'Email'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleRequestCode}
                        disabled={sendingCode || cooldown > 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0F5C4D] text-[#0F5C4D] hover:bg-[#EAF3F1] disabled:opacity-50 text-xs font-semibold cursor-pointer"
                      >
                        {sendingCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3 h-3" />}
                        {cooldown > 0 ? `Resend (${cooldown}s)` : 'Send me a code'}
                      </button>
                    </div>
                  </div>
                  <label className="block">
                    <span className="font-medium text-[#334155] inline-flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                      One-time 6-digit code
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums tracking-widest border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                    <span className="block text-[11px] text-[#64748B] mt-1">
                      Expires in 10 minutes. Single use only.
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Open my portal
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCheckout(slug)}
                    className="w-full py-2 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] text-xs font-semibold cursor-pointer"
                  >
                    Book without signing in
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold text-[#0F172A]">Create account</h2>
                    <p className="text-xs text-[#64748B]">After submitting, verify your phone or email with a one-time code.</p>
                  </div>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Full name *</span>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">WhatsApp / Phone *</span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Email (optional)</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                  <label className="flex items-start gap-2 text-[#475569] cursor-pointer">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[#0F5C4D]" required />
                    <span>I consent to my details being stored to manage my customer portal account.</span>
                  </label>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                    Continue to verification
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCheckout(slug)}
                    className="w-full py-2 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] text-xs font-semibold cursor-pointer"
                  >
                    Book without signing in
                  </button>
                </form>
              )}

              <div className="pt-3 border-t border-[#E4E7EC] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                <a href={`#/members/${encodeURIComponent(slug)}`} className="hover:text-[#0F5C4D]">
                  Member directory
                </a>
                <a href={`#/intake/${encodeURIComponent(slug)}`} className="hover:text-[#0F5C4D]">
                  Booking form
                </a>
                <a href={`#/site/${encodeURIComponent(slug)}`} className="hover:text-[#0F5C4D]">
                  Public website
                </a>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
