import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Landmark, Loader2, ShieldCheck } from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import type { FlutterwaveSplitSettings, OmniGrowData } from '../types/omnigrow';
import { getAuthToken } from '../utils/saasApi';
import {
  DEFAULT_FLUTTERWAVE_COMMISSION_PERCENT,
  DEFAULT_FLUTTERWAVE_FEE_PERCENT,
  UG_FLUTTERWAVE_BANKS,
  type EventPayoutSchedule,
  type FlutterwaveFeeBearer,
  type FlutterwavePayoutChannel,
  calculateFlutterwaveSplitBreakdown,
  formatFlutterwaveFeeBearerLabel,
} from '../utils/flutterwaveSplit';
import { DEFAULT_SPOILED_GOODS_POLICY_TEXT } from '../utils/productCategories';

interface FlutterwavePayoutPanelProps {
  data: OmniGrowData;
  tenantId?: string;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

export const FlutterwavePayoutPanel: React.FC<FlutterwavePayoutPanelProps> = ({
  data,
  tenantId,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const saved = settings.payments.flutterwaveSplit;
  const isSplit = settings.payments.collectionMode === 'flutterwave_split';

  const [businessName, setBusinessName] = useState(
    saved?.businessName || settings.businessName || ''
  );
  const [payoutChannel, setPayoutChannel] = useState<FlutterwavePayoutChannel>(
    saved?.payoutChannel ?? 'bank_account'
  );
  const [bankCode, setBankCode] = useState(saved?.bankCode || UG_FLUTTERWAVE_BANKS[0].code);
  const [accountNumber, setAccountNumber] = useState(
    saved?.accountNumber || settings.payments.accountNumber || ''
  );
  const [mobileMoneyNumber, setMobileMoneyNumber] = useState(
    saved?.mobileMoneyNumber || settings.payments.mobileMoneyNumber || ''
  );
  const [commissionPercent, setCommissionPercent] = useState(
    saved?.commissionPercent ?? DEFAULT_FLUTTERWAVE_COMMISSION_PERCENT
  );
  const [gatewayFeePercent, setGatewayFeePercent] = useState(
    saved?.gatewayFeePercent ?? DEFAULT_FLUTTERWAVE_FEE_PERCENT
  );
  const [feeBearer, setFeeBearer] = useState<FlutterwaveFeeBearer>(saved?.feeBearer ?? 'seller');
  const [eventPayoutSchedule, setEventPayoutSchedule] = useState<EventPayoutSchedule>(
    saved?.eventPayoutSchedule ?? 'after_event'
  );
  const [spoiledGoodsPolicy, setSpoiledGoodsPolicy] = useState(
    saved?.spoiledGoodsPolicy || settings.delivery?.spoiledGoodsPolicy || DEFAULT_SPOILED_GOODS_POLICY_TEXT
  );
  const [splitsConfirmed, setSplitsConfirmed] = useState(
    Boolean(saved?.splitsConfirmedWithFlutterwave)
  );
  const [momoConfirmed, setMomoConfirmed] = useState(Boolean(saved?.mobileMoneySplitConfirmed));
  const [holdConfirmed, setHoldConfirmed] = useState(Boolean(saved?.eventHoldApprovalConfirmed));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(saved?.sellerTermsAccepted));
  const [sampleAmount, setSampleAmount] = useState(50000);
  const [banks, setBanks] = useState(UG_FLUTTERWAVE_BANKS);
  const [liveConfigured, setLiveConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let alive = true;
    fetch('/api/payments/flutterwave/banks', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!alive || !payload) return;
        setLiveConfigured(Boolean(payload.liveConfigured));
        if (Array.isArray(payload.banks) && payload.banks.length > 0) {
          setBanks(payload.banks);
        }
      })
      .catch(() => {
        // Fallback to built-in Uganda bank list.
      });
    return () => {
      alive = false;
    };
  }, []);

  const breakdown = useMemo(
    () =>
      calculateFlutterwaveSplitBreakdown({
        amountUgx: sampleAmount,
        commissionPercent,
        gatewayFeePercent,
        feeBearer,
      }),
    [sampleAmount, commissionPercent, gatewayFeePercent, feeBearer]
  );

  const selectedBankName =
    banks.find((b) => b.code === bankCode)?.name || saved?.bankName || 'Uganda bank';

  const setMode = (nextMode: 'direct' | 'flutterwave_split') => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        payments: {
          ...prev.settings.payments,
          collectionMode: nextMode,
        },
      },
    }));
    onNotify(
      nextMode === 'flutterwave_split'
        ? 'Switched to Collect online in UGX (Flutterwave split).'
        : 'Switched to Pay me directly (0% OmniGrow fee).'
    );
  };

  const persistLocal = (patch: Partial<FlutterwaveSplitSettings>) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        delivery: {
          ...prev.settings.delivery,
          spoiledGoodsPolicy: spoiledGoodsPolicy.trim(),
        },
        payments: {
          ...prev.settings.payments,
          collectionMode: 'flutterwave_split',
          flutterwaveSplit: {
            businessName: businessName.trim() || prev.settings.businessName,
            payoutChannel,
            bankCode,
            bankName: selectedBankName,
            accountNumber: accountNumber.replace(/\s+/g, ''),
            mobileMoneyNumber: mobileMoneyNumber.trim(),
            subaccountId: prev.settings.payments.flutterwaveSplit?.subaccountId,
            verificationStatus:
              prev.settings.payments.flutterwaveSplit?.verificationStatus || 'pending_verification',
            commissionPercent,
            gatewayFeePercent,
            feeBearer,
            eventPayoutSchedule,
            spoiledGoodsPolicy: spoiledGoodsPolicy.trim(),
            splitsConfirmedWithFlutterwave: splitsConfirmed,
            mobileMoneySplitConfirmed: momoConfirmed,
            eventHoldApprovalConfirmed: holdConfirmed,
            sellerTermsAccepted: termsAccepted,
            updatedAt: new Date().toISOString(),
            ...patch,
          },
        },
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!businessName.trim()) {
      setError('Enter the business name for settlement.');
      return;
    }
    if (payoutChannel === 'bank_account' && !/^\d{6,24}$/.test(accountNumber.replace(/\s+/g, ''))) {
      setError('Enter a valid bank account number (6–24 digits).');
      return;
    }
    if (payoutChannel === 'mobile_money' && mobileMoneyNumber.replace(/\D/g, '').length < 9) {
      setError('Enter a valid Uganda Mobile Money number.');
      return;
    }

    const token = getAuthToken();
    if (!token) {
      persistLocal({ verificationStatus: 'pending_verification' });
      onNotify('Uganda Flutterwave payout setup saved locally.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/payments/flutterwave/subaccount', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId,
          businessName: businessName.trim(),
          payoutChannel,
          bankCode,
          bankName: selectedBankName,
          accountNumber: accountNumber.replace(/\s+/g, ''),
          mobileMoneyNumber: mobileMoneyNumber.trim(),
          commissionPercent,
          gatewayFeePercent,
          feeBearer,
          eventPayoutSchedule,
          spoiledGoodsPolicy: spoiledGoodsPolicy.trim(),
          splitsConfirmedWithFlutterwave: splitsConfirmed,
          mobileMoneySplitConfirmed: momoConfirmed,
          eventHoldApprovalConfirmed: holdConfirmed,
          sellerTermsAccepted: termsAccepted,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        flutterwaveSplit?: FlutterwaveSplitSettings;
      };
      if (!res.ok) {
        setError(json.error || 'Could not save Flutterwave payout details.');
        return;
      }
      persistLocal(json.flutterwaveSplit ?? {});
      onNotify(json.message || 'Flutterwave payout details saved.');
    } catch {
      setError('Could not reach the server to save payout details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">How customers pay in Uganda (UGX)</h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Flutterwave supports UGX with Mobile Money and card, and can split payments between bank accounts.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
              !isSplit
                ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">Pay me directly</span>
              <span className="text-xs font-medium text-[#0F5C4D]">0% fee</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Customers pay MTN MoMo, Airtel Money, or bank directly to you and confirm on WhatsApp.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('flutterwave_split')}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
              isSplit
                ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">
                Collect online in UGX (Flutterwave)
              </span>
              <span className="text-xs font-medium text-[#475569]">MoMo &amp; Card</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Split payment and commission via Flutterwave instead of holding seller money in your own account.
            </p>
          </button>
        </div>
      </div>

      {isSplit && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Landmark className="w-4 h-4 text-[#0F5C4D] mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-[#0F172A]">
                  Uganda payout setup (Flutterwave)
                </h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Confirm with Flutterwave that split payouts work for your business in Uganda, including sellers who only have Mobile Money.
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#475569]">
              {saved?.verificationStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1 text-[#0F5C4D]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Subaccount linked
                </span>
              ) : saved?.accountNumber || saved?.mobileMoneyNumber ? (
                'Pending confirmation'
              ) : (
                'Not set up'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Business name</span>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Teso Fresh Orchards"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Seller payout channel</span>
              <select
                value={payoutChannel}
                onChange={(e) => setPayoutChannel(e.target.value as FlutterwavePayoutChannel)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
              >
                <option value="bank_account">Bank account (standard Flutterwave split)</option>
                <option value="mobile_money">Mobile Money only (confirm with Flutterwave)</option>
              </select>
            </label>

            {payoutChannel === 'bank_account' ? (
              <>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[#334155]">Uganda bank</span>
                  <select
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
                  >
                    {banks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[#334155]">Account number</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/[^\d\s]/g, ''))}
                    placeholder="e.g. 9030012345678"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                  />
                </label>
              </>
            ) : (
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-[#334155]">
                  MTN MoMo / Airtel Money number
                </span>
                <input
                  type="tel"
                  required
                  value={mobileMoneyNumber}
                  onChange={(e) => setMobileMoneyNumber(e.target.value)}
                  placeholder="+256 772 000 000"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-3 border-t border-[#E4E7EC]">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">OmniGrow commission (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={commissionPercent}
                onChange={(e) =>
                  setCommissionPercent(Math.min(50, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Est. Flutterwave fee (%)</span>
              <input
                type="number"
                min={0}
                max={25}
                step={0.1}
                value={gatewayFeePercent}
                onChange={(e) =>
                  setGatewayFeePercent(Math.min(25, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Who pays the fee</span>
              <select
                value={feeBearer}
                onChange={(e) => setFeeBearer(e.target.value as FlutterwaveFeeBearer)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
              >
                <option value="seller">Seller pays fee</option>
                <option value="customer">Customer pays fee</option>
                <option value="omnigrow">OmniGrow absorbs fee</option>
              </select>
            </label>
          </div>

          <div className="bg-white rounded-xl border border-[#E4E7EC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A]">
                Example UGX split breakdown
              </p>
              <label className="flex items-center gap-2 text-xs text-[#64748B]">
                <span>Test amount (UGX)</span>
                <input
                  type="number"
                  min={1000}
                  step={5000}
                  value={sampleAmount}
                  onChange={(e) => setSampleAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 h-7 px-2 rounded border border-[#D0D5DD] font-mono tabular-nums text-xs text-[#0F172A]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
              <div>
                <p className="text-[#64748B]">Customer pays</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.customerPayment, 'UG')}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">OmniGrow ({breakdown.commissionPercent}%)</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.commissionAmount, 'UG')}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Est. Flutterwave fee</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.gatewayFeeAmount, 'UG')}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Seller receives (est.)</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F5C4D]">
                  {formatMoney(breakdown.sellerNetShare, 'UG')}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] border-t border-[#F1F5F9] pt-2">
              {formatFlutterwaveFeeBearerLabel(breakdown.feeBearer)} · Confirm your exact UGX Mobile Money and card fee rate with Flutterwave before launch.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-[#E4E7EC]">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">
                Event ticket organiser payout timing
              </span>
              <select
                value={eventPayoutSchedule}
                onChange={(e) => setEventPayoutSchedule(e.target.value as EventPayoutSchedule)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
              >
                <option value="after_event">After the event (money held for refunds)</option>
                <option value="staged">In stages (partial hold kept for refunds)</option>
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="block text-xs font-medium text-[#334155]">
                Spoiled farm produce rule (shown at checkout)
              </span>
              <textarea
                rows={2}
                value={spoiledGoodsPolicy}
                onChange={(e) => setSpoiledGoodsPolicy(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs leading-relaxed"
              />
            </label>
          </div>

          <div className="space-y-2 text-xs text-[#334155]">
            <p className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Confirm with Flutterwave before going live
            </p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={splitsConfirmed}
                onChange={(e) => setSplitsConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>Confirmed that Flutterwave split payments are approved for our business in Uganda.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={momoConfirmed}
                onChange={(e) => setMomoConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>Confirmed how payouts work for sellers who only have Mobile Money.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={holdConfirmed}
                onChange={(e) => setHoldConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>Confirmed approval with Flutterwave before holding ticket money until after an event.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>Seller terms accepted covering commission, refunds, cancellations, and spoiled goods.</span>
            </label>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#64748B]">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Check whether packaged honey requires UNBS certification before selling online in Uganda.
            </span>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#64748B]">
              {liveConfigured
                ? 'Flutterwave secret key detected on server — saving will register bank subaccounts.'
                : 'Details save now; add FLUTTERWAVE_SECRET_KEY on the server to register live subaccounts.'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {liveConfigured && payoutChannel === 'bank_account'
                ? 'Save & link Flutterwave account'
                : 'Save Uganda payout details'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
