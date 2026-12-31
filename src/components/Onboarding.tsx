import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  Globe,
  GraduationCap,
  HeartHandshake,
  Layers,
  MessageCircle,
  Plane,
  Scissors,
  Server,
  Sparkles,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  formatMoney,
  slugifyBusinessName,
} from '../data/countryConfig';
import {
  LAUNCH_GOALS,
  SCHOOL_PRICE_BANDS,
  SETUP_PACK_PRICES,
  getSalonMonthlyPrice,
  getSchoolMonthlyPrice,
  type LaunchGoal,
  type SizeBand,
} from '../data/plansConfig';
import { buildBuiltInSectorTemplates } from '../data/sectorTemplateDefaults';
import {
  TLD_OPTIONS,
  getThemesForSector,
  getTldPrice,
} from '../data/siteThemes';
import type { CountryCode, PlanTier, Sector } from '../types/omnigrow';
import type { SectorTemplate } from '../types/sectorTemplates';
import { saasApi } from '../utils/saasApi';

function getTemplateIcon(category: SectorTemplate['category'], baseSector: Sector) {
  if (category === 'travel') return Plane;
  if (category === 'bnb' || category === 'hospitality') return Building2;
  if (category === 'ngo') return HeartHandshake;
  if (category === 'events_ticketing') return CalendarDays;
  if (category === 'beauty') return Scissors;
  return baseSector === 'school' ? GraduationCap : Building2;
}

function getOrgPlaceholder(tpl: SectorTemplate | null, country: CountryCode): string {
  if (tpl?.category === 'travel') return country === 'UG' ? 'e.g. Pearl Horizon Safaris' : 'e.g. Savannah Routes Travel';
  if (tpl?.category === 'bnb') return country === 'UG' ? 'e.g. Lakeview Garden Suites' : 'e.g. Acacia Ridge Guesthouse';
  if (tpl?.category === 'ngo') return 'e.g. Ubuntu Youth Foundation';
  if (tpl?.category === 'events_ticketing') return 'e.g. Horizon Summit Events';
  if (tpl?.category === 'beauty' || tpl?.id === 'tpl_salon_default') {
    return country === 'UG' ? 'e.g. Acacia Glow Studio' : 'e.g. Sable Hair & Beauty Studio';
  }
  return country === 'UG' ? 'e.g. Kampala Horizon Primary' : 'e.g. Greenfield Independent Academy';
}

export interface OnboardingLaunchResult {
  sector: Sector;
  sectorTemplateId?: string;
  sectorTemplate?: SectorTemplate;
  businessName: string;
  businessEmail?: string;
  whatsappNumber: string;
  whatsappMode?: 'number' | 'cloud_api';
  country: CountryCode;
  plan: PlanTier;
  launchGoal: LaunchGoal;
  estimatedSize: SizeBand;
  siteSetup?: {
    domain: string;
    tldPriceYearly: number;
    phpVersion: '8.2' | '8.3';
    sslEnabled: boolean;
    includePortalSubdomain: boolean;
    includeMoodleSubdomain: boolean;
    themeId: string;
    wpAdminEmail: string;
    plugins: {
      omnigrowConnector: boolean;
      woocommerce: boolean;
      seo: boolean;
      cache: boolean;
    };
    completedSteps: {
      domain: boolean;
      hosting: boolean;
      wordpress: boolean;
    };
  };
}

interface OnboardingProps {
  onCreate: (params: OnboardingLaunchResult) => void;
  onLoadSample: (preset: 'ZA_SCHOOL' | 'UG_SCHOOL' | 'SALON') => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_META: { id: WizardStep; title: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 1, title: 'Business & region', icon: GraduationCap },
  { id: 2, title: 'Goal & plan', icon: Layers },
  { id: 3, title: 'Domain & hosting', icon: Server },
  { id: 4, title: 'WP & Woo theme', icon: Sparkles },
];

export const Onboarding: React.FC<OnboardingProps> = ({ onCreate, onLoadSample }) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [templates, setTemplates] = useState<SectorTemplate[]>(() =>
    buildBuiltInSectorTemplates().filter((t) => t.enabled)
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('tpl_school_default');
  const [sector, setSector] = useState<Sector>('school');
  const [country, setCountry] = useState<CountryCode>('ZA');
  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappMode, setWhatsappMode] = useState<'number' | 'cloud_api'>('number');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    saasApi
      .listPublicSectorTemplates()
      .then((res) => {
        if (!active || !res.templates.length) return;
        const enabled = res.templates.filter((t) => t.enabled);
        if (enabled.length) setTemplates(enabled);
      })
      .catch(() => {
        // Keep built-in sector templates when running locally without backend
      });
    return () => {
      active = false;
    };
  }, []);

  // Step 2: Business goal, size, and starting plan
  const [launchGoal, setLaunchGoal] = useState<LaunchGoal>('site_and_crm');
  const [sizeBand, setSizeBand] = useState<SizeBand>('small');
  const [salonChairs, setSalonChairs] = useState<number>(3);
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>('pilot');

  // Step 3: Domain & Enhance hosting
  const [domainQuery, setDomainQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('');
  const [selectedTldPrice, setSelectedTldPrice] = useState<number>(getTldPrice('.co.za', 'ZA'));
  const [domainPicked, setDomainPicked] = useState(false);
  const [phpVersion, setPhpVersion] = useState<'8.2' | '8.3'>('8.3');
  const [sslEnabled, setSslEnabled] = useState(true);
  const [includePortal, setIncludePortal] = useState(true);
  const [includeMoodle, setIncludeMoodle] = useState(true);

  // Step 4: WordPress & WooCommerce theme
  const themes = useMemo(() => getThemesForSector(sector), [sector]);
  const [themeId, setThemeId] = useState<string>(getThemesForSector('school')[0].id);
  const [plugins, setPlugins] = useState({
    omnigrowConnector: true,
    woocommerce: true,
    seo: true,
    cache: true,
  });

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null,
    [templates, selectedTemplateId]
  );
  const profile = COUNTRY_PROFILES[country];
  const isSchool = sector === 'school';
  const isEducationTemplate =
    isSchool && selectedTemplate?.category !== 'ngo';
  const customerPlural = selectedTemplate
    ? `${selectedTemplate.terminology.customerLabel.toLowerCase()}s`
    : isSchool
      ? 'learners'
      : 'clients';
  const resourcePlural = selectedTemplate
    ? `${selectedTemplate.terminology.resourceLabel.toLowerCase()}s`
    : isSchool
      ? 'rooms'
      : 'chairs / staff';
  const activeTheme = themes.find((t) => t.id === themeId) ?? themes[0];
  const goalDef = LAUNCH_GOALS.find((g) => g.id === launchGoal) ?? LAUNCH_GOALS[1];

  const paidMonthly = isSchool
    ? getSchoolMonthlyPrice(sizeBand === 'starter' ? 'small' : sizeBand, country)
    : getSalonMonthlyPrice(salonChairs, country);
  const setupPackPrice = SETUP_PACK_PRICES[sector][country];

  const baseSlug =
    slugifyBusinessName(domainQuery || businessName || (isSchool ? 'my-school' : 'my-salon'))
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 42) || (isSchool ? 'my-school' : 'my-salon');

  const domainResults = useMemo(
    () =>
      TLD_OPTIONS.map((opt) => {
        const domain = `${baseSlug}${opt.tld}`;
        const takenDemo = domain !== selectedDomain && opt.tld === '.com' && baseSlug.length <= 7;
        return {
          domain,
          tld: opt.tld,
          label: opt.label,
          price: getTldPrice(opt.tld, country),
          available: !takenDemo,
        };
      }),
    [baseSlug, country, selectedDomain]
  );

  const effectiveDomain =
    selectedDomain || `${baseSlug}${country === 'UG' ? '.co.ug' : '.co.za'}`;

  const handleSelectTemplate = (tpl: SectorTemplate) => {
    setSelectedTemplateId(tpl.id);
    const next = tpl.baseSector;
    setSector(next);
    setThemeId(getThemesForSector(next)[0].id);
    setIncludeMoodle(next === 'school' && tpl.category !== 'ngo');
    if (selectedPlan === 'school' && next === 'salon') setSelectedPlan('salon');
    if (selectedPlan === 'salon' && next === 'school') setSelectedPlan('school');
  };

  const handleCountryChange = (next: CountryCode) => {
    setCountry(next);
    if (!domainPicked) {
      const tld = next === 'UG' ? '.co.ug' : '.co.za';
      setSelectedTldPrice(getTldPrice(tld, next));
      if (domainQuery) {
        setSelectedDomain(`${slugifyBusinessName(domainQuery)}${tld}`);
      }
    }
  };

  const handleGoalChange = (next: LaunchGoal) => {
    setLaunchGoal(next);
    if (next === 'site_and_crm' || next === 'full_suite') {
      setPlugins((p) => ({ ...p, woocommerce: true, omnigrowConnector: true }));
    }
  };

  const validateStepOne = (): boolean => {
    if (!businessName.trim()) {
      setError('Enter your organization or business name to continue.');
      return false;
    }
    if (!whatsappNumber.trim() || whatsappNumber.replace(/\D/g, '').length < 8) {
      setError('Enter a valid WhatsApp number so links and confirmations work.');
      return false;
    }
    setError('');
    return true;
  };

  const goToStep = (next: WizardStep) => {
    if (next > 1 && !validateStepOne()) return;
    if (next === 3 && !domainQuery) {
      const slug = slugifyBusinessName(businessName);
      setDomainQuery(slug);
      const tld = country === 'UG' ? '.co.ug' : '.co.za';
      if (!selectedDomain) {
        setSelectedDomain(`${slug}${tld}`);
        setSelectedTldPrice(getTldPrice(tld, country));
      }
    }
    setError('');
    setStep(next);
  };

  const handleFinish = (skipSite: boolean) => {
    if (!validateStepOne()) return;
    const baseResult: OnboardingLaunchResult = {
      sector,
      sectorTemplateId: selectedTemplate?.id,
      sectorTemplate: selectedTemplate ?? undefined,
      businessName: businessName.trim(),
      businessEmail: businessEmail.trim() || undefined,
      whatsappNumber: whatsappNumber.trim(),
      whatsappMode,
      country,
      plan: selectedPlan,
      launchGoal,
      estimatedSize: isSchool ? sizeBand : salonChairs <= 2 ? 'starter' : salonChairs <= 5 ? 'small' : 'growth',
    };

    if (skipSite) {
      onCreate(baseResult);
      return;
    }

    onCreate({
      ...baseResult,
      siteSetup: {
        domain: effectiveDomain,
        tldPriceYearly: selectedTldPrice,
        phpVersion,
        sslEnabled,
        includePortalSubdomain: includePortal,
        includeMoodleSubdomain: isEducationTemplate ? includeMoodle : false,
        themeId: activeTheme.id,
        wpAdminEmail: businessEmail.trim() || `admin@${effectiveDomain}`,
        plugins,
        completedSteps: {
          domain: true,
          hosting: true,
          wordpress: true,
        },
      },
    });
  };

  const totalSteps = goalDef.needsSite ? 4 : 2;
  const displayStep = Math.min(step, totalSteps);

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-8">
        <span className="font-display text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
          OmniGrow
        </span>
        <span className="text-xs text-[#64748B] whitespace-nowrap shrink-0 hidden sm:inline">
          Business · Plan · Website · CRM
        </span>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 pb-16 pt-2 md:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left column: journey & samples */}
        <div className="lg:col-span-5 space-y-6 lg:pt-2">
          <h1 className="font-display text-4xl md:text-[2.5rem] font-semibold tracking-tight leading-[1.12] text-[#0F172A] text-balance">
            Launch your workspace, plan, and site in minutes.
          </h1>
          <p className="text-sm md:text-base text-[#475569] leading-relaxed">
            Pick your sector and country currency first, choose whether to start with CRM only or
            add our WordPress + WooCommerce theme, and start free or on a 3-month full-access pilot.
          </p>

          <ol className="pt-4 border-t border-[#E4E7EC] space-y-3 text-sm">
            {STEP_META.filter((s) => goalDef.needsSite || s.id <= 2).map((s) => {
              const active = step === s.id;
              const done = step > s.id;
              return (
                <li key={s.id} className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      s.id <= step || (businessName.trim() && whatsappNumber.trim())
                        ? goToStep(s.id)
                        : undefined
                    }
                    className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono-num font-semibold border shrink-0 transition-colors cursor-pointer ${
                      done
                        ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                        : active
                        ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                        : 'bg-white border-[#D0D5DD] text-[#64748B]'
                    }`}
                    aria-label={`Go to step ${s.id}: ${s.title}`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : s.id}
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        active || done ? 'text-[#0F172A]' : 'text-[#64748B]'
                      }`}
                    >
                      {s.title}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {s.id === 1 && 'Sector template, currency, name & WhatsApp mode'}
                      {s.id === 2 && 'Choose launch scope, capacity & Free / Pilot / Paid'}
                      {s.id === 3 && 'Domain check, Enhance container, SSL & DNS records'}
                      {s.id === 4 && 'Portal-aligned WordPress + WooCommerce theme (.zip)'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
            <p className="text-xs font-medium text-[#64748B]">
              Or explore with fictional sample records
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onLoadSample('ZA_SCHOOL')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sample School (ZA)
              </button>
              <button
                type="button"
                onClick={() => onLoadSample('UG_SCHOOL')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sample School (UG)
              </button>
              <button
                type="button"
                onClick={() => onLoadSample('SALON')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sample Salon
              </button>
            </div>
          </div>
        </div>

        {/* Right column: interactive wizard card */}
        <div className="lg:col-span-7">
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-6 py-3.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#0F172A]">
                Step {displayStep} of {totalSteps} · {STEP_META[step - 1].title}
              </span>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => handleFinish(true)}
                  className="text-[#64748B] hover:text-[#0F172A] font-medium cursor-pointer whitespace-nowrap"
                >
                  Open CRM now
                </button>
              )}
            </div>

            <div className="p-6 md:p-8 space-y-6">
              {/* STEP 1: Business & Region */}
              {step === 1 && (
                <>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                      Tell us about your business
                    </h2>
                    <p className="text-sm text-[#64748B] mt-1">
                      Sets your currency, privacy notice, intake fields, and matching themes.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label className="block text-sm font-medium text-[#0F172A]">
                        Choose your sector
                      </label>
                      <span className="text-xs text-[#64748B]">
                        {templates.length} templates ready
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[250px] overflow-y-auto pr-0.5">
                      {templates.map((tpl) => {
                        const Icon = getTemplateIcon(tpl.category, tpl.baseSector);
                        const active = selectedTemplate?.id === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleSelectTemplate(tpl)}
                            className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F172A]'
                                : 'border-[#E4E7EC] bg-white text-[#475569] hover:border-[#D0D5DD]'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                active ? 'text-[#0F5C4D]' : 'text-[#64748B]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#0F172A] truncate">
                                {tpl.name}
                              </div>
                              <div className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                                {tpl.tagline}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Country selector for BOTH schools and salons */}
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label className="block text-sm font-medium text-[#0F172A]">
                        Country &amp; currency
                      </label>
                      <span className="text-xs text-[#64748B]">
                        {profile.privacyLaw} · {profile.currencyCode}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                      {(['ZA', 'UG'] as CountryCode[]).map((code) => {
                        const p = COUNTRY_PROFILES[code];
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => handleCountryChange(code)}
                            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                              country === code
                                ? 'bg-white text-[#0F172A] shadow-xs'
                                : 'text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {p.label} ({p.currencyCode})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="business-name" className="block text-sm font-medium text-[#0F172A]">
                      {selectedTemplate ? `${selectedTemplate.name} name` : 'Organization name'}
                    </label>
                    <input
                      id="business-name"
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder={getOrgPlaceholder(selectedTemplate, country)}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label htmlFor="whatsapp-number" className="block text-sm font-medium text-[#0F172A]">
                        WhatsApp number
                      </label>
                      <input
                        id="whatsapp-number"
                        type="tel"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder={profile.phonePlaceholder}
                        className="w-full h-11 px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm font-mono-num text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="business-email" className="block text-sm font-medium text-[#0F172A]">
                        Owner email (optional)
                      </label>
                      <input
                        id="business-email"
                        type="email"
                        value={businessEmail}
                        onChange={(e) => setBusinessEmail(e.target.value)}
                        placeholder="owner@example.com"
                        className="w-full h-11 px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-[#475569]">
                      How do you want to send WhatsApp messages?
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          {
                            id: 'number' as const,
                            title: 'Just my WhatsApp number',
                            desc: 'One-tap links, ready immediately.',
                          },
                          {
                            id: 'cloud_api' as const,
                            title: 'Own WhatsApp Business API',
                            desc: 'Add your Meta keys in Setup later.',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = whatsappMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setWhatsappMode(opt.id)}
                            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                              active
                                ? 'border-[#0F5C4D] bg-[#EAF3F1]/60'
                                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <MessageCircle
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                active ? 'text-[#0F5C4D]' : 'text-[#64748B]'
                              }`}
                            />
                            <div>
                              <p className="text-xs font-semibold text-[#0F172A]">{opt.title}</p>
                              <p className="text-[11px] text-[#64748B]">{opt.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {error && (
                    <p className="text-sm text-[#B91C1C]" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="h-11 px-5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      Next: Goal &amp; plan
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* STEP 2: Launch Goal, Size & Plan */}
              {step === 2 && (
                <>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                      Choose your launch goal &amp; starting plan
                    </h2>
                    <p className="text-xs text-[#64748B] mt-1">
                      Only configure hosting and WordPress if you need a new website or store right now.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#475569]">What are you launching first?</p>
                    <div className="space-y-2">
                      {LAUNCH_GOALS.map((g) => {
                        const active = launchGoal === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => handleGoalChange(g.id)}
                            className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                              active
                                ? 'border-[#0F5C4D] bg-[#EAF3F1]/55'
                                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#0F172A]">{g.label}</p>
                              <p className="text-xs text-[#64748B] mt-0.5">{g.desc}</p>
                            </div>
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-full border shrink-0 flex items-center justify-center ${
                                active ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white' : 'border-[#CBD5E1]'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Size selector for transparent localized pricing */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#475569]">
                      {isSchool
                        ? `Approximate ${customerPlural} count`
                        : `Active ${resourcePlural} in your business`}
                    </p>
                    {isSchool ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {SCHOOL_PRICE_BANDS.map((band) => {
                          const active = sizeBand === band.id;
                          return (
                            <button
                              key={band.id}
                              type="button"
                              onClick={() => setSizeBand(band.id)}
                              className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#0F5C4D] bg-[#EAF3F1]/55'
                                  : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                              }`}
                            >
                              <p className="text-xs font-semibold text-[#0F172A]">{band.label}</p>
                              <p className="text-[11px] text-[#64748B]">
                                {band.range.replace(/learners/gi, customerPlural)}
                              </p>
                              <p className="font-mono-num text-[11px] font-medium text-[#0F5C4D] mt-1">
                                {formatMoney(band.monthly[country], country)}/mo
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="number"
                          min={1}
                          max={40}
                          value={salonChairs}
                          onChange={(e) => setSalonChairs(Math.max(1, Number(e.target.value) || 1))}
                          className="w-24 h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm focus:outline-none focus:border-[#0F5C4D]"
                        />
                        <span className="text-xs text-[#64748B]">
                          {resourcePlural} · Paid plan estimate:{' '}
                          <strong className="font-mono-num text-[#0F172A]">
                            {formatMoney(paidMonthly, country)}/mo
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Starting plan picker */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#475569]">Starting plan</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          {
                            id: 'free' as PlanTier,
                            title: 'Free Cap',
                            price: `${formatMoney(0, country)}/mo`,
                            note: `Up to 30 ${customerPlural}`,
                          },
                          {
                            id: 'pilot' as PlanTier,
                            title: '3-Month Pilot',
                            price: `${formatMoney(0, country)} · 90 days`,
                            note: `Full access, then ${formatMoney(paidMonthly, country)}/mo`,
                          },
                          {
                            id: (isSchool ? 'school' : 'salon') as PlanTier,
                            title: selectedTemplate ? `${selectedTemplate.name} Plan` : isSchool ? 'Roster Plan' : 'Growth Plan',
                            price: `${formatMoney(paidMonthly, country)}/mo`,
                            note: 'Unlimited records & roles',
                          },
                        ]
                      ).map((p) => {
                        const active = selectedPlan === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPlan(p.id)}
                            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'border-[#0F5C4D] bg-[#EAF3F1]/55'
                                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <p className="text-xs font-semibold text-[#0F172A]">{p.title}</p>
                            <p className="font-mono-num text-sm font-semibold text-[#0F5C4D] mt-1">
                              {p.price}
                            </p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">{p.note}</p>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Optional once-off setup pack (domain, hosting, data import &amp; OCR setup):{' '}
                      <span className="font-mono-num text-[#0F172A]">
                        {formatMoney(setupPackPrice, country)}
                      </span>
                      . Payments settle directly into your own bank/Mobile Money account.
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    {goalDef.needsSite ? (
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="h-10 px-5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        Next: Domain &amp; hosting
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleFinish(true)}
                        className="h-11 px-5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        Create workspace
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* STEP 3: Domain & Enhance Hosting */}
              {step === 3 && (
                <>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                      Domain &amp; Enhance hosting
                    </h2>
                    <p className="text-xs text-[#64748B] mt-1">
                      Estimates in {profile.currencyCode}/yr. Live WHOIS and registration connect via your server-side domain plugin.
                    </p>
                  </div>

                  <div className="relative">
                    <Globe className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value={domainQuery}
                      onChange={(e) => setDomainQuery(e.target.value)}
                      placeholder={slugifyBusinessName(businessName) || 'my-organization'}
                      aria-label="Domain search"
                      className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm font-mono-num text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                    />
                  </div>

                  <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#E4E7EC] overflow-hidden max-h-[210px] overflow-y-auto">
                    {domainResults.map((row) => {
                      const isSelected = effectiveDomain === row.domain;
                      return (
                        <button
                          key={row.domain}
                          type="button"
                          disabled={!row.available}
                          onClick={() => {
                            setSelectedDomain(row.domain);
                            setSelectedTldPrice(row.price);
                            setDomainPicked(true);
                          }}
                          className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                            !row.available
                              ? 'bg-[#F7F8FA] text-[#94A3B8] cursor-not-allowed'
                              : isSelected
                              ? 'bg-[#EAF3F1]/70 cursor-pointer'
                              : 'bg-white hover:bg-[#F7F8FA] cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-mono-num text-xs font-semibold text-[#0F172A] truncate">
                              {row.domain}
                              {!row.available && (
                                <span className="ml-2 text-[11px] font-sans font-normal text-[#B45309]">
                                  Taken (sample)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#64748B]">{row.label}</p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono-num text-xs text-[#475569]">
                              {formatMoney(row.price, country)}/yr
                            </span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected
                                  ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                                  : 'border-[#CBD5E1] bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5" />}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="flex items-center gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sslEnabled}
                        onChange={(e) => setSslEnabled(e.target.checked)}
                        className="accent-[#0F5C4D]"
                      />
                      <span>Auto-issue Let’s Encrypt SSL</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePortal}
                        onChange={(e) => setIncludePortal(e.target.checked)}
                        className="accent-[#0F5C4D]"
                      />
                      <span>Add <code className="font-mono-num">portal.</code> subdomain</span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#475569]">PHP runtime</span>
                      <select
                        value={phpVersion}
                        onChange={(e) => setPhpVersion(e.target.value as '8.2' | '8.3')}
                        className="w-full h-9 px-2.5 text-xs border border-[#D0D5DD] rounded-lg bg-white"
                      >
                        <option value="8.3">PHP 8.3 (Recommended)</option>
                        <option value="8.2">PHP 8.2</option>
                      </select>
                    </label>
                    {isEducationTemplate && (
                      <label className="flex items-center gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer sm:mt-5">
                        <input
                          type="checkbox"
                          checked={includeMoodle}
                          onChange={(e) => setIncludeMoodle(e.target.checked)}
                          className="accent-[#0F5C4D]"
                        />
                        <span>Add <code className="font-mono-num">lms.</code> (Moodle)</span>
                      </label>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      className="h-10 px-5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      Next: WP &amp; Woo theme
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* STEP 4: WordPress & WooCommerce Theme */}
              {step === 4 && (
                <>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                      Choose your portal-aligned WP &amp; Woo theme
                    </h2>
                    <p className="text-xs text-[#64748B] mt-1">
                      You can download the installable <code className="font-mono-num">.zip</code> theme right inside Site &amp; domain once your workspace opens.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {themes.map((t) => {
                      const active = t.id === activeTheme.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setThemeId(t.id)}
                          className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                              : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                          }`}
                        >
                          <div
                            className="h-11 rounded-md border border-black/5 mb-2.5 flex items-end p-2"
                            style={{ backgroundColor: t.surfaceHex }}
                          >
                            <div
                              className="h-2 w-10 rounded-sm"
                              style={{ backgroundColor: t.accentHex }}
                            />
                          </div>
                          <p className="text-xs font-semibold text-[#0F172A]">{t.name}</p>
                          <p className="text-[11px] text-[#64748B] mt-1 leading-snug">
                            {t.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#475569]">Starter plugins</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { key: 'omnigrowConnector' as const, label: 'OmniGrow connector' },
                        { key: 'woocommerce' as const, label: 'WooCommerce store' },
                        { key: 'seo' as const, label: 'SEO basics' },
                        { key: 'cache' as const, label: 'Page caching' },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 px-3 py-2 border border-[#E4E7EC] rounded-lg cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={plugins[item.key]}
                            onChange={(e) =>
                              setPlugins((p) => ({ ...p, [item.key]: e.target.checked }))
                            }
                            className="accent-[#0F5C4D]"
                          />
                          <span className="text-[#0F172A]">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs text-[#475569] space-y-1">
                    <p className="font-semibold text-[#0F172A]">Launch summary</p>
                    <p className="font-mono-num">
                      {selectedTemplate ? `${selectedTemplate.name} · ` : ''}
                      {effectiveDomain} · {activeTheme.name} · Plan: {selectedPlan} ({profile.currencyCode}) · WhatsApp:{' '}
                      {whatsappMode === 'cloud_api' ? 'Business API' : 'Own number'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinish(false)}
                      className="h-11 px-5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      Launch site &amp; workspace
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <p className="text-xs text-[#64748B] mt-3 px-1">
            Everything saves locally in this browser until your production backend is connected.
          </p>
        </div>
      </main>
    </div>
  );
};
