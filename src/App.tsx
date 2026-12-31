import { Approvals } from './components/Approvals';
import { FormsHub } from './components/FormsHub';
import { PublicForm, TicketPage } from './components/PublicForm';
import { PublicMemberDirectory } from './components/PublicMemberDirectory';
import { DynamicPackagePage } from './components/DynamicPackagePage';
import { PublicEnquiry } from './components/PublicEnquiry';
import { OnePageCheckoutView } from './components/OnePageCheckoutView';
import { StandaloneCustomerPortal } from './components/StandaloneCustomerPortal';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  CheckSquare,
  FileSignature,
  Globe,
  Kanban,
  LogOut,
  Menu,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  Download,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { AiWorkbenchView } from './components/AiWorkbenchView';
import { AttendanceView } from './components/AttendanceView';
import { BackendDocsView } from './components/BackendDocsView';
import { BillingEngineView } from './components/BillingEngineView';
import { BillingView } from './components/BillingView';
import { CardStudioView } from './components/CardStudioView';
import { ChairsView } from './components/ChairsView';
import { ChecklistView } from './components/ChecklistView';
import { ConfigWizardsView } from './components/ConfigWizardsView';
import type { ConfigWizardKey } from './components/wizards/wizardUtils';
import { ContractsView } from './components/ContractsView';
import { CrmPipeline } from './components/CrmPipeline';
import { CsvImportView } from './components/CsvImportView';
import { CustomerLedgerView } from './components/CustomerLedgerView';
import { DamVaultView } from './components/DamVaultView';
import { DocumentsView } from './components/DocumentsView';
import type { OcrPreloadFile } from './components/OcrScannerPanel';
import { IntakeForm } from './components/IntakeForm';
import { IntegrationsView } from './components/IntegrationsView';
import { InvoicesView } from './components/InvoicesView';
import { KycEmbeddedView } from './components/KycEmbeddedView';
import { MembershipTiersView } from './components/MembershipTiersView';
import { Onboarding, type OnboardingLaunchResult } from './components/Onboarding';
import { FinanceIntelligenceView } from './components/FinanceIntelligenceView';
import { PayablesView } from './components/PayablesView';
import { PitchDeckView } from './components/PitchDeckView';
import { PortalPreview } from './components/PortalPreview';
import { PortalsView } from './components/PortalsView';
import { PrintDocumentModal, type PrintDocumentTarget } from './components/PrintDocumentModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PublicCredentialVerifyView } from './components/PublicCredentialVerifyView';
import { PublicDamAssetView, parseDamHash, type ParsedDamHash } from './components/PublicDamAssetView';
import { PublicKycPortal } from './components/PublicKycPortal';
import { ReservationEngineView } from './components/ReservationEngineView';
import { RewardsHubView } from './components/RewardsHubView';
import { RoleWizardHome } from './components/RoleWizardHome';
import { SaasAuthGate } from './components/SaasAuthGate';
import { ScheduleView } from './components/ScheduleView';
import { SetupView } from './components/SetupView';
import { ShareView } from './components/ShareView';
import { SiteLaunchView } from './components/SiteLaunchView';
import { StylistSubdomainView } from './components/StylistSubdomainView';
import { SuperAdminConsole } from './components/SuperAdminConsole';
import { VertoEmbeddedFinanceView } from './components/VertoEmbeddedFinanceView';
import { WordPressMockup } from './components/WordPressMockup';
import { parseKycEmbedToken, parsePortalQuery } from './utils/contractLinks';
import { COUNTRY_PROFILES } from './data/countryConfig';
import { getSectorCopy } from './data/sectorCopy';
import { buildPresetModulesMap, isModuleEnabled } from './data/modulesConfig';
import { buildCrmPrefillRecords } from './utils/crmPrefill';
import {
  canSettingsRoleAccessTab,
  getEffectiveRoleDefinition,
  getEffectiveRoles,
} from './data/rolesConfig';
import { buildDefaultDnsRecords, createDefaultSiteLaunch, getThemesForSector } from './data/siteThemes';
import {
  clearWorkspace,
  createFreshWorkspace,
  createSampleWorkspace,
  exportWorkspaceBackup,
  loadWorkspace,
  parseWorkspaceBackup,
  saveWorkspace,
  todayIso,
  uid,
} from './store/storage';
import type { AiWorkspaceActionKind } from './types/ai';
import type { PendingLedgerDraft } from './types/customerLedger';
import type { OcrDocumentKind } from './types/ocr';
import type { OmniGrowData, PortalKind, StaffRoleKey, WorkspaceTab } from './types/omnigrow';
import type { SaasAuthSession, SaasUser, TenantSummary } from './types/saas';
import { saasApi, getAuthToken, setAuthToken } from './utils/saasApi';
import { auth } from './lib/firebase';
import { saveWorkspaceToFirestore } from './services/workspaceFirestoreService';

export default function App() {
  const [saasUser, setSaasUser] = useState<SaasUser | null>(null);
  const [activeTenant, setActiveTenant] = useState<TenantSummary | null>(null);
  const [showClassicOnboarding, setShowClassicOnboarding] = useState(false);
  const [localDemoMode, setLocalDemoMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('omnigrow_local_demo_active') === '1';
    } catch {
      return false;
    }
  });
  const [workspaceLoadError, setWorkspaceLoadError] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [data, setData] = useState<OmniGrowData | null>(() => {
    try {
      if (sessionStorage.getItem('omnigrow_local_demo_active') === '1' && !getAuthToken()) {
        return loadWorkspace();
      }
    } catch {
      // Ignore storage access errors
    }
    return null;
  });
  const saveTimerRef = useRef<number | null>(null);
  const skipNextSyncRef = useRef(false);
  const lastSyncedJsonRef = useRef<{ tenantId: string; json: string } | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('checklist');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentHash, setCurrentHash] = useState<string>(() => window.location.hash);
  const [publicPreview, setPublicPreview] = useState<boolean>(() =>
    window.location.hash.startsWith('#/intake/')
  );
  const initialPortalState = parsePortalQuery(window.location.hash);
  const [portalPreview, setPortalPreview] = useState<PortalKind | null>(
    initialPortalState.portalKind
  );
  const [portalContractId, setPortalContractId] = useState<string | null>(
    initialPortalState.contractId
  );
  const [portalLearnerId, setPortalLearnerId] = useState<string | null>(
    initialPortalState.learnerId
  );
  const [portalClientId, setPortalClientId] = useState<string | null>(
    initialPortalState.clientId
  );
  const [portalTenantSlug, setPortalTenantSlug] = useState<string | null>(
    initialPortalState.tenantSlug
  );
  const [portalGateDismissed, setPortalGateDismissed] = useState(false);

  const openContractPortal = (portal: PortalKind, contractId: string, recordId?: string) => {
    const qs = new URLSearchParams();
    if (data?.settings.slug) qs.set('tenant', data.settings.slug);
    qs.set('contract', contractId);
    if (portal === 'parent' && recordId) qs.set('learner', recordId);
    if ((portal === 'client' || portal === 'customer') && recordId) qs.set('client', recordId);
    window.location.hash = `#/portal/${portal}?${qs.toString()}`;
    setPortalContractId(contractId);
    setPortalLearnerId(portal === 'parent' ? recordId ?? null : null);
    setPortalClientId(portal === 'client' || portal === 'customer' ? recordId ?? null : null);
    setPortalTenantSlug(data?.settings.slug ?? null);
    setPortalPreview(portal);
  };
  const openCheckoutPortal = (target: {
    portalKind: 'parent' | 'customer';
    learnerId?: string;
    clientId?: string;
  }) => {
    const qs = new URLSearchParams();
    if (data?.settings.slug) qs.set('tenant', data.settings.slug);
    if (target.learnerId) qs.set('learner', target.learnerId);
    if (target.clientId) qs.set('client', target.clientId);
    const queryStr = qs.toString();
    window.location.hash = `#/portal/${target.portalKind}${queryStr ? `?${queryStr}` : ''}`;
    setPublicPreview(false);
    setPortalContractId(null);
    setPortalLearnerId(target.portalKind === 'parent' ? target.learnerId ?? null : null);
    setPortalClientId(target.portalKind === 'customer' ? target.clientId ?? null : null);
    setPortalTenantSlug(data?.settings.slug ?? null);
    setPortalPreview(target.portalKind);
  };
  const parseStylistHash = (hash: string): string | null => {
    const m = hash.match(/^#\/stylist\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  const [stylistSubdomainSlug, setStylistSubdomainSlug] = useState<string | null>(() =>
    parseStylistHash(window.location.hash)
  );
  const parseSiteHash = (hash: string): string | null => {
    const m = hash.match(/^#\/site\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  const [siteSlug, setSiteSlug] = useState<string | null>(() =>
    parseSiteHash(window.location.hash)
  );
  const [publicSiteData, setPublicSiteData] = useState<OmniGrowData | null>(null);
  const [publicSiteLoading, setPublicSiteLoading] = useState(false);
  const [publicSiteError, setPublicSiteError] = useState('');
  const [sitePreview, setSitePreview] = useState<boolean>(() =>
    Boolean(parseSiteHash(window.location.hash))
  );
  const [kycEmbedToken, setKycEmbedToken] = useState<string | null>(() =>
    parseKycEmbedToken(window.location.hash)
  );
  const [damShareLink, setDamShareLink] = useState<ParsedDamHash | null>(() =>
    parseDamHash(window.location.hash)
  );
  const parseVerifyHash = (hash: string): string | null => {
    const m = hash.match(/^#\/verify\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  const [verifyCredentialCode, setVerifyCredentialCode] = useState<string | null>(() =>
    parseVerifyHash(window.location.hash)
  );
  const [toast, setToast] = useState<string | null>(null);
  const [publicToast, setPublicToast] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintDocumentTarget | null>(null);
  const [ocrInitialKind, setOcrInitialKind] = useState<OcrDocumentKind>('auto');
  const [pendingOcrFile, setPendingOcrFile] = useState<OcrPreloadFile | null>(null);
  const [focusDocRef, setFocusDocRef] = useState<string | null>(null);
  const [aiInitialAction, setAiInitialAction] = useState<AiWorkspaceActionKind>('briefing');
  const [initialWizardKey, setInitialWizardKey] = useState<ConfigWizardKey | null>(null);
  const [initialRsvTab, setInitialRsvTab] = useState<'desk' | 'resources' | 'offerings' | 'packages' | 'selfbook' | null>(null);
  const [pendingLedgerDraft, setPendingLedgerDraft] = useState<PendingLedgerDraft | null>(null);
  const [pendingFormApprovals, setPendingFormApprovals] = useState(0);

  useEffect(() => {
    if (!activeTenant?.id || localDemoMode) {
      setPendingFormApprovals(0);
      return;
    }
    const token = getAuthToken();
    if (!token) {
      setPendingFormApprovals(0);
      return;
    }
    let cancelled = false;
    fetch(`/api/forms/${activeTenant.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.canReview) {
          if (!cancelled) setPendingFormApprovals(0);
          return;
        }
        const count = (Array.isArray(d.submissions) ? d.submissions : []).filter(
          (s: any) =>
            s.status === 'Pending' ||
            (s.ticket && !s.ticket.number && s.status !== 'Rejected') ||
            (s.member && !s.member.number && s.status !== 'Rejected')
        ).length;
        setPendingFormApprovals(count);
      })
      .catch(() => {
        if (!cancelled) setPendingFormApprovals(0);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTenant?.id, localDemoMode, activeTab]);

  const pendingApprovalsCount = useMemo(() => {
    if (!data) return 0;
    const pendingMemberships = (data.clients ?? []).filter(
      (c) =>
        c.membership &&
        (c.membership.status === 'pending_payment' || c.membership.civicrmStatus === 'pending')
    );
    const membershipBookingIds = new Set(
      pendingMemberships
        .map((c) => c.membership?.sourceBookingId)
        .filter((id): id is string => Boolean(id))
    );
    const pendingBookings = (data.bookings ?? []).filter(
      (b) =>
        (b.source === 'onepage_checkout' || b.holdStatus === 'pending_request') &&
        b.depositStatus !== 'paid' &&
        !membershipBookingIds.has(b.id)
    );
    return pendingFormApprovals + pendingMemberships.length + pendingBookings.length;
  }, [data, pendingFormApprovals]);

  const openLedgerWithDraft = (draft: PendingLedgerDraft) => {
    setPendingLedgerDraft(draft);
    setActiveTab('customer_ledger');
    setMobileMenuOpen(false);
    setToast(`Loaded ${draft.source} entry for ${draft.contactName} into Customer Credits & Ledger.`);
  };

  const openSetupWizard = (key: ConfigWizardKey) => {
    setInitialWizardKey(key);
    setActiveTab('config_wizards');
    setMobileMenuOpen(false);
  };

  const openPackagesTab = () => {
    setInitialRsvTab('packages');
    setActiveTab('reservations');
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    if (!data) return;
    if (localDemoMode) {
      saveWorkspace(data);
      return;
    }
    if (!activeTenant || !saasUser) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      try {
        lastSyncedJsonRef.current = {
          tenantId: activeTenant.id,
          json: JSON.stringify(data),
        };
      } catch {
        lastSyncedJsonRef.current = null;
      }
      return;
    }
    let snapshotJson = '';
    try {
      snapshotJson = JSON.stringify(data);
    } catch {
      snapshotJson = '';
    }
    if (
      snapshotJson &&
      lastSyncedJsonRef.current &&
      lastSyncedJsonRef.current.tenantId === activeTenant.id &&
      lastSyncedJsonRef.current.json === snapshotJson
    ) {
      return;
    }
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    setSyncState('saving');
    const tenantId = activeTenant.id;
    const snapshot = data;
    saveTimerRef.current = window.setTimeout(() => {
      if (snapshotJson) {
        lastSyncedJsonRef.current = { tenantId, json: snapshotJson };
      }
      saasApi
        .saveWorkspace(tenantId, snapshot)
        .then((res) => {
          setSyncState('saved');
          setActiveTenant((curr) => (curr && curr.id === res.tenant.id ? res.tenant : curr));
        })
        .catch(() => {
          if (lastSyncedJsonRef.current?.json === snapshotJson) {
            lastSyncedJsonRef.current = null;
          }
          setSyncState('error');
        });
      const fbUser = auth.currentUser;
      if (fbUser && fbUser.emailVerified) {
        void saveWorkspaceToFirestore(fbUser.uid, tenantId, snapshot).catch(() => {
          // Non-blocking secondary mirror; primary server save error state is surfaced above.
        });
      }
    }, 1500);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [data, localDemoMode, activeTenant, saasUser]);

  useEffect(() => {
    const onHash = () => {
      setCurrentHash(window.location.hash);
      const isIntakeHash = window.location.hash.startsWith('#/intake/');
      if (isIntakeHash) setToast(null);
      setPublicPreview(isIntakeHash);
      const pq = parsePortalQuery(window.location.hash);
      setPortalPreview(pq.portalKind);
      setPortalContractId(pq.contractId);
      setPortalLearnerId(pq.learnerId);
      setPortalClientId(pq.clientId);
      setPortalTenantSlug(pq.tenantSlug);
      setPortalGateDismissed(false);
      setStylistSubdomainSlug(parseStylistHash(window.location.hash));
      const parsedSite = parseSiteHash(window.location.hash);
      setSiteSlug(parsedSite);
      setSitePreview(Boolean(parsedSite));
      setKycEmbedToken(parseKycEmbedToken(window.location.hash));
      setDamShareLink(parseDamHash(window.location.hash));
      setVerifyCredentialCode(parseVerifyHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const h = window.location.hash;
    if (h && h !== '#' && h !== '#/') return;
    let cancelled = false;
    saasApi
      .resolvePublicDomain()
      .then((res) => {
        if (cancelled || !res.matched || !res.slug) return;
        const current = window.location.hash;
        if (current && current !== '#' && current !== '#/') return;
        if (res.target === 'intake') {
          window.location.hash = `#/intake/${encodeURIComponent(res.slug)}`;
          setPublicPreview(true);
        } else if (res.target === 'portal') {
          const portalKind: PortalKind = res.sector === 'salon' ? 'customer' : 'parent';
          window.location.hash = `#/portal/${portalKind}?tenant=${encodeURIComponent(res.slug)}`;
          setPortalPreview(portalKind);
          setPortalTenantSlug(res.slug);
          setPortalGateDismissed(false);
        } else {
          window.location.hash = `#/site/${encodeURIComponent(res.slug)}`;
          setSiteSlug(res.slug);
          setSitePreview(true);
        }
      })
      .catch(() => {
        // Ignore on local/platform hosts or transient offline states.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const targetPublicSlug = siteSlug || (portalPreview && !data ? portalTenantSlug : null);

  useEffect(() => {
    if (!targetPublicSlug) {
      setPublicSiteData(null);
      setPublicSiteError('');
      setPublicSiteLoading(false);
      return;
    }
    if (data && data.settings.slug.toLowerCase() === targetPublicSlug.toLowerCase()) {
      setPublicSiteData(null);
      setPublicSiteError('');
      setPublicSiteLoading(false);
      return;
    }
    let cancelled = false;
    setPublicSiteLoading(true);
    setPublicSiteError('');
    saasApi
      .getPublicSite(targetPublicSlug)
      .then((raw) => {
        if (cancelled) return;
        const base = createFreshWorkspace({
          businessName: String((raw.settings as Record<string, unknown>)?.businessName ?? targetPublicSlug),
          sector: ((raw.settings as Record<string, unknown>)?.sector === 'salon' ? 'salon' : 'school'),
          country: ((raw.settings as Record<string, unknown>)?.country === 'UG' ? 'UG' : 'ZA'),
          whatsappNumber: String((raw.settings as Record<string, unknown>)?.whatsappNumber ?? ''),
        });
        const mergedSettings = {
          ...base.settings,
          ...(raw.settings as Record<string, unknown>),
          payments: {
            ...base.settings.payments,
            ...(((raw.settings as Record<string, unknown>)?.payments as Record<string, unknown>) ?? {}),
          },
        };
        const mergedSiteLaunch = {
          ...createDefaultSiteLaunch(
            String(mergedSettings.slug ?? targetPublicSlug),
            mergedSettings.sector,
            mergedSettings.country,
            mergedSettings.sectorTemplateCategory
          ),
          ...(raw.siteLaunch as Record<string, unknown>),
        };
        const rawRsv = (raw.reservationEngine ?? {}) as Record<string, unknown>;
        setPublicSiteData({
          ...base,
          settings: mergedSettings,
          siteLaunch: mergedSiteLaunch,
          feePlans: (Array.isArray(raw.feePlans) ? raw.feePlans : []) as OmniGrowData['feePlans'],
          services: (Array.isArray(raw.services) ? raw.services : []) as OmniGrowData['services'],
          grades: (Array.isArray(raw.grades) ? raw.grades : []) as OmniGrowData['grades'],
          staff: (Array.isArray(raw.staff) ? raw.staff : []) as OmniGrowData['staff'],
          bookings: (Array.isArray(raw.bookings) ? raw.bookings : []) as OmniGrowData['bookings'],
          membershipTiers: (Array.isArray(raw.membershipTiers) ? raw.membershipTiers : []) as OmniGrowData['membershipTiers'],
          reservationEngine: {
            reservations: Array.isArray(rawRsv.reservations) ? rawRsv.reservations : [],
            packages: Array.isArray(rawRsv.packages) ? rawRsv.packages : [],
          } as OmniGrowData['reservationEngine'],
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setPublicSiteData(null);
        setPublicSiteError(err instanceof Error ? err.message : 'Could not load site.');
      })
      .finally(() => {
        if (!cancelled) setPublicSiteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetPublicSlug, data]);

  useEffect(() => {
    if (!data) return;
    const role: StaffRoleKey = data.settings.activeRole ?? 'owner';
    const isSuper = saasUser?.role === 'super_admin';
    const isInternalOnlyTab = activeTab === 'pitch' || activeTab === 'devdocs';
    const roleAllowed = isInternalOnlyTab
      ? isSuper
      : canSettingsRoleAccessTab(data.settings, role, activeTab);
    const moduleOn = isInternalOnlyTab ? isSuper : isModuleEnabled(data.settings, activeTab);
    const ownerOnlyChecklist = activeTab === 'checklist' && role !== 'owner';
    if (!roleAllowed || !moduleOn || ownerOnlyChecklist) {
      const def = getEffectiveRoleDefinition(data.settings, role);
      const fallback =
        (role !== 'owner' && isModuleEnabled(data.settings, 'wizard') ? 'wizard' : null) ??
        def.allowedTabs.find(
          (t) => (role === 'owner' || t !== 'checklist') && isModuleEnabled(data.settings, t)
        ) ??
        (role === 'owner' ? 'checklist' : 'wizard');
      if (fallback !== activeTab) {
        setActiveTab(fallback);
      }
    }
  }, [data, activeTab, saasUser?.role]);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  const notifyPublic = (msg: string) => {
    setPublicToast(msg);
    window.setTimeout(() => {
      setPublicToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  useEffect(() => {
    if (publicPreview) {
      setToast(null);
    } else {
      setPublicToast(null);
    }
  }, [publicPreview]);

  const handleCreate = (params: OnboardingLaunchResult) => {
    const ws = createFreshWorkspace({
      sector: params.sector,
      businessName: params.businessName,
      whatsappNumber: params.whatsappNumber,
      country: params.country,
    });
    const pilotEnd = new Date();
    pilotEnd.setDate(pilotEnd.getDate() + 90);
    const tpl = params.sectorTemplate;
    const enabledRoles = tpl
      ? tpl.roles.reduce<Partial<Record<StaffRoleKey, boolean>>>((acc, r) => {
          acc[r.key] = r.key === 'owner' ? true : r.enabled;
          return acc;
        }, {})
      : undefined;
    const roleOverrides = tpl
      ? tpl.roles.reduce<
          NonNullable<OmniGrowData['settings']['roleOverrides']>
        >((acc, r) => {
          acc[r.key] = {
            label: r.label,
            shortLabel: r.shortLabel,
            summary: r.summary,
            homeTab: r.homeTab,
            allowedTabs: r.allowedTabs,
          };
          return acc;
        }, {})
      : undefined;

    ws.settings = {
      ...ws.settings,
      plan: params.plan,
      pilotEndsAt: params.plan === 'pilot' ? pilotEnd.toISOString().slice(0, 10) : undefined,
      businessEmail: params.businessEmail,
      launchGoal: params.launchGoal,
      estimatedSize: params.estimatedSize,
      whatsappMode: params.whatsappMode ?? 'number',
      ...(tpl
        ? {
            sectorTemplateId: tpl.id,
            sectorTemplateName: tpl.name,
            sectorTemplateCategory: tpl.category,
            sectorTemplateTerminology: { ...tpl.terminology },
            enabledAppModules: {
              ...tpl.enabledModules,
              ...(params.launchGoal === 'crm_only' ? {} : { site: true, integrations: true }),
            },
            enabledRoles,
            roleOverrides,
            templateWizardSteps: tpl.wizardSteps,
          }
        : {
            enabledAppModules: buildPresetModulesMap(
              params.sector,
              params.launchGoal === 'crm_only' ? 'essentials' : 'full'
            ),
          }),
    };

    if (params.siteSetup) {
      const s = params.siteSetup;
      const base =
        ws.siteLaunch ??
        createDefaultSiteLaunch(ws.settings.slug, ws.settings.sector, ws.settings.country);
      const orgId = `org_${uid('').replace('_', '').slice(0, 12)}`;
      const webId = `web_${uid('').replace('_', '').slice(0, 12)}`;
      const appId = `app_${uid('').replace('_', '').slice(0, 12)}`;
      const theme =
        getThemesForSector(ws.settings.sector).find((t) => t.id === s.themeId) ??
        getThemesForSector(ws.settings.sector)[0];
      const now = new Date().toISOString();

      const isCustomVanity = !s.domain.endsWith('.omnigrow365.com');
      ws.siteLaunch = {
        ...base,
        searchQuery: s.domain.split('.')[0] || base.searchQuery,
        selectedDomain: s.domain,
        domainMode: isCustomVanity ? 'vanity_domain' : 'subdomain',
        freeSubdomain: `${ws.settings.slug}.omnigrow365.com`,
        domainReserved: isCustomVanity ? false : true,
        upfrontPaymentRequired: isCustomVanity,
        upfrontPaymentStatus: isCustomVanity ? 'pending_upfront' : 'not_required',
        tldPriceYearly: s.tldPriceYearly,
        enhanceOrgId: orgId,
        enhanceWebsiteId: webId,
        enhanceAppId: appId,
        phpVersion: s.phpVersion,
        sslEnabled: s.sslEnabled,
        includePortalSubdomain: s.includePortalSubdomain,
        includeMoodleSubdomain: s.includeMoodleSubdomain,
        hostingCreated: isCustomVanity ? false : s.completedSteps.hosting,
        dnsRecords: buildDefaultDnsRecords(
          s.domain,
          base.serverIp,
          s.includePortalSubdomain,
          s.includeMoodleSubdomain
        ),
        themeId: theme.id,
        wpAdminEmail: s.wpAdminEmail,
        plugins: s.plugins,
        wordpressInstalled: isCustomVanity ? false : s.completedSteps.wordpress,
        lastRunAt: now,
      };
      ws.integrationEvents = [
        {
          id: uid('evt'),
          eventType: 'wp.enquiry_received',
          summary: `Onboarding staged ${s.domain} with ${theme.name}`,
          targetAction: 'Run Enhance API + WP-CLI worker script from server-side domain plugin',
          payload: {
            domain: s.domain,
            sector: ws.settings.sector,
            themeSlug: theme.slug,
            enhanceOrgId: orgId,
            enhanceWebsiteId: webId,
            dryRun: true,
          },
          status: 'queued',
          createdAt: now,
        },
      ];
      setData(ws);
      setActiveTab('site');
      notify(`Staged ${s.domain} with ${theme.name}. Review your blueprint & DNS records.`);
      return;
    }

    setData(ws);
    setActiveTab('checklist');
    notify(`Opened ${ws.settings.businessName}. Your intake form and checklist are ready.`);
  };

  const handleLoadSample = (preset: 'ZA_SCHOOL' | 'UG_SCHOOL' | 'SALON') => {
    const ws = createSampleWorkspace(preset);
    setData(ws);
    setActiveTab('checklist');
    notify(`Loaded fictional sample: ${ws.settings.businessName}.`);
  };

  const handleUpdateData = (updater: (prev: OmniGrowData) => OmniGrowData) => {
    setData((prev) => (prev ? updater(prev) : prev));
  };

  const handleMarkShared = () => {
    handleUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, sharedLinkAt: todayIso(0) },
    }));
  };

  const handleCopyLink = () => {
    if (!data) return;
    const url = `${window.location.origin}${window.location.pathname}#/intake/${data.settings.slug}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    notify('Intake link copied to clipboard.');
  };

  const hydrateServerWorkspace = (
    raw: OmniGrowData | null,
    tenant: TenantSummary
  ): OmniGrowData => {
    if (raw) {
      const parsed = parseWorkspaceBackup(JSON.stringify(raw));
      if (parsed.ok) {
        parsed.data.settings.businessName = parsed.data.settings.businessName || tenant.businessName;
        parsed.data.settings.plan = tenant.plan;
        parsed.data.settings.damStoragePlan = tenant.damStoragePlan;
        return parsed.data;
      }
    }
    const fresh = createFreshWorkspace({
      sector: tenant.sector,
      businessName: tenant.businessName,
      whatsappNumber: tenant.whatsappNumber,
      country: tenant.country,
    });
    fresh.settings.plan = tenant.plan;
    fresh.settings.damStoragePlan = tenant.damStoragePlan;
    fresh.settings.pilotEndsAt = tenant.pilotEndsAt;
    fresh.settings.businessEmail = tenant.ownerEmail;
    return fresh;
  };

  const handleSaasAuthenticated = async (
    session: SaasAuthSession,
    initialTenant?: TenantSummary,
    initialWorkspace?: OmniGrowData
  ) => {
    setAuthToken(session.token);
    setSaasUser(session.user);
    setLocalDemoMode(false);
    try {
      sessionStorage.removeItem('omnigrow_local_demo_active');
    } catch {
      // ignore
    }
    setShowClassicOnboarding(false);
    setWorkspaceLoadError(null);
    setPublicPreview(false);
    setSitePreview(false);
    setPortalPreview(null);
    setPortalTenantSlug(null);
    if (window.location.hash.startsWith('#/intake/') || window.location.hash.startsWith('#/site/')) {
      window.location.hash = '';
    }

    if (session.user.role === 'super_admin') {
      setActiveTenant(null);
      setData(null);
      setWorkspaceLoading(false);
      notify(`Signed in as Super Admin (${session.user.email}).`);
      return;
    }

    // Tenant owner / staff: immediately load strictly their assigned tenant workspace
    if (initialTenant && initialWorkspace) {
      skipNextSyncRef.current = true;
      setActiveTenant(initialTenant);
      setData(hydrateServerWorkspace(initialWorkspace, initialTenant));
      setWorkspaceLoading(false);
      setActiveTab('checklist');
      notify(`Welcome to ${initialTenant.businessName}.`);
      return;
    }

    if (session.user.tenantId) {
      setWorkspaceLoading(true);
      try {
        const res = await saasApi.getWorkspace(session.user.tenantId);
        skipNextSyncRef.current = true;
        setActiveTenant(res.tenant);
        const ws = hydrateServerWorkspace(res.workspace, res.tenant);
        if (session.user.tenantRole) {
          ws.settings.activeRole = session.user.tenantRole;
        }
        setData(ws);
        setActiveTab('checklist');
        notify(`Opened ${res.tenant.businessName}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not load tenant workspace.';
        setWorkspaceLoadError(msg);
        notify(msg);
      } finally {
        setWorkspaceLoading(false);
      }
    }
  };

  // Restore the signed-in session after a page refresh.
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    saasApi
      .me()
      .then(({ user }) => handleSaasAuthenticated({ token, user }))
      .catch((err: Error & { status?: number }) => {
        if (err.status === 401) setAuthToken(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenTenantFromConsole = (tenant: TenantSummary, workspace: OmniGrowData | null) => {
    skipNextSyncRef.current = true;
    setActiveTenant(tenant);
    setData(hydrateServerWorkspace(workspace, tenant));
    setActiveTab('checklist');
    setSyncState('saved');
    notify(`Viewing tenant workspace: ${tenant.businessName}`);
  };

  const flushWorkspaceSave = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!localDemoMode && activeTenant && saasUser && data) {
      let json = '';
      try {
        json = JSON.stringify(data);
      } catch {
        json = '';
      }
      if (
        json &&
        lastSyncedJsonRef.current &&
        lastSyncedJsonRef.current.tenantId === activeTenant.id &&
        lastSyncedJsonRef.current.json === json
      ) {
        return;
      }
      try {
        await saasApi.saveWorkspace(activeTenant.id, data);
        if (json) {
          lastSyncedJsonRef.current = { tenantId: activeTenant.id, json };
        }
      } catch {
        // best-effort flush before leaving workspace
      }
    }
  };

  const handleBackToSuperAdmin = async () => {
    await flushWorkspaceSave();
    window.location.hash = '';
    setPublicPreview(false);
    setSitePreview(false);
    setPortalPreview(null);
    setPortalTenantSlug(null);
    setActiveTenant(null);
    setData(null);
    setSyncState('idle');
  };

  const handleSaasLogout = async () => {
    await flushWorkspaceSave();
    try {
      await saasApi.logout();
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setSaasUser(null);
    setActiveTenant(null);
    setData(null);
    setLocalDemoMode(false);
    try {
      sessionStorage.removeItem('omnigrow_local_demo_active');
    } catch {
      // ignore
    }
    setWorkspaceLoadError(null);
    setWorkspaceLoading(false);
    setShowClassicOnboarding(false);
    setPublicPreview(false);
    setSitePreview(false);
    setPortalPreview(null);
    setPortalTenantSlug(null);
    window.location.hash = '';
    notify('Signed out.');
  };

  const handleSwitchWorkspace = () => {
    if (saasUser?.role === 'super_admin') {
      handleBackToSuperAdmin();
      return;
    }
    if (saasUser) {
      handleSaasLogout();
      return;
    }
    clearWorkspace();
    window.location.hash = '';
    setData(null);
    setLocalDemoMode(false);
    try {
      sessionStorage.removeItem('omnigrow_local_demo_active');
    } catch {
      // ignore
    }
    setWorkspaceLoadError(null);
    setShowClassicOnboarding(false);
    setPublicPreview(false);
    setSitePreview(false);
    setPortalPreview(null);
    setPortalTenantSlug(null);
  };

  const handleBackupJson = () => {
    if (!data) return;
    const { updated, filename } = exportWorkspaceBackup(data);
    setData(updated);
    notify(`Saved backup file: ${filename}`);
  };

  const handleRestoreJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseWorkspaceBackup(String(reader.result ?? ''));
      if (!res.ok) {
        notify(res.error);
        return;
      }
      setData(res.data);
      setActiveTab('checklist');
      notify(`Restored workspace: ${res.data.settings.businessName}.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toastNode = toast ? (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg max-w-sm"
    >
      {toast}
    </div>
  ) : null;

  // Classic onboarding launched from auth screen
  if (!data && showClassicOnboarding && !saasUser) {
    return (
      <>
        <Onboarding
          onCreate={(params) => {
            setLocalDemoMode(true);
            setShowClassicOnboarding(false);
            handleCreate(params);
          }}
          onLoadSample={(preset) => {
            setLocalDemoMode(true);
            setShowClassicOnboarding(false);
            handleLoadSample(preset);
          }}
        />
        {toastNode}
      </>
    );
  }

  // Public embedded VerifyNow KYC verification portal (standalone link or iframe)
  if (kycEmbedToken) {
    return <PublicKycPortal embedToken={kycEmbedToken} />;
  }

  if (currentHash.startsWith('#/ticket/')) {
    const ticketCode = decodeURIComponent(currentHash.slice('#/ticket/'.length).split('?')[0]);
    return <TicketPage key={ticketCode} code={ticketCode} />;
  }
  if (currentHash.startsWith('#/form/')) {
    const formPath = currentHash.slice('#/form/'.length);
    return <PublicForm key={formPath.split('?')[0]} path={formPath} />;
  }
  if (currentHash.startsWith('#/members/')) {
    const rest = currentHash.slice('#/members/'.length);
    const [rawSlug, rawQs] = rest.split('?');
    const slug = decodeURIComponent(rawSlug || '');
    const mode = new URLSearchParams(rawQs || '').get('mode') === 'gate' ? 'gate' : 'directory';
    return <PublicMemberDirectory key={`${slug}:${mode}`} slug={slug} initialMode={mode} />;
  }
  const pkgMatch = currentHash.match(/^#\/(?:package|event)\/([^?/#]+)/i);
  if (pkgMatch) {
    const pkgSlug = decodeURIComponent(pkgMatch[1]);
    return (
      <DynamicPackagePage
        key={pkgSlug}
        slug={pkgSlug}
        tenantSlug={data?.settings.slug || publicSiteData?.settings.slug}
        packages={data?.reservationEngine?.packages ?? publicSiteData?.reservationEngine?.packages}
        onBack={
          data
            ? () => {
                window.location.hash = '';
                setCurrentHash('');
              }
            : undefined
        }
        onRecordBooking={
          data
            ? (sub) => {
                handleUpdateData((prev) => {
                  const nowDate = sub.createdAt.slice(0, 10);
                  const clientId = `cli-${sub.reference.toLowerCase()}`;
                  const bookingId = `bk-${sub.reference.toLowerCase()}`;
                  const normalizedPhone = sub.phone.replace(/\D+/g, '');
                  const client = {
                    id: clientId,
                    fullName: sub.fullName,
                    phone: sub.phone,
                    normalizedPhone,
                    email: sub.email || undefined,
                    notes: `${sub.packageTitle} (${sub.promoCodeApplied ?? 'Standard'}) · ${sub.guests} guest(s) · ${sub.arrivalDate} to ${sub.departureDate}`,
                    createdAt: nowDate,
                  };
                  const booking = {
                    id: bookingId,
                    clientId,
                    serviceId: '',
                    serviceName: `${sub.packageTitle} (${sub.selectedServices.length} items)`,
                    fulfillmentKind: 'event' as const,
                    staffId: '',
                    staffName: '',
                    date: sub.arrivalDate || nowDate,
                    time: '',
                    price: Math.round(sub.total),
                    depositRequired: 0,
                    depositStatus: 'requested' as const,
                    stage: 'booked' as const,
                    payments: [],
                    notes: `${sub.reference} · Flight: ${sub.flightNumber || 'TBD'} · Stay: ${sub.hotelPreference || 'TBD'} · Code: ${sub.promoCodeApplied || 'None'}. ${sub.notes}`,
                    createdAt: nowDate,
                    source: 'web_intake' as const,
                  };
                  const existingPkgBookings = prev.reservationEngine?.packageBookings ?? [];
                  return {
                    ...prev,
                    clients: [client, ...prev.clients],
                    bookings: [booking, ...prev.bookings],
                    reservationEngine: prev.reservationEngine
                      ? {
                          ...prev.reservationEngine,
                          packageBookings: [sub, ...existingPkgBookings],
                        }
                      : prev.reservationEngine,
                    tasks: [
                      {
                        id: `tsk-${sub.reference.toLowerCase()}`,
                        text: `Package request ${sub.reference} (${sub.packageTitle}): ${sub.fullName}, ${sub.guests} guest(s)`,
                        done: false,
                      },
                      ...prev.tasks,
                    ],
                  };
                });
              }
            : undefined
        }
      />
    );
  }

  // Standalone public site preview (#/site/<slug>) — accessible directly without login
  if (sitePreview && siteSlug && (!data || data.settings.slug.toLowerCase() !== siteSlug.toLowerCase())) {
    if (publicSiteLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-sm text-[#475569]">
          Loading {siteSlug}…
        </div>
      );
    }
    if (publicSiteError || !publicSiteData) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F8FA] px-4 text-center space-y-3">
          <p className="text-base font-semibold text-[#0F172A]">Site unavailable</p>
          <p className="text-xs text-[#64748B]">{publicSiteError || 'This workspace site could not be found.'}</p>
          <button
            type="button"
            onClick={() => {
              window.location.hash = '';
              setSiteSlug(null);
              setSitePreview(false);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
          >
            Back to OmniGrow
          </button>
        </div>
      );
    }
    return (
      <>
        <WordPressMockup
          data={publicSiteData}
          isOwnerPreview={false}
          onOpenIntakeForm={() => {
            window.location.hash = `#/intake/${publicSiteData.settings.slug}`;
            setSiteSlug(null);
            setSitePreview(false);
            setPublicPreview(true);
          }}
          onExit={() => {
            window.location.hash = '';
            setSiteSlug(null);
            setSitePreview(false);
          }}
        />
        {toastNode}
      </>
    );
  }

  // Standalone One-Page Checkout (#/checkout/<slug>) — works standalone or embedded in WordPress, Shopify, or Wix
  if (currentHash.startsWith('#/checkout/')) {
    const checkoutSlug = currentHash.replace(/^#\/checkout\//, '').split('?')[0];
    return (
      <>
        <OnePageCheckoutView
          key={checkoutSlug}
          slug={checkoutSlug}
          onExit={() => {
            window.location.hash = '';
          }}
          onOpenPortal={(slug, code) => {
            const qs = new URLSearchParams({ tenant: slug });
            if (code) qs.set('code', code);
            window.location.hash = `#/portal/customer?${qs.toString()}`;
          }}
        />
        {toastNode}
      </>
    );
  }

  // Standalone Customer Self-Service Portal (#/portal/customer?tenant=<slug>)
  if (portalPreview && !data && !portalGateDismissed) {
    if ((portalPreview === 'customer' || portalPreview === 'client') && portalTenantSlug) {
      const codeParam = (() => {
        try {
          const qi = currentHash.indexOf('?');
          return qi >= 0 ? new URLSearchParams(currentHash.slice(qi + 1)).get('code') || '' : '';
        } catch {
          return '';
        }
      })();
      return (
        <>
          <StandaloneCustomerPortal
            slug={portalTenantSlug}
            businessName={publicSiteData?.settings.businessName}
            initialAccessCode={codeParam}
            onOpenCheckout={(slug, promoCode) => {
              window.location.hash = `#/checkout/${encodeURIComponent(slug)}${
                promoCode ? `?promo=${encodeURIComponent(promoCode)}` : ''
              }`;
            }}
            onOpenStaffSignIn={() => {
              setPortalGateDismissed(true);
            }}
            onExit={() => {
              window.location.hash = '';
              setPortalPreview(null);
              setPortalTenantSlug(null);
              setPortalGateDismissed(false);
            }}
          />
          {toastNode}
        </>
      );
    }

    const portalLabel =
      portalPreview === 'parent'
        ? 'Parent Portal'
        : portalPreview === 'stylist'
        ? 'Team Portal'
        : 'Customer Portal';
    const businessTitle = publicSiteData?.settings.businessName || portalTenantSlug || 'OmniGrow';
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] px-4 py-10">
        <div className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#0F5C4D] uppercase tracking-wider">
              {portalLabel}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
              {businessTitle}
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              {saasUser?.role === 'super_admin' && !activeTenant
                ? `Open the ${portalTenantSlug ? `"${portalTenantSlug}"` : 'business'} workspace from your Super Admin console to view or preview this ${portalLabel.toLowerCase()}.`
                : `Sign in to the ${businessTitle} workspace to access customer accounts, bookings, invoices, and contracts securely.`}
            </p>
          </div>
          {publicSiteLoading && (
            <p className="text-xs text-[#64748B]">Loading business details…</p>
          )}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setPortalGateDismissed(true)}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              {saasUser?.role === 'super_admin' && !activeTenant
                ? 'Go to Super Admin console'
                : 'Sign in to workspace'}
            </button>
            {portalTenantSlug && (
              <button
                type="button"
                onClick={() => {
                  window.location.hash = `#/site/${encodeURIComponent(portalTenantSlug)}`;
                  setPortalPreview(null);
                  setPortalTenantSlug(null);
                  setSiteSlug(portalTenantSlug);
                  setSitePreview(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                View public website &amp; availability
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                setPortalPreview(null);
                setPortalTenantSlug(null);
                setPortalGateDismissed(false);
              }}
              className="w-full px-4 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Back to OmniGrow
            </button>
          </div>
        </div>
        {toastNode}
      </div>
    );
  }

  // SaaS Auth Gate (Super Admin / Tenant Sign-in / Self-serve New Workspace)
  // Visitors send enquiries without signing in.
  if (publicPreview && !saasUser && !data) {
    const intakeSlug = currentHash.replace(/^#\/intake\//, '').split('?')[0];
    return (
      <PublicEnquiry
        key={intakeSlug}
        slug={intakeSlug}
        onExit={() => {
          window.location.hash = '';
          setPublicPreview(false);
        }}
      />
    );
  }

  if (!saasUser && !localDemoMode && !data) {
    return (
      <>
        <SaasAuthGate
          adminRoute={currentHash.startsWith('#/admin')}
          onExitAdmin={() => {
            window.location.hash = '';
          }}
          onAuthenticated={handleSaasAuthenticated}
          onStartLocalDemo={(preset) => {
            setLocalDemoMode(true);
            try {
              sessionStorage.setItem('omnigrow_local_demo_active', '1');
            } catch {
              // ignore
            }
            handleLoadSample(preset);
          }}
          onOpenClassicOnboarding={() => {
            const saved = loadWorkspace();
            if (saved) {
              setLocalDemoMode(true);
              try {
                sessionStorage.setItem('omnigrow_local_demo_active', '1');
              } catch {
                // ignore
              }
              setData(saved);
            } else {
              setShowClassicOnboarding(true);
            }
          }}
        />
        {toastNode}
      </>
    );
  }

  // Super Admin Platform Console
  if (saasUser?.role === 'super_admin' && !activeTenant) {
    return (
      <>
        <SuperAdminConsole
          user={saasUser}
          onOpenTenant={handleOpenTenantFromConsole}
          onLogout={handleSaasLogout}
          onNotify={notify}
        />
        {toastNode}
      </>
    );
  }

  // Signed-in tenant/staff loading or workspace-load failure recovery
  if (saasUser && saasUser.role !== 'super_admin' && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] px-4">
        <div className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-4 text-center">
          <h1 className="font-display text-xl font-semibold text-[#0F172A]">
            {workspaceLoading ? 'Loading your workspace…' : 'Could not open workspace'}
          </h1>
          <p className="text-xs text-[#64748B] leading-relaxed">
            {workspaceLoading
              ? `Connecting to ${saasUser.tenantName || 'your assigned workspace'}…`
              : workspaceLoadError || 'We could not load your assigned workspace right now.'}
          </p>
          {!workspaceLoading && (
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  const token = getAuthToken();
                  if (token) void handleSaasAuthenticated({ token, user: saasUser });
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSaasLogout}
                className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
        {toastNode}
      </div>
    );
  }

  if (!data) {
    return (
      <>
        <Onboarding
          onCreate={(params) => {
            setLocalDemoMode(true);
            try {
              sessionStorage.setItem('omnigrow_local_demo_active', '1');
            } catch {
              // ignore
            }
            handleCreate(params);
          }}
          onLoadSample={(preset) => {
            setLocalDemoMode(true);
            try {
              sessionStorage.setItem('omnigrow_local_demo_active', '1');
            } catch {
              // ignore
            }
            handleLoadSample(preset);
          }}
        />
        {toastNode}
      </>
    );
  }

  // Standalone public parent/client intake preview
  if (publicPreview) {
    const canExitToWorkspace = Boolean(saasUser || localDemoMode);
    return (
      <>
        <IntakeForm
          data={data}
          isPublicPreview
          onUpdateData={handleUpdateData}
          onOpenPortal={openCheckoutPortal}
          onExitPreview={
            canExitToWorkspace
              ? () => {
                  window.location.hash = '';
                  setPublicPreview(false);
                }
              : undefined
          }
          onNotify={notifyPublic}
        />
        {publicToast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg">
            {publicToast}
          </div>
        )}
      </>
    );
  }

  // Standalone shared DAM asset viewer (#/dam/:slug/:code)
  if (damShareLink) {
    return (
      <>
        <PublicDamAssetView
          data={data}
          damLink={damShareLink}
          onExit={() => {
            window.location.hash = '';
            setDamShareLink(null);
          }}
        />
        {toastNode}
      </>
    );
  }

  // Standalone public credential verification view (#/verify/:code)
  if (verifyCredentialCode) {
    return (
      <>
        <PublicCredentialVerifyView
          data={data}
          code={verifyCredentialCode}
          onExit={() => {
            window.location.hash = '';
            setVerifyCredentialCode(null);
          }}
        />
        {toastNode}
      </>
    );
  }

  // Standalone independent Chair Renter / Commission Stylist subdomain workspace
  if (stylistSubdomainSlug) {
    return (
      <>
        <StylistSubdomainView
          data={data}
          initialStylistSlug={stylistSubdomainSlug}
          onUpdateData={handleUpdateData}
          onNotify={notify}
          onExit={() => {
            window.location.hash = '';
            setStylistSubdomainSlug(null);
          }}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg flex items-center gap-3">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-white/70 hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  // Standalone full-screen Parent / Client / Stylist portal preview
  if (portalPreview) {
    return (
      <>
        <PortalPreview
          data={data}
          portalKind={portalPreview}
          initialContractId={portalContractId}
          initialLearnerId={portalLearnerId}
          initialClientId={portalClientId}
          onUpdateData={handleUpdateData}
          onNotify={notify}
          onExit={() => {
            window.location.hash = '';
            setPortalPreview(null);
            setPortalContractId(null);
            setPortalLearnerId(null);
            setPortalClientId(null);
            setPortalTenantSlug(null);
          }}
          onOpenBookingForm={() => {
            window.location.hash = `#/intake/${data.settings.slug}`;
            setPortalPreview(null);
            setPublicPreview(true);
          }}
          onOpenStylistSubdomain={(slug) => {
            window.location.hash = `#/stylist/${encodeURIComponent(slug)}`;
            setPortalPreview(null);
            setStylistSubdomainSlug(slug);
          }}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg">
            {toast}
          </div>
        )}
      </>
    );
  }

  // Standalone full-page WordPress dummy mockup front page
  if (sitePreview) {
    return (
      <>
        <WordPressMockup
          data={data}
          isOwnerPreview
          onSelectTheme={(themeId) => {
            handleUpdateData((prev) => ({
              ...prev,
              siteLaunch: {
                ...(prev.siteLaunch ??
                  createDefaultSiteLaunch(
                    prev.settings.slug,
                    prev.settings.sector,
                    prev.settings.country
                  )),
                themeId,
              },
            }));
          }}
          onOpenIntakeForm={() => {
            window.location.hash = `#/intake/${data.settings.slug}`;
            setSitePreview(false);
            setPublicPreview(true);
          }}
          onOpenPortal={(kind) => {
            window.location.hash = `#/portal/${kind}?tenant=${encodeURIComponent(data.settings.slug)}`;
            setSitePreview(false);
            setPortalTenantSlug(data.settings.slug);
            setPortalPreview(kind);
          }}
          onExit={() => {
            window.location.hash = '';
            setSitePreview(false);
          }}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg">
            {toast}
          </div>
        )}
      </>
    );
  }

  const isSchool = data.settings.sector === 'school';
  const profile = COUNTRY_PROFILES[data.settings.country];
  const activeRole: StaffRoleKey = data.settings.activeRole ?? 'owner';
  const roleDef = getEffectiveRoleDefinition(data.settings, activeRole);
  const availableRoles = getEffectiveRoles(data.settings);

  const handleSelectRole = (nextRole: StaffRoleKey) => {
    const nextDef = getEffectiveRoleDefinition(data.settings, nextRole);
    handleUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, activeRole: nextRole },
    }));
    if (!nextDef.allowedTabs.includes(activeTab) || !isModuleEnabled(data.settings, activeTab)) {
      const fallback =
        (isModuleEnabled(data.settings, nextDef.homeTab) ? nextDef.homeTab : null) ??
        nextDef.allowedTabs.find((t) => isModuleEnabled(data.settings, t)) ??
        'checklist';
      setActiveTab(fallback);
    }
    notify(`Viewing workspace as ${nextDef.label}.`);
  };

  // 8 merged sector-scoped & role-scoped sidebar hubs (keeping all sub-tabs intact)
  type NavHub = {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tabs: { id: WorkspaceTab; label: string }[];
  };

  const tplName = data.settings.sectorTemplateName;
  const tplTerm = data.settings.sectorTemplateTerminology;
  const isCustomSectorTpl = Boolean(
    data.settings.sectorTemplateCategory &&
      data.settings.sectorTemplateCategory !== 'education' &&
      data.settings.sectorTemplateCategory !== 'beauty'
  );

  const allHubs: NavHub[] = isSchool
    ? [
        activeRole === 'owner'
          ? {
              id: 'checklist',
              label: 'Launch checklist',
              icon: CheckSquare,
              tabs: [{ id: 'checklist', label: 'Launch checklist' }],
            }
          : {
              id: 'wizard',
              label: 'Workspace home',
              icon: CheckSquare,
              tabs: [{ id: 'wizard', label: 'Workspace home' }],
            },
        {
          id: 'intake_hub',
          label: 'Forms & intake',
          icon: UserPlus,
          tabs: [
            { id: 'intake', label: isCustomSectorTpl && tplTerm ? `${tplTerm.bookingLabel} form` : 'Enrolment form' },
            { id: 'share', label: 'Share & QR' },
            { id: 'import', label: 'Import CSV' },
          ],
        },
        {
          id: 'crm_hub',
          label: isCustomSectorTpl && tplTerm ? `${tplTerm.customerLabel}s & orders` : 'Orders & bookings',
          icon: Kanban,
          tabs: [
            { id: 'crm', label: isCustomSectorTpl && tplTerm ? `${tplTerm.customerLabel} approvals` : 'Approvals & pipeline' },
            { id: 'attendance', label: 'Class attendance' },
            { id: 'reservations', label: 'Events & reservations' },
            { id: 'memberships', label: 'Memberships' },
          ],
        },
        {
          id: 'finance_hub',
          label: 'Finance',
          icon: Receipt,
          tabs: [
            { id: 'invoices', label: isCustomSectorTpl && tplTerm ? tplTerm.invoiceLabel : 'Invoices & AR' },
            { id: 'customer_ledger', label: 'Customer credits' },
            { id: 'billing_engine', label: 'Billing & tax' },
            { id: 'embedded_finance', label: 'Embedded finance' },
            { id: 'rewards', label: 'Rewards & eWallet' },
            { id: 'payables', label: 'Expenses & bills' },
            { id: 'finance_intel', label: 'Reports' },
          ],
        },
        {
          id: 'docs_hub',
          label: 'Content & docs',
          icon: FileSignature,
          tabs: [
            { id: 'docs', label: 'Docs & signing' },
            { id: 'kyc', label: 'KYC & VerifyNow' },
            { id: 'contracts', label: 'Contracts' },
            { id: 'card_studio', label: 'Card & ID studio' },
            { id: 'dam', label: 'Templates & media' },
            { id: 'ai', label: 'AI workbench' },
          ],
        },
        {
          id: 'web_hub',
          label: 'Online Store',
          icon: Globe,
          tabs: [
            { id: 'site', label: 'Themes & site' },
            { id: 'integrations', label: 'Apps & Woo' },
          ],
        },
        {
          id: 'portals_hub',
          label: 'Customers & portals',
          icon: ShieldCheck,
          tabs: [{ id: 'portals', label: 'Customer portals' }],
        },
        {
          id: 'settings_hub',
          label: 'Settings',
          icon: Settings,
          tabs: [
            { id: 'config_wizards', label: 'Setup wizards' },
            { id: 'setup', label: isCustomSectorTpl && tplName ? `${tplName.split('&')[0].trim()} setup` : 'School setup' },
            { id: 'plans', label: 'Plan & usage' },
            ...(saasUser?.role === 'super_admin'
              ? [
                  { id: 'pitch' as WorkspaceTab, label: 'Pitch deck' },
                  { id: 'devdocs' as WorkspaceTab, label: 'Backend docs' },
                ]
              : []),
          ],
        },
      ]
    : [
        activeRole === 'owner'
          ? {
              id: 'checklist',
              label: 'Launch checklist',
              icon: CheckSquare,
              tabs: [{ id: 'checklist', label: 'Launch checklist' }],
            }
          : {
              id: 'wizard',
              label: 'Workspace home',
              icon: CheckSquare,
              tabs: [{ id: 'wizard', label: 'Workspace home' }],
            },
        {
          id: 'intake_hub',
          label: 'Forms & intake',
          icon: UserPlus,
          tabs: [
            { id: 'intake', label: isCustomSectorTpl && tplTerm ? `${tplTerm.bookingLabel} form` : 'Booking form' },
            { id: 'share', label: 'Share & QR' },
            { id: 'import', label: 'Import contacts' },
          ],
        },
        {
          id: 'clients_hub',
          label: isCustomSectorTpl && tplTerm ? `${getSectorCopy(data.settings).customerLabelPlural} & orders` : 'Orders & bookings',
          icon: Kanban,
          tabs: [
            { id: 'crm', label: isCustomSectorTpl && tplTerm ? `${tplTerm.customerLabel} approvals` : 'Approvals & pipeline' },
            { id: 'schedule', label: isCustomSectorTpl && tplTerm ? getSectorCopy(data.settings).scheduleHeading : 'Appointments' },
            { id: 'reservations', label: isCustomSectorTpl && tplTerm ? tplTerm.resourceLabel : 'Events & reservations' },
            { id: 'memberships', label: 'Memberships' },
          ],
        },
        {
          id: 'finance_hub',
          label: 'Finance',
          icon: Receipt,
          tabs: [
            { id: 'chairs', label: 'Team & commissions' },
            { id: 'customer_ledger', label: 'Customer credits' },
            { id: 'billing_engine', label: isCustomSectorTpl && tplTerm ? tplTerm.invoiceLabel : 'Billing & tax' },
            { id: 'embedded_finance', label: 'Embedded finance' },
            { id: 'rewards', label: 'Discounts & eWallet' },
            { id: 'payables', label: 'Expenses & bills' },
            { id: 'finance_intel', label: 'Reports' },
          ],
        },
        {
          id: 'docs_hub',
          label: 'Content & docs',
          icon: FileSignature,
          tabs: [
            { id: 'docs', label: 'Docs & signing' },
            { id: 'kyc', label: 'KYC & VerifyNow' },
            { id: 'contracts', label: 'Contracts' },
            { id: 'card_studio', label: 'Card & ID studio' },
            { id: 'dam', label: 'Templates & media' },
            { id: 'ai', label: 'AI workbench' },
          ],
        },
        {
          id: 'web_hub',
          label: 'Online Store',
          icon: Globe,
          tabs: [
            { id: 'site', label: 'Themes & site' },
            { id: 'integrations', label: 'Apps & Woo' },
          ],
        },
        {
          id: 'portals_hub',
          label: 'Customers & portals',
          icon: ShieldCheck,
          tabs: [{ id: 'portals', label: 'Customer portals' }],
        },
        {
          id: 'settings_hub',
          label: 'Settings',
          icon: Settings,
          tabs: [
            { id: 'config_wizards', label: 'Setup wizards' },
            { id: 'setup', label: getSectorCopy(data.settings).setupMenuLabel },
            { id: 'plans', label: 'Plan & usage' },
            ...(saasUser?.role === 'super_admin'
              ? [
                  { id: 'pitch' as WorkspaceTab, label: 'Pitch deck' },
                  { id: 'devdocs' as WorkspaceTab, label: 'Backend docs' },
                ]
              : []),
          ],
        },
      ];

  const isSuperAdmin = saasUser?.role === 'super_admin';

  const navHubs = allHubs
    .map((hub) => ({
      ...hub,
      tabs: hub.tabs.filter((t) => {
        if (t.id === 'pitch' || t.id === 'devdocs') return isSuperAdmin;
        return (
          isModuleEnabled(data.settings, t.id) &&
          canSettingsRoleAccessTab(data.settings, activeRole, t.id)
        );
      }),
    }))
    .filter((hub) => hub.tabs.length > 0);

  const currentHub =
    navHubs.find((h) => h.tabs.some((t) => t.id === activeTab)) ?? navHubs[0] ?? allHubs[0];
  const currentSubTab = currentHub.tabs.find((t) => t.id === activeTab) ?? currentHub.tabs[0];
  const portalsEnabled = isModuleEnabled(data.settings, 'portals');
  const intakeEnabled = isModuleEnabled(data.settings, 'intake');
  const siteEnabled = isModuleEnabled(data.settings, 'site');
  const docsEnabled = isModuleEnabled(data.settings, 'docs');
  const aiEnabled = isModuleEnabled(data.settings, 'ai');

  const openSitePreview = () => {
    window.location.hash = `#/site/${data.settings.slug}`;
    setSitePreview(true);
  };

  const navigate = (tab: WorkspaceTab) => {
    if (!isModuleEnabled(data.settings, tab)) {
      notify('That module is turned off. Enable it under Setup > Workspace modules.');
      setMobileMenuOpen(false);
      return;
    }
    if ((tab === 'pitch' || tab === 'devdocs') && !isSuperAdmin) {
      notify('Super Admin access is required for that section.');
      setMobileMenuOpen(false);
      return;
    }
    const role: StaffRoleKey = data.settings.activeRole ?? 'owner';
    if (tab !== 'pitch' && tab !== 'devdocs' && !canSettingsRoleAccessTab(data.settings, role, tab)) {
      const def = getEffectiveRoleDefinition(data.settings, role);
      notify(`${def.label} does not have access to that module. Switch roles to open it.`);
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:flex w-[248px] shrink-0 bg-white border-r border-[#E4E7EC] flex-col justify-between sticky top-0 h-screen">
        <div className="p-5 space-y-6 overflow-y-auto">
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
              OmniGrow
            </span>
            <p className="text-xs text-[#64748B] mt-1 truncate" title={data.settings.businessName}>
              {data.settings.businessName}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {tplName
                ? `${tplName} · ${profile.currencyCode}`
                : isSchool
                ? `School · ${profile.label} (${profile.currencyCode})`
                : `${getSectorCopy(data.settings).categoryKey === 'salon' ? 'Salon' : getSectorCopy(data.settings).recordLabel} · ${profile.label} (${profile.currencyCode})`}
            </p>
          </div>

          <nav className="space-y-0.5" aria-label="Workspace navigation">
            {navHubs.map((hub) => {
              const Icon = hub.icon;
              const active = hub.tabs.some((t) => t.id === activeTab);
              return (
                <div key={hub.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => navigate(hub.tabs[0].id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F8FA] font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{hub.label}</span>
                    {(hub.id === 'crm_hub' || hub.id === 'clients_hub') && pendingApprovalsCount > 0 && (
                      <span
                        className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-semibold bg-[#FEF3C7] text-[#92400E] rounded shrink-0"
                        title={`${pendingApprovalsCount} pending approval(s)`}
                      >
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                  {active && hub.tabs.length > 1 && (
                    <div className="pl-7 pr-2 py-0.5 space-y-0.5">
                      {hub.tabs.map((sub) => {
                        const subActive = sub.id === activeTab;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigate(sub.id)}
                            className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md transition-colors cursor-pointer truncate ${
                              subActive
                                ? 'text-[#0F5C4D] font-semibold bg-[#F7F8FA]'
                                : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                            }`}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E4E7EC] space-y-1.5">
          <PWAInstallButton compact />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleBackupJson}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Download JSON backup"
            >
              <Download className="w-3.5 h-3.5 text-[#64748B]" />
              Backup
            </button>
            <label
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Restore from JSON backup"
            >
              <Upload className="w-3.5 h-3.5 text-[#64748B]" />
              Restore
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreJson}
                className="hidden"
              />
            </label>
          </div>
          {data.settings.lastBackupAt && (
            <p className="text-[11px] text-[#94A3B8] px-1 font-mono-num">
              Last backup: {data.settings.lastBackupAt.slice(0, 10)}
            </p>
          )}
          <button
            type="button"
            onClick={handleSwitchWorkspace}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FA] rounded-lg transition-colors cursor-pointer"
          >
            {saasUser?.role === 'super_admin' ? (
              <>
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Super Admin
              </>
            ) : saasUser ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Back to sign-in
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 bg-white h-full border-r border-[#E4E7EC] p-5 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-display text-lg font-bold text-[#0F172A]">OmniGrow</span>
                  <p className="text-xs text-[#64748B] mt-0.5">{data.settings.businessName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="p-1.5 text-[#64748B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-0.5">
                {navHubs.map((hub) => {
                  const Icon = hub.icon;
                  const active = hub.tabs.some((t) => t.id === activeTab);
                  return (
                    <div key={hub.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => navigate(hub.tabs[0].id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg cursor-pointer ${
                          active
                            ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                            : 'text-[#475569] font-medium'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate flex-1 text-left">{hub.label}</span>
                        {(hub.id === 'crm_hub' || hub.id === 'clients_hub') && pendingApprovalsCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-semibold bg-[#FEF3C7] text-[#92400E] rounded shrink-0">
                            {pendingApprovalsCount}
                          </span>
                        )}
                      </button>
                      {active && hub.tabs.length > 1 && (
                        <div className="pl-7 pr-2 py-0.5 space-y-0.5">
                          {hub.tabs.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => navigate(sub.id)}
                              className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md cursor-pointer truncate ${
                                sub.id === activeTab
                                  ? 'text-[#0F5C4D] font-semibold bg-[#F7F8FA]'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {sub.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-1.5 border-t border-[#E4E7EC] pt-3">
              <PWAInstallButton compact />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleBackupJson}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#64748B]" />
                  Backup
                </button>
                <label className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#64748B]" />
                  Restore
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleRestoreJson}
                    className="hidden"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={handleSwitchWorkspace}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                {saasUser?.role === 'super_admin' ? (
                  <>
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Super Admin
                  </>
                ) : saasUser ? (
                  <>
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Back to sign-in
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className={`flex-1 min-w-0 flex flex-col ${printTarget ? 'no-print' : ''}`}>
        {saasUser?.role === 'super_admin' && activeTenant && (
          <div className="no-print bg-[#0F172A] text-white px-4 md:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
              <span className="truncate">
                Super Admin viewing tenant:{' '}
                <strong className="font-semibold">{activeTenant.businessName}</strong>
                <span className="text-slate-400 ml-1.5 hidden sm:inline">
                  ({activeTenant.sector} · {activeTenant.country} · {activeTenant.plan})
                </span>
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {syncState === 'saving' && (
                <span className="text-[11px] text-slate-300">Saving…</span>
              )}
              {syncState === 'saved' && (
                <span className="text-[11px] text-[#5EEAD4]">Synced</span>
              )}
              {syncState === 'error' && (
                <span className="text-[11px] text-amber-300">Sync error</span>
              )}
              <button
                type="button"
                onClick={handleBackToSuperAdmin}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-md font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                Super Admin Console
              </button>
            </div>
          </div>
        )}
        <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 md:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] truncate hidden sm:inline">{data.settings.businessName}</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-medium text-[#0F172A] truncate">{currentHub.label}</span>
              {currentHub.tabs.length > 1 && currentSubTab && (
                <>
                  <span className="text-[#CBD5E1] hidden md:inline">/</span>
                  <span className="text-[#64748B] truncate hidden md:inline">
                    {currentSubTab.label}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {saasUser && saasUser.role !== 'super_admin' && activeTenant && (syncState === 'saving' || syncState === 'error') && (
              <span
                className={`hidden md:inline-flex text-[11px] font-medium px-2 py-1 rounded-md whitespace-nowrap ${
                  syncState === 'error'
                    ? 'text-[#B91C1C] bg-[#FEF2F2]'
                    : 'text-[#64748B] bg-[#F8FAFC]'
                }`}
              >
                {syncState === 'saving' ? 'Saving…' : 'Sync error'}
              </span>
            )}
            <label className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg text-xs text-[#475569]">
              <span>Role:</span>
              <select
                aria-label="Preview workspace as role"
                value={activeRole}
                onChange={(e) => handleSelectRole(e.target.value as StaffRoleKey)}
                className="bg-transparent font-semibold text-[#0F172A] focus:outline-none cursor-pointer"
              >
                {availableRoles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            {siteEnabled && (
              <button
                type="button"
                onClick={openSitePreview}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                View online store
              </button>
            )}
            {portalsEnabled && (
              <button
                type="button"
                onClick={() => {
                  const target = isSchool ? 'parent' : 'customer';
                  window.location.hash = `#/portal/${target}?tenant=${encodeURIComponent(data.settings.slug)}`;
                  setPortalTenantSlug(data.settings.slug);
                  setPortalPreview(target);
                }}
                className="hidden lg:inline-flex px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg whitespace-nowrap cursor-pointer"
              >
                {getSectorCopy(data.settings).portalName}
              </button>
            )}
            {intakeEnabled && (
              <button
                type="button"
                onClick={() => {
                  setToast(null);
                  window.location.hash = `#/intake/${data.settings.slug}`;
                  setPublicPreview(true);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg whitespace-nowrap cursor-pointer"
              >
                {getSectorCopy(data.settings).topBarPreviewFormLabel}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 pt-5 pb-24 lg:py-8">
          {/* Sub-tab bar when the active hub merges multiple modules */}
          {currentHub.tabs.length > 1 && (
            <div className="no-print mb-6 flex items-center justify-between gap-4 border-b border-[#E4E7EC] overflow-x-auto overflow-y-hidden">
              <div className="flex items-center gap-1" role="tablist" aria-label={`${currentHub.label} views`}>
                {currentHub.tabs.map((sub) => {
                  const isActive = activeTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => navigate(sub.id)}
                      className={`px-3.5 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                        isActive
                          ? 'border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                          : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
              {currentHub.id === 'web_hub' && siteEnabled && (
                <button
                  type="button"
                  onClick={openSitePreview}
                  className="mb-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Open WP mockup
                </button>
              )}
            </div>
          )}

          {!(isSuperAdmin && (activeTab === 'pitch' || activeTab === 'devdocs')) && !isModuleEnabled(data.settings, activeTab) && (
            <div className="mb-5 p-4 bg-white border border-[#E4E7EC] rounded-xl text-xs text-[#475569]">
              This module is turned off in Setup. Switching you to an active module.
            </div>
          )}
          {!(isSuperAdmin && (activeTab === 'pitch' || activeTab === 'devdocs')) && !canSettingsRoleAccessTab(data.settings, activeRole, activeTab) && (
            <div className="mb-5 p-4 bg-white border border-[#E4E7EC] rounded-xl text-xs text-[#475569]">
              This section is hidden for <strong className="text-[#0F172A]">{roleDef.label}</strong>. Switching you to an allowed module.
            </div>
          )}
          {activeTab === 'checklist' && activeRole === 'owner' && (
            <ChecklistView
              data={data}
              onNavigate={navigate}
              onMarkShared={handleMarkShared}
              onCopyLink={handleCopyLink}
            />
          )}
          {(activeTab === 'wizard' || (activeTab === 'checklist' && activeRole !== 'owner')) && (
            <RoleWizardHome
              data={data}
              activeRole={activeRole}
              onNavigate={navigate}
              onOpenPackagesTab={openPackagesTab}
              pendingApprovalsCount={pendingApprovalsCount}
              onOpenStylistSubdomain={(slug) => {
                window.location.hash = `#/stylist/${encodeURIComponent(slug)}`;
                setStylistSubdomainSlug(slug);
              }}
            />
          )}
          {activeTab === 'intake' && (
            <FormsHub
              tenantId={activeTenant?.id}
              localWorkspaceKey={
                activeTenant?.slug ||
                data.settings.businessName
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-|-$/g, '') ||
                'demo'
              }
              businessName={data.settings.businessName}
              currency={data.settings.country === 'UG' ? 'UGX' : 'ZAR'}
              catalog={[...(data.services ?? []), ...(data.feePlans ?? []).map((p) => ({ name: p.name, price: p.amount }))]}
              services={(data.services ?? []).map((s) => ({ id: s.id, name: s.name }))}
              resources={(data.staff ?? []).map((st) => ({ id: st.id, name: st.name }))}
              crmRecords={buildCrmPrefillRecords(data)}
              membershipTiers={data.membershipTiers ?? []}
              packages={(data.reservationEngine?.packages ?? []).map((p) => ({
                id: p.id,
                slug: p.slug,
                title: p.title,
                active: p.active,
              }))}
              onOpenMemberships={() => navigate('memberships')}
              newBookingTarget={data.settings.newBookingTarget ?? 'engine'}
              onChangeNewBookingTarget={(target) => {
                handleUpdateData((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    newBookingTarget: target,
                  },
                }));
                notify(
                  target === 'engine'
                    ? 'New booking now opens the booking engine.'
                    : 'New booking default updated.'
                );
              }}
              onSendFileToOcr={
                docsEnabled
                  ? (file) => {
                      setOcrInitialKind('auto');
                      setPendingOcrFile({ ...file, kind: 'auto' });
                      setActiveTab('docs');
                      notify(`Loaded ${file.name} into Docs & OCR AI scanner.`);
                    }
                  : undefined
              }
            >
              <IntakeForm
                data={data}
                tenantId={activeTenant?.id}
                onUpdateData={handleUpdateData}
                onNavigate={navigate}
                onOpenPortal={openCheckoutPortal}
                onNotify={notify}
              />
            </FormsHub>
          )}
          {activeTab === 'crm' && (
            <Approvals
              tenantId={activeTenant?.id}
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
            />
          )}
          {activeTab === 'crm' && (
            <CrmPipeline
              data={data}
              tenantId={activeTenant?.id}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onOpenDoc={
                docsEnabled
                  ? (refCode) => {
                      setFocusDocRef(refCode);
                      setActiveTab('docs');
                    }
                  : undefined
              }
              onOpenPrint={setPrintTarget}
              onOpenContractPortal={openContractPortal}
              onNotify={notify}
            />
          )}
          {activeTab === 'attendance' && isSchool && (
            <AttendanceView
              data={data}
              onUpdateData={handleUpdateData}
              onSendToLedger={openLedgerWithDraft}
              onNotify={notify}
            />
          )}
          {activeTab === 'invoices' && isSchool && (
            <InvoicesView
              data={data}
              onUpdateData={handleUpdateData}
              onOpenPrint={setPrintTarget}
              onOpenCustomerLedger={() => navigate('customer_ledger')}
              onNotify={notify}
            />
          )}
          {activeTab === 'customer_ledger' && (
            <CustomerLedgerView
              data={data}
              tenantKey={activeTenant?.id || data.settings.businessName || 'workspace'}
              pendingDraft={pendingLedgerDraft}
              onClearPendingDraft={() => setPendingLedgerDraft(null)}
              onOpenInvoices={() => navigate(isSchool ? 'invoices' : 'billing_engine')}
              onNotify={notify}
            />
          )}
          {activeTab === 'billing_engine' && (
            <BillingEngineView
              data={data}
              onUpdateData={handleUpdateData}
              onOpenWizard={() => openSetupWizard('fee_engine')}
              onNotify={notify}
            />
          )}
          {activeTab === 'embedded_finance' && (
            <VertoEmbeddedFinanceView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              onNavigate={navigate}
            />
          )}
          {activeTab === 'rewards' && (
            <RewardsHubView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
            />
          )}
          {activeTab === 'reservations' && (
            <ReservationEngineView
              data={data}
              onUpdateData={handleUpdateData}
              onOpenBillingEngine={() => navigate('billing_engine')}
              onSendToLedger={openLedgerWithDraft}
              onOpenWizard={() => openSetupWizard('bookings_engine')}
              initialTab={initialRsvTab}
              onClearInitialTab={() => setInitialRsvTab(null)}
              onNotify={notify}
            />
          )}
          {activeTab === 'memberships' && (
            <MembershipTiersView
              data={data}
              onUpdateData={handleUpdateData}
              onOpenBillingEngine={() => navigate('billing_engine')}
              onOpenPortal={() => {
                window.location.hash = `#/portal/customer?tenant=${encodeURIComponent(data.settings.slug)}`;
                setPortalTenantSlug(data.settings.slug);
                setPortalPreview('customer');
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'payables' && (
            <PayablesView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              onScanBill={
                docsEnabled
                  ? (kind) => {
                      setOcrInitialKind(kind);
                      setActiveTab('docs');
                    }
                  : undefined
              }
              onOpenDocs={docsEnabled ? () => navigate('docs') : undefined}
              onOpenDoc={
                docsEnabled
                  ? (refCode) => {
                      setFocusDocRef(refCode);
                      setActiveTab('docs');
                    }
                  : undefined
              }
              onRunAiAudit={
                aiEnabled
                  ? () => {
                      setAiInitialAction('bill_audit');
                      setActiveTab('ai');
                    }
                  : undefined
              }
              onOpenVerto={
                canSettingsRoleAccessTab(data.settings, activeRole, 'embedded_finance')
                  ? () => navigate('embedded_finance')
                  : undefined
              }
            />
          )}
          {activeTab === 'finance_intel' && (
            <FinanceIntelligenceView
              data={data}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onRunAiAction={
                aiEnabled
                  ? (action) => {
                      setAiInitialAction(action);
                      setActiveTab('ai');
                    }
                  : undefined
              }
              onNotify={notify}
            />
          )}
          {activeTab === 'docs' && (
            <DocumentsView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              initialOcrKind={ocrInitialKind}
              pendingOcrFile={pendingOcrFile}
              onClearPendingOcr={() => setPendingOcrFile(null)}
              focusDocRef={focusDocRef}
              onClearFocusDocRef={() => setFocusDocRef(null)}
              onNavigate={navigate}
              onOpenAiDocCheck={
                aiEnabled
                  ? () => {
                      setAiInitialAction('doc_triage');
                      setActiveTab('ai');
                    }
                  : undefined
              }
            />
          )}
          {activeTab === 'kyc' && (
            <KycEmbeddedView data={data} onNotify={notify} />
          )}
          {activeTab === 'contracts' && (
            <ContractsView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              onNavigate={navigate}
              onOpenContractPortal={openContractPortal}
            />
          )}
          {activeTab === 'card_studio' && (
            <CardStudioView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              onOpenVerifyLink={(code) => {
                window.location.hash = `#/verify/${encodeURIComponent(code)}`;
                setVerifyCredentialCode(code);
              }}
            />
          )}
          {activeTab === 'dam' && (
            <DamVaultView
              data={data}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onNotify={notify}
            />
          )}
          {activeTab === 'ai' && (
            <AiWorkbenchView
              data={data}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onNotify={notify}
              initialAction={aiInitialAction}
            />
          )}
          {activeTab === 'portals' && (
            <PortalsView
              data={data}
              activeRole={activeRole}
              onSelectRole={handleSelectRole}
              onOpenPortal={(kind) => {
                window.location.hash = `#/portal/${kind}?tenant=${encodeURIComponent(data.settings.slug)}`;
                setPortalTenantSlug(data.settings.slug);
                setPortalPreview(kind);
              }}
              onOpenIntakePreview={() => {
                window.location.hash = `#/intake/${data.settings.slug}`;
                setPublicPreview(true);
              }}
              onOpenSitePreview={openSitePreview}
              onNavigate={navigate}
              onOpenPackagesTab={openPackagesTab}
              onOpenMembershipsWizard={() => openSetupWizard('memberships_packages')}
              onNotify={notify}
            />
          )}
          {activeTab === 'site' && (
            <SiteLaunchView
              data={data}
              onUpdateData={handleUpdateData}
              onOpenSitePreview={openSitePreview}
              onOpenPackagesTab={openPackagesTab}
              onOpenEventsWizard={() => openSetupWizard('events')}
              onNotify={notify}
            />
          )}
          {activeTab === 'integrations' && (
            <IntegrationsView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
            />
          )}
          {activeTab === 'schedule' && !isSchool && (
            <ScheduleView
              data={data}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onSendToLedger={openLedgerWithDraft}
              onNotify={notify}
            />
          )}
          {activeTab === 'chairs' && !isSchool && (
            <ChairsView
              data={data}
              onUpdateData={handleUpdateData}
              onNotify={notify}
              onOpenStylistSubdomain={(slug) => {
                window.location.hash = `#/stylist/${encodeURIComponent(slug)}`;
                setStylistSubdomainSlug(slug);
              }}
            />
          )}
          {activeTab === 'import' && (
            <CsvImportView
              data={data}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onNotify={notify}
            />
          )}
          {activeTab === 'share' && (
            <ShareView
              data={data}
              onMarkShared={handleMarkShared}
              onCopyLink={handleCopyLink}
              onOpenPublicPreview={() => {
                window.location.hash = `#/intake/${data.settings.slug}`;
                setPublicPreview(true);
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'setup' && (
            <SetupView
              data={data}
              tenantId={activeTenant?.id}
              onUpdateData={handleUpdateData}
              onOpenWizards={() => setActiveTab('config_wizards')}
              onOpenWizard={openSetupWizard}
              onNotify={notify}
            />
          )}
          {activeTab === 'config_wizards' && (
            <ConfigWizardsView
              tenantId={activeTenant?.id}
              data={data}
              activeRole={activeRole}
              initialWizard={initialWizardKey}
              onClearInitialWizard={() => setInitialWizardKey(null)}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onOpenPackagesTab={openPackagesTab}
              onNotify={notify}
            />
          )}
          {activeTab === 'plans' && (
            <BillingView
              data={data}
              isSuperAdmin={isSuperAdmin}
              onUpdateData={handleUpdateData}
              onNavigate={navigate}
              onNotify={notify}
            />
          )}
          {activeTab === 'pitch' && isSuperAdmin && (
            <PitchDeckView data={data} onNotify={notify} />
          )}
          {activeTab === 'devdocs' && isSuperAdmin && (
            <BackendDocsView data={data} onNotify={notify} />
          )}
        </main>
      </div>

      <OfflineIndicator />

      <PrintDocumentModal
        data={data}
        target={printTarget}
        onClose={() => setPrintTarget(null)}
      />

      {/* Mobile thumb-friendly bottom quick-nav bar */}
      {(() => {
        const homeTab: WorkspaceTab = activeRole === 'owner' ? 'checklist' : 'wizard';
        const middleTab: WorkspaceTab = isSchool ? 'attendance' : 'schedule';
        const financeTab: WorkspaceTab = isSchool ? 'invoices' : 'billing_engine';
        const items: {
          id: string;
          label: string;
          icon: typeof CheckSquare;
          active: boolean;
          onClick: () => void;
        }[] = [
          {
            id: 'home',
            label: 'Home',
            icon: CheckSquare,
            active: activeTab === 'checklist' || activeTab === 'wizard',
            onClick: () => navigate(homeTab),
          },
          {
            id: 'crm',
            label: 'CRM',
            icon: Kanban,
            active: activeTab === 'crm',
            onClick: () => navigate('crm'),
          },
          {
            id: 'daily',
            label: isSchool ? 'Roll' : 'Bookings',
            icon: CalendarCheck,
            active: activeTab === middleTab || (!isSchool && activeTab === 'reservations'),
            onClick: () => navigate(middleTab),
          },
          {
            id: 'money',
            label: isSchool ? 'Fees' : 'Billing',
            icon: Receipt,
            active:
              activeTab === 'invoices' ||
              activeTab === 'customer_ledger' ||
              activeTab === 'billing_engine' ||
              activeTab === 'chairs',
            onClick: () => navigate(financeTab),
          },
          {
            id: 'more',
            label: 'More',
            icon: Menu,
            active: mobileMenuOpen,
            onClick: () => setMobileMenuOpen(true),
          },
        ];
        return (
          <nav
            aria-label="Mobile quick navigation"
            className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E4E7EC] grid grid-cols-5 h-16 px-1"
          >
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    item.active ? 'text-[#0F5C4D]' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>
        );
      })()}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 lg:bottom-5 right-4 lg:right-5 left-4 sm:left-auto z-50 flex items-center gap-3 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-lg shadow-lg sm:max-w-sm"
        >
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
