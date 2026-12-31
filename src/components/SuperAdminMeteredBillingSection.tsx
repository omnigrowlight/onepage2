import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { downloadTextFile } from '../store/storage';
import type {
  RateCardItem,
  TenantSummary,
  UsageLedgerResponse,
} from '../types/saas';
import { saasApi } from '../utils/saasApi';

interface SuperAdminMeteredBillingSectionProps {
  tenants: TenantSummary[];
  rateCards: RateCardItem[];
  onRateCardsChange: (next: RateCardItem[]) => void;
  onNotify: (msg: string) => void;
}

function fmtMoney(amount: number, currency: 'ZAR' | 'UGX'): string {
  if (currency === 'UGX') {
    return `UGX ${Math.round(amount).toLocaleString('en-US')}`;
  }
  return `R${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function marginPct(wholesale: number, retail: number): string {
  if (retail <= 0) return '—';
  const pct = ((retail - wholesale) / retail) * 100;
  return `${Math.round(pct)}%`;
}

export function SuperAdminMeteredBillingSection({
  tenants,
  rateCards,
  onRateCardsChange,
  onNotify,
}: SuperAdminMeteredBillingSectionProps) {
  const [month, setMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [ledger, setLedger] = useState<UsageLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingCardId, setSavingCardId] = useState<string | null>(null);
  const [draftCards, setDraftCards] = useState<Record<string, RateCardItem>>({});

  // Add custom rate card
  const [showNewCard, setShowNewCard] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newUnit, setNewUnit] = useState('unit');
  const [newWholesaleZar, setNewWholesaleZar] = useState('0.10');
  const [newRetailZar, setNewRetailZar] = useState('0.50');
  const [newWholesaleUgx, setNewWholesaleUgx] = useState('20');
  const [newRetailUgx, setNewRetailUgx] = useState('100');
  const [newFree, setNewFree] = useState('0');

  // Manual event logger
  const [logTenantId, setLogTenantId] = useState('platform');
  const [logServiceKey, setLogServiceKey] = useState('whatsapp');
  const [logAction, setLogAction] = useState('manual_usage');
  const [logUnits, setLogUnits] = useState('1');
  const [logCurrency, setLogCurrency] = useState<'ZAR' | 'UGX'>('ZAR');
  const [logNote, setLogNote] = useState('');
  const [logging, setLogging] = useState(false);

  const loadUsage = useCallback(
    async (targetMonth: string) => {
      setLoading(true);
      try {
        const res = await saasApi.getUsageLedger(targetMonth);
        setLedger(res);
        onRateCardsChange(res.rateCards);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load metered usage ledger.');
      } finally {
        setLoading(false);
      }
    },
    [onNotify, onRateCardsChange]
  );

  useEffect(() => {
    void loadUsage(month);
  }, [loadUsage, month]);

  const getDraft = (card: RateCardItem): RateCardItem => draftCards[card.id] ?? card;

  const updateDraft = (card: RateCardItem, patch: Partial<RateCardItem>) => {
    setDraftCards((prev) => ({
      ...prev,
      [card.id]: { ...getDraft(card), ...patch },
    }));
  };

  const handleSaveCard = async (card: RateCardItem) => {
    const draft = getDraft(card);
    setSavingCardId(card.id);
    try {
      const res = await saasApi.updateRateCard(card.id, {
        label: draft.label,
        unitLabel: draft.unitLabel,
        wholesaleZar: Number(draft.wholesaleZar) || 0,
        retailZar: Number(draft.retailZar) || 0,
        wholesaleUgx: Number(draft.wholesaleUgx) || 0,
        retailUgx: Number(draft.retailUgx) || 0,
        monthlyFreeAllowance: Math.max(0, Math.round(Number(draft.monthlyFreeAllowance) || 0)),
        enabled: draft.enabled,
      });
      onRateCardsChange(rateCards.map((c) => (c.id === res.rateCard.id ? res.rateCard : c)));
      setDraftCards((prev) => {
        const copy = { ...prev };
        delete copy[card.id];
        return copy;
      });
      onNotify(`Saved rate card: ${res.rateCard.label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save rate card.');
    } finally {
      setSavingCardId(null);
    }
  };

  const handleAddRateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await saasApi.createRateCard({
        serviceKey: newKey.trim(),
        label: newLabel.trim(),
        unitLabel: newUnit.trim() || 'unit',
        wholesaleZar: Number(newWholesaleZar) || 0,
        retailZar: Number(newRetailZar) || 0,
        wholesaleUgx: Number(newWholesaleUgx) || 0,
        retailUgx: Number(newRetailUgx) || 0,
        monthlyFreeAllowance: Math.max(0, Math.round(Number(newFree) || 0)),
        enabled: true,
      });
      onRateCardsChange([...rateCards, res.rateCard]);
      setShowNewCard(false);
      setNewKey('');
      setNewLabel('');
      onNotify(`Added rate card ${res.rateCard.label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create rate card.');
    }
  };

  const handleDeleteCard = async (card: RateCardItem) => {
    try {
      await saasApi.deleteRateCard(card.id);
      onRateCardsChange(rateCards.filter((c) => c.id !== card.id));
      onNotify(`Deleted rate card ${card.label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete rate card.');
    }
  };

  const handleLogManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setLogging(true);
    try {
      await saasApi.logManualUsageEvent({
        tenantId: logTenantId,
        serviceKey: logServiceKey,
        action: logAction.trim() || 'manual_usage',
        units: Math.max(0.01, Number(logUnits) || 1),
        currency: logCurrency,
        note: logNote.trim() || undefined,
      });
      setLogNote('');
      setLogUnits('1');
      onNotify('Logged metered usage event.');
      await loadUsage(month);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to log usage event.');
    } finally {
      setLogging(false);
    }
  };

  const handleMarkTenantBilled = async (tenantId: string, tenantName: string) => {
    try {
      const res = await saasApi.markUsageBilled({ tenantId, month, billed: true });
      onNotify(`Marked ${res.updatedCount} event(s) billed for ${tenantName}.`);
      await loadUsage(month);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update billing status.');
    }
  };

  const handleToggleEventBilled = async (eventId: string, currentBilled: boolean) => {
    try {
      await saasApi.markUsageBilled({ eventIds: [eventId], billed: !currentBilled });
      await loadUsage(month);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not toggle billed status.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await saasApi.exportUsageCsv(month);
      downloadTextFile(`omnigrow-api-usage-${month}.csv`, csv);
      onNotify(`Exported usage ledger CSV for ${month}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const summary = ledger?.summary;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-[#475569]">Billing month:</label>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
          >
            {(ledger?.availableMonths ?? [month]).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadUsage(month)}
            className="p-1.5 bg-white border border-[#E4E7EC] rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            title="Refresh usage ledger"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export ledger CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">Events ({month})</p>
          <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-0.5">
            {summary?.totalEvents ?? 0}
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
            {summary?.autoEvents ?? 0} auto · {summary?.manualEvents ?? 0} manual
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">Unbilled events</p>
          <p className="font-display text-2xl font-bold font-mono-num text-[#B45309] mt-0.5">
            {summary?.unbilledEvents ?? 0}
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5">Across all tenants</p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">ZAR retail / wholesale</p>
          <p className="font-display text-xl font-bold font-mono-num text-[#0F5C4D] mt-0.5">
            {fmtMoney(summary?.totalRetailZar ?? 0, 'ZAR')}
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
            Cost {fmtMoney(summary?.totalWholesaleZar ?? 0, 'ZAR')}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
          <p className="text-[11px] text-[#64748B]">UGX retail / wholesale</p>
          <p className="font-display text-xl font-bold font-mono-num text-[#0F5C4D] mt-0.5">
            {fmtMoney(summary?.totalRetailUgx ?? 0, 'UGX')}
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
            Cost {fmtMoney(summary?.totalWholesaleUgx ?? 0, 'UGX')}
          </p>
        </div>
      </div>

      {/* Editable Rate Cards */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Wholesale &amp; retail rate cards
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Auto-metered Gemini AI, OCR, and live domain lookups price against these rates per tenant.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewCard((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add rate card
          </button>
        </div>

        {showNewCard && (
          <form
            onSubmit={handleAddRateCard}
            className="p-4 bg-[#F7F8FA] border-b border-[#E4E7EC] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 items-end"
          >
            <input
              required
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="service_key"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <input
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            />
            <input
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="unit"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            />
            <input
              type="number"
              step="0.01"
              value={newWholesaleZar}
              onChange={(e) => setNewWholesaleZar(e.target.value)}
              placeholder="ZAR cost"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <input
              type="number"
              step="0.01"
              value={newRetailZar}
              onChange={(e) => setNewRetailZar(e.target.value)}
              placeholder="ZAR retail"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <input
              type="number"
              step="1"
              value={newWholesaleUgx}
              onChange={(e) => setNewWholesaleUgx(e.target.value)}
              placeholder="UGX cost"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <input
              type="number"
              step="1"
              value={newRetailUgx}
              onChange={(e) => setNewRetailUgx(e.target.value)}
              placeholder="UGX retail"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                min="0"
                value={newFree}
                onChange={(e) => setNewFree(e.target.value)}
                placeholder="Free/mo"
                className="w-full px-2 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                <th className="py-2.5 px-4 font-medium">Service</th>
                <th className="py-2.5 px-2 font-medium">ZAR cost</th>
                <th className="py-2.5 px-2 font-medium">ZAR retail</th>
                <th className="py-2.5 px-2 font-medium">Margin</th>
                <th className="py-2.5 px-2 font-medium">UGX cost</th>
                <th className="py-2.5 px-2 font-medium">UGX retail</th>
                <th className="py-2.5 px-2 font-medium">Free/mo</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rateCards.map((card) => {
                const draft = getDraft(card);
                const dirty = Boolean(draftCards[card.id]);
                return (
                  <tr key={card.id} className="hover:bg-[#F7F8FA]/60">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-[#0F172A]">{card.label}</p>
                      <p className="text-[11px] text-[#64748B] font-mono-num">
                        {card.serviceKey} · per {card.unitLabel}
                        {card.autoMetered ? ' · auto' : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.wholesaleZar}
                        onChange={(e) => updateDraft(card, { wholesaleZar: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-[#E4E7EC] rounded font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.retailZar}
                        onChange={(e) => updateDraft(card, { retailZar: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-[#E4E7EC] rounded font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-2 font-mono-num font-semibold text-[#0F5C4D]">
                      {marginPct(draft.wholesaleZar, draft.retailZar)}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={draft.wholesaleUgx}
                        onChange={(e) => updateDraft(card, { wholesaleUgx: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-[#E4E7EC] rounded font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={draft.retailUgx}
                        onChange={(e) => updateDraft(card, { retailUgx: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-[#E4E7EC] rounded font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={draft.monthlyFreeAllowance}
                        onChange={(e) =>
                          updateDraft(card, { monthlyFreeAllowance: Number(e.target.value) })
                        }
                        className="w-16 px-2 py-1 border border-[#E4E7EC] rounded font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={!dirty || savingCardId === card.id}
                          onClick={() => void handleSaveCard(card)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] rounded disabled:opacity-40 cursor-pointer"
                        >
                          <Save className="w-3 h-3" />
                          Save
                        </button>
                        {!card.autoMetered && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCard(card)}
                            className="p-1 text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                            title="Delete custom rate card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tenant Rollups */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC]">
          <h3 className="text-sm font-semibold text-[#0F172A]">Tenant usage rollups ({month})</h3>
          <p className="text-[11px] text-[#64748B]">
            Billable totals automatically deduct each service’s monthly free allowance per tenant.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                <th className="py-2.5 px-4 font-medium">Tenant</th>
                <th className="py-2.5 px-3 font-medium">Events</th>
                <th className="py-2.5 px-3 font-medium">Free / Billable</th>
                <th className="py-2.5 px-3 font-medium text-right">Wholesale</th>
                <th className="py-2.5 px-3 font-medium text-right">Retail</th>
                <th className="py-2.5 px-3 font-medium text-right">Margin</th>
                <th className="py-2.5 px-4 font-medium text-right">Billing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {!ledger || ledger.rollups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#64748B]">
                    No metered usage recorded for {month} yet. Run a Gemini AI action, OCR scan, or
                    live domain lookup, or log a manual event below.
                  </td>
                </tr>
              ) : (
                ledger.rollups.map((r) => (
                  <tr key={`${r.tenantId}-${r.currency}`} className="hover:bg-[#F7F8FA]/60">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F172A]">{r.tenantName}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {r.byService.map((s) => `${s.serviceKey}: ${s.units}`).join(' · ')}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-mono-num">{r.totalEvents}</td>
                    <td className="py-3 px-3 font-mono-num text-[#475569]">
                      {r.freeAllowanceUsed} / {r.billableUnits}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      {fmtMoney(r.wholesaleTotal, r.currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#0F172A]">
                      {fmtMoney(r.retailTotal, r.currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#0F5C4D]">
                      {fmtMoney(r.marginTotal, r.currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.unbilledEvents > 0 ? (
                        <button
                          type="button"
                          onClick={() => void handleMarkTenantBilled(r.tenantId, r.tenantName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-md cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Mark billed ({r.unbilledEvents})
                        </button>
                      ) : (
                        <span className="text-[#0F5C4D] font-medium">All billed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Event Logging */}
      <form
        onSubmit={handleLogManual}
        className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3"
      >
        <h3 className="text-sm font-semibold text-[#0F172A]">Log manual metered event</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={logTenantId}
            onChange={(e) => {
              const id = e.target.value;
              setLogTenantId(id);
              const t = tenants.find((x) => x.id === id);
              if (t) setLogCurrency(t.mrrCurrency);
            }}
            className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
          >
            <option value="platform">Platform / Preview</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.businessName}
              </option>
            ))}
          </select>
          <select
            value={logServiceKey}
            onChange={(e) => setLogServiceKey(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
          >
            {rateCards.map((c) => (
              <option key={c.id} value={c.serviceKey}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={logAction}
            onChange={(e) => setLogAction(e.target.value)}
            placeholder="Action label"
            className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
          />
          <div className="flex gap-1.5">
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={logUnits}
              onChange={(e) => setLogUnits(e.target.value)}
              placeholder="Units"
              className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
            />
            <select
              value={logCurrency}
              onChange={(e) => setLogCurrency(e.target.value as 'ZAR' | 'UGX')}
              className="px-2 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
            >
              <option value="ZAR">ZAR</option>
              <option value="UGX">UGX</option>
            </select>
          </div>
          <input
            type="text"
            value={logNote}
            onChange={(e) => setLogNote(e.target.value)}
            placeholder="Note (optional)"
            className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
          />
          <button
            type="submit"
            disabled={logging}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer disabled:opacity-60"
          >
            {logging ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Log event
          </button>
        </div>
      </form>

      {/* Recent Ledger Events */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">Usage ledger events</h3>
          <span className="text-[11px] font-mono-num text-[#64748B]">
            data/api-usage-ledger.json
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-3 font-medium">Tenant</th>
                <th className="py-2.5 px-3 font-medium">Service &amp; Action</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
                <th className="py-2.5 px-3 font-medium text-right">Units</th>
                <th className="py-2.5 px-3 font-medium text-right">Retail</th>
                <th className="py-2.5 px-4 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {!ledger || ledger.events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#64748B]">
                    No usage events recorded in this period.
                  </td>
                </tr>
              ) : (
                ledger.events.slice(0, 100).map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#F7F8FA]/60">
                    <td className="py-2.5 px-4 font-mono-num text-[#64748B] whitespace-nowrap">
                      {evt.timestamp.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3 text-[#0F172A]">{evt.tenantName}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono-num text-[#0F5C4D] font-medium">
                        {evt.serviceKey}
                      </span>{' '}
                      <span className="text-[#475569]">· {evt.action}</span>
                      {evt.note && <p className="text-[11px] text-[#94A3B8]">{evt.note}</p>}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-[#64748B]">{evt.source}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{evt.units}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#0F172A]">
                      {fmtMoney(evt.retailTotal, evt.currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleEventBilled(evt.id, evt.billed)}
                        className={`text-[11px] font-semibold cursor-pointer ${
                          evt.billed ? 'text-[#0F5C4D]' : 'text-[#B45309] hover:underline'
                        }`}
                      >
                        {evt.billed ? 'Billed' : 'Mark billed'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
