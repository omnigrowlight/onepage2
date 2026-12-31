import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  Lock,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { saasApi } from '../utils/saasApi';
import {
  fetchMigrationStatus,
  migrateLocalStoresToFirestore,
  type FirestoreCollectionCounts,
  type MigrationReport,
  type MigrationSnapshotPayload,
} from '../services/workspaceFirestoreService';
import type { OmniGrowData } from '../types/omnigrow';

interface DatabaseMigrationPanelProps {
  /** Optional active workspace snapshot for local demo fallback when server session is unavailable. */
  fallbackWorkspace?: { tenantId: string; data: OmniGrowData } | null;
  onNotify?: (msg: string) => void;
  compact?: boolean;
}

const EMPTY_COUNTS: FirestoreCollectionCounts = {
  platformSettings: 0,
  tenants: 0,
  workspaces: 0,
  users: 0,
  sectorTemplates: 0,
  auditLogs: 0,
  ledgers: 0,
};

function parseFriendlyError(err: unknown): string {
  const raw =
    err instanceof Error
      ? (() => {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            return parsed?.error || err.message;
          } catch {
            return err.message;
          }
        })()
      : 'Database request failed. Please try again.';
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site or open the app in a new tab to connect your cloud database.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in was closed before finishing.';
  }
  return raw;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const DatabaseMigrationPanel: React.FC<DatabaseMigrationPanelProps> = ({
  fallbackWorkspace = null,
  onNotify,
  compact = false,
}) => {
  const [fbUser, setFbUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceSnapshot, setSourceSnapshot] = useState<MigrationSnapshotPayload | null>(null);
  const [counts, setCounts] = useState<FirestoreCollectionCounts>(EMPTY_COUNTS);
  const [rootExists, setRootExists] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [lastReport, setLastReport] = useState<MigrationReport | null>(null);
  const fallbackRef = useRef(fallbackWorkspace);
  fallbackRef.current = fallbackWorkspace;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadSourceSnapshot = useCallback(async (): Promise<MigrationSnapshotPayload | null> => {
    try {
      const snap = await saasApi.getMigrationSnapshot();
      setSourceSnapshot(snap);
      return snap;
    } catch {
      const fb = fallbackRef.current;
      if (fb) {
        const localSnap: MigrationSnapshotPayload = {
          exportedAt: new Date().toISOString(),
          scope: 'tenant',
          platformSettings: null,
          tenants: [],
          workspaces: { [fb.tenantId]: fb.data },
          users: [],
          sectorTemplates: [],
          audit: [],
          diskFiles: [],
        };
        setSourceSnapshot(localSnap);
        return localSnap;
      }
      return null;
    }
  }, []);

  const refreshCounts = useCallback(
    async (uid: string) => {
      setLoadingStatus(true);
      setError(null);
      try {
        const [status] = await Promise.all([fetchMigrationStatus(uid), loadSourceSnapshot()]);
        setRootExists(status.rootExists);
        setLastUpdatedAt(status.lastUpdatedAt);
        setCounts(status.counts);
      } catch (err) {
        setError(parseFriendlyError(err));
      } finally {
        setLoadingStatus(false);
      }
    },
    [loadSourceSnapshot]
  );

  useEffect(() => {
    void loadSourceSnapshot();
  }, [loadSourceSnapshot]);

  useEffect(() => {
    if (authReady && fbUser) {
      void refreshCounts(fbUser.uid);
    }
  }, [authReady, fbUser, refreshCounts]);

  const handleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await refreshCounts(cred.user.uid);
      }
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMigrate = async () => {
    if (!fbUser) {
      await handleSignIn();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const snap = (await loadSourceSnapshot()) ?? sourceSnapshot;
      if (!snap) {
        throw new Error('Could not load source records from the server.');
      }
      const report = await migrateLocalStoresToFirestore(fbUser.uid, snap);
      setLastReport(report);
      setCounts(report.verifiedCounts);
      setRootExists(true);
      setLastUpdatedAt(report.syncedAt);
      const totalDocs =
        report.verifiedCounts.platformSettings +
        report.verifiedCounts.tenants +
        report.verifiedCounts.workspaces +
        report.verifiedCounts.users +
        report.verifiedCounts.sectorTemplates +
        report.verifiedCounts.auditLogs;
      onNotify?.(`Migrated and verified ${totalDocs} records in your database.`);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const sourceCounts = {
    platformSettings: sourceSnapshot?.platformSettings ? 1 : 0,
    tenants: sourceSnapshot?.tenants.length ?? 0,
    workspaces: sourceSnapshot ? Object.keys(sourceSnapshot.workspaces).length : 0,
    users: sourceSnapshot?.users.length ?? 0,
    sectorTemplates: sourceSnapshot?.sectorTemplates.length ?? 0,
    auditLogs: sourceSnapshot?.audit.length ?? 0,
  };

  const rows: Array<{
    key: string;
    label: string;
    sourceCount: number | null;
    dbCount: number;
    note: string;
  }> = [
    {
      key: 'platform_settings',
      label: 'Platform settings',
      sourceCount: sourceCounts.platformSettings,
      dbCount: counts.platformSettings,
      note: 'App defaults, trial days & support info',
    },
    {
      key: 'tenants',
      label: 'Tenants',
      sourceCount: sourceCounts.tenants,
      dbCount: counts.tenants,
      note: 'Business accounts & plans',
    },
    {
      key: 'workspaces',
      label: 'Workspaces',
      sourceCount: sourceCounts.workspaces,
      dbCount: counts.workspaces,
      note: 'Settings, grades, clients, bookings & invoices',
    },
    {
      key: 'users',
      label: 'User profiles',
      sourceCount: sourceCounts.users,
      dbCount: counts.users,
      note: 'Names, roles & emails only (no credentials)',
    },
    {
      key: 'sector_templates',
      label: 'Sector templates',
      sourceCount: sourceCounts.sectorTemplates,
      dbCount: counts.sectorTemplates,
      note: 'Industry blueprints & terminology',
    },
    {
      key: 'audit_logs',
      label: 'Audit logs',
      sourceCount: sourceCounts.auditLogs,
      dbCount: counts.auditLogs,
      note: 'Append-only activity history',
    },
    {
      key: 'ledgers',
      label: 'Customer billing ledgers',
      sourceCount: null,
      dbCount: counts.ledgers,
      note: 'Whole-cents invoices, credits & packs',
    },
  ];

  const getStatusBadge = (row: (typeof rows)[number]) => {
    if (!fbUser) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#F2F4F7] text-[#475467]">
          Sign in to verify
        </span>
      );
    }
    if (row.sourceCount === null) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#ECFDF3] text-[#027A48]">
          <CheckCircle2 className="w-3 h-3" />
          Live
        </span>
      );
    }
    if (row.sourceCount === 0 && row.dbCount === 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#F2F4F7] text-[#667085]">
          None in scope
        </span>
      );
    }
    if (row.dbCount >= row.sourceCount) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#ECFDF3] text-[#027A48]">
          <CheckCircle2 className="w-3 h-3" />
          Migrated
        </span>
      );
    }
    if (row.dbCount > 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#FFFAEB] text-[#B54708]">
          Partial
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full bg-[#FEF3F2] text-[#B42318]">
        Pending
      </span>
    );
  };

  const serverOnlyFiles = sourceSnapshot?.diskFiles.filter((f) => !f.migratable) ?? [];

  return (
    <section
      className={`bg-white border border-[#E4E7EC] rounded-xl ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0F172A]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Database migration &amp; sync
            </h3>
          </div>
          <p className="text-xs text-[#64748B] max-w-2xl">
            Move your OmniGrow tenants, workspaces, sector templates, settings, non-secret user
            profiles, and audit history from local JSON files into your private cloud database.
            Once signed in, workspace edits also stay synced automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {fbUser && (
            <button
              type="button"
              onClick={() => void refreshCounts(fbUser.uid)}
              disabled={busy || loadingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              Refresh counts
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleMigrate()}
            disabled={busy || !authReady}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer disabled:opacity-60"
          >
            {fbUser ? (
              <UploadCloud className="w-3.5 h-3.5" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            {busy
              ? 'Migrating…'
              : fbUser
                ? rootExists
                  ? 'Re-run migration & verify'
                  : 'Migrate app data to database'
                : 'Sign in with Google to migrate'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
          {error}
        </div>
      )}

      {lastReport && (
        <div className="rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-3.5 py-2.5 text-xs text-[#027A48] flex flex-wrap items-center justify-between gap-2">
          <span>
            Verified write: {lastReport.written.platformSettings} settings,{' '}
            {lastReport.written.tenants} tenants, {lastReport.written.workspaces} workspaces,{' '}
            {lastReport.written.users} profiles, {lastReport.written.sectorTemplates} templates,{' '}
            {lastReport.written.auditLogs} new audit entries
            {lastReport.skippedAuditExisting > 0
              ? ` (${lastReport.skippedAuditExisting} existing audit skipped)`
              : ''}{' '}
            ({formatBytes(lastReport.bytesMigrated)}).
          </span>
          <span className="font-mono-num text-[11px]">
            {new Date(lastReport.syncedAt).toLocaleTimeString()}
          </span>
        </div>
      )}

      <div className="overflow-x-auto border border-[#E4E7EC] rounded-lg">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F8FA] text-[#475467] border-b border-[#E4E7EC]">
            <tr>
              <th className="py-2 px-3 font-medium">Collection</th>
              <th className="py-2 px-3 font-medium text-right">Source records</th>
              <th className="py-2 px-3 font-medium text-right">In database</th>
              <th className="py-2 px-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E7EC]">
            {rows.map((row) => (
              <tr key={row.key} className="bg-white">
                <td className="py-2 px-3">
                  <div className="font-medium text-[#0F172A]">{row.label}</div>
                  <div className="text-[11px] text-[#64748B]">{row.note}</div>
                </td>
                <td className="py-2 px-3 text-right font-mono-num text-[#334155]">
                  {row.sourceCount === null ? '—' : row.sourceCount}
                </td>
                <td className="py-2 px-3 text-right font-mono-num font-medium text-[#0F172A]">
                  {fbUser ? row.dbCount : '—'}
                </td>
                <td className="py-2 px-3">{getStatusBadge(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <div className="flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            API keys, webhook secrets, and authentication credentials always stay server-only and
            are never copied to the browser database.
          </span>
        </div>
        {lastUpdatedAt && (
          <span className="font-mono-num shrink-0">
            Last verified: {new Date(lastUpdatedAt).toLocaleString()}
          </span>
        )}
      </div>

      {serverOnlyFiles.length > 0 && (
        <div className="rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] px-3 py-2.5 space-y-1">
          <div className="text-[11px] font-medium text-[#334155]">
            Server-only / unpopulated local files (not migrated)
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
            {serverOnlyFiles.map((f) => (
              <span key={f.file} className="font-mono-num">
                {f.file}: {f.exists ? formatBytes(f.bytes) : 'not created yet'}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
