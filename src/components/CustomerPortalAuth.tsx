import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ExternalLink,
  FileSignature,
  KeyRound,
  Loader2,
  Receipt,
  Send,
  UserPlus,
} from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl } from '../data/countryConfig';
import type { SectorCopy } from '../data/sectorCopy';
import type { OmniGrowData, SalonClient } from '../types/omnigrow';

interface CustomerPortalAuthProps {
  data: OmniGrowData;
  copy: SectorCopy;
  onAuthenticated: (clientId: string) => void;
  onRegisterClient?: (client: SalonClient) => void;
  onOpenBookingForm?: () => void;
  onExitToWorkspace?: () => void;
  onNotify: (msg: string) => void;
}

type OtpChannel = 'whatsapp' | 'sms' | 'email';

export const CustomerPortalAuth: React.FC<CustomerPortalAuthProps> = ({
  data,
  copy,
  onAuthenticated,
  onOpenBookingForm,
  onExitToWorkspace,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState<OtpChannel>('whatsapp');
  const [accessCode, setAccessCode] = useState('');
  const [codeNotice, setCodeNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [registerNotice, setRegisterNotice] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const handleIdentifierChange = (val: string) => {
    setIdentifier(val);
    if (val.includes('@') && channel !== 'email') {
      setChannel('email');
    }
    setError('');
  };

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
        body: JSON.stringify({
          tenant: settings.slug,
          identifier: raw,
          channel,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(out?.error || 'Could not send a code right now. Please try again.');
        return;
      }
      setCodeNotice(
        out?.message ||
          'If that phone number or email is registered with us, a one-time 6-digit code has been sent. It expires in 10 minutes.'
      );
      setCooldown(Number(out?.cooldownSeconds) || 60);
      onNotify('Verification code request sent.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSendingCode(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = identifier.trim();
    const code = accessCode.replace(/\D/g, '').trim();
    if (!raw) {
      setError('Enter your phone number or email address.');
      return;
    }
    if (code.length !== 6) {
      setError('Enter the 6-digit one-time code, or tap "Send me a code".');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: settings.slug,
          identifier: raw,
          accessCode: code,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.client?.id) {
        setError(
          out?.error || 'Invalid or expired code. Check the code or tap "Send me a code" to get a new one.'
        );
        return;
      }
      onAuthenticated(String(out.client.id));
      onNotify('Signed in securely.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrim = fullName.trim();
    const phoneTrim = phone.trim();
    if (!nameTrim || !phoneTrim) {
      setError('Full name and mobile / WhatsApp number are required.');
      return;
    }
    if (!consentChecked) {
      setError(`Please confirm ${profile.privacyLaw} consent to continue.`);
      return;
    }

    setError('');
    setRegisterNotice('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/portal/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant: settings.slug,
          fullName: nameTrim,
          phone: phoneTrim,
          email: email.trim(),
          consent: true,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(out?.error || 'Could not submit your request. Please try again.');
        return;
      }
      setIdentifier(email.trim() || phoneTrim);
      setRegisterNotice(
        out?.message ||
          'If this contact is new, your profile has been prepared. Switch to Sign in and tap "Send me a code" to verify.'
      );
      setMode('signin');
      setCodeNotice(
        out?.message ||
          'Switch to Sign in and tap "Send me a code" to verify your phone number or email.'
      );
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookWithoutSignIn = () => {
    if (onOpenBookingForm) {
      onOpenBookingForm();
      return;
    }
    window.location.hash = `#/checkout/${encodeURIComponent(settings.slug)}`;
  };

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello ${settings.businessName}, I need help signing in to my ${copy.portalName.toLowerCase()}.`,
    profile.phoneCountryCode
  );

  const featureScheduleDesc =
    copy.portalFeatureScheduleDesc ||
    `Reserve single bookings, multi-${copy.durationUnitSingular} sessions, or group requests and request date changes without waiting.`;

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      {/* Clean 3-zone portal header */}
      <header className="h-16 bg-white border-b border-[#E4E7EC] px-6 lg:px-10 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-semibold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 truncate max-w-[220px]">
          {settings.businessName}
        </span>
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#64748B]">
          <span className="text-[#0F172A] whitespace-nowrap shrink-0">{copy.portalName}</span>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#0F172A] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            Support
            <ExternalLink className="w-3 h-3" />
          </a>
        </nav>
        <div className="flex items-center gap-3 shrink-0">
          {onExitToWorkspace && (
            <button
              type="button"
              onClick={onExitToWorkspace}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
        {/* Left on desktop, BELOW sign-in box on phones */}
        <div className="order-2 lg:order-1 lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#0F5C4D]">
              Self-service account · {profile.label}
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0F172A] text-balance leading-tight">
              Your bookings and receipts in one place.
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed max-w-lg">
              Sign in with a one-time 6-digit code sent to your phone or email on file with {settings.businessName}. Codes expire after 10 minutes and work once.
            </p>
          </div>

          <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC] text-xs">
            <div className="py-3.5 flex items-start gap-3">
              <Calendar className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F172A]">Online booking &amp; changes</p>
                <p className="text-[#64748B] mt-0.5">{featureScheduleDesc}</p>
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

        {/* Right on desktop, ABOVE feature list on phones */}
        <div className="order-1 lg:order-2 lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto lg:mr-0">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex p-1 bg-[#F2F4F7] rounded-lg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  setError('');
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'signin'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setError('');
                  setCodeNotice('');
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Create account
              </button>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                {error}
              </div>
            )}

            {(codeNotice || registerNotice) && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#EAF3F1] border border-[#C6DDD7] text-xs text-[#0F5C4D]">
                {codeNotice || registerNotice}
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Access your account
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Enter your phone number or email, then request a one-time code.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#334155]">
                    Phone number or email
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => handleIdentifierChange(e.target.value)}
                    placeholder={`${profile.phonePlaceholder} or you@example.com`}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <span>Send via:</span>
                      {(['whatsapp', 'sms', 'email'] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setChannel(ch)}
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer capitalize ${
                            channel === ch
                              ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'border-[#E4E7EC] bg-white text-[#475569] hover:border-[#CBD5E1]'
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0F5C4D] text-[#0F5C4D] hover:bg-[#EAF3F1] disabled:opacity-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {sendingCode ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3 h-3" />
                      )}
                      {cooldown > 0 ? `Resend (${cooldown}s)` : 'Send me a code'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    One-time 6-digit code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums tracking-widest bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Codes expire after 10 minutes and can only be used once.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[42px] px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Open my portal
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={handleBookWithoutSignIn}
                  className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer transition-colors"
                >
                  Book without signing in
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    Create {copy.customerLabel.toLowerCase()} account
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    After submitting, verify your phone or email with a one-time code to sign in.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Full name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={copy.customerNamePlaceholder}
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Mobile / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={profile.phonePlaceholder}
                      className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Email (optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-xs text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                  />
                  <span>
                    I consent to {settings.businessName} storing my profile and booking records under{' '}
                    <strong className="text-[#0F172A]">{profile.privacyLaw}</strong>.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[42px] px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  Continue to verification
                </button>

                <button
                  type="button"
                  onClick={handleBookWithoutSignIn}
                  className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer transition-colors"
                >
                  Book without signing in
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="py-5 px-6 text-center text-[11px] text-[#94A3B8]">
        {settings.businessName} · Protected under {profile.privacyLaw}
      </footer>
    </div>
  );
};
