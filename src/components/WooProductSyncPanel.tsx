import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShoppingBag,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { formatMoney, slugifyBusinessName } from '../data/countryConfig';
import type { OmniGrowData } from '../types/omnigrow';
import type {
  WooStoreConfigPublic,
  WooSyncItem,
  WooSyncRunResult,
} from '../types/wooSync';
import { saasApi } from '../utils/saasApi';

interface WooProductSyncPanelProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

function buildWorkspaceSyncItems(data: OmniGrowData): WooSyncItem[] {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const items: WooSyncItem[] = [];
  const seenSku = new Set<string>();

  const pushUnique = (item: WooSyncItem) => {
    const cleanSku = item.sku.replace(/[^a-zA-Z0-9_-]/g, '-').toUpperCase().slice(0, 64);
    if (!cleanSku || seenSku.has(cleanSku)) return;
    seenSku.add(cleanSku);
    items.push({ ...item, sku: cleanSku });
  };

  // 1. Real Products & Services from Billing Engine Catalog
  for (const cat of data.billingEngine?.config?.catalog ?? []) {
    pushUnique({
      sku: cat.sku || `CAT-${slugifyBusinessName(cat.name).slice(0, 16)}`,
      name: cat.name,
      regularPrice: Math.max(0, Number(cat.unitPrice) || 0),
      type: cat.billingCycle === 'one_time' ? 'simple' : 'virtual',
      category: cat.category || 'Catalog',
      shortDescription: cat.description || `${cat.name} (${cat.billingCycle.replace('_', ' ')})`,
      description: cat.description || `Configured in OmniGrow catalog for ${settings.businessName}.`,
      source: 'catalog',
    });
  }

  // 2. School Fee Plans or Salon Services
  if (isSchool) {
    for (const fp of data.feePlans ?? []) {
      pushUnique({
        sku: `FEE-${slugifyBusinessName(fp.name).slice(0, 16)}`,
        name: fp.name,
        regularPrice: Math.max(0, Number(fp.amount) || 0),
        type: 'virtual',
        category: 'Fee Plans',
        shortDescription: `${fp.description || fp.name} · Billed per ${fp.cadence ?? 'term'}.`,
        description: `${fp.description || fp.name}. Paid orders sync back to OmniGrow via WooCommerce webhook.`,
        source: 'fee_plan',
      });
    }
  } else {
    for (const svc of data.services ?? []) {
      const hasDeposit = svc.depositAmount > 0;
      pushUnique({
        sku: `SVC-${slugifyBusinessName(svc.name).slice(0, 16)}`,
        name: hasDeposit ? `${svc.name} (Deposit)` : svc.name,
        regularPrice: Math.max(0, Number(hasDeposit ? svc.depositAmount : svc.price) || 0),
        type: 'virtual',
        category: 'Services',
        shortDescription: hasDeposit
          ? `${svc.durationMinutes} min booking deposit (full price ${formatMoney(svc.price, settings.country)}).`
          : `${svc.durationMinutes} min appointment booking.`,
        description: hasDeposit
          ? `Online booking deposit for ${svc.name} (${svc.durationMinutes} min). Remaining balance settled in-salon.`
          : `Book ${svc.name} (${svc.durationMinutes} min) at ${settings.businessName}.`,
        source: 'service',
      });
    }
  }

  return items;
}

export function WooProductSyncPanel({ data, onNotify }: WooProductSyncPanelProps) {
  const { settings } = data;
  const availableItems = useMemo(() => buildWorkspaceSyncItems(data), [data]);

  const [config, setConfig] = useState<WooStoreConfigPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const [storeUrl, setStoreUrl] = useState(
    data.siteLaunch?.selectedDomain
      ? `https://${data.siteLaunch.selectedDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`
      : ''
  );
  const [consumerKey, setConsumerKey] = useState('');
  const [consumerSecret, setConsumerSecret] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedSkus, setSelectedSkus] = useState<Record<string, boolean>>({});
  const [lastResult, setLastResult] = useState<WooSyncRunResult | null>(null);
  const [statusNote, setStatusNote] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setSelectedSkus((prev) => {
      const next: Record<string, boolean> = {};
      for (const item of availableItems) {
        next[item.sku] = prev[item.sku] ?? true;
      }
      return next;
    });
  }, [availableItems]);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await saasApi.getWooStatus(settings.slug);
      setConfig(res);
      if (res.storeUrl) setStoreUrl(res.storeUrl);
      setAuthRequired(false);
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        setAuthRequired(true);
      } else {
        setStatusNote({
          ok: false,
          message: err instanceof Error ? err.message : 'Could not load WooCommerce sync status.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [settings.slug]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const syncedBySku = useMemo(() => {
    const map = new Map<string, WooStoreConfigPublic['syncedProducts'][number]>();
    for (const p of config?.syncedProducts ?? []) map.set(p.sku, p);
    for (const p of lastResult?.items ?? []) map.set(p.sku, p);
    return map;
  }, [config, lastResult]);

  const chosenItems = availableItems.filter((item) => selectedSkus[item.sku]);
  const allSelected = availableItems.length > 0 && chosenItems.length === availableItems.length;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setStatusNote(null);
    try {
      const cleanedUrl = storeUrl.trim()
        ? /^https?:\/\//i.test(storeUrl.trim())
          ? storeUrl.trim()
          : `https://${storeUrl.trim()}`
        : '';
      const res = await saasApi.saveWooConfig({
        tenantSlug: settings.slug,
        storeUrl: cleanedUrl,
        consumerKey: consumerKey.trim() || undefined,
        consumerSecret: consumerSecret.trim() || undefined,
        enabled: true,
      });
      setConfig(res);
      setConsumerKey('');
      setConsumerSecret('');
      setStatusNote({ ok: true, message: 'WooCommerce store credentials saved write-only on the server.' });
      onNotify('Saved WooCommerce REST API settings.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save WooCommerce settings.';
      setStatusNote({ ok: false, message: msg });
      onNotify(msg);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatusNote(null);
    try {
      const res = await saasApi.testWooConnection(settings.slug);
      setStatusNote({ ok: res.ok, message: res.message });
      onNotify(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection test failed.';
      setStatusNote({ ok: false, message: msg });
      onNotify(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleSync = async () => {
    if (chosenItems.length === 0) {
      onNotify('Select at least one product or service to push.');
      return;
    }
    setSyncing(true);
    setStatusNote(null);
    try {
      const res = await saasApi.syncWooProducts({
        tenantSlug: settings.slug,
        items: chosenItems,
      });
      setLastResult(res);
      setStatusNote({ ok: res.failedCount === 0, message: res.message });
      onNotify(res.message);
      await loadStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Product sync failed.';
      setStatusNote({ ok: false, message: msg });
      onNotify(msg);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShoppingBag className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Push setup products &amp; services to WooCommerce
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Syncs your real catalog, fee plans, and services via{' '}
              <code className="font-mono-num text-[#0F172A]">POST /wp-json/wc/v3/products/batch</code>{' '}
              with SKU matching (creates new or updates existing without duplicates).
            </p>
          </div>
        </div>
        {config && (
          <span
            className={`px-2.5 py-1 text-[11px] font-medium rounded-full border shrink-0 ${
              config.configured && config.enabled
                ? 'bg-[#EAF3F1] text-[#0F5C4D] border-[#B7DCD4]'
                : 'bg-[#F7F8FA] text-[#475569] border-[#E4E7EC]'
            }`}
          >
            {config.configured && config.enabled ? 'Store connected' : 'Staging mode'}
          </span>
        )}
      </div>

      <div className="p-6 space-y-5">
        {authRequired ? (
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] flex items-center gap-3 text-xs text-[#475569]">
            <Lock className="w-4 h-4 text-[#64748B] shrink-0" />
            <span>
              Sign in through your OmniGrow SaaS account to store WooCommerce REST keys securely and push products live.
            </span>
          </div>
        ) : loading ? (
          <p className="text-xs text-[#64748B] py-4 text-center">Loading WooCommerce sync status…</p>
        ) : (
          <>
            {/* Store Connection Form */}
            <form
              onSubmit={handleSaveConfig}
              className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  WooCommerce REST API credentials (write-only on server)
                </span>
                {config?.hasConsumerKey && (
                  <span className="text-[11px] font-mono-num text-[#0F5C4D]">
                    Saved: {config.consumerKeyPreview}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#475569]">WordPress store HTTPS URL</span>
                  <input
                    type="url"
                    required
                    value={storeUrl}
                    onChange={(e) => setStoreUrl(e.target.value)}
                    placeholder="https://yoursalon.co.za"
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#475569]">Consumer Key (ck_…)</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={consumerKey}
                    onChange={(e) => setConsumerKey(e.target.value)}
                    placeholder={config?.hasConsumerKey ? 'Leave blank to keep saved' : 'ck_...'}
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#475569]">Consumer Secret (cs_…)</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={consumerSecret}
                    onChange={(e) => setConsumerSecret(e.target.value)}
                    placeholder={config?.hasConsumerSecret ? 'Leave blank to keep saved' : 'cs_...'}
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={testing || !config?.configured}
                  onClick={() => void handleTest()}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${testing ? 'animate-spin' : ''}`} />
                  Test connection
                </button>
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingCfg ? 'Saving…' : 'Save keys'}
                </button>
              </div>
            </form>

            {statusNote && (
              <div
                className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                  statusNote.ok
                    ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F5C4D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                }`}
              >
                {statusNote.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{statusNote.message}</span>
              </div>
            )}

            {/* Product selection table */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      const next: Record<string, boolean> = {};
                      for (const item of availableItems) next[item.sku] = checked;
                      setSelectedSkus(next);
                    }}
                    className="accent-[#0F5C4D]"
                  />
                  Select all workspace items ({chosenItems.length} / {availableItems.length})
                </label>

                <button
                  type="button"
                  disabled={syncing || chosenItems.length === 0}
                  onClick={() => void handleSync()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {syncing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  {syncing
                    ? 'Syncing…'
                    : `Push ${chosenItems.length} item${chosenItems.length === 1 ? '' : 's'} to WooCommerce`}
                </button>
              </div>

              <div className="overflow-x-auto border border-[#E4E7EC] rounded-xl">
                <table className="w-full text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="py-2.5 px-3 w-10" />
                      <th className="py-2.5 px-3 font-medium">Product / Service</th>
                      <th className="py-2.5 px-3 font-medium">Source</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium text-right">Price</th>
                      <th className="py-2.5 px-4 font-medium text-right">Woo status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {availableItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[#64748B]">
                          Add items in the Products &amp; Services wizard, Fee plans, or Services to sync them here.
                        </td>
                      </tr>
                    ) : (
                      availableItems.map((item) => {
                        const synced = syncedBySku.get(item.sku);
                        return (
                          <tr key={item.sku} className="hover:bg-[#F7F8FA]/60">
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedSkus[item.sku])}
                                onChange={(e) =>
                                  setSelectedSkus((prev) => ({
                                    ...prev,
                                    [item.sku]: e.target.checked,
                                  }))
                                }
                                className="accent-[#0F5C4D]"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-semibold text-[#0F172A]">{item.name}</p>
                              <p className="font-mono-num text-[11px] text-[#64748B]">
                                {item.sku} · {item.category}
                              </p>
                            </td>
                            <td className="py-2.5 px-3 text-[#475569] capitalize">
                              {item.source.replace('_', ' ')}
                            </td>
                            <td className="py-2.5 px-3 text-[#475569] capitalize">{item.type}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-medium text-[#0F172A]">
                              {formatMoney(item.regularPrice, settings.country)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-num text-[11px]">
                              {synced ? (
                                <span
                                  className={
                                    synced.status === 'created' || synced.status === 'updated'
                                      ? 'text-[#0F5C4D] font-semibold'
                                      : synced.status === 'error'
                                        ? 'text-[#B91C1C]'
                                        : 'text-[#1D4ED8]'
                                  }
                                >
                                  {synced.status}
                                  {synced.wooProductId ? ` (#${synced.wooProductId})` : ''}
                                </span>
                              ) : (
                                <span className="text-[#94A3B8]">Not pushed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
