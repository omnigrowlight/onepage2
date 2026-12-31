import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  formatMoney,
  slugifyBusinessName,
} from '../data/countryConfig';
import { DOMAIN_SETUP_FEE, HOSTING_FEES, calculateVanityUpfrontTotal } from '../data/plansConfig';
import { getRoleDefinition } from '../data/rolesConfig';
import {
  TLD_OPTIONS,
  buildDefaultDnsRecords,
  buildEnhanceProvisionPayload,
  buildWpCliScript,
  createDefaultSiteLaunch,
  getSectorCopyPack,
  getThemesForSector,
  getTldPrice,
  resolveSectorCategory,
  type StarterTheme,
} from '../data/siteThemes';
import { downloadTextFile, todayIso, uid } from '../store/storage';
import { SELLING_SALON_IMAGES } from '../data/sellingPageConfig';
import { getAuthToken, saasApi } from '../utils/saasApi';
import { downloadWordPressThemeZip } from '../utils/wpThemeGenerator';
import type {
  CustomDomainDiagnosticResponse,
  DomainPricingResponse,
  DomainSearchItem,
  DomainTransferQuoteResponse,
} from '../types/saas';
import type { WpThemeVibeConfig } from '../types/wpVibe';
import { WpThemeStudioPanel } from './WpThemeStudioPanel';
import { WpSyncPanel } from './WpSyncPanel';
import { SelfHostedDocsPanel } from './SelfHostedDocsPanel';
import type {
  CustomDomainEntry,
  CustomDomainStatus,
  CustomDomainTarget,
  IntegrationEvent,
  OmniGrowData,
  PayableBill,
  PaymentMethod,
  SiteLaunchConfig,
} from '../types/omnigrow';

interface SiteLaunchViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenSitePreview?: () => void;
  onOpenPackagesTab?: () => void;
  onOpenEventsWizard?: () => void;
  onNotify: (msg: string) => void;
}

type StudioStep = 'themes' | 'domain' | 'hosting' | 'wordpress';

function getSalonThemePhoto(themeId: string): string {
  if (themeId === 'salon-onepage') return SELLING_SALON_IMAGES.hero;
  if (themeId === 'salon-atelier') return SELLING_SALON_IMAGES.braids;
  if (themeId === 'salon-luxe') return SELLING_SALON_IMAGES.silkPress;
  return SELLING_SALON_IMAGES.treatment;
}

function ThemeThumbPhoto({ src, alt, fallbackColor }: { src: string; alt: string; fallbackColor: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className="w-full h-full flex items-center justify-center px-3 text-[11px] font-medium text-white/90"
        style={{ backgroundColor: fallbackColor }}
      >
        {alt}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
}

const TWO_PART_TLDS = new Set([
  'co.za', 'org.za', 'net.za', 'gov.za', 'ac.za', 'edu.za', 'web.za', 'nom.za',
  'co.ug', 'org.ug', 'net.ug', 'ac.ug', 'sc.ug', 'go.ug',
  'co.ke', 'or.ke', 'ac.ke', 'co.tz', 'or.tz', 'co.uk', 'org.uk', 'ac.uk', 'me.uk',
  'com.au', 'net.au', 'org.au', 'co.nz', 'org.nz', 'com.ng', 'org.ng', 'com.gh',
]);

const CUSTOM_HOSTNAME_RE =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function splitHostParts(hostname: string): { isSubdomain: boolean; dnsHost: string; rootDomain: string } {
  const parts = hostname.split('.').filter(Boolean);
  if (parts.length <= 2) {
    return { isSubdomain: false, dnsHost: '@', rootDomain: hostname };
  }
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_PART_TLDS.has(lastTwo)) {
    if (parts.length === 3) {
      return { isSubdomain: false, dnsHost: '@', rootDomain: hostname };
    }
    return {
      isSubdomain: true,
      dnsHost: parts.slice(0, -3).join('.'),
      rootDomain: parts.slice(-3).join('.'),
    };
  }
  return {
    isSubdomain: true,
    dnsHost: parts.slice(0, -2).join('.'),
    rootDomain: parts.slice(-2).join('.'),
  };
}

function makeVerifyToken(): string {
  const bytes = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const DOMAIN_STATUS_META: Record<CustomDomainStatus, { label: string; cls: string }> = {
  verified: {
    label: 'Verified',
    cls: 'bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]',
  },
  pending: {
    label: 'Pending DNS',
    cls: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
  },
  mismatch: {
    label: 'DNS mismatch',
    cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  },
  error: {
    label: 'Check failed',
    cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  },
};

export const SiteLaunchView: React.FC<SiteLaunchViewProps> = ({
  data,
  onUpdateData,
  onOpenSitePreview,
  onOpenPackagesTab,
  onOpenEventsWizard,
  onNotify,
}) => {
  const { settings } = data;
  const resolvedCategory = resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const isSchool = resolvedCategory === 'education';
  const copy = useMemo(
    () => getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology),
    [settings.sector, resolvedCategory, settings.sectorTemplateTerminology]
  );
  const themes = useMemo(
    () => getThemesForSector(settings.sector, resolvedCategory),
    [settings.sector, resolvedCategory]
  );

  const cfg: SiteLaunchConfig = useMemo(
    () =>
      data.siteLaunch ??
      createDefaultSiteLaunch(settings.slug, settings.sector, settings.country, resolvedCategory),
    [data.siteLaunch, settings.slug, settings.sector, settings.country, resolvedCategory]
  );

  const [activeVibe, setActiveVibe] = useState<WpThemeVibeConfig | undefined>(undefined);
  const profile = COUNTRY_PROFILES[settings.country];
  const [step, setStep] = useState<StudioStep>('themes');
  const [queryInput, setQueryInput] = useState<string>(cfg.searchQuery || settings.slug);
  const [lastSearched, setLastSearched] = useState<string>(cfg.searchQuery || settings.slug);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [showUpfrontDrawer, setShowUpfrontDrawer] = useState(false);
  const [upfrontMethod, setUpfrontMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [upfrontPosProvider, setUpfrontPosProvider] = useState(
    settings.country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [upfrontRef, setUpfrontRef] = useState('');
  const [enhanceSubdomainRoot, setEnhanceSubdomainRoot] = useState('');
  const [enhanceConfigured, setEnhanceConfigured] = useState<boolean | null>(null);
  const [provisioningSite, setProvisioningSite] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  const [existingDomainInput, setExistingDomainInput] = useState<string>(
    cfg.domainMode === 'existing_site' ? cfg.selectedDomain : ''
  );
  const [cnameTarget, setCnameTarget] = useState<string>('sites.omnigrow365.com');
  const [platformServerIp, setPlatformServerIp] = useState<string>('');
  const [customHostInput, setCustomHostInput] = useState<string>('');
  const [customHostTarget, setCustomHostTarget] = useState<CustomDomainTarget>('site');
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(null);
  const [verifyingAllDomains, setVerifyingAllDomains] = useState(false);
  const [autoVerifyDns, setAutoVerifyDns] = useState(true);
  const autoCheckedOnMountRef = useRef(false);
  const [diagHostInput, setDiagHostInput] = useState('');
  const [diagLoadingHost, setDiagLoadingHost] = useState<string | null>(null);
  const [diagResults, setDiagResults] = useState<Record<string, CustomDomainDiagnosticResponse>>({});
  const [diagError, setDiagError] = useState('');
  const [openDiagHost, setOpenDiagHost] = useState<string | null>(null);
  const [customDomainTab, setCustomDomainTab] = useState<'existing' | 'search' | 'transfer'>(() =>
    cfg.domainMode === 'existing_site'
      ? 'existing'
      : cfg.transferRequested
        ? 'transfer'
        : 'search'
  );
  const [domainPricing, setDomainPricing] = useState<DomainPricingResponse | null>(null);
  const [liveSearchLoading, setLiveSearchLoading] = useState(false);
  const [liveSearchResults, setLiveSearchResults] = useState<DomainSearchItem[] | null>(null);
  const [liveSearchLive, setLiveSearchLive] = useState(false);
  const [liveSearchError, setLiveSearchError] = useState('');
  const [transferDomainInput, setTransferDomainInput] = useState(cfg.transferDomain ?? '');
  const [transferEppInput, setTransferEppInput] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferQuote, setTransferQuote] = useState<DomainTransferQuoteResponse | null>(null);
  const [transferError, setTransferError] = useState('');
  const [previewTheme, setPreviewTheme] = useState<StarterTheme | null>(null);

  const getThemeTierMeta = (t: StarterTheme): string => {
    const upgradePrice = settings.country === 'UG' ? t.upgradePriceUgx : t.upgradePriceZar;
    if (typeof upgradePrice === 'number') {
      if (upgradePrice === 0) return t.tierLabel ?? 'Free';
      const base = t.tierLabel ?? `${t.pages.length}-page upgrade`;
      return `${base} · ${formatMoney(upgradePrice, settings.country)}/mo`;
    }
    return t.tierLabel ?? (t.isOnePage ? 'One-page' : `${t.pages.length} pages`);
  };

  useEffect(() => {
    if (!showUpfrontDrawer && !previewTheme) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowUpfrontDrawer(false);
        setPreviewTheme(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showUpfrontDrawer, previewTheme]);

  useEffect(() => {
    if (!getAuthToken()) {
      setEnhanceConfigured(null);
      return;
    }
    let cancelled = false;
    saasApi
      .getEnhanceSiteConfig(settings.slug)
      .then((res) => {
        if (cancelled) return;
        setEnhanceConfigured(res.configured);
        setEnhanceSubdomainRoot(res.defaultSubdomainRoot || '');
        if (res.defaultServerIp && res.defaultServerIp !== cfg.serverIp) {
          const mode = cfg.domainMode ?? 'subdomain';
          const nextHost =
            mode === 'vanity_domain' || mode === 'existing_site'
              ? cfg.selectedDomain
              : res.defaultSubdomainRoot
                ? `${settings.slug}.${res.defaultSubdomainRoot}`
                : cfg.freeSubdomain ?? cfg.selectedDomain;
          updateSite({
            serverIp: res.defaultServerIp,
            ...(res.defaultSubdomainRoot
              ? { freeSubdomain: `${settings.slug}.${res.defaultSubdomainRoot}` }
              : {}),
            dnsRecords: buildDefaultDnsRecords(
              nextHost,
              res.defaultServerIp,
              cfg.includePortalSubdomain,
              cfg.includeMoodleSubdomain,
              res.defaultSubdomainRoot
            ),
          });
        } else if (res.defaultSubdomainRoot && !cfg.freeSubdomain) {
          updateSite({ freeSubdomain: `${settings.slug}.${res.defaultSubdomainRoot}` });
        }
      })
      .catch(() => {
        if (!cancelled) setEnhanceConfigured(null);
      });
    saasApi
      .getCustomDomainTarget(settings.slug)
      .then((res) => {
        if (cancelled) return;
        if (res.cnameTarget) setCnameTarget(res.cnameTarget);
        if (res.serverIp) setPlatformServerIp(res.serverIp);
      })
      .catch(() => {
        if (!cancelled && enhanceSubdomainRoot) {
          setCnameTarget(`sites.${enhanceSubdomainRoot}`);
        }
      });
    saasApi
      .getDomainPricing(settings.slug)
      .then((res) => {
        if (cancelled) return;
        setDomainPricing(res);
        if (res.cnameTarget) setCnameTarget(res.cnameTarget);
        if (res.serverIp) setPlatformServerIp(res.serverIp);
      })
      .catch(() => {
        // Non-fatal; falls back to local estimates
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.slug]);

  const domainMode = cfg.domainMode ?? 'subdomain';
  const isVanity = domainMode === 'vanity_domain';
  const isExisting = domainMode === 'existing_site';
  const cleanExistingDomain = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '');
  const savedExistingHost = isExisting ? cleanExistingDomain(cfg.selectedDomain || '') : '';
  const freeSubdomain = enhanceSubdomainRoot
    ? `${settings.slug}.${enhanceSubdomainRoot}`
    : cfg.freeSubdomain ?? '';
  const hostingCycle = cfg.hostingCycle ?? 'annual';
  const vanityBreakdown = calculateVanityUpfrontTotal(
    cfg.tldPriceYearly,
    settings.country,
    hostingCycle
  );
  const upfrontStatus = isVanity
    ? cfg.upfrontPaymentStatus === 'paid'
      ? 'paid'
      : 'pending_upfront'
    : 'not_required';
  const needsUpfrontNow = isVanity && upfrontStatus !== 'paid';
  const hasOwnDomain =
    (isVanity && Boolean(cfg.domainReserved || cfg.upfrontPaymentStatus === 'paid')) ||
    (isExisting && Boolean(savedExistingHost));
  const displayDomain = hasOwnDomain
    ? cfg.selectedDomain
    : freeSubdomain || `${settings.slug}.omnigrow365.com`;
  const activeHost = isVanity
    ? cfg.selectedDomain
    : isExisting
      ? savedExistingHost || cleanExistingDomain(existingDomainInput) || settings.slug
      : freeSubdomain || settings.slug;

  const selectedTheme = themes.find((t) => t.id === cfg.themeId) ?? themes[0];

  const updateSite = (patch: Partial<SiteLaunchConfig>) => {
    onUpdateData((prev) => {
      const base =
        prev.siteLaunch ??
        createDefaultSiteLaunch(prev.settings.slug, prev.settings.sector, prev.settings.country);
      return {
        ...prev,
        siteLaunch: {
          ...base,
          ...patch,
        },
      };
    });
  };

  const updateCustomDomains = (fn: (list: CustomDomainEntry[]) => CustomDomainEntry[]) => {
    onUpdateData((prev) => {
      const base =
        prev.siteLaunch ??
        createDefaultSiteLaunch(prev.settings.slug, prev.settings.sector, prev.settings.country);
      return {
        ...prev,
        siteLaunch: {
          ...base,
          customDomains: fn(base.customDomains ?? []),
        },
      };
    });
  };

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanExistingDomain(customHostInput).replace(/\.+$/, '');
    if (!CUSTOM_HOSTNAME_RE.test(cleaned)) {
      onNotify('Enter a valid domain or subdomain (e.g. events.aidonetwork.org or aidonetwork.org).');
      return;
    }
    const existing = cfg.customDomains ?? [];
    if (existing.some((d) => d.hostname.toLowerCase() === cleaned)) {
      onNotify(`${cleaned} is already added.`);
      return;
    }
    const split = splitHostParts(cleaned);
    const entry: CustomDomainEntry = {
      id: uid('dom'),
      hostname: cleaned,
      isSubdomain: split.isSubdomain,
      target: customHostTarget,
      verifyToken: makeVerifyToken(),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    updateCustomDomains((list) => [entry, ...list]);
    setCustomHostInput('');
    onNotify(`Added ${cleaned}. Copy the DNS records below, then click Verify DNS.`);
  };

  const handleVerifyCustomDomain = async (entry: CustomDomainEntry) => {
    if (!getAuthToken()) {
      onNotify('Sign in to run live DNS verification.');
      return;
    }
    setVerifyingDomainId(entry.id);
    try {
      const res = await saasApi.verifyCustomDomain({
        tenantSlug: settings.slug,
        hostname: entry.hostname,
        verifyToken: entry.verifyToken,
      });
      if (res.cnameTarget) setCnameTarget(res.cnameTarget);
      if (res.serverIp) setPlatformServerIp(res.serverIp);
      updateCustomDomains((list) =>
        list.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                isSubdomain: res.isSubdomain,
                status: res.status,
                lastCheckedAt: res.checkedAt,
                lastMessage: res.message,
                resolvedCnames: res.resolvedCnames,
                resolvedIps: res.resolvedIps,
                resolvedWwwCnames: res.resolvedWwwCnames,
                cnameChain: res.cnameChain,
                cnameMatched: res.cnameMatched,
                ipMatched: res.ipMatched,
                txtMatched: res.txtMatched,
                wwwCnameMatched: res.wwwCnameMatched,
                checks: res.checks,
              }
            : item
        )
      );
      onNotify(
        res.status === 'verified'
          ? `${entry.hostname} verified and active.`
          : res.message
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DNS check failed.';
      updateCustomDomains((list) =>
        list.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                status: 'error',
                lastCheckedAt: new Date().toISOString(),
                lastMessage: msg,
              }
            : item
        )
      );
      onNotify(msg);
    } finally {
      setVerifyingDomainId(null);
    }
  };

  const customDomainsRef = useRef<CustomDomainEntry[]>(cfg.customDomains ?? []);
  useEffect(() => {
    customDomainsRef.current = cfg.customDomains ?? [];
  }, [cfg.customDomains]);

  const handleVerifyAllCustomDomains = useCallback(
    async (silent = false) => {
      const list = customDomainsRef.current;
      if (list.length === 0 || !getAuthToken()) return;
      setVerifyingAllDomains(true);
      try {
        const res = await saasApi.verifyAllCustomDomains({
          tenantSlug: settings.slug,
          domains: list.map((d) => ({
            id: d.id,
            hostname: d.hostname,
            verifyToken: d.verifyToken,
          })),
        });
        const byId = new Map(res.results.map((r) => [r.id, r]));
        updateCustomDomains((curr) =>
          curr.map((item) => {
            const matched = byId.get(item.id);
            if (!matched) return item;
            return {
              ...item,
              isSubdomain: matched.isSubdomain ?? item.isSubdomain,
              status: matched.status,
              lastCheckedAt: matched.checkedAt,
              lastMessage: matched.message,
              resolvedCnames: matched.resolvedCnames ?? item.resolvedCnames,
              resolvedIps: matched.resolvedIps ?? item.resolvedIps,
              resolvedWwwCnames: matched.resolvedWwwCnames ?? item.resolvedWwwCnames,
              cnameChain: matched.cnameChain ?? item.cnameChain,
              cnameMatched: matched.cnameMatched ?? item.cnameMatched,
              ipMatched: matched.ipMatched ?? item.ipMatched,
              txtMatched: matched.txtMatched ?? item.txtMatched,
              wwwCnameMatched: matched.wwwCnameMatched ?? item.wwwCnameMatched,
              checks: matched.checks ?? item.checks,
            };
          })
        );
        if (!silent) {
          const okCount = res.results.filter((r) => r.status === 'verified').length;
          onNotify(`Checked ${res.results.length} domain${res.results.length === 1 ? '' : 's'}: ${okCount} verified.`);
        }
      } catch (err) {
        if (!silent) {
          onNotify(err instanceof Error ? err.message : 'Batch DNS verification failed.');
        }
      } finally {
        setVerifyingAllDomains(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.slug]
  );

  const hasUnverifiedCustomDomains = useMemo(
    () => (cfg.customDomains ?? []).some((d) => d.status !== 'verified'),
    [cfg.customDomains]
  );

  useEffect(() => {
    if (customDomainTab !== 'existing' || step !== 'domain') return;
    if (!autoVerifyDns || !getAuthToken() || (cfg.customDomains ?? []).length === 0) return;

    if (!autoCheckedOnMountRef.current) {
      autoCheckedOnMountRef.current = true;
      const stale = (cfg.customDomains ?? []).some(
        (d) =>
          d.status !== 'verified' ||
          !d.lastCheckedAt ||
          Date.now() - Date.parse(d.lastCheckedAt) > 60_000
      );
      if (stale) {
        void handleVerifyAllCustomDomains(true);
      }
    }

    if (!hasUnverifiedCustomDomains) return;
    const id = window.setInterval(() => {
      void handleVerifyAllCustomDomains(true);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [
    customDomainTab,
    step,
    autoVerifyDns,
    hasUnverifiedCustomDomains,
    cfg.customDomains,
    handleVerifyAllCustomDomains,
  ]);

  const handleDiagnoseDomain = async (rawHost: string) => {
    const cleaned = cleanExistingDomain(rawHost).replace(/\.+$/, '');
    if (!CUSTOM_HOSTNAME_RE.test(cleaned)) {
      setDiagError('Enter a valid domain or subdomain (e.g. events.aidonetwork.org).');
      onNotify('Enter a valid domain or subdomain to diagnose.');
      return;
    }
    if (!getAuthToken()) {
      setDiagError('Sign in to run live DNS propagation diagnostics.');
      onNotify('Sign in to run live DNS propagation diagnostics.');
      return;
    }
    setDiagError('');
    setDiagLoadingHost(cleaned);
    setOpenDiagHost(cleaned);
    try {
      const res = await saasApi.diagnoseCustomDomain({
        tenantSlug: settings.slug,
        hostname: cleaned,
      });
      setDiagResults((prev) => ({ ...prev, [cleaned]: res }));
      if (res.expectedCname) setCnameTarget(res.expectedCname);
      if (res.expectedIp) setPlatformServerIp(res.expectedIp);
      onNotify(
        `DNS diagnostic for ${cleaned}: ${res.propagatedCount}/${res.reachableCount} resolvers propagated.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DNS diagnostic failed.';
      setDiagError(msg);
      onNotify(msg);
    } finally {
      setDiagLoadingHost(null);
    }
  };

  const renderDiagnosticReport = (diag: CustomDomainDiagnosticResponse) => {
    const barColor =
      diag.propagationPercent === 100
        ? 'bg-[#027A48]'
        : diag.propagationPercent > 0
          ? 'bg-[#D97706]'
          : 'bg-[#B42318]';
    const isReRunning = diagLoadingHost === diag.hostname;
    return (
      <div className="border-t border-[#E4E7EC] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
            <span className="text-xs font-semibold text-[#0F172A]">
              Live DNS propagation: <span className="font-mono-num">{diag.hostname}</span>
            </span>
            <span className="text-[11px] text-[#64748B] font-mono-num">
              {diag.propagatedCount}/{diag.reachableCount} resolvers ({diag.propagationPercent}%)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#64748B]">
              {new Date(diag.checkedAt).toLocaleTimeString()}
            </span>
            <button
              type="button"
              onClick={() => void handleDiagnoseDomain(diag.hostname)}
              disabled={isReRunning}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#0F5C4D] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded cursor-pointer disabled:opacity-60"
            >
              {isReRunning ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <RefreshCw className="w-2.5 h-2.5" />}
              Re-run
            </button>
            <button
              type="button"
              onClick={() => setOpenDiagHost(null)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
              title="Close diagnostic"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full bg-[#F2F4F7] rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.max(diag.propagationPercent, 4)}%` }}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="text-left text-[#64748B] border-b border-[#E4E7EC]">
                <th className="py-1.5 pr-3 font-medium">Resolver</th>
                <th className="py-1.5 pr-3 font-medium">CNAME</th>
                <th className="py-1.5 pr-3 font-medium">A record</th>
                <th className="py-1.5 pr-3 font-medium">TTL</th>
                <th className="py-1.5 pr-3 font-medium">Latency</th>
                <th className="py-1.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {diag.resolvers.map((r) => {
                const badgeCls =
                  r.status === 'propagated'
                    ? 'bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]'
                    : r.status === 'mismatch'
                      ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                      : r.status === 'not_found'
                        ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                        : 'bg-[#F8FAFC] text-[#64748B] border-[#E4E7EC]';
                const badgeLabel =
                  r.status === 'propagated'
                    ? 'Propagated'
                    : r.status === 'mismatch'
                      ? 'Mismatch'
                      : r.status === 'not_found'
                        ? 'Not found'
                        : 'Unreachable';
                return (
                  <tr key={r.resolver}>
                    <td className="py-2 pr-3 font-medium text-[#0F172A] whitespace-nowrap">
                      {r.resolver}
                      <span className="ml-1.5 text-[10px] text-[#64748B] font-mono-num">
                        {r.resolverIp}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono-num text-[#334155] break-all">
                      {r.cnames.length > 0 ? r.cnames.join(', ') : '—'}
                    </td>
                    <td className="py-2 pr-3 font-mono-num text-[#334155] break-all">
                      {r.aRecords.length > 0 ? r.aRecords.join(', ') : '—'}
                    </td>
                    <td className="py-2 pr-3 font-mono-num text-[#64748B] whitespace-nowrap">
                      {r.ttl !== null ? `${r.ttl}s` : '—'}
                    </td>
                    <td className="py-2 pr-3 font-mono-num text-[#64748B] whitespace-nowrap">
                      {r.latencyMs}ms
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded border ${badgeCls}`}>
                        {badgeLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {diag.wwwCheck ? (
          <p className="text-[11px] text-[#475569]">
            <strong>www check ({diag.wwwCheck.host}):</strong>{' '}
            {diag.wwwCheck.matched ? (
              <span className="text-[#027A48] font-medium">
                CNAME points to {diag.expectedCname}
              </span>
            ) : diag.wwwCheck.cnames.length > 0 ? (
              <span className="text-[#B42318]">
                Currently points to <code className="font-mono-num">{diag.wwwCheck.cnames.join(', ')}</code> (expected <code className="font-mono-num">{diag.expectedCname}</code>)
              </span>
            ) : (
              <span className="text-[#B54708]">No CNAME record found yet.</span>
            )}
          </p>
        ) : null}

        <p className="text-[11px] text-[#334155] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg px-3 py-2">
          {diag.recommendation}
        </p>
      </div>
    );
  };

  const getCustomDomainPreviewUrl = (target: CustomDomainTarget): string => {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (target === 'intake') return `${base}#/intake/${settings.slug}`;
    if (target === 'portal') {
      return `${base}#/portal/${isSchool ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}`;
    }
    return `${base}#/site/${settings.slug}`;
  };

  const cleanSlug = (value: string) =>
    slugifyBusinessName(value).replace(/[^a-z0-9-]/g, '').slice(0, 42) || settings.slug;

  const domainResults = useMemo(() => {
    const base = cleanSlug(lastSearched || settings.slug);
    return TLD_OPTIONS.map((opt) => {
      const domain = `${base}${opt.tld}`;
      // Deterministic demo status for realistic preview (always marks primary choice available)
      const takenDemo =
        domain !== cfg.selectedDomain && opt.tld === '.com' && base.length <= 7;
      return {
        domain,
        tld: opt.tld,
        label: opt.label,
        price: getTldPrice(opt.tld, settings.country),
        available: !takenDemo,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSearched, settings.country, settings.slug, cfg.selectedDomain]);

  const wpCliScript = useMemo(
    () => buildWpCliScript(cfg, selectedTheme, settings.businessName, copy.sectorLabel),
    [cfg, selectedTheme, settings.businessName, copy.sectorLabel]
  );

  const provisionPayload = useMemo(
    () => buildEnhanceProvisionPayload(cfg, selectedTheme, settings.businessName, resolvedCategory),
    [cfg, selectedTheme, settings.businessName, resolvedCategory]
  );

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = queryInput.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const firstPart = raw.includes('.') ? raw.split('.')[0] : raw;
    const cleaned = cleanSlug(firstPart);
    setQueryInput(cleaned);
    setLastSearched(cleaned);
    setLiveSearchError('');
    updateSite({ searchQuery: cleaned });

    if (!getAuthToken()) {
      setLiveSearchResults(null);
      setLiveSearchLive(false);
      onNotify(`Showing estimated pricing for "${cleaned}". Sign in to check live registrar availability.`);
      return;
    }

    setLiveSearchLoading(true);
    try {
      const res = await saasApi.searchDomains({
        query: cleaned,
        tenantSlug: settings.slug,
      });
      setLiveSearchResults(res.results);
      setLiveSearchLive(res.live);
      if (res.live) {
        const availCount = res.results.filter((r) => r.available).length;
        onNotify(`Checked ${res.results.length} extensions via ${res.registrarName} (${availCount} available).`);
      } else {
        onNotify(`Loaded reseller pricing for "${res.baseName}". Add your registrar API key in Super Admin for live availability.`);
      }
    } catch (err) {
      setLiveSearchError(err instanceof Error ? err.message : 'Domain search failed.');
      setLiveSearchResults(null);
      setLiveSearchLive(false);
    } finally {
      setLiveSearchLoading(false);
    }
  };

  const handleCheckTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanExistingDomain(transferDomainInput);
    if (!cleaned || !cleaned.includes('.')) {
      setTransferError('Enter a valid root domain to transfer (e.g. myschool.co.za).');
      return;
    }
    setTransferDomainInput(cleaned);
    setTransferError('');
    if (!getAuthToken()) {
      setTransferError('Sign in to calculate transfer-in pricing from your reseller settings.');
      return;
    }
    setTransferLoading(true);
    try {
      const res = await saasApi.getDomainTransferQuote({
        domain: cleaned,
        eppCode: transferEppInput.trim() || undefined,
        tenantSlug: settings.slug,
      });
      setTransferQuote(res);
      onNotify(`Transfer quote ready for ${res.domain}.`);
    } catch (err) {
      setTransferQuote(null);
      setTransferError(err instanceof Error ? err.message : 'Could not calculate transfer quote.');
    } finally {
      setTransferLoading(false);
    }
  };

  const handleStageTransfer = (quote: DomainTransferQuoteResponse) => {
    const dnsRecords = buildDefaultDnsRecords(
      quote.domain,
      cfg.serverIp || quote.serverIp,
      cfg.includePortalSubdomain,
      cfg.includeMoodleSubdomain,
      enhanceSubdomainRoot
    );
    updateSite({
      domainMode: 'vanity_domain',
      selectedDomain: quote.domain,
      tldPriceYearly: quote.transferPriceZar,
      transferRequested: true,
      transferDomain: quote.domain,
      domainReserved: false,
      upfrontPaymentRequired: true,
      upfrontPaymentStatus: 'pending_upfront',
      wpAdminEmail: `admin@${quote.domain}`,
      dnsRecords,
    });
    setShowUpfrontDrawer(true);
    onNotify(`Staged transfer for ${quote.domain}. Record upfront payment to submit the transfer order.`);
  };

  const handleSwitchMode = (mode: 'subdomain' | 'vanity_domain' | 'existing_site') => {
    if (mode === 'subdomain') {
      updateSite({
        domainMode: 'subdomain',
        freeSubdomain,
        upfrontPaymentRequired: false,
        upfrontPaymentStatus: 'not_required',
        domainReserved: true,
        dnsRecords: buildDefaultDnsRecords(
          freeSubdomain,
          cfg.serverIp,
          cfg.includePortalSubdomain,
          cfg.includeMoodleSubdomain,
          enhanceSubdomainRoot
        ),
      });
      onNotify(`Using default free subdomain: https://${freeSubdomain} (no upfront cost).`);
      return;
    }
    if (mode === 'existing_site') {
      setCustomDomainTab('existing');
      const cleaned = cleanExistingDomain(existingDomainInput || (isExisting ? cfg.selectedDomain : ''));
      updateSite({
        domainMode: 'existing_site',
        selectedDomain: cleaned || cfg.selectedDomain,
        freeSubdomain,
        upfrontPaymentRequired: false,
        upfrontPaymentStatus: 'not_required',
        domainReserved: Boolean(cleaned),
        hostingCreated: false,
        enhanceWebsiteId: '',
        enhanceAppId: '',
      });
      onNotify('Connect mode active: keep your existing website and link it with OmniGrow.');
      return;
    }
    setCustomDomainTab((curr) => (curr === 'transfer' ? 'transfer' : 'search'));
    const nextStatus = cfg.upfrontPaymentStatus === 'paid' ? 'paid' : 'pending_upfront';
    updateSite({
      domainMode: 'vanity_domain',
      freeSubdomain,
      upfrontPaymentRequired: true,
      upfrontPaymentStatus: nextStatus,
      hostingFeeYearly: HOSTING_FEES.annual[settings.country],
      hostingFeeMonthly: HOSTING_FEES.monthly[settings.country],
      dnsRecords: buildDefaultDnsRecords(
        cfg.selectedDomain,
        cfg.serverIp,
        cfg.includePortalSubdomain,
        cfg.includeMoodleSubdomain,
        enhanceSubdomainRoot
      ),
    });
    onNotify('Vanity domain selected. Domain registration, setup & hosting must be paid upfront.');
  };

  const handleSelectDomain = (domain: string, price: number) => {
    const dnsRecords = buildDefaultDnsRecords(
      domain,
      cfg.serverIp,
      cfg.includePortalSubdomain,
      cfg.includeMoodleSubdomain,
      enhanceSubdomainRoot
    );
    const nextTotals = calculateVanityUpfrontTotal(price, settings.country, hostingCycle);
    const stillPaid =
      cfg.upfrontPaymentStatus === 'paid' && (cfg.upfrontAmountPaid ?? 0) >= nextTotals.total;
    updateSite({
      domainMode: 'vanity_domain',
      selectedDomain: domain,
      tldPriceYearly: price,
      domainReserved: stillPaid,
      upfrontPaymentRequired: true,
      upfrontPaymentStatus: stillPaid ? 'paid' : 'pending_upfront',
      wpAdminEmail: `admin@${domain}`,
      dnsRecords,
    });
    onNotify(
      stillPaid
        ? `Updated domain to ${domain}. Upfront payment covers this tier.`
        : `Selected ${domain}. Record upfront payment (${formatMoney(
            nextTotals.total,
            settings.country
          )}) to lock in registration & hosting.`
    );
  };

  const handleConfirmUpfrontPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const ref = upfrontRef.trim();
    if (!ref) {
      onNotify('Enter the verified EFT, POS, or cash receipt reference before logging this payment.');
      return;
    }
    const today = todayIso(0);
    const billId = uid('bill');
    const billNum = `BILL-${settings.currentYear}-${String((data.bills?.length ?? 0) + 1).padStart(
      3,
      '0'
    )}`;
    const apRole = getRoleDefinition(settings.sector, settings.activeRole).apRole;

    const expenseBill: PayableBill = {
      id: billId,
      billNumber: billNum,
      supplierName: 'OmniGrow Domains & Hosting',
      supplierInvoiceRef: ref,
      category: 'Domain & hosting',
      description: `Upfront vanity domain (${cfg.selectedDomain}), DNS/SSL setup & ${hostingCycle} hosting`,
      amount: vanityBreakdown.total,
      dueDate: today,
      status: 'paid',
      capturedBy: apRole,
      approvedBy: apRole,
      approvedAt: today,
      isDirectExpense: true,
      payments: [
        {
          id: uid('pay'),
          amount: vanityBreakdown.total,
          method: upfrontMethod,
          reference: ref,
          date: today,
          recordedAt: new Date().toISOString(),
          note: `Upfront domain & ${hostingCycle} hosting payment`,
          posProvider: ['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(upfrontMethod)
            ? upfrontPosProvider
            : undefined,
        },
      ],
      createdAt: today,
    };

    onUpdateData((prev) => {
      const base =
        prev.siteLaunch ??
        createDefaultSiteLaunch(prev.settings.slug, prev.settings.sector, prev.settings.country);
      return {
        ...prev,
        siteLaunch: {
          ...base,
          domainMode: 'vanity_domain',
          domainReserved: true,
          upfrontPaymentRequired: true,
          upfrontPaymentStatus: 'paid',
          upfrontAmountPaid: vanityBreakdown.total,
          upfrontPaymentMethod: upfrontMethod,
          upfrontPaymentRef: ref,
          upfrontPaidAt: today,
          upfrontExpenseBillId: billId,
        },
        bills: [expenseBill, ...(prev.bills ?? [])],
      };
    });

    setShowUpfrontDrawer(false);
    setUpfrontRef('');
    onNotify(
      `Recorded upfront payment (${formatMoney(
        vanityBreakdown.total,
        settings.country
      )}) for ${cfg.selectedDomain} and logged ${billNum} in Expenses & bills.`
    );
  };

  const handleProvisionHosting = async () => {
    if (provisioningSite) return;
    setProvisionError('');
    if (cfg.hostingCreated && cfg.enhanceWebsiteId && !cfg.enhanceWebsiteId.includes('pending')) {
      onNotify(`Enhance website ${cfg.enhanceWebsiteId} is already created for ${activeHost}.`);
      return;
    }
    if (isVanity || isExisting) {
      const msg = isExisting
        ? 'Your existing website stays on its current host. Use OmniGrow Connector sync or link your intake/portal URLs directly.'
        : enhanceSubdomainRoot
          ? `Automatic Enhance site creation only allows subdomains under ${enhanceSubdomainRoot}. Switch to your free subdomain or create the vanity domain directly in Enhance.`
          : 'Automatic Enhance site creation only allows subdomains under the configured subdomain root.';
      setProvisionError(msg);
      onNotify(msg);
      return;
    }
    if (!getAuthToken()) {
      const msg = 'Sign in to your workspace account before creating an Enhance site.';
      setProvisionError(msg);
      onNotify(msg);
      return;
    }

    setProvisioningSite(true);
    try {
      const res = await saasApi.provisionEnhanceSite({
        tenantSlug: settings.slug,
        domain: activeHost,
        phpVersion: cfg.phpVersion,
        sslEnabled: cfg.sslEnabled,
      });
      setEnhanceSubdomainRoot(res.subdomainRoot);
      const dnsRecords = buildDefaultDnsRecords(
        res.domain,
        res.serverIp,
        cfg.includePortalSubdomain,
        cfg.includeMoodleSubdomain,
        res.subdomainRoot
      );
      updateSite({
        freeSubdomain: res.domain,
        selectedDomain: res.domain,
        enhanceOrgId: res.enhanceOrgId,
        enhanceWebsiteId: res.enhanceWebsiteId,
        serverIp: res.serverIp,
        phpVersion: res.phpVersion,
        sslEnabled: res.sslEnabled,
        hostingCreated: true,
        dnsRecords,
        lastRunAt: res.createdAt,
      });
      onNotify(
        `Created ${res.domain} on Enhance.` +
          (res.dkimError ? ` DKIM was not switched on: ${res.dkimError}` : '')
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to create website on Enhance.';
      setProvisionError(msg);
      onNotify(msg);
    } finally {
      setProvisioningSite(false);
    }
  };

  const handleToggleSubdomain = (kind: 'portal' | 'moodle', checked: boolean) => {
    const nextPortal = kind === 'portal' ? checked : cfg.includePortalSubdomain;
    const nextMoodle = kind === 'moodle' ? checked : cfg.includeMoodleSubdomain;
    updateSite({
      includePortalSubdomain: nextPortal,
      includeMoodleSubdomain: nextMoodle,
      dnsRecords: buildDefaultDnsRecords(
        activeHost,
        cfg.serverIp,
        nextPortal,
        nextMoodle,
        enhanceSubdomainRoot
      ),
    });
  };

  const handleServerIpChange = (ip: string) => {
    updateSite({
      serverIp: ip,
      dnsRecords: buildDefaultDnsRecords(
        activeHost,
        ip,
        cfg.includePortalSubdomain,
        cfg.includeMoodleSubdomain,
        enhanceSubdomainRoot
      ),
    });
  };

  const [wpBusy, setWpBusy] = useState(false);
  const [wpResult, setWpResult] = useState<Awaited<ReturnType<typeof saasApi.installWordPress>> | null>(null);
  const [wpError, setWpError] = useState('');
  const handleInstallWordPress = async () => {
    setWpBusy(true);
    setWpError('');
    try {
      const res = await saasApi.installWordPress({
        tenantSlug: settings.slug,
        sector: resolvedCategory,
        plugins: (['woocommerce', 'seo', 'cache'] as const).filter((k) => cfg.plugins[k]),
      });
      // Keep a password already on screen if this was a retry.
      setWpResult((prev) => ({ ...res, login: res.login ?? prev?.login }));
    } catch (err) {
      setWpError(err instanceof Error ? err.message : 'WordPress setup failed.');
    } finally {
      setWpBusy(false);
    }
  };

  const handleRunWordPressDryRun = () => {
    if (needsUpfrontNow) {
      setShowUpfrontDrawer(true);
      onNotify('Upfront domain & hosting payment is required before preparing WordPress.');
      return;
    }
    const now = new Date().toISOString();
    const evt: IntegrationEvent = {
      id: uid('evt'),
      eventType: 'wp.enquiry_received',
      summary: `WordPress blueprint prepared: ${activeHost} with ${selectedTheme.name}`,
      targetAction: 'Run Enhance API + WP-CLI worker script from server-side domain plugin',
      payload: {
        domain: activeHost,
        domainMode,
        sector: settings.sector,
        themeSlug: selectedTheme.slug,
        enhanceOrgId: cfg.hostingCreated ? cfg.enhanceOrgId : undefined,
        enhanceWebsiteId: cfg.hostingCreated ? cfg.enhanceWebsiteId : undefined,
        dryRun: true,
      },
      status: 'queued',
      createdAt: now,
    };

    onUpdateData((prev) => ({
      ...prev,
      siteLaunch: {
        ...(prev.siteLaunch ?? cfg),
        lastRunAt: now,
      },
      integrationEvents: [evt, ...(prev.integrationEvents ?? [])].slice(0, 30),
    }));
    setShowBlueprint(true);
    onNotify(
      `Prepared WordPress + ${selectedTheme.name} blueprint for ${activeHost} (not installed yet).`
    );
  };

  const handleDownloadBlueprint = () => {
    const filename = `omnigrow-enhance-wp-${slugifyBusinessName(activeHost)}.json`;
    downloadTextFile(
      filename,
      JSON.stringify(provisionPayload, null, 2),
      'application/json;charset=utf-8;'
    );
    onNotify(`Downloaded ${filename}`);
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    onNotify(`Copied ${label}.`);
  };

  const addressReady = isExisting
    ? Boolean(savedExistingHost)
    : !isVanity || (cfg.domainReserved && upfrontStatus === 'paid');
  const completedCount = [addressReady, cfg.hostingCreated, cfg.wordpressInstalled].filter(
    Boolean
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Site &amp; domain launch
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Plan your domain, Enhance hosting &amp; DNS, and auto-install WordPress with a{' '}
            {copy.sectorLabel} starter theme.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSitePreview && (
            <button
              type="button"
              onClick={onOpenSitePreview}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Preview full WP site
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              downloadWordPressThemeZip(data, activeVibe)
                .then((name) => onNotify(`Downloaded ${name} (ready for WordPress + WooCommerce).`))
                .catch(() => onNotify('Could not build theme ZIP.'));
            }}
            className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download WP theme (.zip)
          </button>
          <button
            type="button"
            onClick={handleDownloadBlueprint}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Blueprint JSON
          </button>
        </div>
      </div>

      {/* Honest preview notice */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl px-5 py-3.5 text-xs text-[#475569] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span>
          <strong className="text-[#0F172A]">Local provisioning preview:</strong> Domain search,
          Enhance account IDs, and WordPress setup run as a dry-run planner here. Wire the exported
          JSON blueprint into your server-side domain plugin so registrar and Enhance bearer tokens
          never run in the browser.
        </span>
        <span className="font-mono-num text-[#0F5C4D] font-semibold shrink-0">
          {completedCount} / 3 steps staged
        </span>
      </div>

      {/* Default free subdomain, connect existing website, or paid upfront vanity domain */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => handleSwitchMode('subdomain')}
          className={`text-left p-5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
            !isVanity && !isExisting
              ? 'bg-[#EAF3F1]/45 border-[#0F5C4D]'
              : 'bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F5C4D]">Default · Included</span>
            <span className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
              {formatMoney(0, settings.country)} upfront
            </span>
          </div>
          <p className="text-sm font-semibold text-[#0F172A]">Platform subdomain</p>
          <p className="text-xs font-mono-num text-[#475569]">https://{freeSubdomain}</p>
          <p className="text-xs text-[#64748B]">
            Ready immediately with shared SSL hosting and no upfront domain registration or setup fee.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchMode('existing_site')}
          className={`text-left p-5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
            isExisting
              ? 'bg-[#EAF3F1]/45 border-[#0F5C4D]'
              : 'bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F5C4D]">Bring your own · No fee</span>
            <span className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
              {formatMoney(0, settings.country)} upfront
            </span>
          </div>
          <p className="text-sm font-semibold text-[#0F172A]">Connect existing website</p>
          <p className="text-xs font-mono-num text-[#475569] truncate">
            {savedExistingHost ? `https://${savedExistingHost}` : 'your-existing-domain.co.za'}
          </p>
          <p className="text-xs text-[#64748B]">
            Keep your current host and link WordPress via OmniGrow Connector, or link any site to your intake &amp; portal URLs.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchMode('vanity_domain')}
          className={`text-left p-5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
            isVanity
              ? 'bg-[#EAF3F1]/45 border-[#0F5C4D]'
              : 'bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F172A]">Custom · Paid upfront</span>
            <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
              From {formatMoney(vanityBreakdown.total, settings.country)}
            </span>
          </div>
          <p className="text-sm font-semibold text-[#0F172A]">Own vanity domain + hosting</p>
          <p className="text-xs font-mono-num text-[#475569]">
            {hasOwnDomain && isVanity
              ? `https://${cfg.selectedDomain}`
              : `e.g. ${settings.slug}${settings.country === 'UG' ? '.co.ug' : '.co.za'} (optional upgrade)`}
          </p>
          <p className="text-xs text-[#64748B]">
            Domain registration, DNS/SSL setup ({formatMoney(DOMAIN_SETUP_FEE[settings.country], settings.country)}), and managed hosting must be paid upfront before provisioning.
          </p>
        </button>
      </div>

      {/* Step selector tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: 'themes' as StudioStep,
            num: '1',
            title: 'Themes & storefront',
            meta: selectedTheme.name,
            done: true,
            icon: Sparkles,
          },
          {
            id: 'domain' as StudioStep,
            num: '2',
            title: isExisting
              ? 'Connect existing site'
              : isVanity
                ? 'Vanity domain & upfront fee'
                : 'Free subdomain address',
            meta: isExisting
              ? savedExistingHost || 'Enter domain to connect'
              : isVanity
                ? upfrontStatus === 'paid'
                  ? `${cfg.selectedDomain} · Paid`
                  : `${cfg.selectedDomain} · Payment due`
                : freeSubdomain,
            done: addressReady,
            icon: Globe,
          },
          {
            id: 'hosting' as StudioStep,
            num: '3',
            title: 'Hosting & DNS',
            meta: cfg.hostingCreated
              ? `Created · PHP ${cfg.phpVersion}`
              : 'Optional managed hosting',
            done: cfg.hostingCreated,
            icon: Server,
          },
          {
            id: 'wordpress' as StudioStep,
            num: '4',
            title: 'Customize & plugins',
            meta: cfg.wordpressInstalled ? selectedTheme.name : 'Theme studio & export',
            done: cfg.wordpressInstalled,
            icon: Activity,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-white border-[#0F5C4D]'
                  : 'bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    active ? 'text-[#0F5C4D]' : 'text-[#64748B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.title}
                </span>
                {item.done && item.id !== 'themes' && <CheckCircle2 className="w-4 h-4 text-[#0F5C4D]" />}
              </div>
              <p className="text-xs text-[#64748B] mt-1 font-mono-num truncate">{item.meta}</p>
            </button>
          );
        })}
      </div>

      {/* SHOPIFY-STYLE THEMES LIBRARY (DEFAULT VIEW) */}
      {step === 'themes' && (
        <div className="space-y-6">
          {/* Current theme card */}
          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-stretch">
            <div
              className="p-6 md:p-8 flex flex-col justify-between min-h-[240px] border-b lg:border-b-0 lg:border-r border-[#E4E7EC]"
              style={{ backgroundColor: selectedTheme.surfaceHex }}
            >
              <div className="flex items-center justify-between text-xs" style={{ color: selectedTheme.textHex }}>
                <span className="font-semibold tracking-tight">{settings.businessName}</span>
                <span className="opacity-70">{selectedTheme.pages.slice(0, 3).join(' · ')}</span>
              </div>
              <div className="space-y-2.5 py-6">
                <p className="text-[11px] font-medium opacity-75" style={{ color: selectedTheme.textHex }}>
                  {selectedTheme.heroKicker}
                </p>
                <h3
                  className="font-display text-2xl font-semibold tracking-tight max-w-md"
                  style={{ color: selectedTheme.textHex }}
                >
                  {selectedTheme.heroHeading}
                </h3>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span
                    className="inline-block px-3.5 py-1.5 text-xs font-semibold text-white rounded-md"
                    style={{ backgroundColor: selectedTheme.accentHex }}
                  >
                    {selectedTheme.ctaLabel}
                  </span>
                  <span
                    className="inline-block px-3.5 py-1.5 text-xs font-medium rounded-md border border-black/15"
                    style={{ color: selectedTheme.textHex }}
                  >
                    {selectedTheme.secondaryCtaLabel}
                  </span>
                </div>
              </div>
              <p className="text-[11px] opacity-70 font-mono" style={{ color: selectedTheme.textHex }}>
                {displayDomain}
                {!hasOwnDomain && ' · Free OmniGrow link'}
              </p>
            </div>

            <div className="p-6 md:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#0F5C4D]">
                  Current theme · {copy.sectorLabel}
                  {selectedTheme.tierLabel ? ` · ${selectedTheme.tierLabel}` : ''}
                </p>
                <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                  {selectedTheme.name}
                </h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {selectedTheme.description}
                </p>
                <p className="text-xs text-[#64748B] pt-1">
                  {selectedTheme.isOnePage
                    ? 'Single scrolling page: Services · Prices · Stylists · Book'
                    : `Pages: ${selectedTheme.pages.join(' · ')}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('wordpress')}
                  className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Customize
                </button>
                {onOpenSitePreview && (
                  <button
                    type="button"
                    onClick={onOpenSitePreview}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    Preview store
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const filename = await downloadWordPressThemeZip(data, activeVibe);
                      onNotify(`Downloaded theme package: ${filename}`);
                    } catch {
                      onNotify('Could not package theme ZIP. Try again.');
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export ZIP
                </button>
              </div>
            </div>
          </section>

          {/* Theme library grid */}
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">Theme library</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pick a storefront look built for {copy.sectorLabel.toLowerCase()}. Switch anytime without losing your pages or bookings.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {themes.map((t) => {
                const isActive = t.id === selectedTheme.id;
                const sample = t.sampleProducts[0];
                const samplePrice = sample
                  ? formatMoney(settings.country === 'UG' ? sample.priceUgx : sample.priceZar, settings.country)
                  : '';
                const tierMeta = getThemeTierMeta(t);
                const sampleCta = sample?.ctaLabel ?? t.ctaLabel;
                return (
                  <div
                    key={t.id}
                    className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                      isActive ? 'border-[#0F5C4D]' : 'border-[#E4E7EC] hover:border-[#CBD5E1]'
                    }`}
                  >
                    {t.category === 'beauty' ? (
                      <div className="border-b border-[#E4E7EC] overflow-hidden" style={{ backgroundColor: t.surfaceHex }}>
                        <div className="h-28 relative overflow-hidden bg-[#F2F4F7]">
                          <ThemeThumbPhoto
                            src={getSalonThemePhoto(t.id)}
                            alt={t.name}
                            fallbackColor={t.accentHex}
                          />
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold truncate" style={{ color: t.textHex }}>
                              {sample ? sample.name : settings.businessName}
                            </p>
                            <p className="text-[10px] font-mono tabular-nums opacity-70" style={{ color: t.textHex }}>
                              {samplePrice ? `From ${samplePrice}` : tierMeta}
                            </p>
                          </div>
                          <span
                            className="shrink-0 px-2.5 py-1 rounded text-[10px] font-semibold text-white whitespace-nowrap"
                            style={{ backgroundColor: t.accentHex }}
                          >
                            {sampleCta}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="p-4 h-40 flex flex-col justify-between border-b border-[#E4E7EC]"
                        style={{ backgroundColor: t.surfaceHex }}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: t.textHex }}>
                          <span className="font-semibold truncate">{settings.businessName}</span>
                          <span className="opacity-65 shrink-0">{tierMeta}</span>
                        </div>
                        <div className="space-y-1">
                          <p
                            className="font-display text-sm font-semibold leading-snug line-clamp-2"
                            style={{ color: t.textHex }}
                          >
                            {t.heroHeading}
                          </p>
                          {sample && (
                            <p className="text-[10px] opacity-75 truncate" style={{ color: t.textHex }}>
                              {sample.name} · <span className="font-mono tabular-nums">{samplePrice}</span>
                            </p>
                          )}
                        </div>
                        <span
                          className="inline-flex self-start px-2.5 py-1 rounded text-[10px] font-semibold text-white whitespace-nowrap"
                          style={{ backgroundColor: t.accentHex }}
                        >
                          {sampleCta}
                        </span>
                      </div>
                    )}
                    <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#0F172A]">{t.name}</p>
                          {isActive ? (
                            <span className="text-[11px] font-semibold text-[#0F5C4D] shrink-0">Active</span>
                          ) : (
                            <span className="text-[11px] font-medium text-[#64748B] shrink-0">
                              {t.isOnePage ? 'Free' : typeof (settings.country === 'UG' ? t.upgradePriceUgx : t.upgradePriceZar) === 'number'
                                ? `${formatMoney((settings.country === 'UG' ? t.upgradePriceUgx : t.upgradePriceZar) ?? 0, settings.country)}/mo`
                                : tierMeta}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#0F5C4D] font-medium mt-0.5">{tierMeta}</p>
                        <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{t.tagline}</p>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewTheme(t)}
                          className="min-h-[36px] px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSite({ themeId: t.id });
                            onNotify(`Switched active theme to ${t.name}.`);
                          }}
                          className={`flex-1 min-h-[36px] px-3 text-xs font-semibold rounded-lg cursor-pointer ${
                            isActive
                              ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'bg-[#0F5C4D] text-white hover:bg-[#0B4A3E]'
                          }`}
                        >
                          {isActive ? 'Selected' : 'Use theme'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSite({ themeId: t.id });
                            setStep('wordpress');
                          }}
                          className="min-h-[36px] px-3 text-xs font-medium text-[#475569] hover:text-[#0F5C4D] cursor-pointer"
                        >
                          Customize
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Main business link & direct campaign links */}
          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#E4E7EC]">
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Your main business link
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5 max-w-2xl">
                  Share one link on Instagram, WhatsApp, Facebook, or TikTok. It opens your hub for bookings, shop orders, and live packages.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {onOpenEventsWizard && (
                  <button
                    type="button"
                    onClick={onOpenEventsWizard}
                    className="min-h-[38px] px-3.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Events wizard
                  </button>
                )}
                {onOpenPackagesTab && (
                  <button
                    type="button"
                    onClick={onOpenPackagesTab}
                    className="min-h-[38px] px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create or edit packages
                  </button>
                )}
              </div>
            </div>

            {/* Primary hub link */}
            <div className="px-6 py-5 bg-[#F4FAF8] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0F5C4D]">
                  Share everywhere · Bookings, shop &amp; packages
                </p>
                <p className="text-base font-bold font-mono text-[#0F172A] mt-1 break-all">
                  #/checkout/{settings.slug}
                </p>
                <p className="text-xs text-[#475569] mt-0.5">
                  Customers can book an appointment, buy retail products, pay a deposit, or browse your live packages from this one link.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                  className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg"
                >
                  Open hub <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}${window.location.pathname}#/checkout/${encodeURIComponent(settings.slug)}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    onNotify('Copied main business link.');
                  }}
                  className="min-h-[38px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy main link
                </button>
              </div>
            </div>

            {/* Direct campaign links */}
            <div className="divide-y divide-[#F1F5F9]">
              <div className="px-6 py-3 bg-[#F8FAFC]">
                <p className="text-xs font-semibold text-[#475569]">
                  Direct campaign links
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Use these only when a post, ad, or WhatsApp reply should jump straight to one specific action.
                </p>
              </div>

              <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">Direct booking form</p>
                  <p className="text-xs text-[#64748B] font-mono mt-0.5">#/intake/{settings.slug}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`#/intake/${encodeURIComponent(settings.slug)}`}
                    className="min-h-[34px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}${window.location.pathname}#/intake/${encodeURIComponent(settings.slug)}`;
                      navigator.clipboard?.writeText(url).catch(() => {});
                      onNotify('Copied direct booking link.');
                    }}
                    className="min-h-[34px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
              </div>

              {(data.reservationEngine?.packages ?? []).filter((p) => p.active).map((pkg) => (
                <div key={pkg.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{pkg.title}</p>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D] shrink-0">
                        Live package
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {[
                        pkg.location,
                        pkg.dateLabel,
                        `${pkg.services.length} services`,
                        pkg.discountCode ? `Code ${pkg.discountCode}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`#/package/${encodeURIComponent(pkg.slug)}`}
                      className="min-h-[34px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}${window.location.pathname}#/package/${encodeURIComponent(pkg.slug)}`;
                        navigator.clipboard?.writeText(url).catch(() => {});
                        onNotify(`Copied link for ${pkg.title}.`);
                      }}
                      className="min-h-[34px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  </div>
                </div>
              ))}

              {(data.reservationEngine?.packages ?? []).filter((p) => p.active).length === 0 && (
                <div className="px-6 py-4 text-xs text-[#64748B]">
                  No live package links yet. Create a Bridal package or 5-session bundle and switch it to <strong>Live</strong> to get a direct campaign link here.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* STEP 1: UNIFIED CUSTOM DOMAIN CARD (Connect existing | Search & order domain | Transfer in) */}
      {step === 'domain' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden divide-y divide-[#E4E7EC]">
          <div className="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Custom domain: connect or order via{' '}
                  {(domainPricing?.registrarName || 'Domains.co.za').replace(/\s+Reseller$/i, '')}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Keep your free subdomain{' '}
                  <span className="font-mono-num text-[#0F172A]">https://{freeSubdomain}</span>, or connect, search, or transfer a custom domain below.
                </p>
              </div>
              {domainMode !== 'subdomain' ? (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('subdomain')}
                  className="text-xs font-medium text-[#0F5C4D] hover:underline shrink-0 cursor-pointer"
                >
                  Use free subdomain
                </button>
              ) : (
                <span className="text-[11px] font-medium text-[#027A48] bg-[#ECFDF3] border border-[#ABEFC6] px-2 py-1 rounded shrink-0">
                  Free subdomain active
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(
                [
                  { id: 'existing' as const, label: 'Connect existing' },
                  { id: 'search' as const, label: 'Search & order domain' },
                  { id: 'transfer' as const, label: 'Transfer in' },
                ]
              ).map((tab) => {
                const active = customDomainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCustomDomainTab(tab.id);
                      if (tab.id === 'existing') {
                        handleSwitchMode('existing_site');
                      } else if (tab.id === 'search') {
                        if (cfg.domainMode !== 'vanity_domain') handleSwitchMode('vanity_domain');
                      } else if (cfg.domainMode !== 'vanity_domain') {
                        handleSwitchMode('vanity_domain');
                      }
                    }}
                    className={`px-4 py-2.5 text-sm font-semibold rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                        : 'bg-white text-[#0F172A] border-[#E4E7EC] hover:border-[#0F5C4D]/50'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {customDomainTab === 'search' && (
              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="yourbusiness"
                  aria-label="Domain name search"
                  className="flex-1 px-4 py-2.5 text-sm border border-[#E4E7EC] rounded-xl focus:outline-none focus:border-[#0F5C4D] font-mono-num"
                />
                <button
                  type="submit"
                  disabled={liveSearchLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-xl cursor-pointer shrink-0 disabled:opacity-60"
                >
                  {liveSearchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Search
                </button>
              </form>
            )}

            {customDomainTab === 'transfer' && (
              <form onSubmit={handleCheckTransfer} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={transferDomainInput}
                    onChange={(e) => setTransferDomainInput(e.target.value)}
                    placeholder="yourbusiness.co.za"
                    aria-label="Domain to transfer in"
                    className="sm:col-span-6 px-4 py-2.5 text-sm border border-[#E4E7EC] rounded-xl focus:outline-none focus:border-[#0F5C4D] font-mono-num"
                  />
                  <input
                    type="text"
                    value={transferEppInput}
                    onChange={(e) => setTransferEppInput(e.target.value)}
                    placeholder="EPP / auth code (optional for .co.za)"
                    aria-label="EPP authorization code"
                    className="sm:col-span-4 px-4 py-2.5 text-sm border border-[#E4E7EC] rounded-xl focus:outline-none focus:border-[#0F5C4D] font-mono-num"
                  />
                  <button
                    type="submit"
                    disabled={transferLoading}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {transferLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Quote
                  </button>
                </div>
                {transferError ? (
                  <p className="text-xs text-[#B42318] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {transferError}
                  </p>
                ) : null}
                {transferQuote ? (
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A] font-mono-num">
                          {transferQuote.domain}
                        </p>
                        <p className="text-[#64748B] mt-0.5">{transferQuote.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStageTransfer(transferQuote)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer shrink-0"
                      >
                        Start transfer &amp; checkout
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="bg-white border border-[#E4E7EC] rounded-lg p-3">
                        <p className="text-[#64748B]">Transfer-in fee (1 yr)</p>
                        <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-0.5">
                          {formatMoney(transferQuote.transferPriceZar, 'ZA')}
                        </p>
                      </div>
                      <div className="bg-white border border-[#E4E7EC] rounded-lg p-3">
                        <p className="text-[#64748B]">Renewal / yr</p>
                        <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-0.5">
                          {formatMoney(transferQuote.renewalPriceZar, 'ZA')}
                        </p>
                      </div>
                      <div className="bg-white border border-[#E4E7EC] rounded-lg p-3">
                        <p className="text-[#64748B]">Nameservers after transfer</p>
                        <p className="font-mono-num text-[11px] font-semibold text-[#0F172A] mt-0.5 truncate">
                          {transferQuote.ownNameservers.length > 0
                            ? transferQuote.ownNameservers.join(', ')
                            : 'Configured in Super Admin'}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    Unlock the domain at your current registrar before transferring. Most <code className="font-mono-num">.co.za</code> transfers are approved via email confirmation without an EPP code.
                  </p>
                )}
              </form>
            )}
          </div>

          {customDomainTab === 'search' && (
            <div className="p-6 space-y-5 bg-[#FAFBFC]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[#64748B]">
                  {liveSearchError ? (
                    <span className="text-[#B42318]">{liveSearchError}</span>
                  ) : liveSearchResults ? (
                    liveSearchLive ? (
                      <>Live availability via <strong className="text-[#0F172A]">{(domainPricing?.registrarName || 'Domains.co.za').replace(/\s+Reseller$/i, '')}</strong> with reseller markup applied.</>
                    ) : (
                      <>Reseller pricing loaded from Super Admin settings. Add your registrar API key for live WHOIS availability checks.</>
                    )
                  ) : (
                    <>Click <strong className="text-[#0F172A]">Search</strong> to check extensions ({(domainPricing?.extensions ?? ['co.za', 'com', 'net', 'org', 'africa', 'org.za']).join(', ')}).</>
                  )}
                </p>
                <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg w-fit shrink-0 text-xs">
                  {(['annual', 'monthly'] as const).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => updateSite({ hostingCycle: cycle })}
                      className={`px-3 py-1.5 font-medium rounded-md cursor-pointer ${
                        hostingCycle === cycle ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      {cycle === 'annual' ? 'Annual hosting' : 'Monthly hosting'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg bg-white">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-xs text-[#64748B]">
                      <th className="px-4 py-2.5 font-medium">Domain</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium text-right">Reg / yr</th>
                      <th className="px-4 py-2.5 font-medium text-right">Renew / yr</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {(liveSearchResults
                      ? liveSearchResults.map((r) => ({
                          domain: r.domain,
                          price: r.registrationPriceZar,
                          renewal: r.renewalPriceZar,
                          available: r.available !== false,
                          statusLabel:
                            r.available === true
                              ? 'Available'
                              : r.available === false
                                ? 'Taken'
                                : 'Check pending API key',
                          statusCls:
                            r.available === true
                              ? 'text-[#027A48] bg-[#ECFDF3] border-[#ABEFC6]'
                              : r.available === false
                                ? 'text-[#B42318] bg-[#FEF3F2] border-[#FECDCA]'
                                : 'text-[#475569] bg-[#F8FAFC] border-[#E4E7EC]',
                        }))
                      : domainResults.map((r) => ({
                          domain: r.domain,
                          price: r.price,
                          renewal: r.price,
                          available: r.available,
                          statusLabel: r.available ? 'Sample available' : 'Taken (sample)',
                          statusCls: r.available
                            ? 'text-[#027A48] bg-[#ECFDF3] border-[#ABEFC6]'
                            : 'text-[#B54708] bg-[#FFFAEB] border-[#FEDF89]',
                        }))
                    ).map((row) => {
                      const selected = cfg.selectedDomain === row.domain && !cfg.transferRequested;
                      return (
                        <tr key={row.domain} className={selected ? 'bg-[#EAF3F1]/50' : 'bg-white'}>
                          <td className="px-4 py-3 font-mono-num text-[#0F172A] font-medium">
                            {row.domain}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${row.statusCls}`}>
                              {row.statusLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num text-[#0F172A]">
                            {formatMoney(row.price, liveSearchResults ? 'ZA' : settings.country)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num text-[#64748B] text-xs">
                            {formatMoney(row.renewal, liveSearchResults ? 'ZA' : settings.country)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {selected ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D]">
                                <Check className="w-3.5 h-3.5" />
                                Selected
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!row.available}
                                onClick={() => {
                                  updateSite({ transferRequested: false, transferDomain: undefined });
                                  handleSelectDomain(row.domain, row.price);
                                }}
                                className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                                  row.available
                                    ? 'bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] text-[#0F172A] cursor-pointer'
                                    : 'bg-[#F7F8FA] text-[#94A3B8] cursor-not-allowed'
                                }`}
                              >
                                Use domain
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="p-5 rounded-xl bg-white border border-[#E4E7EC] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Upfront domain &amp; hosting checkout ({cfg.selectedDomain})
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Automatically logged in <strong>Expenses &amp; bills</strong> under{' '}
                      <em>Domain &amp; hosting</em> once recorded.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      upfrontStatus === 'paid' ? 'text-[#0F5C4D]' : 'text-[#B45309]'
                    }`}
                  >
                    {upfrontStatus === 'paid' ? 'Paid upfront' : 'Payment required upfront'}
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg p-3">
                    <p className="text-[#64748B]">Domain (1 yr)</p>
                    <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-0.5">
                      {formatMoney(vanityBreakdown.domainYearly, settings.country)}
                    </p>
                  </div>
                  <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg p-3">
                    <p className="text-[#64748B]">
                      Managed hosting ({hostingCycle === 'annual' ? '1 yr' : '1 mo upfront'})
                    </p>
                    <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-0.5">
                      {formatMoney(vanityBreakdown.hostingFee, settings.country)}
                    </p>
                  </div>
                  <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg p-3">
                    <p className="text-[#64748B]">DNS &amp; SSL setup fee</p>
                    <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-0.5">
                      {formatMoney(vanityBreakdown.setupFee, settings.country)}
                    </p>
                  </div>
                  <div className="bg-[#EAF3F1] border border-[#B7DCD4] rounded-lg p-3">
                    <p className="text-[#0F5C4D] font-medium">Total due upfront</p>
                    <p className="font-mono-num text-base font-bold text-[#0F5C4D] mt-0.5">
                      {formatMoney(vanityBreakdown.total, settings.country)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {upfrontStatus === 'paid' ? (
                    <p className="text-xs text-[#0F5C4D] font-mono-num">
                      Paid {formatMoney(cfg.upfrontAmountPaid ?? vanityBreakdown.total, settings.country)} on{' '}
                      {cfg.upfrontPaidAt} · Ref {cfg.upfrontPaymentRef}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('subdomain')}
                      className="text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    >
                      Stay on free subdomain ({freeSubdomain}) instead
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    {needsUpfrontNow && (
                      <button
                        type="button"
                        onClick={() => setShowUpfrontDrawer(true)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Record upfront payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStep('hosting')}
                      className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                    >
                      Next: Enhance hosting &amp; DNS
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {customDomainTab === 'existing' && (
            <div className="divide-y divide-[#E4E7EC]">
          <div className="p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Connect your own domain or subdomain
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Point a root domain (e.g. <span className="font-mono-num">aidonetwork.org</span>) or any subdomain (e.g. <span className="font-mono-num">events.aidonetwork.org</span>) using CNAME / A records — just like Shopify — while keeping your current host and email untouched.
              </p>
            </div>

            <form onSubmit={handleAddCustomDomain} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customHostInput}
                  onChange={(e) => setCustomHostInput(e.target.value)}
                  placeholder="events.aidonetwork.org or aidonetwork.org"
                  className="sm:col-span-6 px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                />
                <select
                  value={customHostTarget}
                  onChange={(e) => setCustomHostTarget(e.target.value as CustomDomainTarget)}
                  className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A]"
                  aria-label="Destination for custom domain"
                >
                  <option value="site">Public website</option>
                  <option value="intake">Intake / booking form</option>
                  <option value="portal">{isSchool ? 'Parent portal' : 'Customer portal'}</option>
                  <option value="wordpress">WordPress Connector site</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <p className="text-[11px] text-[#64748B]">
                CNAME target:{' '}
                <code className="font-mono-num text-[#0F172A] bg-[#F2F4F7] px-1.5 py-0.5 rounded">
                  {cnameTarget}
                </code>
                {platformServerIp ? (
                  <>
                    {' '}· Apex A-record IP:{' '}
                    <code className="font-mono-num text-[#0F172A] bg-[#F2F4F7] px-1.5 py-0.5 rounded">
                      {platformServerIp}
                    </code>
                  </>
                ) : null}
              </p>
            </form>

            {(cfg.customDomains ?? []).length > 0 ? (
              <div className="space-y-3">
                {(() => {
                  const list = cfg.customDomains ?? [];
                  const verifiedCount = list.filter((d) => d.status === 'verified').length;
                  const mismatchCount = list.filter(
                    (d) => d.status === 'mismatch' || d.status === 'error'
                  ).length;
                  const pendingCount = list.filter((d) => d.status === 'pending').length;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[11px]">
                      <div className="flex flex-wrap items-center gap-3 text-[#475569]">
                        <span className="inline-flex items-center gap-1 font-medium text-[#027A48]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {verifiedCount} verified
                        </span>
                        {mismatchCount > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#B42318]">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {mismatchCount} mismatch
                          </span>
                        ) : null}
                        {pendingCount > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#B54708]">
                            <Clock className="w-3.5 h-3.5" />
                            {pendingCount} pending
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-[#475569] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoVerifyDns}
                            onChange={(e) => setAutoVerifyDns(e.target.checked)}
                            className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                          />
                          Auto-check (60s)
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleVerifyAllCustomDomains(false)}
                          disabled={verifyingAllDomains}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0F5C4D] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer disabled:opacity-60"
                        >
                          {verifyingAllDomains ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Verify all
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {(cfg.customDomains ?? []).map((entry) => {
                  const split = splitHostParts(entry.hostname);
                  const isSub = split.isSubdomain;
                  const meta = DOMAIN_STATUS_META[entry.status] ?? DOMAIN_STATUS_META.pending;
                  const dnsRows: Array<{
                    type: string;
                    host: string;
                    value: string;
                    required: boolean;
                    check?: { status: 'verified' | 'mismatch' | 'pending'; observed: string };
                  }> = isSub
                    ? [
                        {
                          type: 'CNAME',
                          host: split.dnsHost,
                          value: cnameTarget,
                          required: true,
                          check: entry.checks?.find((c) => c.type === 'CNAME' && c.host === split.dnsHost),
                        },
                        {
                          type: 'TXT',
                          host: `_omnigrow.${split.dnsHost}`,
                          value: `omnigrow-verify=${entry.verifyToken}`,
                          required: false,
                          check: entry.checks?.find((c) => c.type === 'TXT'),
                        },
                      ]
                    : [
                        {
                          type: 'A',
                          host: '@',
                          value: platformServerIp || 'Set server IP in Super Admin',
                          required: true,
                          check: entry.checks?.find((c) => c.type === 'A' && c.host === '@'),
                        },
                        {
                          type: 'CNAME',
                          host: 'www',
                          value: cnameTarget,
                          required: true,
                          check: entry.checks?.find((c) => c.type === 'CNAME' && c.host === 'www'),
                        },
                        {
                          type: 'TXT',
                          host: '_omnigrow',
                          value: `omnigrow-verify=${entry.verifyToken}`,
                          required: false,
                          check: entry.checks?.find((c) => c.type === 'TXT'),
                        },
                      ];
                  const isChecking = verifyingDomainId === entry.id || verifyingAllDomains;
                  return (
                    <div
                      key={entry.id}
                      className="border border-[#E4E7EC] rounded-xl bg-[#FAFBFC] overflow-hidden"
                    >
                      <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white border-b border-[#E4E7EC]">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Globe className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
                            <span className="text-xs font-semibold text-[#0F172A] font-mono-num break-all">
                              {entry.hostname}
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[#E4E7EC] bg-[#F8FAFC] text-[#475569]">
                              {isSub ? 'Subdomain' : 'Root domain'}
                            </span>
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border ${meta.cls}`}>
                              {entry.status === 'verified' ? (
                                <CheckCircle2 className="w-2.5 h-2.5" />
                              ) : entry.status === 'pending' ? (
                                <Clock className="w-2.5 h-2.5" />
                              ) : (
                                <AlertCircle className="w-2.5 h-2.5" />
                              )}
                              {meta.label}
                            </span>
                          </div>
                          {entry.lastMessage ? (
                            <p className="text-[11px] text-[#64748B] flex items-start gap-1">
                              {entry.status === 'verified' ? (
                                <CheckCircle2 className="w-3 h-3 text-[#027A48] mt-0.5 shrink-0" />
                              ) : entry.status === 'pending' ? (
                                <Clock className="w-3 h-3 text-[#B54708] mt-0.5 shrink-0" />
                              ) : (
                                <AlertCircle className="w-3 h-3 text-[#B42318] mt-0.5 shrink-0" />
                              )}
                              <span>
                                {entry.lastMessage}
                                {entry.lastCheckedAt
                                  ? ` · Checked ${new Date(entry.lastCheckedAt).toLocaleTimeString()}`
                                  : ''}
                              </span>
                            </p>
                          ) : null}
                          {entry.cnameChain && entry.cnameChain.length > 0 ? (
                            <p className="text-[10px] text-[#475569] font-mono-num">
                              CNAME path: {entry.hostname} → {entry.cnameChain.join(' → ')}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={entry.target}
                            onChange={(e) => {
                              const nextTarget = e.target.value as CustomDomainTarget;
                              updateCustomDomains((list) =>
                                list.map((item) =>
                                  item.id === entry.id ? { ...item, target: nextTarget } : item
                                )
                              );
                            }}
                            className="px-2 py-1.5 text-[11px] bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A]"
                            aria-label={`Target for ${entry.hostname}`}
                          >
                            <option value="site">Public website</option>
                            <option value="intake">Intake / booking form</option>
                            <option value="portal">{isSchool ? 'Parent portal' : 'Customer portal'}</option>
                            <option value="wordpress">WordPress Connector</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleVerifyCustomDomain(entry)}
                            disabled={isChecking}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer"
                          >
                            {isChecking ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            Verify DNS
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDiagnoseDomain(entry.hostname)}
                            disabled={diagLoadingHost === entry.hostname}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] disabled:opacity-60 rounded-lg cursor-pointer"
                            title="Run multi-resolver DNS propagation diagnostic"
                          >
                            {diagLoadingHost === entry.hostname ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Activity className="w-3 h-3" />
                            )}
                            Diagnose
                          </button>
                          <a
                            href={getCustomDomainPreviewUrl(entry.target)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#334155] bg-white border border-[#E4E7EC] hover:bg-[#F2F4F7] rounded-lg"
                            title="Preview destination page"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              updateCustomDomains((list) => list.filter((item) => item.id !== entry.id));
                              onNotify(`Removed ${entry.hostname}.`);
                            }}
                            className="p-1.5 text-[#64748B] hover:text-[#B42318] rounded-lg hover:bg-[#FEF3F2] cursor-pointer"
                            title={`Remove ${entry.hostname}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 overflow-x-auto">
                        <table className="w-full text-[11px] border-collapse">
                          <thead>
                            <tr className="text-left text-[#64748B] border-b border-[#E4E7EC]">
                              <th className="py-1.5 pr-3 font-medium">Type</th>
                              <th className="py-1.5 pr-3 font-medium">Host / Name</th>
                              <th className="py-1.5 pr-3 font-medium">Value / Points to</th>
                              <th className="py-1.5 pr-3 font-medium">Status</th>
                              <th className="py-1.5 text-right font-medium">Copy</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2F6]">
                            {dnsRows.map((row) => {
                              const rowStatus = row.check?.status;
                              return (
                                <tr key={`${row.type}-${row.host}`}>
                                  <td className="py-2 pr-3 font-semibold text-[#0F172A] font-mono-num">
                                    {row.type}
                                  </td>
                                  <td className="py-2 pr-3 font-mono-num text-[#334155]">
                                    {row.host}
                                  </td>
                                  <td className="py-2 pr-3 font-mono-num text-[#0F172A] break-all">
                                    {row.value}
                                    {rowStatus === 'mismatch' && row.check?.observed ? (
                                      <span className="block text-[10px] text-[#B42318] font-sans mt-0.5">
                                        Detected: <code className="font-mono-num">{row.check.observed}</code>
                                      </span>
                                    ) : null}
                                  </td>
                                  <td className="py-2 pr-3 whitespace-nowrap">
                                    {rowStatus === 'verified' ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        Verified
                                      </span>
                                    ) : rowStatus === 'mismatch' ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]">
                                        <AlertCircle className="w-2.5 h-2.5" />
                                        Mismatch
                                      </span>
                                    ) : row.required ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]">
                                        <Clock className="w-2.5 h-2.5" />
                                        Pending
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-[#64748B]">Optional</span>
                                    )}
                                  </td>
                                  <td className="py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(row.value).catch(() => {});
                                        onNotify(`Copied ${row.type} value for ${row.host}.`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-[#334155] bg-white border border-[#E4E7EC] hover:bg-[#F2F4F7] rounded cursor-pointer"
                                    >
                                      <Copy className="w-3 h-3" />
                                      Copy
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {!isSub ? (
                          <p className="mt-2 text-[11px] text-[#64748B]">
                            Using Cloudflare or a DNS host with CNAME flattening? You can point <code className="font-mono-num">@</code> as a <code className="font-mono-num">CNAME</code> to <code className="font-mono-num">{cnameTarget}</code> instead of an A record.
                          </p>
                        ) : null}
                      </div>
                      {openDiagHost === entry.hostname && diagResults[entry.hostname]
                        ? renderDiagnosticReport(diagResults[entry.hostname])
                        : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#64748B]">
                No custom domains added yet. Add a subdomain like <span className="font-mono-num text-[#0F172A]">events.aidonetwork.org</span> or your root domain to generate Shopify-style DNS records.
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#0F5C4D]" />
                    One-click DNS propagation diagnostic
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Queries live CNAME and A records across System DNS, Google (8.8.8.8), Cloudflare (1.1.1.1), and Quad9 (9.9.9.9).
                  </p>
                </div>
                {savedExistingHost || cfg.selectedDomain ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = savedExistingHost || cfg.selectedDomain;
                      setDiagHostInput(target);
                      void handleDiagnoseDomain(target);
                    }}
                    disabled={Boolean(diagLoadingHost)}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    Quick-check {savedExistingHost || cfg.selectedDomain}
                  </button>
                ) : null}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleDiagnoseDomain(
                    diagHostInput || savedExistingHost || cfg.selectedDomain || ''
                  );
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={diagHostInput}
                  onChange={(e) => setDiagHostInput(e.target.value)}
                  placeholder={savedExistingHost || 'events.aidonetwork.org'}
                  className="flex-1 px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                />
                <button
                  type="submit"
                  disabled={Boolean(diagLoadingHost)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer shrink-0"
                >
                  {diagLoadingHost ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  Run diagnostic
                </button>
              </form>
              {diagError ? (
                <p className="text-[11px] text-[#B42318]">{diagError}</p>
              ) : null}
              {openDiagHost &&
              diagResults[openDiagHost] &&
              !(cfg.customDomains ?? []).some((d) => d.hostname === openDiagHost)
                ? renderDiagnosticReport(diagResults[openDiagHost])
                : null}
            </div>

            <p className="text-[11px] text-[#64748B]">
              After DNS verifies, automatic HTTPS/SSL certificates for third-party hostnames are issued by your reverse proxy or CDN layer (for example Cloudflare for SaaS, Caddy, or Enhance).
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Or link an existing WordPress site via OmniGrow Connector
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Prefer to leave DNS completely untouched? Enter your WordPress domain below to sync forms, pages, and bookings with the connector plugin.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = cleanExistingDomain(existingDomainInput);
                if (!cleaned || !cleaned.includes('.')) {
                  onNotify('Enter a valid domain or subdomain (e.g. myschool.co.za).');
                  return;
                }
                setExistingDomainInput(cleaned);
                updateSite({
                  domainMode: 'existing_site',
                  selectedDomain: cleaned,
                  domainReserved: true,
                  hostingCreated: false,
                  enhanceWebsiteId: '',
                  enhanceAppId: '',
                  upfrontPaymentRequired: false,
                  upfrontPaymentStatus: 'not_required',
                });
                onNotify(`Saved existing website: ${cleaned}`);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={existingDomainInput}
                onChange={(e) => setExistingDomainInput(e.target.value)}
                placeholder="myschool.co.za or portal.myschool.co.za"
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer shrink-0"
              >
                Save domain
              </button>
            </form>

            <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg space-y-2 text-xs">
              <p className="font-semibold text-[#0F172A]">
                Non-WordPress site? Link directly to your hosted OmniGrow URLs
              </p>
              {[
                {
                  label: 'Public intake form',
                  url: `${window.location.origin}${window.location.pathname}#/intake/${settings.slug}`,
                },
                {
                  label: isSchool ? 'Parent portal' : 'Customer portal',
                  url: `${window.location.origin}${window.location.pathname}#/portal/${isSchool ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}`,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E4E7EC] rounded-lg px-3 py-2"
                >
                  <span className="text-[#475569] font-medium">{item.label}</span>
                  <div className="flex items-center gap-2 min-w-0">
                    <code className="text-[11px] text-[#0F172A] font-mono-num truncate max-w-[260px] sm:max-w-[360px]">
                      {item.url}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(item.url).catch(() => {});
                        onNotify(`Copied ${item.label} link.`);
                      }}
                      className="p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                      title={`Copy ${item.label} URL`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {savedExistingHost ? (
            <WpSyncPanel
              data={data}
              domain={savedExistingHost}
              onSynced={async () => {}}
              onNotify={onNotify}
            />
          ) : (
            <div className="p-5 sm:p-6 text-xs text-[#64748B]">
              Save your existing WordPress domain above to download the OmniGrow Connector plugin and create a sync key for that exact domain.
            </div>
          )}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: ENHANCE HOSTING & DNS */}
      {step === 'hosting' && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Enhance hosting account &amp; DNS
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Configure the site container and DNS records for{' '}
                <span className="font-mono-num text-[#0F172A] font-medium">{activeHost}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleProvisionHosting}
              disabled={provisioningSite || (cfg.hostingCreated && !cfg.enhanceWebsiteId.includes('pending'))}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {provisioningSite ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : cfg.hostingCreated ? (
                <Check className="w-3.5 h-3.5" />
              ) : needsUpfrontNow ? (
                <Lock className="w-3.5 h-3.5" />
              ) : null}
              {provisioningSite
                ? 'Creating site on Enhance…'
                : cfg.hostingCreated && !cfg.enhanceWebsiteId.includes('pending')
                ? 'Site created on Enhance'
                : 'Create Enhance site'}
            </button>
          </div>

          {provisionError && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{provisionError}</span>
            </div>
          )}

          {enhanceConfigured === false && !provisionError && (
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] text-xs text-[#475569]">
              Enhance hosting API is not configured yet. Ask your platform administrator to configure Enhance (base URL, org ID, token, subdomain root, and server IP) in Super Admin settings.
            </div>
          )}

          {needsUpfrontNow && (
            <div className="p-3.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] flex flex-wrap items-center justify-between gap-2">
              <span>
                Upfront payment is required for vanity domain <strong>{cfg.selectedDomain}</strong> +{' '}
                {hostingCycle} hosting before provisioning.
              </span>
              <button
                type="button"
                onClick={() => setShowUpfrontDrawer(true)}
                className="font-semibold underline cursor-pointer"
              >
                Record payment ({formatMoney(vanityBreakdown.total, settings.country)})
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#475569]">Enhance server IP</span>
              <input
                type="text"
                value={cfg.serverIp}
                onChange={(e) => handleServerIpChange(e.target.value)}
                placeholder="Loaded from Enhance settings"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#475569]">PHP version</span>
              <select
                value={cfg.phpVersion}
                onChange={(e) => updateSite({ phpVersion: e.target.value as '8.2' | '8.3' })}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                <option value="8.3">PHP 8.3 (Recommended)</option>
                <option value="8.2">PHP 8.2</option>
              </select>
            </label>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#475569]">Enhance IDs (org / website)</span>
              <div className="px-3 py-2 text-xs bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg font-mono-num text-[#475569] truncate">
                {cfg.hostingCreated && cfg.enhanceWebsiteId && !cfg.enhanceWebsiteId.includes('pending')
                  ? `${cfg.enhanceOrgId} / ${cfg.enhanceWebsiteId}`
                  : 'Not created yet'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#0F172A]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.sslEnabled}
                onChange={(e) => updateSite({ sslEnabled: e.target.checked })}
                className="accent-[#0F5C4D]"
              />
              Auto-issue Let’s Encrypt SSL
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.includePortalSubdomain}
                onChange={(e) => handleToggleSubdomain('portal', e.target.checked)}
                className="accent-[#0F5C4D]"
              />
              Add <span className="font-mono-num">portal.{cfg.selectedDomain}</span> (OmniGrow CRM)
            </label>
            {isSchool && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.includeMoodleSubdomain}
                  onChange={(e) => handleToggleSubdomain('moodle', e.target.checked)}
                  className="accent-[#0F5C4D]"
                />
                Add <span className="font-mono-num">lms.{cfg.selectedDomain}</span> (Moodle)
              </label>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#0F172A]">DNS records to apply</h3>
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    buildDefaultDnsRecords(activeHost, cfg.serverIp, cfg.includePortalSubdomain, cfg.includeMoodleSubdomain, isVanity ? enhanceSubdomainRoot : activeHost.split('.').slice(1).join('.')).map((r) => `${r.type}\t${r.host}\t${r.value}`).join('\n'),
                    'DNS zone rows'
                  )
                }
                className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy all
              </button>
            </div>
            <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                    <th className="px-3.5 py-2 font-medium">Type</th>
                    <th className="px-3.5 py-2 font-medium">Host</th>
                    <th className="px-3.5 py-2 font-medium">Value</th>
                    <th className="px-3.5 py-2 font-medium">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {buildDefaultDnsRecords(activeHost, cfg.serverIp, cfg.includePortalSubdomain, cfg.includeMoodleSubdomain, isVanity ? enhanceSubdomainRoot : activeHost.split('.').slice(1).join('.')).map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-3.5 py-2.5 font-mono-num font-semibold text-[#0F172A]">
                        {rec.type}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono-num text-[#0F172A]">{rec.host}</td>
                      <td className="px-3.5 py-2.5 font-mono-num text-[#475569]">{rec.value}</td>
                      <td className="px-3.5 py-2.5 text-[#64748B]">{rec.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setStep('domain')}
              className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Back to domains
            </button>
            <button
              type="button"
              onClick={() => setStep('wordpress')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Next: WordPress &amp; theme
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: WORDPRESS + THEME */}
      {step === 'wordpress' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left config column */}
            <div className="xl:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Pick a {copy.sectorLabel} starter theme
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Automatically installed after Enhance deploys WordPress core on{' '}
                  <span className="font-mono-num text-[#0F172A]">{displayDomain}</span>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {themes.map((t) => {
                  const active = t.id === selectedTheme.id;
                  const sample = t.sampleProducts[0];
                  const tierMeta = getThemeTierMeta(t);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateSite({ themeId: t.id })}
                      className={`text-left rounded-xl border overflow-hidden transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                          : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      {t.category === 'beauty' ? (
                        <div className="h-20 overflow-hidden bg-[#F2F4F7] border-b border-black/5">
                          <ThemeThumbPhoto
                            src={getSalonThemePhoto(t.id)}
                            alt={t.name}
                            fallbackColor={t.accentHex}
                          />
                        </div>
                      ) : (
                        <div
                          className="h-20 border-b border-black/5 p-2.5 flex flex-col justify-between"
                          style={{ backgroundColor: t.surfaceHex }}
                        >
                          <p className="text-[10px] font-semibold line-clamp-2 leading-tight" style={{ color: t.textHex }}>
                            {t.heroHeading}
                          </p>
                          <span
                            className="inline-flex self-start px-2 py-0.5 rounded text-[9px] font-semibold text-white"
                            style={{ backgroundColor: t.accentHex }}
                          >
                            {sample?.ctaLabel ?? t.ctaLabel}
                          </span>
                        </div>
                      )}
                      <div className="p-3">
                        <p className="text-xs font-semibold text-[#0F172A]">{t.name}</p>
                        <p className="text-[10px] font-medium text-[#0F5C4D] mt-0.5">{tierMeta}</p>
                        <p className="text-[11px] text-[#64748B] mt-1 leading-snug">
                          {sample ? `e.g. ${sample.name}` : t.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-[#475569]">WordPress admin user</span>
                  <input
                    type="text"
                    value={cfg.wpAdminUser}
                    onChange={(e) => updateSite({ wpAdminUser: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-[#475569]">Admin email</span>
                  <input
                    type="email"
                    value={cfg.wpAdminEmail}
                    onChange={(e) => updateSite({ wpAdminEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#0F172A]">Plugins to install</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-start gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.plugins.omnigrowConnector}
                      onChange={(e) =>
                        updateSite({
                          plugins: { ...cfg.plugins, omnigrowConnector: e.target.checked },
                        })
                      }
                      className="mt-0.5 accent-[#0F5C4D]"
                    />
                    <span>
                      <strong className="text-[#0F172A] block">OmniGrow connector</strong>
                      <span className="text-[#64748B]">
                        Embeds [omnigrow_enquiry] &amp; keeps keys server-side
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.plugins.woocommerce}
                      onChange={(e) =>
                        updateSite({
                          plugins: { ...cfg.plugins, woocommerce: e.target.checked },
                        })
                      }
                      className="mt-0.5 accent-[#0F5C4D]"
                    />
                    <span>
                      <strong className="text-[#0F172A] block">WooCommerce</strong>
                      <span className="text-[#64748B]">
                        {isSchool
                          ? 'Once-off uniforms, books & paid courses'
                          : 'Retail products, vouchers & deposits'}
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.plugins.seo}
                      onChange={(e) =>
                        updateSite({ plugins: { ...cfg.plugins, seo: e.target.checked } })
                      }
                      className="mt-0.5 accent-[#0F5C4D]"
                    />
                    <span>
                      <strong className="text-[#0F172A] block">SEO basics (Rank Math)</strong>
                      <span className="text-[#64748B]">Search titles &amp; local business schema</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 p-2.5 border border-[#E4E7EC] rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.plugins.cache}
                      onChange={(e) =>
                        updateSite({ plugins: { ...cfg.plugins, cache: e.target.checked } })
                      }
                      className="mt-0.5 accent-[#0F5C4D]"
                    />
                    <span>
                      <strong className="text-[#0F172A] block">Page caching</strong>
                      <span className="text-[#64748B]">Fast loads on mobile data</span>
                    </span>
                  </label>
                </div>
              </div>

              {wpError && <p className="text-xs text-red-700">{wpError}</p>}
              {wpResult && (
                <div className="text-xs border border-[#E4E7EC] rounded-lg p-3 space-y-1 break-all">
                  <p className="font-semibold">{wpResult.message}</p>
                  {wpResult.login && (
                    <>
                      <p>Sign in: <a className="underline" href={wpResult.login.url} target="_blank" rel="noreferrer">{wpResult.login.url}</a></p>
                      <p>Username: {wpResult.login.username}</p>
                      <p>Password: {wpResult.login.password}</p>
                      <p className="text-red-700">Save this password now. It is shown only once.</p>
                    </>
                  )}
                  {wpResult.warnings.map((w) => <p key={w} className="text-red-700">{w}</p>)}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setStep('hosting')}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Back to hosting
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBlueprint((s) => !s)}
                    className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg cursor-pointer"
                  >
                    {showBlueprint ? 'Hide API & WP-CLI' : 'View API & WP-CLI'}
                  </button>
                  {cfg.hostingCreated && !isVanity && !isExisting && (
                    <button
                      type="button"
                      onClick={handleInstallWordPress}
                      disabled={wpBusy}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {wpBusy ? 'Installing… this can take a few minutes' : 'Install WordPress'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRunWordPressDryRun}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {needsUpfrontNow ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {needsUpfrontNow
                      ? `Log manual payment (${formatMoney(vanityBreakdown.total, settings.country)})`
                      : 'Preview WP-CLI & API plan'}
                  </button>
                </div>
              </div>
            </div>

            {/* Right live preview column */}
            <div className="xl:col-span-5 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                <span className="font-mono-num truncate">https://{activeHost}</span>
                {onOpenSitePreview ? (
                  <button
                    type="button"
                    onClick={onOpenSitePreview}
                    className="inline-flex items-center gap-1 shrink-0 font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open full page
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <ExternalLink className="w-3 h-3" />
                    Theme preview
                  </span>
                )}
              </div>

              <div className="p-5 space-y-4" style={{ backgroundColor: selectedTheme.surfaceHex }}>
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="font-display text-sm font-bold truncate"
                    style={{ color: selectedTheme.textHex }}
                  >
                    {settings.businessName}
                  </span>
                  <span className="text-[10px] text-[#475569] shrink-0">
                    WhatsApp {settings.whatsappNumber}
                  </span>
                </div>

                <div className="space-y-2 py-2">
                  <h3
                    className="font-display text-lg font-bold leading-snug"
                    style={{ color: selectedTheme.textHex }}
                  >
                    {selectedTheme.heroHeading}
                  </h3>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {selectedTheme.heroSubheading}
                  </p>
                  <div className="pt-1">
                    <span
                      className="inline-block px-3.5 py-1.5 text-[11px] font-semibold text-white rounded-md"
                      style={{ backgroundColor: selectedTheme.accentHex }}
                    >
                      {selectedTheme.ctaLabel}
                    </span>
                  </div>
                </div>

                {/* Real workspace items preview */}
                <div className="bg-white border border-[#E4E7EC] rounded-lg p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold text-[#0F172A]">
                    {isSchool ? 'Fee plans (from workspace)' : 'Popular services (from workspace)'}
                  </p>
                  <div className="divide-y divide-[#F1F5F9]">
                    {isSchool
                      ? data.feePlans.slice(0, 3).map((fp) => (
                          <div
                            key={fp.id}
                            className="py-1.5 flex items-center justify-between text-xs"
                          >
                            <span className="text-[#334155] truncate">{fp.name}</span>
                            <span className="font-mono-num text-[#0F172A] shrink-0">
                              {formatMoney(fp.amount, settings.country)} / {fp.cadence ?? 'term'}
                            </span>
                          </div>
                        ))
                      : data.services.slice(0, 3).map((svc) => (
                          <div
                            key={svc.id}
                            className="py-1.5 flex items-center justify-between text-xs"
                          >
                            <span className="text-[#334155] truncate">
                              {svc.name} ({svc.durationMinutes} min)
                            </span>
                            <span className="font-mono-num text-[#0F172A] shrink-0">
                              {formatMoney(svc.price, settings.country)}
                            </span>
                          </div>
                        ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-[#64748B]">Auto-created pages</p>
                  <p className="text-[11px] text-[#475569]">{selectedTheme.pages.join(' · ')}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Enhance API + WP-CLI developer blueprint */}
          {(showBlueprint || cfg.wordpressInstalled) && (
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Enhance API sequence &amp; WP-CLI theme installer
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Enhance handles site &amp; WordPress install plus theme activation/update;
                    custom starter ZIPs and page seeding finish cleanly via WP-CLI on the server.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText(wpCliScript, 'WP-CLI script')}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy WP-CLI
                </button>
              </div>

              <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-3.5 py-2 font-medium">#</th>
                      <th className="px-3.5 py-2 font-medium">Step</th>
                      <th className="px-3.5 py-2 font-medium">Enhance endpoint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {provisionPayload.steps.map((s) => (
                      <tr key={s.step}>
                        <td className="px-3.5 py-2.5 font-mono-num text-[#64748B]">{s.step}</td>
                        <td className="px-3.5 py-2.5 text-[#0F172A] font-medium">{s.name}</td>
                        <td className="px-3.5 py-2.5 font-mono-num text-[#475569]">
                          <span className="font-semibold text-[#0F5C4D] mr-1.5">{s.method}</span>
                          {s.endpoint}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <pre className="p-4 rounded-lg bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono-num overflow-x-auto leading-relaxed">
                {wpCliScript}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Installable WordPress + WooCommerce Theme Package Studio */}
      <WpThemeStudioPanel data={data} onNotify={onNotify} onVibeChange={setActiveVibe} />

      {/* Automated Self-Hosted Open-Source Documentation Hosting on Enhance */}
      <SelfHostedDocsPanel data={data} onNotify={onNotify} />

      {/* Slide-over: Upfront Vanity Domain & Hosting Payment */}
      {showUpfrontDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25 backdrop-blur-[2px]"
          onClick={() => setShowUpfrontDrawer(false)}
        >
          <form
            onSubmit={handleConfirmUpfrontPayment}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] shadow-2xl p-6 space-y-5 overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Record manual upfront payment
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5 font-mono-num">
                  {cfg.selectedDomain} · {hostingCycle} hosting · No card charged here
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUpfrontDrawer(false)}
                aria-label="Close drawer"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Domain registration (1 yr)</span>
                <span className="font-mono-num text-[#0F172A]">
                  {formatMoney(vanityBreakdown.domainYearly, settings.country)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Managed hosting ({hostingCycle})</span>
                <span className="font-mono-num text-[#0F172A]">
                  {formatMoney(vanityBreakdown.hostingFee, settings.country)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">DNS &amp; SSL setup fee</span>
                <span className="font-mono-num text-[#0F172A]">
                  {formatMoney(vanityBreakdown.setupFee, settings.country)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E4E7EC] flex justify-between font-semibold text-sm">
                <span className="text-[#0F172A]">Total due upfront</span>
                <span className="font-mono-num text-[#0F5C4D]">
                  {formatMoney(vanityBreakdown.total, settings.country)}
                </span>
              </div>
            </div>

            <label className="block text-xs font-medium text-[#475569]">
              Payment method
              <select
                value={upfrontMethod}
                onChange={(e) => setUpfrontMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full h-10 px-3 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
              >
                {profile.paymentMethods.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>

            {['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(upfrontMethod) && (
              <label className="block text-xs font-medium text-[#475569]">
                POS / payment provider
                <select
                  value={upfrontPosProvider}
                  onChange={(e) => setUpfrontPosProvider(e.target.value)}
                  className="mt-1 w-full h-10 px-3 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                >
                  {POS_PROVIDER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs font-medium text-[#475569]">
              Verified payment reference (required)
              <input
                required
                value={upfrontRef}
                onChange={(e) => setUpfrontRef(e.target.value)}
                placeholder="e.g. EFT-DOM-412 or YOCO-8901"
                className="mt-1 w-full h-10 px-3 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>

            <p className="text-[11px] text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-3 py-2">
              This form does not charge a card or gateway. Only use it after receiving real EFT, POS, or cash payment — it logs a manual paid entry in <strong>Expenses &amp; bills</strong>.
            </p>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
              <button
                type="button"
                onClick={() => setShowUpfrontDrawer(false)}
                className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Log {formatMoney(vanityBreakdown.total, settings.country)} manual payment
              </button>
            </div>
          </form>
        </div>
      )}

      {previewTheme && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewTheme.name}`}
          onClick={() => setPreviewTheme(null)}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E4E7EC]"
          >
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E4E7EC]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  {previewTheme.name}
                </h3>
                <p className="text-xs font-medium text-[#0F5C4D] mt-0.5">
                  {getThemeTierMeta(previewTheme)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTheme(null)}
                aria-label="Close preview"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div
                className="rounded-xl border border-[#E4E7EC] overflow-hidden"
                style={{ backgroundColor: previewTheme.surfaceHex }}
              >
                {previewTheme.category === 'beauty' && (
                  <div className="h-44 overflow-hidden bg-[#F2F4F7]">
                    <ThemeThumbPhoto
                      src={getSalonThemePhoto(previewTheme.id)}
                      alt={previewTheme.name}
                      fallbackColor={previewTheme.accentHex}
                    />
                  </div>
                )}
                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: previewTheme.textHex }}>
                    <span className="font-semibold">{settings.businessName}</span>
                    <span className="opacity-70">{previewTheme.pages.join(' · ')}</span>
                  </div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: previewTheme.accentHex }}>
                    {previewTheme.heroKicker}
                  </p>
                  <h4 className="font-display text-xl font-bold leading-snug" style={{ color: previewTheme.textHex }}>
                    {previewTheme.heroHeading}
                  </h4>
                  <p className="text-xs leading-relaxed opacity-80" style={{ color: previewTheme.textHex }}>
                    {previewTheme.heroSubheading}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <span
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: previewTheme.accentHex }}
                    >
                      {previewTheme.ctaLabel}
                    </span>
                    <span
                      className="px-3.5 py-2 rounded-lg text-xs font-medium border bg-white/80"
                      style={{ color: previewTheme.textHex, borderColor: '#CBD5E1' }}
                    >
                      {previewTheme.secondaryCtaLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Sample items &amp; actions
                </p>
                <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl overflow-hidden">
                  {previewTheme.sampleProducts.map((item) => (
                    <div key={item.name} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A] truncate">{item.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {item.category}
                          {item.kind ? ` · ${item.kind.charAt(0).toUpperCase() + item.kind.slice(1)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-mono font-semibold text-[#0F172A] tabular-nums">
                          {formatMoney(settings.country === 'UG' ? item.priceUgx : item.priceZar, settings.country)}
                        </span>
                        <span
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap"
                          style={{ backgroundColor: previewTheme.accentHex }}
                        >
                          {item.ctaLabel ?? previewTheme.ctaLabel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  {previewTheme.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-4 border-t border-[#E4E7EC] bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setPreviewTheme(null)}
                className="min-h-[38px] px-4 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSite({ themeId: previewTheme.id });
                  setPreviewTheme(null);
                  setStep('wordpress');
                }}
                className="min-h-[38px] px-4 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Use &amp; customize
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSite({ themeId: previewTheme.id });
                  onNotify(`Switched active theme to ${previewTheme.name}.`);
                  setPreviewTheme(null);
                }}
                className="min-h-[38px] px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                {previewTheme.id === selectedTheme.id ? 'Selected theme' : 'Use theme'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
