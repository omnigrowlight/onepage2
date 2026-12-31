import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  CreditCard,
  ExternalLink,
  Fingerprint,
  Gauge,
  Globe,
  KeyRound,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ApiInfraSubTab,
  DomainAvailabilityResult,
  DomainRegistrarInput,
  DomainRegistrarPublic,
  EnhanceHostingInput,
  EnhanceHostingPublic,
  PaymentGatewayPublic,
  RateCardItem,
  RegistrarProviderKey,
  SystemApiPublic,
  TenantSummary,
} from '../types/saas';
import { saasApi } from '../utils/saasApi';
import { SuperAdminGatewaysSection } from './SuperAdminGatewaysSection';
import { SuperAdminKycSection } from './SuperAdminKycSection';
import { SuperAdminMeteredBillingSection } from './SuperAdminMeteredBillingSection';
import { SuperAdminSystemApisSection } from './SuperAdminSystemApisSection';
import { SuperAdminVertoSection } from './SuperAdminVertoSection';

interface SuperAdminInfraPanelProps {
  tenants?: TenantSummary[];
  onNotify: (msg: string) => void;
}

interface ProviderPreset {
  label: string;
  apiBaseUrl: string;
  tlds: string[];
  nameservers: string[];
  whmcsModulePath: string;
  helpNote: string;
}

const PROVIDER_PRESETS: Record<RegistrarProviderKey, ProviderPreset> = {
  domains_co_za: {
    label: 'Domains.co.za Reseller',
    apiBaseUrl: 'https://api-v3.domains.co.za/api',
    tlds: ['.co.za', '.org.za', '.net.za', '.web.za', '.com', '.co.ug', '.ug'],
    nameservers: ['ns1.domains.co.za', 'ns2.domains.co.za'],
    whmcsModulePath: 'modules/registrars/domains_co_za',
    helpNote: 'Supports Domains.co.za API v3 and WHMCS Reseller module credentials.',
  },
  namecheap: {
    label: 'Namecheap',
    apiBaseUrl: 'https://api.namecheap.com/xml.response',
    tlds: ['.com', '.net', '.org', '.co', '.io'],
    nameservers: ['dns1.registrar-servers.com', 'dns2.registrar-servers.com'],
    whmcsModulePath: 'modules/registrars/namecheap',
    helpNote: 'Use your Namecheap API user and whitelisted server IP API key.',
  },
  cloudflare: {
    label: 'Cloudflare Registrar',
    apiBaseUrl: 'https://api.cloudflare.com/client/v4',
    tlds: ['.com', '.net', '.org', '.dev', '.app'],
    nameservers: ['aria.ns.cloudflare.com', 'zeus.ns.cloudflare.com'],
    whmcsModulePath: '',
    helpNote: 'Store a scoped API token with Registrar and DNS edit permissions.',
  },
  opensrs: {
    label: 'OpenSRS',
    apiBaseUrl: 'https://rr-n1-tor.opensrs.net:55443',
    tlds: ['.com', '.net', '.org', '.biz', '.info'],
    nameservers: ['ns1.systemdns.com', 'ns2.systemdns.com'],
    whmcsModulePath: 'modules/registrars/opensrs',
    helpNote: 'Provide your OpenSRS reseller username and private API key.',
  },
  whmcs_custom: {
    label: 'Custom WHMCS Module',
    apiBaseUrl: '',
    tlds: ['.com', '.co.za', '.org'],
    nameservers: [],
    whmcsModulePath: 'modules/registrars/custom_registrar',
    helpNote: 'Connect any WHMCS-compatible reseller registrar gateway endpoint.',
  },
};

const PROVIDER_ORDER: RegistrarProviderKey[] = [
  'domains_co_za',
  'namecheap',
  'cloudflare',
  'opensrs',
  'whmcs_custom',
];

interface RegistrarFormState {
  id: string | null;
  name: string;
  provider: RegistrarProviderKey;
  apiBaseUrl: string;
  username: string;
  apiKey: string;
  apiPassword: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasPassword: boolean;
  passwordPreview: string;
  tldsText: string;
  nameserversText: string;
  priority: string;
  enabled: boolean;
  sandbox: boolean;
  isDefault: boolean;
  whmcsModulePath: string;
  wooProductId: string;
  registrationCostsText: string;
  transferCostsText: string;
  renewalCostsText: string;
  searchExtensions: string;
  markupPercent: string;
  markupFixedZar: string;
  disableAutoRenew: boolean;
}

function emptyRegistrarForm(provider: RegistrarProviderKey = 'domains_co_za'): RegistrarFormState {
  const preset = PROVIDER_PRESETS[provider];
  return {
    id: null,
    name: preset.label,
    provider,
    apiBaseUrl: preset.apiBaseUrl,
    username: '',
    apiKey: '',
    apiPassword: '',
    hasApiKey: false,
    apiKeyPreview: '',
    hasPassword: false,
    passwordPreview: '',
    tldsText: preset.tlds.join(', '),
    nameserversText: preset.nameservers.join(', '),
    priority: '20',
    enabled: true,
    sandbox: false,
    isDefault: false,
    whmcsModulePath: preset.whmcsModulePath,
    wooProductId: '',
    registrationCostsText: 'co.za=99\norg.za=99\ncom=272.55\nnet=308.89\norg=290.72\nafrica=250',
    transferCostsText: '',
    renewalCostsText: '',
    searchExtensions: 'co.za, com, net, org, africa, org.za',
    markupPercent: '30',
    markupFixedZar: '',
    disableAutoRenew: false,
  };
}

function registrarToForm(r: DomainRegistrarPublic): RegistrarFormState {
  return {
    id: r.id,
    name: r.name,
    provider: r.provider,
    apiBaseUrl: r.apiBaseUrl,
    username: r.username,
    apiKey: '',
    apiPassword: '',
    hasApiKey: r.hasApiKey,
    apiKeyPreview: r.apiKeyPreview,
    hasPassword: r.hasPassword,
    passwordPreview: r.passwordPreview,
    tldsText: r.tlds.join(', '),
    nameserversText: r.nameservers.join(', '),
    priority: String(r.priority),
    enabled: r.enabled,
    sandbox: r.sandbox,
    isDefault: r.isDefault,
    whmcsModulePath: r.whmcsModulePath ?? '',
    wooProductId: r.wooProductId ?? '',
    registrationCostsText: r.registrationCostsText ?? '',
    transferCostsText: r.transferCostsText ?? '',
    renewalCostsText: r.renewalCostsText ?? '',
    searchExtensions: r.searchExtensions ?? '',
    markupPercent: r.markupPercent !== undefined ? String(r.markupPercent) : '30',
    markupFixedZar: r.markupFixedZar !== undefined ? String(r.markupFixedZar) : '',
    disableAutoRenew: Boolean(r.disableAutoRenew),
  };
}

function parseList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '';
  return iso.slice(0, 19).replace('T', ' ');
}

export function SuperAdminInfraPanel({ tenants = [], onNotify }: SuperAdminInfraPanelProps) {
  const [subTab, setSubTab] = useState<ApiInfraSubTab>('domains');
  const [loading, setLoading] = useState(true);
  const [registrars, setRegistrars] = useState<DomainRegistrarPublic[]>([]);
  const [enhance, setEnhance] = useState<EnhanceHostingPublic | null>(null);
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayPublic[]>([]);
  const [systemApis, setSystemApis] = useState<SystemApiPublic[]>([]);
  const [rateCards, setRateCards] = useState<RateCardItem[]>([]);
  const [enhanceDraft, setEnhanceDraft] = useState<EnhanceHostingInput>({
    enabled: false,
    baseUrl: '',
    orgId: '',
    defaultPlanId: '',
    defaultServerGroupId: '',
    defaultServerIp: '37.60.246.205',
    defaultPhpVersion: '8.3',
    defaultSubdomainRoot: 'omnigrow365.com',
    autoSsl: true,
    autoWordPress: false,
    apiToken: '',
    hostingMonthlyZar: 120,
    hostingYearlyZar: undefined,
    prepaidMonthsDefault: 12,
    monthlyInvoiceLeadDays: 7,
    sendYearlyRenewalInvoices: false,
    expiryInvoiceLeadDays: 30,
    ownNameserver1: '',
    ownNameserver2: '',
    cloudflareAccountId: '',
    cloudflareApiToken: '',
    cloudflareProxy: false,
    cnameTarget: '',
    schoolThemeSlug: '',
    salonThemeSlug: '',
    defaultWpPlugins: '',
  });

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<RegistrarFormState>(() => emptyRegistrarForm('domains_co_za'));
  const [savingRegistrar, setSavingRegistrar] = useState(false);
  const [testingRegistrarId, setTestingRegistrarId] = useState<string | null>(null);
  const [deletingRegistrarId, setDeletingRegistrarId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [domainQuery, setDomainQuery] = useState('');
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [domainResult, setDomainResult] = useState<DomainAvailabilityResult | null>(null);

  const [savingEnhance, setSavingEnhance] = useState(false);
  const [testingEnhance, setTestingEnhance] = useState(false);

  const loadInfra = useCallback(async () => {
    setLoading(true);
    try {
      const data = await saasApi.getInfra();
      setRegistrars(data.registrars);
      setEnhance(data.enhance);
      setPaymentGateways(data.paymentGateways ?? []);
      setSystemApis(data.systemApis ?? []);
      setRateCards(data.rateCards ?? []);
      setEnhanceDraft({
        enabled: data.enhance.enabled,
        baseUrl: data.enhance.baseUrl,
        orgId: data.enhance.orgId,
        defaultPlanId: data.enhance.defaultPlanId,
        defaultServerGroupId: data.enhance.defaultServerGroupId,
        defaultServerIp: data.enhance.defaultServerIp || '',
        defaultPhpVersion: data.enhance.defaultPhpVersion || '8.3',
        defaultSubdomainRoot: data.enhance.defaultSubdomainRoot || 'omnigrow365.com',
        autoSsl: data.enhance.autoSsl,
        autoWordPress: data.enhance.autoWordPress,
        apiToken: '',
        hostingMonthlyZar: data.enhance.hostingMonthlyZar,
        hostingYearlyZar: data.enhance.hostingYearlyZar,
        prepaidMonthsDefault: data.enhance.prepaidMonthsDefault,
        monthlyInvoiceLeadDays: data.enhance.monthlyInvoiceLeadDays,
        sendYearlyRenewalInvoices: Boolean(data.enhance.sendYearlyRenewalInvoices),
        expiryInvoiceLeadDays: data.enhance.expiryInvoiceLeadDays,
        ownNameserver1: data.enhance.ownNameserver1 ?? '',
        ownNameserver2: data.enhance.ownNameserver2 ?? '',
        cloudflareAccountId: data.enhance.cloudflareAccountId ?? '',
        cloudflareApiToken: '',
        cloudflareProxy: Boolean(data.enhance.cloudflareProxy),
        cnameTarget: data.enhance.cnameTarget ?? '',
        schoolThemeSlug: data.enhance.schoolThemeSlug ?? '',
        salonThemeSlug: data.enhance.salonThemeSlug ?? '',
        defaultWpPlugins: data.enhance.defaultWpPlugins ?? '',
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load infrastructure settings.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadInfra();
  }, [loadInfra]);

  const handleOpenCreate = () => {
    setForm(emptyRegistrarForm('domains_co_za'));
    setFormOpen(true);
  };

  const handleOpenEdit = (r: DomainRegistrarPublic) => {
    setForm(registrarToForm(r));
    setFormOpen(true);
  };

  const handleProviderChange = (provider: RegistrarProviderKey) => {
    const preset = PROVIDER_PRESETS[provider];
    setForm((prev) => {
      if (prev.id) {
        return { ...prev, provider };
      }
      return {
        ...prev,
        provider,
        name: preset.label,
        apiBaseUrl: preset.apiBaseUrl,
        tldsText: preset.tlds.join(', '),
        nameserversText: preset.nameservers.join(', '),
        whmcsModulePath: preset.whmcsModulePath,
      };
    });
  };

  const handleSaveRegistrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onNotify('Enter a registrar display name.');
      return;
    }
    if (!form.apiBaseUrl.trim()) {
      onNotify('Enter an API base URL for this registrar.');
      return;
    }

    const payload: DomainRegistrarInput = {
      name: form.name.trim(),
      provider: form.provider,
      apiBaseUrl: form.apiBaseUrl.trim(),
      username: form.username.trim(),
      tlds: parseList(form.tldsText),
      nameservers: parseList(form.nameserversText),
      priority: Math.max(1, Number.parseInt(form.priority, 10) || 10),
      enabled: form.enabled,
      sandbox: form.sandbox,
      isDefault: form.isDefault,
      whmcsModulePath: form.whmcsModulePath.trim() || undefined,
      wooProductId: form.wooProductId.trim() || undefined,
      registrationCostsText: form.registrationCostsText,
      transferCostsText: form.transferCostsText,
      renewalCostsText: form.renewalCostsText,
      searchExtensions: form.searchExtensions.trim() || undefined,
      markupPercent: form.markupPercent.trim() === '' ? 30 : Math.max(0, Number(form.markupPercent) || 0),
      markupFixedZar:
        form.markupFixedZar.trim() === '' ? undefined : Math.max(0, Number(form.markupFixedZar) || 0),
      disableAutoRenew: form.disableAutoRenew,
    };

    if (form.apiKey.trim()) {
      payload.apiKey = form.apiKey.trim();
    }
    if (form.apiPassword.trim()) {
      payload.apiPassword = form.apiPassword.trim();
    }

    setSavingRegistrar(true);
    try {
      if (form.id) {
        await saasApi.updateRegistrar(form.id, payload);
        onNotify(`Updated registrar "${payload.name}".`);
      } else {
        await saasApi.createRegistrar(payload);
        onNotify(`Added registrar "${payload.name}".`);
      }
      setFormOpen(false);
      await loadInfra();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save registrar.');
    } finally {
      setSavingRegistrar(false);
    }
  };

  const handleTestRegistrar = async (r: DomainRegistrarPublic) => {
    setTestingRegistrarId(r.id);
    try {
      const res = await saasApi.testRegistrar(r.id);
      setRegistrars((prev) => prev.map((item) => (item.id === r.id ? res.registrar : item)));
      onNotify(res.ok ? `${r.name}: ${res.message}` : `${r.name} test failed: ${res.message}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registrar connection test failed.');
    } finally {
      setTestingRegistrarId(null);
    }
  };

  const handleDeleteRegistrar = async (r: DomainRegistrarPublic) => {
    setDeletingRegistrarId(r.id);
    try {
      await saasApi.deleteRegistrar(r.id);
      setRegistrars((prev) => prev.filter((item) => item.id !== r.id));
      setConfirmDeleteId(null);
      if (form.id === r.id) {
        setFormOpen(false);
      }
      onNotify(`Removed registrar "${r.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove registrar.');
    } finally {
      setDeletingRegistrarId(null);
    }
  };

  const handleCheckDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = domainQuery.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('.')) {
      onNotify('Enter a full domain name such as studio.co.za.');
      return;
    }
    setCheckingDomain(true);
    try {
      const res = await saasApi.checkDomainAvailability(trimmed);
      setDomainResult(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Domain availability lookup failed.');
    } finally {
      setCheckingDomain(false);
    }
  };

  const handleSaveEnhance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEnhance(true);
    try {
      const patch: Partial<EnhanceHostingInput> = {
        enabled: enhanceDraft.enabled,
        baseUrl: enhanceDraft.baseUrl.trim(),
        orgId: enhanceDraft.orgId.trim(),
        defaultPlanId: enhanceDraft.defaultPlanId.trim(),
        defaultServerGroupId: enhanceDraft.defaultServerGroupId.trim(),
        defaultServerIp: (enhanceDraft.defaultServerIp ?? '').trim(),
        defaultPhpVersion: enhanceDraft.defaultPhpVersion.trim() || '8.3',
        defaultSubdomainRoot: enhanceDraft.defaultSubdomainRoot.trim() || 'omnigrow365.com',
        autoSsl: enhanceDraft.autoSsl,
        autoWordPress: enhanceDraft.autoWordPress,
        hostingMonthlyZar:
          enhanceDraft.hostingMonthlyZar !== undefined ? enhanceDraft.hostingMonthlyZar : undefined,
        hostingYearlyZar: enhanceDraft.hostingYearlyZar,
        prepaidMonthsDefault: enhanceDraft.prepaidMonthsDefault,
        monthlyInvoiceLeadDays: enhanceDraft.monthlyInvoiceLeadDays,
        sendYearlyRenewalInvoices: enhanceDraft.sendYearlyRenewalInvoices,
        expiryInvoiceLeadDays: enhanceDraft.expiryInvoiceLeadDays,
        ownNameserver1: (enhanceDraft.ownNameserver1 ?? '').trim(),
        ownNameserver2: (enhanceDraft.ownNameserver2 ?? '').trim(),
        cloudflareAccountId: (enhanceDraft.cloudflareAccountId ?? '').trim(),
        cloudflareProxy: Boolean(enhanceDraft.cloudflareProxy),
        cnameTarget: (enhanceDraft.cnameTarget ?? '').trim(),
        schoolThemeSlug: (enhanceDraft.schoolThemeSlug ?? '').trim(),
        salonThemeSlug: (enhanceDraft.salonThemeSlug ?? '').trim(),
        defaultWpPlugins: (enhanceDraft.defaultWpPlugins ?? '').trim(),
      };
      if (enhanceDraft.apiToken && enhanceDraft.apiToken.trim()) {
        patch.apiToken = enhanceDraft.apiToken.trim();
      }
      if (enhanceDraft.cloudflareApiToken && enhanceDraft.cloudflareApiToken.trim()) {
        patch.cloudflareApiToken = enhanceDraft.cloudflareApiToken.trim();
      }
      const res = await saasApi.updateEnhance(patch);
      setEnhance(res.enhance);
      setEnhanceDraft((prev) => ({ ...prev, apiToken: '', cloudflareApiToken: '' }));
      onNotify('Saved Enhance hosting configuration.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Enhance configuration.');
    } finally {
      setSavingEnhance(false);
    }
  };

  const handleTestEnhance = async () => {
    setTestingEnhance(true);
    try {
      const res = await saasApi.testEnhance();
      setEnhance(res.enhance);
      onNotify(res.ok ? `Enhance API: ${res.message}` : `Enhance test failed: ${res.message}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Enhance connection test failed.');
    } finally {
      setTestingEnhance(false);
    }
  };

  const enabledCount = registrars.filter((r) => r.enabled).length;
  const defaultRegistrar = registrars.find((r) => r.isDefault) ?? registrars[0];
  const sortedRegistrars = [...registrars].sort((a, b) => a.priority - b.priority);
  const enhanceStatusLabel = !enhance?.baseUrl
    ? 'Not configured'
    : enhance.lastTestOk === true
      ? 'Connected'
      : enhance.lastTestOk === false
        ? 'Check failed'
        : enhance.hasApiToken
          ? 'Configured'
          : 'Token missing';

  if (loading) {
    return (
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-[#64748B]">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading domains &amp; hosting infrastructure...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            APIs &amp; gateways
          </h1>
          <p className="text-xs text-[#64748B] mt-1 max-w-2xl">
            Manage domain registrars &amp; hosting, regional payment gateways, AI &amp; system APIs,
            and metered usage billing in ZAR &amp; UGX. All secrets are write-only and stored
            strictly on the server.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => void loadInfra()}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg text-[#334155] hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {subTab === 'domains' && (
            <>
              <a
                href="https://www.domains.co.za/knowledgebase/integrations/reseller-whmcs-module"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg text-[#334155] hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors font-medium"
              >
                Domains.co.za guide
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://apidocs.enhance.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg text-[#334155] hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors font-medium"
              >
                Enhance API docs
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          )}
        </div>
      </div>

      {/* 4-Section Switcher */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#E4E7EC] pb-3">
        {(
          [
            { id: 'domains', label: 'Domains & hosting', icon: Globe },
            { id: 'gateways', label: `Payment gateways (${paymentGateways.length})`, icon: CreditCard },
            { id: 'apis', label: `AI & system APIs (${systemApis.length})`, icon: Cpu },
            { id: 'kyc', label: 'KYC (VerifyNow)', icon: Fingerprint },
            { id: 'verto', label: 'Verto Atlas', icon: Landmark },
            { id: 'metering', label: 'Metered billing', icon: Gauge },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white font-semibold'
                  : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A] hover:border-[#CBD5E1] font-medium'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'gateways' && (
        <SuperAdminGatewaysSection
          gateways={paymentGateways}
          onChange={setPaymentGateways}
          onNotify={onNotify}
        />
      )}

      {subTab === 'apis' && (
        <SuperAdminSystemApisSection
          apis={systemApis}
          onChange={setSystemApis}
          onNotify={onNotify}
        />
      )}

      {subTab === 'kyc' && <SuperAdminKycSection onNotify={onNotify} />}

      {subTab === 'verto' && <SuperAdminVertoSection onNotify={onNotify} />}

      {subTab === 'metering' && (
        <SuperAdminMeteredBillingSection
          tenants={tenants}
          rateCards={rateCards}
          onRateCardsChange={setRateCards}
          onNotify={onNotify}
        />
      )}

      {subTab === 'domains' && (
      <div className="space-y-6">
      {/* Summary metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Active registrars</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">
            {enabledCount}{' '}
            <span className="text-xs font-normal text-[#94A3B8]">/ {registrars.length}</span>
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Default registrar</p>
          <p className="text-sm font-semibold text-[#0F172A] mt-2 truncate" title={defaultRegistrar?.name}>
            {defaultRegistrar ? defaultRegistrar.name : 'None'}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Enhance API</p>
          <p
            className={`text-sm font-semibold mt-2 ${
              enhanceStatusLabel === 'Connected'
                ? 'text-[#0F5C4D]'
                : enhanceStatusLabel === 'Check failed'
                  ? 'text-rose-700'
                  : 'text-[#334155]'
            }`}
          >
            {enhanceStatusLabel}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Default subdomain</p>
          <p className="font-mono-num text-sm font-semibold text-[#0F172A] mt-2 truncate">
            *.{enhance?.defaultSubdomainRoot || 'omnigrow365.com'}
          </p>
        </div>
      </div>

      {/* Section 1: Domain Registrars */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Globe className="w-4 h-4 text-[#0F5C4D] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Domain registrars</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Lookups and registrations route by TLD using the lowest priority number first.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0F5C4D] text-white hover:bg-[#0B473C] transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add registrar
          </button>
        </div>

        {/* Live domain availability checker */}
        <form
          onSubmit={handleCheckDomain}
          className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={domainQuery}
              onChange={(e) => setDomainQuery(e.target.value)}
              placeholder="Test domain availability (e.g. brightacademy.co.za)"
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <button
            type="submit"
            disabled={checkingDomain}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] hover:border-[#0F5C4D] hover:text-[#0F5C4D] transition-colors disabled:opacity-60"
          >
            {checkingDomain ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            Check availability
          </button>
          {domainResult && (
            <div className="flex items-center gap-1.5 text-xs text-[#334155] sm:ml-2">
              {domainResult.ok && domainResult.available === true ? (
                <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0" />
              ) : domainResult.ok && domainResult.available === false ? (
                <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>
                <span className="font-mono-num font-semibold text-[#0F172A]">
                  {domainResult.domain}
                </span>
                {' · '}
                {domainResult.message}
                {' · '}
                <span className="text-[#64748B]">
                  {domainResult.registrarName} ({domainResult.live ? 'Live API' : 'Dry run'})
                </span>
              </span>
            </div>
          )}
        </form>

        {/* Add / Edit registrar inline form */}
        {formOpen && (
          <form
            onSubmit={handleSaveRegistrar}
            className="p-5 border-b border-[#E4E7EC] bg-[#FCFDFE] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {form.id ? `Edit registrar · ${form.name}` : 'Add domain registrar'}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {PROVIDER_PRESETS[form.provider].helpNote}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
                aria-label="Close registrar form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Provider</label>
                <select
                  value={form.provider}
                  onChange={(e) => handleProviderChange(e.target.value as RegistrarProviderKey)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                >
                  {PROVIDER_ORDER.map((key) => (
                    <option key={key} value={key}>
                      {PROVIDER_PRESETS[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Display name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Domains.co.za Primary"
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Routing priority
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  API base URL
                </label>
                <input
                  type="url"
                  value={form.apiBaseUrl}
                  onChange={(e) => setForm({ ...form, apiBaseUrl: e.target.value })}
                  placeholder="https://api-v3.domains.co.za/api"
                  required
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Reseller username / ID
                </label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="reseller@example.co.za"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1 flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-[#64748B]" />
                  API key / token
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.apiKey}
                  onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                  placeholder={
                    form.hasApiKey
                      ? `Saved (${form.apiKeyPreview}) — leave blank to keep`
                      : 'Paste reseller API key'
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1 flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-[#64748B]" />
                  API password / secret
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.apiPassword}
                  onChange={(e) => setForm({ ...form, apiPassword: e.target.value })}
                  placeholder={
                    form.hasPassword
                      ? `Saved (${form.passwordPreview}) — leave blank to keep`
                      : 'Optional WHMCS / reseller password'
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  WHMCS module path
                </label>
                <input
                  type="text"
                  value={form.whmcsModulePath}
                  onChange={(e) => setForm({ ...form, whmcsModulePath: e.target.value })}
                  placeholder="modules/registrars/domains_co_za"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Supported TLDs (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.tldsText}
                  onChange={(e) => setForm({ ...form, tldsText: e.target.value })}
                  placeholder=".co.za, .org.za, .net.za, .com, .co.ug"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Default nameservers (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.nameserversText}
                  onChange={(e) => setForm({ ...form, nameserversText: e.target.value })}
                  placeholder="ns1.domains.co.za, ns2.domains.co.za"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#E4E7EC]">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Reseller pricing, extensions &amp; transfer rules
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Paste one <code className="font-mono-num">tld=cost</code> per line (e.g. <code className="font-mono-num">co.za=99</code>). Transfer and renewal tables fall back to registration cost when blank.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Extensions shown in search
                </label>
                <input
                  type="text"
                  value={form.searchExtensions}
                  onChange={(e) => setForm({ ...form, searchExtensions: e.target.value })}
                  placeholder="co.za, com, net, org, africa, org.za"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Domain markup %
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={form.markupPercent}
                  onChange={(e) => setForm({ ...form, markupPercent: e.target.value })}
                  placeholder="30"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Fixed rand markup per domain
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={form.markupFixedZar}
                  onChange={(e) => setForm({ ...form, markupFixedZar: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Registration cost / yr (table)
                </label>
                <textarea
                  rows={5}
                  value={form.registrationCostsText}
                  onChange={(e) => setForm({ ...form, registrationCostsText: e.target.value })}
                  placeholder={'co.za=99\norg.za=99\ncom=272.55\nnet=308.89\norg=290.72\nafrica=250'}
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Transfer-in cost (blank = reg cost)
                </label>
                <textarea
                  rows={5}
                  value={form.transferCostsText}
                  onChange={(e) => setForm({ ...form, transferCostsText: e.target.value })}
                  placeholder="co.za=80"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Renewal cost / yr (blank = reg cost)
                </label>
                <textarea
                  rows={5}
                  value={form.renewalCostsText}
                  onChange={(e) => setForm({ ...form, renewalCostsText: e.target.value })}
                  placeholder={'co.za=99\norg.za=99\ncom=272.55'}
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  WooCommerce product ID (optional)
                </label>
                <input
                  type="text"
                  value={form.wooProductId}
                  onChange={(e) => setForm({ ...form, wooProductId: e.target.value })}
                  placeholder="Optional product ID"
                  className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-[#334155]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Enabled for lookups &amp; orders
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sandbox}
                  onChange={(e) => setForm({ ...form, sandbox: e.target.checked })}
                  className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Sandbox / test mode
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                  className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Default fallback registrar
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.disableAutoRenew}
                  onChange={(e) => setForm({ ...form, disableAutoRenew: e.target.checked })}
                  className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Turn off auto-renew at registrar (only paid domains renew)
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F7F8FA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRegistrar}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473C] disabled:opacity-60"
              >
                {savingRegistrar && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                {form.id ? 'Save changes' : 'Add registrar'}
              </button>
            </div>
          </form>
        )}

        {/* Registrar list */}
        <div className="divide-y divide-[#E4E7EC]">
          {sortedRegistrars.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No domain registrars configured yet. Add Domains.co.za or another reseller above.
            </div>
          ) : (
            sortedRegistrars.map((r) => {
              const isTesting = testingRegistrarId === r.id;
              const isDeleting = deletingRegistrarId === r.id;
              const confirmingDelete = confirmDeleteId === r.id;
              const providerLabel = PROVIDER_PRESETS[r.provider]?.label ?? r.provider;
              return (
                <div
                  key={r.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFBFD] transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          r.enabled ? (r.sandbox ? 'bg-amber-500' : 'bg-[#0F5C4D]') : 'bg-[#CBD5E1]'
                        }`}
                      />
                      <span className="text-sm font-semibold text-[#0F172A]">{r.name}</span>
                      <span className="text-xs text-[#64748B]">
                        {providerLabel}
                        {' · '}Priority <span className="font-mono-num">#{r.priority}</span>
                        {r.isDefault ? ' · Default' : ''}
                        {!r.enabled ? ' · Disabled' : r.sandbox ? ' · Sandbox' : ' · Live'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                      <span className="font-mono-num truncate max-w-sm" title={r.apiBaseUrl}>
                        {r.apiBaseUrl}
                      </span>
                      {r.username && <span>User: {r.username}</span>}
                      <span>
                        Key:{' '}
                        <span className="font-mono-num text-[#0F172A]">
                          {r.hasApiKey ? r.apiKeyPreview : 'Not set'}
                        </span>
                      </span>
                      {r.hasPassword && (
                        <span>
                          Secret: <span className="font-mono-num text-[#0F172A]">{r.passwordPreview}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                      <span>TLDs: {r.tlds.length > 0 ? r.tlds.join(', ') : 'All (fallback)'}</span>
                      {r.nameservers.length > 0 && (
                        <span className="font-mono-num">NS: {r.nameservers.join(', ')}</span>
                      )}
                      {r.whmcsModulePath && (
                        <span className="font-mono-num">WHMCS: {r.whmcsModulePath}</span>
                      )}
                    </div>

                    {r.lastTestedAt && (
                      <p
                        className={`text-[11px] flex items-center gap-1.5 ${
                          r.lastTestOk ? 'text-[#0F5C4D]' : 'text-rose-700'
                        }`}
                      >
                        {r.lastTestOk ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          Last check {formatTimestamp(r.lastTestedAt)}: {r.lastTestMessage}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => void handleTestRegistrar(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:border-[#0F5C4D] hover:text-[#0F5C4D] disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                      Test connection
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F7F8FA]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteRegistrar(r)}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isDeleting ? 'Removing...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F7F8FA]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(r.id)}
                        className="p-1.5 text-[#64748B] hover:text-rose-600 border border-[#E4E7EC] rounded-lg bg-white hover:border-rose-200"
                        aria-label={`Remove ${r.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Section 2: Enhance Hosting Control Panel */}
      <form
        onSubmit={handleSaveEnhance}
        className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Server className="w-4 h-4 text-[#0F5C4D] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Enhance hosting control panel
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Provision tenant websites, subdomains, SSL, and packages via the Enhance REST API.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={enhanceDraft.enabled}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, enabled: e.target.checked })}
              className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            Enable Enhance provisioning
          </label>
        </div>

        <div className="p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Controller API base URL
            </label>
            <input
              type="url"
              value={enhanceDraft.baseUrl}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, baseUrl: e.target.value })}
              placeholder="https://panel.yourdomain.com/api"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Master organization ID
            </label>
            <input
              type="text"
              value={enhanceDraft.orgId}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, orgId: e.target.value })}
              placeholder="00000000-0000-0000-0000-000000000000"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#334155] mb-1 flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-[#64748B]" />
              Bearer API token (write-only)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={enhanceDraft.apiToken ?? ''}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, apiToken: e.target.value })}
              placeholder={
                enhance?.hasApiToken
                  ? `Saved (${enhance.apiTokenPreview}) — leave blank to keep`
                  : 'Paste Enhance SuperAdmin API token'
              }
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Default subdomain root
            </label>
            <input
              type="text"
              value={enhanceDraft.defaultSubdomainRoot}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, defaultSubdomainRoot: e.target.value })
              }
              placeholder="omnigrow365.com"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Default server IP
            </label>
            <input
              type="text"
              value={enhanceDraft.defaultServerIp ?? ''}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, defaultServerIp: e.target.value })
              }
              placeholder="e.g. 37.60.246.205"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Default plan / package ID
            </label>
            <input
              type="text"
              value={enhanceDraft.defaultPlanId}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, defaultPlanId: e.target.value })}
              placeholder="e.g. 12"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Default server group ID
            </label>
            <input
              type="text"
              value={enhanceDraft.defaultServerGroupId}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, defaultServerGroupId: e.target.value })
              }
              placeholder="Optional UUID"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Default PHP version
            </label>
            <select
              value={enhanceDraft.defaultPhpVersion}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, defaultPhpVersion: e.target.value })
              }
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            >
              <option value="8.3">8.3</option>
              <option value="8.2">8.2</option>
              <option value="8.1">8.1</option>
              <option value="8.0">8.0</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#E4E7EC]">
            <p className="text-xs font-semibold text-[#0F172A]">
              Hosting fees &amp; renewal billing schedule
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Hosting fee / month (ZAR)
            </label>
            <input
              type="number"
              min={0}
              value={enhanceDraft.hostingMonthlyZar ?? ''}
              onChange={(e) =>
                setEnhanceDraft({
                  ...enhanceDraft,
                  hostingMonthlyZar: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="120"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Hosting fee / year (blank = 12× monthly)
            </label>
            <input
              type="number"
              min={0}
              value={enhanceDraft.hostingYearlyZar ?? ''}
              onChange={(e) =>
                setEnhanceDraft({
                  ...enhanceDraft,
                  hostingYearlyZar: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="Auto"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Months prepaid (default 12)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={enhanceDraft.prepaidMonthsDefault ?? ''}
              onChange={(e) =>
                setEnhanceDraft({
                  ...enhanceDraft,
                  prepaidMonthsDefault: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="12"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Monthly invoice lead days (default 7)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={enhanceDraft.monthlyInvoiceLeadDays ?? ''}
              onChange={(e) =>
                setEnhanceDraft({
                  ...enhanceDraft,
                  monthlyInvoiceLeadDays: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="7"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Expiry invoice lead days (default 30)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={enhanceDraft.expiryInvoiceLeadDays ?? ''}
              onChange={(e) =>
                setEnhanceDraft({
                  ...enhanceDraft,
                  expiryInvoiceLeadDays: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="30"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(enhanceDraft.sendYearlyRenewalInvoices)}
                onChange={(e) =>
                  setEnhanceDraft({ ...enhanceDraft, sendYearlyRenewalInvoices: e.target.checked })
                }
                className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
              />
              Send yearly renewal invoices
            </label>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#E4E7EC]">
            <p className="text-xs font-semibold text-[#0F172A]">
              DNS, own nameservers &amp; Cloudflare
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Set own nameservers to use Enhance DNS instead of Cloudflare. The CNAME target is shown to customers connecting existing domains or subdomains.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Own nameserver 1
            </label>
            <input
              type="text"
              value={enhanceDraft.ownNameserver1 ?? ''}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, ownNameserver1: e.target.value })}
              placeholder="ns1.yourdomain.co.za"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Own nameserver 2
            </label>
            <input
              type="text"
              value={enhanceDraft.ownNameserver2 ?? ''}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, ownNameserver2: e.target.value })}
              placeholder="ns2.yourdomain.co.za"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              CNAME target for connected domains
            </label>
            <input
              type="text"
              value={enhanceDraft.cnameTarget ?? ''}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, cnameTarget: e.target.value })}
              placeholder="sites.yourdomain.co.za"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Cloudflare account ID
            </label>
            <input
              type="text"
              value={enhanceDraft.cloudflareAccountId ?? ''}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, cloudflareAccountId: e.target.value })
              }
              placeholder="Optional Cloudflare account ID"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1 flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-[#64748B]" />
              Cloudflare API token (write-only)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={enhanceDraft.cloudflareApiToken ?? ''}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, cloudflareApiToken: e.target.value })
              }
              placeholder={
                enhance?.hasCloudflareApiToken
                  ? `Saved (${enhance.cloudflareApiTokenPreview}) — leave blank to keep`
                  : 'Paste Cloudflare API token'
              }
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(enhanceDraft.cloudflareProxy)}
                onChange={(e) =>
                  setEnhanceDraft({ ...enhanceDraft, cloudflareProxy: e.target.checked })
                }
                className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
              />
              Proxy through Cloudflare
            </label>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#E4E7EC]">
            <p className="text-xs font-semibold text-[#0F172A]">
              Default WordPress themes &amp; plugins
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              School theme slug (blank = kadence)
            </label>
            <input
              type="text"
              value={enhanceDraft.schoolThemeSlug ?? ''}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, schoolThemeSlug: e.target.value })
              }
              placeholder="kadence"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Salon theme slug (blank = astra)
            </label>
            <input
              type="text"
              value={enhanceDraft.salonThemeSlug ?? ''}
              onChange={(e) => setEnhanceDraft({ ...enhanceDraft, salonThemeSlug: e.target.value })}
              placeholder="astra"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Plugins for new sites (slugs, comma-sep)
            </label>
            <input
              type="text"
              value={enhanceDraft.defaultWpPlugins ?? ''}
              onChange={(e) =>
                setEnhanceDraft({ ...enhanceDraft, defaultWpPlugins: e.target.value })
              }
              placeholder="woocommerce, wordpress-seo"
              className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-6 pt-1 text-xs text-[#334155]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enhanceDraft.autoSsl}
                onChange={(e) => setEnhanceDraft({ ...enhanceDraft, autoSsl: e.target.checked })}
                className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
              />
              Auto-issue Let&apos;s Encrypt SSL on new sites
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enhanceDraft.autoWordPress}
                onChange={(e) =>
                  setEnhanceDraft({ ...enhanceDraft, autoWordPress: e.target.checked })
                }
                className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
              />
              Auto-install WordPress on hosted tenant sites
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F7F8FA] border-t border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#64748B] flex items-center gap-1.5 min-w-0">
            {enhance?.lastTestedAt ? (
              <>
                {enhance.lastTestOk ? (
                  <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span className={enhance.lastTestOk ? 'text-[#0F5C4D]' : 'text-rose-700'}>
                  Last test {formatTimestamp(enhance.lastTestedAt)}: {enhance.lastTestMessage}
                </span>
              </>
            ) : (
              <span>Save your controller URL and API token, then run a live connection test.</span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={testingEnhance}
              onClick={() => void handleTestEnhance()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] hover:border-[#0F5C4D] hover:text-[#0F5C4D] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingEnhance ? 'animate-spin' : ''}`} />
              Test Enhance API
            </button>
            <button
              type="submit"
              disabled={savingEnhance}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473C] disabled:opacity-60"
            >
              {savingEnhance && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Save Enhance config
            </button>
          </div>
        </div>
      </form>
      </div>
      )}
    </div>
  );
}
