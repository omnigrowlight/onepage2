import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Lock,
  Scissors,
  ShieldCheck,
  Store,
} from 'lucide-react';
import type { CountryCode, OmniGrowData, Sector } from '../types/omnigrow';
import type { SaasAuthSession, SaasStatus, TenantSummary } from '../types/saas';
import type { SectorTemplate } from '../types/sectorTemplates';
import {
  CHAIR_RENTER_PLANS,
  SALON_PRICING,
  SETUP_PACK_PRICES,
} from '../data/plansConfig';
import { formatMoney } from '../data/countryConfig';
import {
  AFTER_CLICK_STEPS,
  PAGE_BLUEPRINT_ORDER,
  SELLING_NICHES,
  SELLING_SALON_IMAGES,
  SELLING_TAGLINES,
} from '../data/sellingPageConfig';
import { saasApi } from '../utils/saasApi';

interface SaasAuthGateProps {
  adminRoute?: boolean;
  onExitAdmin?: () => void;
  onAuthenticated: (
    session: SaasAuthSession,
    initialTenant?: TenantSummary,
    initialWorkspace?: OmniGrowData
  ) => void;
  onStartLocalDemo: (preset: 'ZA_SCHOOL' | 'UG_SCHOOL' | 'SALON') => void;
  onOpenClassicOnboarding: () => void;
}

type AuthTab = 'signin' | 'signup';

function PreviewPhoto({
  src,
  alt,
  label,
  className = 'w-full h-full object-cover',
}: {
  src: string;
  alt: string;
  label: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#EAF3F1] to-[#E4E7EC] flex flex-col items-center justify-center p-3 text-center">
        <Scissors className="w-5 h-5 text-[#0F5C4D]/70 mb-1" />
        <span className="text-[11px] font-medium text-[#334155]">{label}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function SaasAuthGate({
  adminRoute = false,
  onExitAdmin,
  onAuthenticated,
  onStartLocalDemo,
  onOpenClassicOnboarding,
}: SaasAuthGateProps) {
  const [status, setStatus] = useState<SaasStatus | null>(null);
  const [tab, setTab] = useState<AuthTab>('signup');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive positioning testers (tagline & currency)
  const [activeTaglineId, setActiveTaglineId] = useState<string>(SELLING_TAGLINES[0].id);
  const [pricingCountry, setPricingCountry] = useState<CountryCode>('ZA');

  // Sign-in form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Super Admin bootstrap / sign-in form (private #/admin route only)
  const [adminEmail, setAdminEmail] = useState('admedia24@gmail.com');
  const [adminName, setAdminName] = useState('Platform Super Admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showOptionalLockForm, setShowOptionalLockForm] = useState(false);

  // Self-serve signup form (default lead niche: salon)
  const [sector, setSector] = useState<Sector>('salon');
  const [country, setCountry] = useState<CountryCode>('ZA');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('+27 ');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [seedSample, setSeedSample] = useState(true);
  const [sectorTemplates, setSectorTemplates] = useState<SectorTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Never block signup if the platform status check is slow or fails.
  const selfSignupAllowed = status ? status.allowSelfSignup !== false : true;

  useEffect(() => {
    let alive = true;
    const timeoutId = { id: 0 as number };

    Promise.race([
      saasApi.getStatus(),
      new Promise<never>((_, reject) => {
        timeoutId.id = window.setTimeout(() => reject(new Error('timeout')), 4000);
      }),
    ])
      .then((res) => {
        if (!alive) return;
        setStatus(res);
        setAdminEmail(res.defaultSuperAdminEmail || 'admedia24@gmail.com');
      })
      .catch(() => {
        // Keep public sign-in and signup forms open even if status check fails or times out.
      })
      .finally(() => {
        window.clearTimeout(timeoutId.id);
      });

    saasApi
      .listPublicSectorTemplates()
      .then((res) => {
        if (!alive) return;
        setSectorTemplates(res.templates.filter((t) => t.enabled));
      })
      .catch(() => {
        // Optional enhancement; falls back to Salon / School selector
      });
    return () => {
      alive = false;
      window.clearTimeout(timeoutId.id);
    };
  }, []);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openAccessTab = (nextTab: AuthTab, presetSector?: Sector) => {
    setTab(nextTab);
    setError(null);
    if (presetSector) setSector(presetSector);
    scrollTo('access-panel');
  };

  const activeTagline =
    SELLING_TAGLINES.find((t) => t.id === activeTaglineId) ?? SELLING_TAGLINES[0];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await saasApi.login({
        email: loginEmail.trim(),
        password: loginPassword,
        mode: 'any',
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterPreviewSuperAdmin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const session = await saasApi.enterPreviewSuperAdmin({
        email: adminEmail.trim() || undefined,
        name: adminName.trim() || undefined,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open Super Admin console.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (status?.setupRequired) {
      if (adminPassword.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const session = await saasApi.bootstrapSuperAdmin({
          email: adminEmail.trim(),
          name: adminName.trim(),
          password: adminPassword,
        });
        onAuthenticated(session);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not set up Super Admin account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const session = await saasApi.login({
        email: adminEmail.trim(),
        password: adminPassword,
        mode: 'super_admin',
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Super Admin credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (ownerPassword.length < 8) {
      setError('Please choose a password of at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const matchedTpl = sectorTemplates.find((t) => t.id === selectedTemplateId);
      const res = await saasApi.signup({
        businessName: businessName.trim(),
        sector: matchedTpl ? matchedTpl.baseSector : sector,
        sectorTemplateId: matchedTpl ? matchedTpl.id : undefined,
        country,
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPassword,
        whatsappNumber: whatsappNumber.trim(),
        plan: 'pilot',
        status: 'trial',
        seedSample:
          matchedTpl && matchedTpl.id !== 'tpl_school_default' && matchedTpl.id !== 'tpl_salon_default'
            ? false
            : seedSample,
      });
      onAuthenticated(res.session, res.tenant, res.workspace);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  // Private Super Admin sign-in route (#/admin)
  if (adminRoute) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
        <header className="bg-white border-b border-[#E4E7EC]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
              OmniGrow Admin
            </span>
            <button
              type="button"
              onClick={() => {
                if (onExitAdmin) onExitAdmin();
                else window.location.hash = '';
              }}
              className="text-sm font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              Back to OmniGrow
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-5">
            {error && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
                {error}
              </div>
            )}

            {status?.previewOpenAccess && !showOptionalLockForm ? (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0F5C4D]" />
                    <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                      Super Admin Console
                    </h1>
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Password protection is paused for preview. Open the console directly to manage workspaces, templates, and billing.
                  </p>
                </div>

                <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Access mode</span>
                    <span className="font-medium text-[#0F5C4D]">Open preview</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Workspaces</span>
                    <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                      {status.tenantCount}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleEnterPreviewSuperAdmin}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
                >
                  {submitting ? 'Opening console…' : 'Open Super Admin Console'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>Lock this later in Platform Settings or Secrets.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOptionalLockForm(true);
                      setError(null);
                    }}
                    className="text-[#0F5C4D] font-medium hover:underline cursor-pointer shrink-0"
                  >
                    Set password now
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSuperAdminSubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#0F5C4D]" />
                      <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                        {status?.setupRequired
                          ? 'Set Super Admin password'
                          : 'Super Admin sign in'}
                      </h1>
                    </div>
                    {status?.previewOpenAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowOptionalLockForm(false);
                          setError(null);
                        }}
                        className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        Back
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    {status?.setupRequired
                      ? 'Create a password to lock operator access on this server.'
                      : status?.envPasscodeConfigured
                      ? 'Sign in with your configured operator email and passcode secret.'
                      : `Sign in with ${status?.defaultSuperAdminEmail || 'your operator email'} and password.`}
                  </p>
                  {status?.envPasscodeConfigured && !status?.setupRequired && (
                    <div className="mt-2 p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[11px] text-[#92400E] leading-relaxed">
                      {status.defaultSuperAdminEmail.includes('@') ? (
                        <>
                          Use <strong className="font-mono">{status.defaultSuperAdminEmail}</strong> and your{' '}
                          <code className="font-mono">SUPER_ADMIN_PASSCODE</code> secret.
                        </>
                      ) : (
                        <>
                          Check <code className="font-mono">SUPER_ADMIN_EMAIL</code> and{' '}
                          <code className="font-mono">SUPER_ADMIN_PASSCODE</code> in Settings → Secrets.
                        </>
                      )}
                    </div>
                  )}
                </div>

                {status?.setupRequired && (
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {status?.setupRequired ? 'Admin email' : 'Email or login ID'}
                  </label>
                  <input
                    type={status?.setupRequired ? 'email' : 'text'}
                    required
                    autoComplete="username"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder={status?.defaultSuperAdminEmail || 'admedia24@gmail.com'}
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {status?.setupRequired ? 'Choose password (min 8 chars)' : 'Password'}
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete={status?.setupRequired ? 'new-password' : 'current-password'}
                    minLength={status?.setupRequired ? 8 : 1}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>

                {status?.setupRequired && (
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Confirm password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="new-password"
                      minLength={8}
                      value={adminConfirmPassword}
                      onChange={(e) => setAdminConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
                >
                  {submitting
                    ? 'Please wait…'
                    : status?.setupRequired
                    ? 'Save password & open console'
                    : 'Sign in'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {status?.maintenanceBanner && (
        <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2 text-center text-xs font-medium text-[#92400E]">
          {status.maintenanceBanner}
        </div>
      )}

      {/* Top Bar Contract: Brand wordmark — 3 concise links — 1 primary action */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            OmniGrow
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => scrollTo('how-it-works')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollTo('salon-template')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Salon template
            </button>
            <button
              type="button"
              onClick={() => scrollTo('pricing')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => openAccessTab('signin')}
              className="hidden sm:inline text-sm font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => openAccessTab('signup', 'salon')}
              className="min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start your 90-day pilot
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero — Salon-First Booking & Deposit Link */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-sm font-medium text-[#0F5C4D]">
                  {activeTagline.text}
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.06] text-balance">
                  Take bookings and deposits from one link
                </h1>
                <p className="text-base sm:text-lg font-medium text-[#0F172A] leading-snug max-w-xl">
                  Share your link today, collect a deposit, reduce no-shows.
                </p>
                <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl">
                  Put one link in your Facebook, TikTok, or WhatsApp bio. Clients see your services, prices, and stylists, pay a deposit, and land straight in your booking list instead of getting lost in DMs.
                </p>
              </div>

              {/* Interactive Tagline Switcher to test the 3 positioning hooks */}
              <div className="space-y-2">
                <span className="text-xs text-[#64748B]">Test tagline</span>
                <div className="inline-flex flex-wrap gap-1 p-1 bg-[#EDF0F4] rounded-lg">
                  {SELLING_TAGLINES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTaglineId(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTaglineId === item.id
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {item.text}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => openAccessTab('signup', 'salon')}
                  className="min-h-[48px] px-6 py-3 text-sm sm:text-base font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start your 90-day pilot
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartLocalDemo('SALON')}
                  className="text-sm font-medium text-[#0F172A] hover:text-[#0F5C4D] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  See live salon demo
                </button>
              </div>

              <div className="pt-3 border-t border-[#E4E7EC] flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748B]">
                <span>0% fee on direct deposits</span>
                <span aria-hidden="true">·</span>
                <span>South Africa (ZAR) &amp; Uganda (UGX)</span>
                <span aria-hidden="true">·</span>
                <span>WhatsApp follow-up included</span>
              </div>
            </div>

            {/* Live Salon Selling Page Visual Preview */}
            <div className="lg:col-span-6">
              <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden h-full flex flex-col">
                <div className="px-4 py-2.5 border-b border-[#E4E7EC] flex items-center justify-between text-xs text-[#64748B]">
                  <span className="font-mono truncate">lumiere.omnigrow365.com/#/checkout/lumiere</span>
                  <span className="shrink-0">Salon template</span>
                </div>
                <div className="aspect-[16/9] bg-[#F2F4F7] overflow-hidden">
                  <PreviewPhoto
                    src={SELLING_SALON_IMAGES.hero}
                    alt="Modern sunlit salon interior for the OmniGrow booking page template"
                    label="Salon Booking Page"
                  />
                </div>
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#64748B]">Hair &amp; beauty · Johannesburg</p>
                      <h2 className="font-display text-xl font-semibold text-[#0F172A] mt-0.5">
                        A booking page for salons that collects deposits
                      </h2>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-[#64748B]">From</p>
                      <p className="font-mono tabular-nums text-lg font-semibold text-[#0F5C4D]">R320</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { img: SELLING_SALON_IMAGES.braids, label: 'Knotless braids', price: 'R950' },
                      { img: SELLING_SALON_IMAGES.silkPress, label: 'Silk press', price: 'R450' },
                      { img: SELLING_SALON_IMAGES.treatment, label: 'Deep treatment', price: 'R320' },
                    ].map((svc) => (
                      <div key={svc.label} className="space-y-1.5">
                        <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F2F4F7]">
                          <PreviewPhoto src={svc.img} alt={svc.label} label={svc.label} />
                        </div>
                        <p className="text-[11px] font-medium text-[#0F172A] truncate">{svc.label}</p>
                        <p className="text-[11px] font-mono tabular-nums text-[#64748B]">{svc.price}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What sets it apart: What happens after the click */}
        <section id="how-it-works" className="scroll-mt-20 bg-white border-y border-[#E4E7EC]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-sm font-medium text-[#0F5C4D]">Beyond Wix or link-in-bio</p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] text-balance">
                What sets it apart is what happens after the click.
              </h2>
              <p className="text-base text-[#475569] leading-relaxed">
                Most one-page builders stop at displaying a link or sending a generic email. Every checkout on OmniGrow feeds straight into your live workspace.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {AFTER_CLICK_STEPS.map((step) => (
                <div key={step.index} className="pt-5 border-t border-[#E4E7EC] space-y-2">
                  <p className="font-mono tabular-nums text-xs font-medium text-[#0F5C4D]">
                    {step.index}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Who it's for (+ honest fit note vs Shopify / WooCommerce) */}
        <section id="who-its-for" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-sm font-medium text-[#0F5C4D]">Who it&apos;s for</p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] text-balance">
                Built for service businesses and small sellers who close orders on WhatsApp.
              </h2>
            </div>
            <p className="text-sm text-[#475569] max-w-sm leading-relaxed">
              Not meant for large multi-catalogue shops. If you manage hundreds of products or complex shipping, Shopify or WooCommerce is the better fit.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[#E4E7EC] bg-white">
            {SELLING_NICHES.map((niche) => (
              <div
                key={niche.id}
                className="p-6 border-r border-b border-[#E4E7EC] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <p className={`text-xs font-medium ${niche.featured ? 'text-[#0F5C4D]' : 'text-[#64748B]'}`}>
                    {niche.status}
                  </p>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A]">
                    {niche.name}
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {niche.summary}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#F1F5F9] text-xs text-[#64748B] flex items-center justify-between gap-2">
                  <span>{niche.exampleOffer}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Lead niche spotlight: Salon template & exact 5-part selling page order */}
        <section id="salon-template" className="scroll-mt-20 bg-white border-y border-[#E4E7EC]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2.5">
                  <p className="text-sm font-medium text-[#0F5C4D]">Start with one ready-made template</p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] text-balance">
                    A booking page for salons that collects deposits.
                  </h2>
                  <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                    Every selling page follows a focused 5-step order so visitors understand what you offer and confirm without back-and-forth DMs.
                  </p>
                </div>

                <ol className="divide-y divide-[#E4E7EC] border-y border-[#E4E7EC]">
                  {PAGE_BLUEPRINT_ORDER.map((row) => (
                    <li key={row.step} className="py-3.5 flex items-baseline gap-4 text-sm">
                      <span className="font-mono tabular-nums text-xs font-medium text-[#0F5C4D] w-5 shrink-0">
                        0{row.step}
                      </span>
                      <span className="text-[#0F172A] font-medium">{row.label}</span>
                    </li>
                  ))}
                </ol>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onStartLocalDemo('SALON')}
                    className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    Open live salon demo
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAccessTab('signup', 'salon')}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Create your salon page
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 aspect-[16/9] rounded-2xl overflow-hidden border border-[#E4E7EC] bg-[#F2F4F7]">
                  <PreviewPhoto
                    src={SELLING_SALON_IMAGES.hero}
                    alt="Salon studio stations"
                    label="Studio booking hero"
                  />
                </div>
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#F2F4F7]">
                  <PreviewPhoto
                    src={SELLING_SALON_IMAGES.braids}
                    alt="Knotless braids service example"
                    label="Knotless braids"
                  />
                </div>
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#F2F4F7]">
                  <PreviewPhoto
                    src={SELLING_SALON_IMAGES.silkPress}
                    alt="Silk press blowout finish"
                    label="Silk press"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Simple packaging & pricing (live numbers from plansConfig.ts) */}
        <section id="pricing" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <p className="text-sm font-medium text-[#0F5C4D]">Simple packaging</p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] text-balance">
                Start free. Upgrade for deposits, custom domain, and follow-ups.
              </h2>
            </div>

            <div className="inline-flex p-1 bg-[#EDF0F4] rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPricingCountry('ZA')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  pricingCountry === 'ZA' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                South Africa (ZAR)
              </button>
              <button
                type="button"
                onClick={() => setPricingCountry('UG')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  pricingCountry === 'UG' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                Uganda (UGX)
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Tier 1: Free starter */}
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A]">Starter page</h3>
                  <p className="text-xs text-[#64748B] mt-1">Free with OmniGrow branding</p>
                </div>
                <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
                  {formatMoney(0, pricingCountry)}
                  <span className="text-sm font-sans font-normal text-[#64748B]"> / month</span>
                </p>
                <ul className="space-y-2.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Free <span className="font-mono text-xs">slug.omnigrow365.com</span> selling link</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Up to 30 client &amp; booking records</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Direct payment logging (0% fee)</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAccessTab('signup', 'salon')}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Start free
              </button>
            </div>

            {/* Tier 2: Paid Booking & CRM */}
            <div className="bg-white border border-[#0F5C4D] rounded-2xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A]">Booking &amp; payments</h3>
                  <p className="text-xs text-[#0F5C4D] font-medium mt-1">Solo stylists &amp; growing salons</p>
                </div>
                <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
                  {formatMoney(SALON_PRICING.baseMonthly[pricingCountry], pricingCountry)}
                  <span className="text-sm font-sans font-normal text-[#64748B]"> / month</span>
                </p>
                <p className="text-xs text-[#64748B]">
                  Solo Chair plan from {formatMoney(CHAIR_RENTER_PLANS[0].monthly[pricingCountry], pricingCountry)}/mo · +{formatMoney(SALON_PRICING.extraChairMonthly[pricingCountry], pricingCountry)} per extra chair
                </p>
                <ul className="space-y-2.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Deposit, balance &amp; lay-by checkout</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Custom domain connection option</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>WhatsApp reminders &amp; customer portal</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>All 4 staff roles &amp; unlimited bookings</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAccessTab('signup', 'salon')}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Start 90-day pilot
              </button>
            </div>

            {/* Tier 3: Done-for-you setup */}
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A]">Done-for-you setup</h3>
                  <p className="text-xs text-[#64748B] mt-1">Once-off onboarding pack (salons)</p>
                </div>
                <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
                  {formatMoney(SETUP_PACK_PRICES.salon[pricingCountry], pricingCountry)}
                  <span className="text-sm font-sans font-normal text-[#64748B]"> once-off</span>
                </p>
                <ul className="space-y-2.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>We set up your selling page &amp; services</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>Deposit amounts &amp; payment instructions configured</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>WhatsApp link ready to paste in your bio</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAccessTab('signup', 'salon')}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Book setup after signup
              </button>
            </div>
          </div>
        </section>

        {/* Salon Account & Pilot Access Panel */}
        <section id="access-panel" className="scroll-mt-20 bg-white border-t border-[#E4E7EC]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              <div className="lg:col-span-5 space-y-5">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[#0F5C4D]">Get started</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                    Launch your booking link or sign in.
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Start with a free salon booking page and collect deposits direct to your bank or Mobile Money account — no website setup required.
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                  <p className="text-xs font-medium text-[#64748B]">
                    Want to look around before creating an account?
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onStartLocalDemo('SALON')}
                      className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                    >
                      Try salon demo
                    </button>
                    <button
                      type="button"
                      onClick={onOpenClassicOnboarding}
                      className="px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      Guided setup wizard
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] pt-2">
                    Running a school or crèche? We&apos;re testing with salons first before launching dedicated school pages.{' '}
                    <button
                      type="button"
                      onClick={() => onStartLocalDemo('ZA_SCHOOL')}
                      className="underline hover:text-[#0F172A] cursor-pointer"
                    >
                      ZA school demo
                    </button>
                    {' · '}
                    <button
                      type="button"
                      onClick={() => onStartLocalDemo('UG_SCHOOL')}
                      className="underline hover:text-[#0F172A] cursor-pointer"
                    >
                      UG school demo
                    </button>
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
                <div className="flex border-b border-[#E4E7EC]" role="tablist" aria-label="Account access">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signup'}
                    onClick={() => {
                      setTab('signup');
                      setError(null);
                    }}
                    className={`flex-1 py-3.5 px-3 text-xs font-semibold border-b-2 -mb-px cursor-pointer transition-colors whitespace-nowrap ${
                      tab === 'signup'
                        ? 'border-[#0F5C4D] text-[#0F5C4D] bg-[#F7FBF9]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Start your 90-day pilot
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signin'}
                    onClick={() => {
                      setTab('signin');
                      setError(null);
                    }}
                    className={`flex-1 py-3.5 px-3 text-xs font-semibold border-b-2 -mb-px cursor-pointer transition-colors whitespace-nowrap ${
                      tab === 'signin'
                        ? 'border-[#0F5C4D] text-[#0F5C4D] bg-[#F7FBF9]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Sign in
                  </button>
                </div>

                <div className="p-6 sm:p-8">
                  {error && (
                    <div className="mb-5 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
                      {error}
                    </div>
                  )}

                  {tab === 'signin' ? (
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div className="space-y-1">
                        <h3 className="font-display text-xl font-semibold text-[#0F172A]">
                          Sign in to your account
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          Salon owners, managers, stylists, and staff — enter your email and password.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Email address
                        </label>
                        <input
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="you@yoursalon.com"
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
                      >
                        {submitting ? 'Signing in…' : 'Sign in'}
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <p className="text-[11px] text-[#64748B]">
                        New to OmniGrow?{' '}
                        <button
                          type="button"
                          onClick={() => setTab('signup')}
                          className="text-[#0F5C4D] font-medium hover:underline cursor-pointer"
                        >
                          Start your 90-day pilot
                        </button>
                        .
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleSignup} className="space-y-4">
                      <div className="space-y-1">
                        <h3 className="font-display text-xl font-semibold text-[#0F172A]">
                          Launch your booking &amp; deposit link
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          {selfSignupAllowed
                            ? 'Get a free OmniGrow booking link, ready-made salon page, and 90-day pilot.'
                            : 'New signups are temporarily paused.'}
                        </p>
                      </div>

                      {!selfSignupAllowed ? (
                        <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg text-xs text-[#475569]">
                          Contact <span className="font-medium text-[#0F172A]">{status?.supportEmail || 'support'}</span>{' '}
                          to request access for your salon.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setSector('salon');
                                const cur = sectorTemplates.find((t) => t.id === selectedTemplateId);
                                if (cur && cur.baseSector !== 'salon') setSelectedTemplateId('');
                              }}
                              className={`flex items-center gap-2.5 p-3 border rounded-lg text-left cursor-pointer ${
                                sector === 'salon'
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#334155]'
                              }`}
                            >
                              <Store className="w-4 h-4 shrink-0" />
                              <div>
                                <p className="text-xs font-semibold">Salon / Service / Seller</p>
                                <p className="text-[11px] opacity-80">Bookings, deposits, events</p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSector('school');
                                const cur = sectorTemplates.find((t) => t.id === selectedTemplateId);
                                if (cur && cur.baseSector !== 'school') setSelectedTemplateId('');
                              }}
                              className={`flex items-center gap-2.5 p-3 border rounded-lg text-left cursor-pointer ${
                                sector === 'school'
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                                  : 'border-[#E4E7EC] text-[#334155]'
                              }`}
                            >
                              <Building2 className="w-4 h-4 shrink-0" />
                              <div>
                                <p className="text-xs font-semibold">School / Crèche / NGO</p>
                                <p className="text-[11px] opacity-80">Roster, fees, donors</p>
                              </div>
                            </button>
                          </div>

                          {sectorTemplates.length > 0 && (
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Ready-made template
                              </label>
                              <select
                                value={selectedTemplateId}
                                onChange={(e) => {
                                  const tid = e.target.value;
                                  setSelectedTemplateId(tid);
                                  const matched = sectorTemplates.find((t) => t.id === tid);
                                  if (matched) setSector(matched.baseSector);
                                }}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                              >
                                <option value="">
                                  Default {sector === 'school' ? 'School / Crèche' : 'Salon booking & deposit'} setup
                                </option>
                                {sectorTemplates.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} — {t.tagline}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                {sector === 'school' ? 'School name' : 'Business / salon name'}
                              </label>
                              <input
                                type="text"
                                required
                                value={businessName}
                                onChange={(e) => setBusinessName(e.target.value)}
                                placeholder={sector === 'school' ? 'e.g. Oakridge Academy' : 'e.g. Lumiere Studio'}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Country &amp; currency
                              </label>
                              <select
                                value={country}
                                onChange={(e) => {
                                  const c = e.target.value as CountryCode;
                                  setCountry(c);
                                  setWhatsappNumber(c === 'UG' ? '+256 ' : '+27 ');
                                }}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                              >
                                <option value="ZA">South Africa (ZAR · POPIA)</option>
                                <option value="UG">Uganda (UGX · DPPA)</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Owner full name
                              </label>
                              <input
                                type="text"
                                required
                                value={ownerName}
                                onChange={(e) => setOwnerName(e.target.value)}
                                placeholder="Your full name"
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                WhatsApp number
                              </label>
                              <input
                                type="tel"
                                required
                                value={whatsappNumber}
                                onChange={(e) => setWhatsappNumber(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Owner email
                              </label>
                              <input
                                type="email"
                                required
                                value={ownerEmail}
                                onChange={(e) => setOwnerEmail(e.target.value)}
                                placeholder="you@domain.com"
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Password (min 8 chars)
                              </label>
                              <input
                                type="password"
                                required
                                minLength={8}
                                value={ownerPassword}
                                onChange={(e) => setOwnerPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                              />
                            </div>
                          </div>

                          <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={seedSample}
                              onChange={(e) => setSeedSample(e.target.checked)}
                              className="accent-[#0F5C4D]"
                            />
                            Pre-load 2 sample services so my page is ready to share
                          </label>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0F5C4D] hover:bg-[#0B473C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
                          >
                            {submitting ? 'Creating your page…' : 'Start your 90-day pilot'}
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white py-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>OmniGrow — Share your link today, collect a deposit, reduce no-shows.</span>
          <span>Post it, share it, get paid.</span>
        </div>
      </footer>
    </div>
  );
}
