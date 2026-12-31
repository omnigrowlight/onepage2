import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Database,
  ExternalLink,
  GitBranch,
  Globe,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DocsBillingCycle,
  DocsBlueprintResponse,
  DocsEngineCatalogItem,
  DocsEngineKey,
  DocsHostingCatalogResponse,
  DocsHostingInstanceSummary,
  DocsInstanceAction,
} from '../types/docsHosting';
import type { OmniGrowData } from '../types/omnigrow';
import { saasApi } from '../utils/saasApi';

interface SelfHostedDocsPanelProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

function formatCurrency(amount: number, currency: 'ZAR' | 'UGX'): string {
  if (currency === 'UGX') {
    return `UGX ${Math.round(amount).toLocaleString('en-ZA')}`;
  }
  return `R${Math.round(amount).toLocaleString('en-ZA')}`;
}

function statusBadgeStyle(status: DocsHostingInstanceSummary['status']): string {
  switch (status) {
    case 'active':
      return 'bg-[#EAF3F1] text-[#0F5C4D] border-[#B7DCD4]';
    case 'staged':
      return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
    case 'degraded':
      return 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
    case 'suspended':
      return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
    case 'deprovisioned':
      return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
    default:
      return 'bg-[#F7F8FA] text-[#475569] border-[#E4E7EC]';
  }
}

export function SelfHostedDocsPanel({ data, onNotify }: SelfHostedDocsPanelProps) {
  const { settings } = data;
  const currency: 'ZAR' | 'UGX' = settings.country === 'UG' ? 'UGX' : 'ZAR';
  const normalizeRootDomain = (value: string) =>
    value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');

  const mainSiteDomain = normalizeRootDomain(
    data.siteLaunch?.domainMode === 'vanity_domain' ||
      data.siteLaunch?.domainMode === 'existing_site'
      ? data.siteLaunch.selectedDomain
      : data.siteLaunch?.freeSubdomain || `${settings.slug}.omnigrow365.com`
  );
  const defaultParentDomain = normalizeRootDomain(
    data.siteLaunch?.domainMode === 'vanity_domain' ||
      data.siteLaunch?.domainMode === 'existing_site'
      ? data.siteLaunch.selectedDomain
      : `${settings.slug}.${settings.country === 'UG' ? 'co.ug' : 'co.za'}`
  );

  const [catalog, setCatalog] = useState<DocsHostingCatalogResponse | null>(null);
  const [instances, setInstances] = useState<DocsHostingInstanceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const [selectedEngine, setSelectedEngine] = useState<DocsEngineKey>('bookstack');
  const [subdomainPrefix, setSubdomainPrefix] = useState('docs');
  const [parentDomain, setParentDomain] = useState(defaultParentDomain);

  useEffect(() => {
    setParentDomain(defaultParentDomain);
  }, [defaultParentDomain]);
  const [billingCycle, setBillingCycle] = useState<DocsBillingCycle>('monthly');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [githubBranch, setGithubBranch] = useState('main');
  const [sslEnabled, setSslEnabled] = useState(true);
  const [note, setNote] = useState('');

  const [provisioning, setProvisioning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeprovisionId, setConfirmDeprovisionId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [blueprint, setBlueprint] = useState<DocsBlueprintResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cat, list] = await Promise.all([
        saasApi.getDocsHostingCatalog(),
        saasApi.listDocsHostingInstances(settings.slug),
      ]);
      setCatalog(cat);
      setInstances(list.instances);
      setAuthRequired(false);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        setAuthRequired(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load self-hosted docs options.');
      }
    } finally {
      setLoading(false);
    }
  }, [settings.slug]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeEngine: DocsEngineCatalogItem | undefined = useMemo(
    () => catalog?.engines.find((e) => e.key === selectedEngine) ?? catalog?.engines[0],
    [catalog, selectedEngine]
  );

  const handleSelectEngine = (engine: DocsEngineCatalogItem) => {
    setSelectedEngine(engine.key);
    setSubdomainPrefix(engine.recommendedSubdomainPrefix);
    setGithubRepoUrl(engine.defaultRepoUrl ?? '');
    setGithubBranch(engine.defaultBranch ?? 'main');
    setErrorMsg(null);
  };

  const recurringFee = activeEngine
    ? billingCycle === 'annual'
      ? currency === 'UGX'
        ? activeEngine.annualFeeUgx
        : activeEngine.annualFeeZar
      : currency === 'UGX'
        ? activeEngine.monthlyFeeUgx
        : activeEngine.monthlyFeeZar
    : 0;
  const setupFee = activeEngine
    ? currency === 'UGX'
      ? activeEngine.setupFeeUgx
      : activeEngine.setupFeeZar
    : 0;

  const cleanPrefix = subdomainPrefix.trim().toLowerCase();
  const cleanParent = normalizeRootDomain(parentDomain);
  const fullTargetHost = cleanPrefix ? `${cleanPrefix}.${cleanParent}` : cleanParent;
  const collidesWithMainSite = Boolean(
    cleanPrefix === 'www' ||
      !cleanPrefix ||
      (mainSiteDomain &&
        (fullTargetHost === mainSiteDomain || fullTargetHost === `www.${mainSiteDomain}`))
  );
  const suggestedPrefix = activeEngine?.recommendedSubdomainPrefix || 'docs';

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngine) return;
    setErrorMsg(null);
    setProvisioning(true);
    try {
      const res = await saasApi.provisionDocsHosting({
        tenantSlug: settings.slug,
        businessName: settings.businessName,
        engineKey: activeEngine.key,
        subdomainPrefix: cleanPrefix,
        parentDomain: cleanParent,
        mainWebsiteDomain: mainSiteDomain,
        mainWebsiteId:
          data.siteLaunch?.enhanceWebsiteId && !data.siteLaunch.enhanceWebsiteId.startsWith('web_pending')
            ? data.siteLaunch.enhanceWebsiteId
            : undefined,
        githubRepoUrl: activeEngine.usesGithubDeploy ? githubRepoUrl.trim() : undefined,
        githubBranch: activeEngine.usesGithubDeploy ? githubBranch.trim() || 'main' : undefined,
        billingCycle,
        currency,
        sslEnabled,
        note: note.trim() || undefined,
      });
      setInstances((prev) => [res.instance, ...prev]);
      setExpandedId(res.instance.id);
      setNote('');
      onNotify(
        res.hostingFeeRecorded
          ? `${activeEngine.name} automated on ${res.instance.subdomain} and hosting fee recorded in Metered billing.`
          : res.message
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Provisioning failed.';
      setErrorMsg(msg);
      onNotify(msg);
    } finally {
      setProvisioning(false);
    }
  };

  const handleAction = async (id: string, action: DocsInstanceAction) => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await saasApi.runDocsHostingAction(id, action);
      setInstances((prev) => prev.map((i) => (i.id === id ? res.instance : i)));
      setConfirmDeprovisionId(null);
      onNotify(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setErrorMsg(msg);
      onNotify(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenBlueprint = async (id: string) => {
    try {
      const bp = await saasApi.getDocsHostingBlueprint(id);
      setBlueprint(bp);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load Enhance API blueprint.');
    }
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Server className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Self-hosted open-source documentation (Enhance)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Automate a dedicated docs website inside your customer’s Enhance panel and bill a managed hosting fee.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {catalog && (
            <span
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full border ${
                catalog.enhance.enabled && catalog.enhance.hasApiToken
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] border-[#B7DCD4]'
                  : 'bg-[#F7F8FA] text-[#475569] border-[#E4E7EC]'
              }`}
            >
              {catalog.enhance.enabled && catalog.enhance.hasApiToken
                ? `Live · ${catalog.enhance.baseUrlHost || 'Enhance API'}`
                : 'Blueprint staging mode'}
            </span>
          )}
          <a
            href="https://apidocs.enhance.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1"
          >
            Enhance API
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {/* Live Enhance website-isolation status (only warns when an actual conflict exists) */}
        {collidesWithMainSite ? (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#991B1B]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Target overlaps your main website ({mainSiteDomain || cleanParent})
                </p>
                <p className="leading-relaxed">
                  Enhance blocks GitHub deployment on websites that already have apps installed (such as WordPress).
                  Pick a separate, app-free subdomain so your main site stays untouched.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubdomainPrefix(suggestedPrefix);
                setParentDomain(defaultParentDomain);
                setErrorMsg(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg shrink-0 cursor-pointer"
            >
              Use {suggestedPrefix}.{defaultParentDomain}
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-[#EAF3F1]/60 border border-[#C6DDD7] flex items-start gap-2.5 text-xs text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[#0F5C4D]">Isolated app-free target:</strong>{' '}
              <span className="font-mono-num font-semibold">{fullTargetHost}</span> is separated from your main site (
              <span className="font-mono-num">{mainSiteDomain || cleanParent}</span>), so WordPress stays untouched and{' '}
              {activeEngine?.usesGithubDeploy
                ? 'automated GitHub deploys work without Enhance app-conflict blocks.'
                : 'docs deploy cleanly in their own Enhance container.'}
            </p>
          </div>
        )}

        {authRequired ? (
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] flex items-center gap-3 text-xs text-[#475569]">
            <Lock className="w-4 h-4 text-[#64748B] shrink-0" />
            <span>
              Sign in through the OmniGrow SaaS account gate to provision automated Enhance documentation sites and record hosting fees.
            </span>
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-xs text-[#64748B]">Loading documentation hosting engines…</div>
        ) : (
          <>
            {/* Engine selector */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  1. Choose an open-source documentation engine
                </h3>
                <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg text-xs">
                  {(['monthly', 'annual'] as const).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => setBillingCycle(cycle)}
                      className={`px-3 py-1 font-medium rounded-md cursor-pointer ${
                        billingCycle === cycle ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      {cycle === 'monthly' ? 'Monthly fee' : 'Annual (2 mo free)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {catalog?.engines.map((engine) => {
                  const active = activeEngine?.key === engine.key;
                  const price =
                    billingCycle === 'annual'
                      ? currency === 'UGX'
                        ? engine.annualFeeUgx
                        : engine.annualFeeZar
                      : currency === 'UGX'
                        ? engine.monthlyFeeUgx
                        : engine.monthlyFeeZar;
                  return (
                    <button
                      key={engine.key}
                      type="button"
                      onClick={() => handleSelectEngine(engine)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        active
                          ? 'border-[#0F5C4D] bg-[#EAF3F1]/40'
                          : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#0F172A]">{engine.name}</p>
                          <p className="text-[11px] text-[#0F5C4D] font-medium">{engine.shortTag}</p>
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-[#0F172A] shrink-0">
                          {formatCurrency(price, currency)}
                          <span className="font-normal text-[#64748B]">
                            /{billingCycle === 'annual' ? 'yr' : 'mo'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed">{engine.summary}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#64748B]">
                        {engine.usesGithubDeploy ? (
                          <span className="inline-flex items-center gap-1 text-[#0F5C4D]">
                            <GitBranch className="w-3 h-3" />
                            GitHub deploy
                          </span>
                        ) : engine.needsMysql ? (
                          <span className="inline-flex items-center gap-1">
                            <Database className="w-3 h-3" />
                            Isolated MySQL
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            Flat-file PHP
                          </span>
                        )}
                        {engine.enhanceSupport === 'container_note' && (
                          <span className="text-[#B45309] font-medium">Needs Node/Docker node</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Provisioning form */}
            {activeEngine && (
              <form
                onSubmit={handleProvision}
                className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#0F172A]">
                      2. Automate isolated subdomain &amp; hosting fee — {activeEngine.name}
                    </h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{activeEngine.requirementsNote}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-num text-sm font-bold text-[#0F5C4D]">
                      {formatCurrency(recurringFee, currency)} / {billingCycle === 'annual' ? 'yr' : 'mo'}
                    </p>
                    <p className="font-mono-num text-[11px] text-[#64748B]">
                      + {formatCurrency(setupFee, currency)} once-off setup
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475569]">Subdomain prefix</span>
                    <input
                      type="text"
                      required
                      value={subdomainPrefix}
                      onChange={(e) => setSubdomainPrefix(e.target.value.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase())}
                      placeholder="docs"
                      className="w-full h-9 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-xs font-medium text-[#475569]">Parent domain</span>
                    <input
                      type="text"
                      required
                      value={parentDomain}
                      onChange={(e) => setParentDomain(e.target.value.trim().toLowerCase())}
                      placeholder="yourschool.co.za"
                      className="w-full h-9 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                </div>

                {activeEngine.usesGithubDeploy && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 md:col-span-2">
                      <span className="text-xs font-medium text-[#475569]">
                        Public GitHub / GitLab repository URL
                      </span>
                      <input
                        type="url"
                        required
                        value={githubRepoUrl}
                        onChange={(e) => setGithubRepoUrl(e.target.value)}
                        placeholder={activeEngine.defaultRepoUrl || 'https://github.com/org/docs'}
                        className="w-full h-9 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-[#475569]">Branch</span>
                      <input
                        type="text"
                        required
                        value={githubBranch}
                        onChange={(e) => setGithubBranch(e.target.value)}
                        placeholder="main"
                        className="w-full h-9 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                      />
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475569]">Internal note (optional)</span>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Parent & staff SOP portal for Term 1"
                      className="w-full h-9 px-3 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sslEnabled}
                      onChange={(e) => setSslEnabled(e.target.checked)}
                      className="accent-[#0F5C4D]"
                    />
                    Auto-issue Let’s Encrypt SSL for <span className="font-mono-num">{fullTargetHost}</span>
                  </label>
                </div>

                {collidesWithMainSite && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium">
                    <span>
                      Choose a separate subdomain prefix (not blank or <span className="font-mono-num">www</span>) so{' '}
                      {mainSiteDomain || cleanParent} stays protected.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSubdomainPrefix(suggestedPrefix);
                        setParentDomain(defaultParentDomain);
                      }}
                      className="text-[#0F5C4D] font-semibold underline cursor-pointer shrink-0"
                    >
                      Fix to {suggestedPrefix}.{defaultParentDomain}
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E7EC]">
                  <p className="text-[11px] text-[#64748B]">
                    Target: <span className="font-mono-num font-semibold text-[#0F172A]">https://{fullTargetHost}</span>{' '}
                    · Automatically logs hosting fee under <strong>APIs &amp; gateways → Metered billing</strong>.
                  </p>
                  <button
                    type="submit"
                    disabled={provisioning || collidesWithMainSite}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {provisioning ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    {provisioning ? 'Provisioning…' : `Provision ${activeEngine.name}`}
                  </button>
                </div>
              </form>
            )}

            {/* Provisioned instances */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Provisioned documentation sites ({instances.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="text-xs font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh
                </button>
              </div>

              {instances.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-[#CBD5E1] text-center text-xs text-[#64748B]">
                  No self-hosted documentation sites provisioned yet. Pick an engine above to launch an isolated{' '}
                  <span className="font-mono-num">docs.{parentDomain || 'yourdomain.co.za'}</span> website.
                </div>
              ) : (
                <div className="space-y-3">
                  {instances.map((inst) => {
                    const expanded = expandedId === inst.id;
                    const busy = busyId === inst.id;
                    const confirmingDelete = confirmDeprovisionId === inst.id;
                    return (
                      <div
                        key={inst.id}
                        className="border border-[#E4E7EC] rounded-xl overflow-hidden bg-white"
                      >
                        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#0F172A]">
                                {inst.engineName}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium rounded-full border ${statusBadgeStyle(
                                  inst.status
                                )}`}
                              >
                                {inst.status}
                              </span>
                              <span className="text-[11px] text-[#64748B] font-mono-num">
                                {inst.deliveryMode === 'enhance_live' ? 'Live Enhance API' : 'Staged blueprint'}
                              </span>
                            </div>
                            <p className="text-xs font-mono-num text-[#0F5C4D] truncate">
                              {inst.fullUrl}
                              <span className="text-[#64748B] ml-2">
                                · Website ID: {inst.enhanceWebsiteId}
                              </span>
                            </p>
                            <p className="text-xs text-[#475569]">{inst.statusMessage}</p>
                            <p className="text-[11px] text-[#64748B] font-mono-num">
                              Hosting fee: {formatCurrency(inst.feeAmount, inst.currency)}/{inst.billingCycle === 'annual' ? 'yr' : 'mo'}
                              {inst.nextBillingDate && inst.status !== 'deprovisioned'
                                ? ` · Next bill ${inst.nextBillingDate}`
                                : ''}
                              {inst.enhanceMysqlDbName ? ` · MySQL: ${inst.enhanceMysqlDbName}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleOpenBlueprint(inst.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Code2 className="w-3.5 h-3.5 text-[#0F5C4D]" />
                              API blueprint
                            </button>

                            {inst.status !== 'deprovisioned' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleAction(inst.id, inst.githubRepoUrl ? 'sync' : 'retry')
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                                  {inst.githubRepoUrl ? 'Sync repo' : 'Retry'}
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleAction(
                                      inst.id,
                                      inst.status === 'suspended' ? 'resume' : 'suspend'
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  {inst.status === 'suspended' ? (
                                    <>
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      Resume
                                    </>
                                  ) : (
                                    <>
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      Suspend
                                    </>
                                  )}
                                </button>

                                {confirmingDelete ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleAction(inst.id, 'deprovision')}
                                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                                    >
                                      Confirm remove
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeprovisionId(null)}
                                      className="px-2 py-1.5 text-xs text-[#64748B] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeprovisionId(inst.id)}
                                    className="px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Remove
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : inst.id)}
                              className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                              aria-label="Toggle provisioning steps"
                            >
                              {expanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="px-4 py-3.5 bg-[#FAFAFA] border-t border-[#E4E7EC] space-y-2">
                            <p className="text-[11px] font-semibold text-[#0F172A]">
                              Automated Enhance API provisioning timeline
                            </p>
                            <div className="space-y-1.5">
                              {inst.steps.map((step) => (
                                <div
                                  key={`${inst.id}-${step.order}-${step.key}`}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-1.5 border-b border-[#E4E7EC] last:border-b-0"
                                >
                                  <div className="flex items-start gap-2 min-w-0">
                                    {step.status === 'completed' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0 mt-0.5" />
                                    ) : step.status === 'failed' ? (
                                      <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                                    )}
                                    <div className="min-w-0">
                                      <span className="font-medium text-[#0F172A]">
                                        {step.order}. {step.label}
                                      </span>
                                      <p className="text-[11px] text-[#64748B]">{step.detail}</p>
                                    </div>
                                  </div>
                                  <span className="text-[11px] font-mono-num text-[#475569] shrink-0">
                                    {step.method} {step.endpoint}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Blueprint modal (no secrets returned) */}
      {blueprint && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setBlueprint(null)}
        >
          <div
            className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Enhance API blueprint — {blueprint.subdomain}
                </h3>
                <p className="text-xs text-[#64748B]">{blueprint.note}</p>
              </div>
              <button
                type="button"
                onClick={() => setBlueprint(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close blueprint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0F172A]">Enhance REST API sequence</p>
                <pre className="p-3.5 rounded-lg bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono-num overflow-x-auto">
                  {JSON.stringify(blueprint.apiSequence, null, 2)}
                </pre>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0F172A]">Environment template (secrets masked)</p>
                <pre className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-[#334155] text-[11px] font-mono-num overflow-x-auto">
                  {JSON.stringify(blueprint.envTemplate, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
