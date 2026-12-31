import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { OmniGrowData } from '../types/omnigrow';
import { safeDocId } from '../utils/cents';

export interface MigrationTenantRecord {
  id: string;
  slug: string;
  businessName: string;
  sector: string;
  country: string;
  plan: string;
  status: string;
  ownerName: string;
  ownerEmail: string;
  whatsappNumber: string;
  domain: string;
  estimatedSize: string;
  damStoragePlan: string;
  pilotEndsAt?: string;
  chairCount?: number;
  suspendedReason?: string;
  notes: string;
  sourceCreatedAt: string;
  sourceUpdatedAt: string;
}

export interface MigrationUserProfileRecord {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: string;
  status: 'active' | 'disabled';
  sourceCreatedAt: string;
}

export interface MigrationSectorTemplateRecord {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  baseSector: string;
  enabled: boolean;
  isBuiltIn: boolean;
  terminology: Record<string, unknown>;
  reservationConfig: Record<string, unknown>;
  billingConfig: Record<string, unknown>;
  enabledModules: Record<string, unknown>;
  roles: Record<string, unknown>[];
  wizardSteps: Record<string, unknown>[];
  sourceCreatedAt: string;
  sourceUpdatedAt: string;
}

export interface MigrationAuditRecord {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetTenantId: string;
  targetTenantName: string;
  detail: string;
}

export interface MigrationSnapshotPayload {
  exportedAt: string;
  scope: 'platform' | 'tenant';
  platformSettings: {
    platformName: string;
    supportEmail: string;
    supportWhatsapp: string;
    defaultCountry: string;
    defaultTrialDays: number;
    allowSelfSignup: boolean;
    maintenanceBanner: string;
    defaultDamPlan: string;
  } | null;
  tenants: MigrationTenantRecord[];
  workspaces: Record<string, OmniGrowData>;
  users: MigrationUserProfileRecord[];
  sectorTemplates: MigrationSectorTemplateRecord[];
  audit: MigrationAuditRecord[];
  diskFiles: Array<{
    file: string;
    exists: boolean;
    bytes: number;
    migratable: boolean;
    purpose: string;
  }>;
}

export interface FirestoreCollectionCounts {
  platformSettings: number;
  tenants: number;
  workspaces: number;
  users: number;
  sectorTemplates: number;
  auditLogs: number;
  ledgers: number;
}

export interface MigrationReport {
  syncedAt: string;
  written: {
    platformSettings: number;
    tenants: number;
    workspaces: number;
    users: number;
    sectorTemplates: number;
    auditLogs: number;
  };
  skippedAuditExisting: number;
  verifiedCounts: FirestoreCollectionCounts;
  bytesMigrated: number;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function safeIdOrFallback(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(trimmed)) return trimmed;
  if (!trimmed) return fallback;
  return safeDocId('doc', trimmed).slice(0, 128);
}

function cleanStr(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, max);
}

function workspaceDocPayload(tenantId: string, ws: OmniGrowData): {
  tenantId: string;
  businessName: string;
  sector: string;
  country: string;
  schemaVersion: number;
  payload: Record<string, unknown>;
} {
  const cleanPayload = stripUndefined(ws) as unknown as Record<string, unknown>;
  const settings = (ws?.settings ?? {}) as Partial<OmniGrowData['settings']>;
  const country = cleanStr(settings.country, 8, 'ZA') || 'ZA';
  return {
    tenantId,
    businessName: cleanStr(settings.businessName, 160, 'OmniGrow Workspace') || 'OmniGrow Workspace',
    sector: cleanStr(settings.sector, 40, 'school') || 'school',
    country: country.length >= 2 ? country : 'ZA',
    schemaVersion: 1,
    payload: cleanPayload,
  };
}

export async function fetchMigrationStatus(ownerId: string): Promise<{
  rootExists: boolean;
  lastUpdatedAt: string | null;
  counts: FirestoreCollectionCounts;
}> {
  const basePath = `app_stores/${ownerId}`;
  try {
    const rootSnap = await getDoc(doc(db, 'app_stores', ownerId));
    const rootExists = rootSnap.exists();
    const updatedRaw = rootExists ? (rootSnap.data()?.updatedAt as Timestamp | undefined) : undefined;
    const lastUpdatedAt =
      updatedRaw && typeof updatedRaw.toDate === 'function'
        ? updatedRaw.toDate().toISOString()
        : null;

    const [
      settingsCount,
      tenantsCount,
      workspacesCount,
      usersCount,
      templatesCount,
      auditCount,
      ledgersCount,
    ] = await Promise.all([
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'platform_settings'))),
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'tenants'))),
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'workspaces'))),
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'users'))),
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'sector_templates'))),
      getCountFromServer(query(collection(db, 'app_stores', ownerId, 'audit_logs'))),
      getCountFromServer(query(collection(db, 'ledgers'), where('ownerId', '==', ownerId))),
    ]);

    return {
      rootExists,
      lastUpdatedAt,
      counts: {
        platformSettings: settingsCount.data().count,
        tenants: tenantsCount.data().count,
        workspaces: workspacesCount.data().count,
        users: usersCount.data().count,
        sectorTemplates: templatesCount.data().count,
        auditLogs: auditCount.data().count,
        ledgers: ledgersCount.data().count,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, basePath);
  }
}

export async function migrateLocalStoresToFirestore(
  ownerId: string,
  snapshot: MigrationSnapshotPayload
): Promise<MigrationReport> {
  const cleanOwnerId = safeIdOrFallback(ownerId, 'owner');
  const rootRef = doc(db, 'app_stores', cleanOwnerId);
  const path = `app_stores/${cleanOwnerId}`;

  try {
    const [
      rootSnap,
      existingSettingsSnap,
      existingTenantsSnap,
      existingWorkspacesSnap,
      existingUsersSnap,
      existingTemplatesSnap,
      existingAuditSnap,
    ] = await Promise.all([
      getDoc(rootRef),
      getDoc(doc(db, 'app_stores', cleanOwnerId, 'platform_settings', 'global')),
      getDocs(query(collection(db, 'app_stores', cleanOwnerId, 'tenants'), limit(100))),
      getDocs(query(collection(db, 'app_stores', cleanOwnerId, 'workspaces'), limit(100))),
      getDocs(query(collection(db, 'app_stores', cleanOwnerId, 'users'), limit(100))),
      getDocs(query(collection(db, 'app_stores', cleanOwnerId, 'sector_templates'), limit(100))),
      getDocs(query(collection(db, 'app_stores', cleanOwnerId, 'audit_logs'), limit(100))),
    ]);

    const existingTenants = new Map<string, unknown>();
    existingTenantsSnap.forEach((d) => existingTenants.set(d.id, d.data()?.migratedAt));
    const existingWorkspaces = new Map<string, unknown>();
    existingWorkspacesSnap.forEach((d) => existingWorkspaces.set(d.id, d.data()?.createdAt));
    const existingUsers = new Map<string, unknown>();
    existingUsersSnap.forEach((d) => existingUsers.set(d.id, d.data()?.migratedAt));
    const existingTemplates = new Map<string, unknown>();
    existingTemplatesSnap.forEach((d) => existingTemplates.set(d.id, d.data()?.migratedAt));
    const existingAuditIds = new Set<string>();
    existingAuditSnap.forEach((d) => existingAuditIds.add(d.id));

    const batch = writeBatch(db);
    let bytesMigrated = 0;

    const written = {
      platformSettings: 0,
      tenants: 0,
      workspaces: 0,
      users: 0,
      sectorTemplates: 0,
      auditLogs: 0,
    };
    let skippedAuditExisting = 0;

    // 1. Platform settings
    if (snapshot.platformSettings) {
      const ps = snapshot.platformSettings;
      const settingsData = {
        platformName: cleanStr(ps.platformName, 120, 'OmniGrow SaaS') || 'OmniGrow SaaS',
        supportEmail: cleanStr(ps.supportEmail, 160),
        supportWhatsapp: cleanStr(ps.supportWhatsapp, 40),
        defaultCountry: cleanStr(ps.defaultCountry, 8, 'ZA') || 'ZA',
        defaultTrialDays: Math.max(0, Math.trunc(Number(ps.defaultTrialDays) || 0)),
        allowSelfSignup: Boolean(ps.allowSelfSignup),
        maintenanceBanner: cleanStr(ps.maintenanceBanner, 400),
        defaultDamPlan: cleanStr(ps.defaultDamPlan, 60, 'starter_500mb') || 'starter_500mb',
        migratedAt: existingSettingsSnap.exists()
          ? existingSettingsSnap.data()?.migratedAt ?? serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      bytesMigrated += JSON.stringify(ps).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'platform_settings', 'global'), settingsData);
      written.platformSettings = 1;
    }

    // 2. Tenants
    for (const t of snapshot.tenants) {
      const tid = safeIdOrFallback(t.id, `ten_${written.tenants}`);
      const tenantDoc: Record<string, unknown> = {
        id: tid,
        slug: cleanStr(t.slug, 120, tid) || tid,
        businessName: cleanStr(t.businessName, 160, tid) || tid,
        sector: cleanStr(t.sector, 40, 'school') || 'school',
        country: cleanStr(t.country, 8, 'ZA') || 'ZA',
        plan: cleanStr(t.plan, 40, 'free') || 'free',
        status: cleanStr(t.status, 40, 'active') || 'active',
        ownerName: cleanStr(t.ownerName, 160),
        ownerEmail: cleanStr(t.ownerEmail, 160),
        whatsappNumber: cleanStr(t.whatsappNumber, 40),
        domain: cleanStr(t.domain, 160),
        estimatedSize: cleanStr(t.estimatedSize, 60),
        damStoragePlan: cleanStr(t.damStoragePlan, 60),
        notes: cleanStr(t.notes, 1000),
        sourceCreatedAt: cleanStr(t.sourceCreatedAt, 40),
        sourceUpdatedAt: cleanStr(t.sourceUpdatedAt, 40),
        migratedAt: existingTenants.get(tid) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof t.pilotEndsAt === 'string' && t.pilotEndsAt.trim()) {
        tenantDoc.pilotEndsAt = cleanStr(t.pilotEndsAt, 40);
      }
      if (typeof t.chairCount === 'number' && Number.isFinite(t.chairCount) && t.chairCount >= 0) {
        tenantDoc.chairCount = Math.trunc(t.chairCount);
      }
      if (typeof t.suspendedReason === 'string' && t.suspendedReason.trim()) {
        tenantDoc.suspendedReason = cleanStr(t.suspendedReason, 240);
      }
      bytesMigrated += JSON.stringify(t).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'tenants', tid), tenantDoc);
      written.tenants += 1;
    }

    // 3. Workspaces (native structured maps)
    for (const [rawTenantId, ws] of Object.entries(snapshot.workspaces)) {
      const tid = safeIdOrFallback(rawTenantId, `ws_${written.workspaces}`);
      const wsFields = workspaceDocPayload(tid, ws);
      bytesMigrated += JSON.stringify(wsFields.payload).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'workspaces', tid), {
        ...wsFields,
        createdAt: existingWorkspaces.get(tid) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      written.workspaces += 1;
    }

    // 4. Sanitized user profiles (no passwords/hashes/tokens)
    for (const u of snapshot.users) {
      const uid = safeIdOrFallback(u.id, `usr_${written.users}`);
      const tid = safeIdOrFallback(u.tenantId, 'platform');
      bytesMigrated += JSON.stringify(u).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'users', uid), {
        id: uid,
        tenantId: tid,
        name: cleanStr(u.name, 160, 'User') || 'User',
        email: cleanStr(u.email, 160),
        role: cleanStr(u.role, 40, 'staff') || 'staff',
        status: u.status === 'disabled' ? 'disabled' : 'active',
        sourceCreatedAt: cleanStr(u.sourceCreatedAt, 40),
        migratedAt: existingUsers.get(uid) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      written.users += 1;
    }

    // 5. Sector templates
    for (const tpl of snapshot.sectorTemplates) {
      const tplId = safeIdOrFallback(tpl.id, `tpl_${written.sectorTemplates}`);
      const tplDoc = {
        id: tplId,
        slug: cleanStr(tpl.slug, 120, tplId) || tplId,
        name: cleanStr(tpl.name, 160, tplId) || tplId,
        category: cleanStr(tpl.category, 60, 'general') || 'general',
        tagline: cleanStr(tpl.tagline, 240),
        description: cleanStr(tpl.description, 1000),
        baseSector: cleanStr(tpl.baseSector, 40, 'school') || 'school',
        enabled: Boolean(tpl.enabled),
        isBuiltIn: Boolean(tpl.isBuiltIn),
        terminology: stripUndefined(tpl.terminology ?? {}),
        reservationConfig: stripUndefined(tpl.reservationConfig ?? {}),
        billingConfig: stripUndefined(tpl.billingConfig ?? {}),
        enabledModules: stripUndefined(tpl.enabledModules ?? {}),
        roles: stripUndefined(Array.isArray(tpl.roles) ? tpl.roles.slice(0, 20) : []),
        wizardSteps: stripUndefined(Array.isArray(tpl.wizardSteps) ? tpl.wizardSteps.slice(0, 20) : []),
        sourceCreatedAt: cleanStr(tpl.sourceCreatedAt, 40),
        sourceUpdatedAt: cleanStr(tpl.sourceUpdatedAt, 40),
        migratedAt: existingTemplates.get(tplId) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      bytesMigrated += JSON.stringify(tpl).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'sector_templates', tplId), tplDoc);
      written.sectorTemplates += 1;
    }

    // 6. Audit logs (append-only: skip already migrated IDs)
    for (const a of snapshot.audit.slice(0, 100)) {
      const aid = safeIdOrFallback(a.id, `aud_${written.auditLogs}`);
      if (existingAuditIds.has(aid)) {
        skippedAuditExisting += 1;
        continue;
      }
      bytesMigrated += JSON.stringify(a).length;
      batch.set(doc(db, 'app_stores', cleanOwnerId, 'audit_logs', aid), {
        id: aid,
        timestamp: cleanStr(a.timestamp, 40),
        actorEmail: cleanStr(a.actorEmail, 160),
        actorRole: cleanStr(a.actorRole, 40),
        action: cleanStr(a.action, 120, 'event') || 'event',
        targetTenantId: cleanStr(a.targetTenantId, 128),
        targetTenantName: cleanStr(a.targetTenantName, 160),
        detail: cleanStr(a.detail, 600),
        createdAt: serverTimestamp(),
      });
      written.auditLogs += 1;
    }

    // 7. Root metadata doc
    batch.set(rootRef, {
      ownerId: cleanOwnerId,
      schemaVersion: 1,
      source: 'local_json_migration',
      migratedCounts: {
        platformSettings: written.platformSettings || (existingSettingsSnap.exists() ? 1 : 0),
        tenants: Math.max(written.tenants, existingTenants.size),
        workspaces: Math.max(written.workspaces, existingWorkspaces.size),
        users: Math.max(written.users, existingUsers.size),
        sectorTemplates: Math.max(written.sectorTemplates, existingTemplates.size),
        auditLogs: existingAuditIds.size + written.auditLogs,
      },
      createdAt: rootSnap.exists()
        ? rootSnap.data()?.createdAt ?? serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    knownAppStoreRoots.add(cleanOwnerId);
    existingWorkspaces.forEach((createdAt, tid) => {
      if (createdAt) {
        knownWorkspaceCreatedAt.set(`${cleanOwnerId}::${tid}`, createdAt);
      }
    });

    // Round-trip verification readback from Firestore
    const status = await fetchMigrationStatus(cleanOwnerId);
    return {
      syncedAt: new Date().toISOString(),
      written,
      skippedAuditExisting,
      verifiedCounts: status.counts,
      bytesMigrated,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

const knownAppStoreRoots = new Set<string>();
const knownWorkspaceCreatedAt = new Map<string, unknown>();

export async function saveWorkspaceToFirestore(
  ownerId: string,
  tenantId: string,
  workspace: OmniGrowData
): Promise<void> {
  const cleanOwnerId = safeIdOrFallback(ownerId, 'owner');
  const cleanTenantId = safeIdOrFallback(tenantId, 'workspace');
  const cacheKey = `${cleanOwnerId}::${cleanTenantId}`;
  const rootRef = doc(db, 'app_stores', cleanOwnerId);
  const wsRef = doc(db, 'app_stores', cleanOwnerId, 'workspaces', cleanTenantId);
  const path = `app_stores/${cleanOwnerId}/workspaces/${cleanTenantId}`;

  const writeFresh = async (): Promise<void> => {
    const [rootSnap, wsSnap] = await Promise.all([getDoc(rootRef), getDoc(wsRef)]);
    const wsFields = workspaceDocPayload(cleanTenantId, workspace);
    const existingCreatedAt = wsSnap.exists() ? wsSnap.data()?.createdAt : undefined;
    const createdAtValue = existingCreatedAt ?? serverTimestamp();

    if (!rootSnap.exists()) {
      const batch = writeBatch(db);
      batch.set(rootRef, {
        ownerId: cleanOwnerId,
        schemaVersion: 1,
        source: 'workspace_sync',
        migratedCounts: { workspaces: 1 },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(wsRef, {
        ...wsFields,
        createdAt: createdAtValue,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      knownAppStoreRoots.add(cleanOwnerId);
      if (existingCreatedAt) knownWorkspaceCreatedAt.set(cacheKey, existingCreatedAt);
      return;
    }

    knownAppStoreRoots.add(cleanOwnerId);
    await setDoc(wsRef, {
      ...wsFields,
      createdAt: createdAtValue,
      updatedAt: serverTimestamp(),
    });
    if (existingCreatedAt) {
      knownWorkspaceCreatedAt.set(cacheKey, existingCreatedAt);
    } else {
      knownWorkspaceCreatedAt.delete(cacheKey);
    }
  };

  try {
    const cachedCreatedAt = knownWorkspaceCreatedAt.get(cacheKey);
    if (knownAppStoreRoots.has(cleanOwnerId) && cachedCreatedAt) {
      const wsFields = workspaceDocPayload(cleanTenantId, workspace);
      try {
        await setDoc(wsRef, {
          ...wsFields,
          createdAt: cachedCreatedAt,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        // Stale cache (e.g., externally deleted/updated doc); fall back to fresh read once.
        knownAppStoreRoots.delete(cleanOwnerId);
        knownWorkspaceCreatedAt.delete(cacheKey);
      }
    }

    await writeFresh();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
