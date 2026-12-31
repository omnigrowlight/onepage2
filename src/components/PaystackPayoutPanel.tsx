import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Landmark, Loader2, ShieldCheck } from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import type { OmniGrowData, PaystackSplitSettings } from '../types/omnigrow';
import { getAuthToken } from '../utils/saasApi';
import {
  DEFAULT_PAYSTACK_FEE_FIXED_ZAR,
  DEFAULT_PAYSTACK_FEE_PERCENT,
  DEFAULT_SPLIT_COMMISSION_PERCENT,
  SA_PAYSTACK_BANKS,
  type PaymentCollectionMode,
  type SplitFeeBearer,
  calculateSplitBreakdown,
  formatSplitFeeBearerLabel,
} from '../utils/paystackSplit';
import {
  DEFAULT_RETURNS_POLICY_TEXT,
  PRODUCT_CATEGORY_META,
  RETAIL_CATEGORY_ORDER,
} from '../utils/productCategories';
import { FlutterwavePayoutPanel } from './FlutterwavePayoutPanel';

interface PaystackPayoutPanelProps {
  data: OmniGrowData;
  tenantId?: string;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

export const PaystackPayoutPanel: React.FC<PaystackPayoutPanelProps> = ({
  data,
  tenantId,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const isZa = settings.country === 'ZA';
  const collectionMode: PaymentCollectionMode =
    isZa && settings.payments.collectionMode === 'omnigrow_split' ? 'omnigrow_split' : 'direct';

  const savedSplit = settings.payments.paystackSplit;
  const [businessName, setBusinessName] = useState(
    savedSplit?.businessName || settings.businessName || ''
  );
  const [bankCode, setBankCode] = useState(savedSplit?.bankCode || SA_PAYSTACK_BANKS[4].code);
  const [accountNumber, setAccountNumber] = useState(
    savedSplit?.accountNumber || settings.payments.accountNumber || ''
  );
  const [commissionPercent, setCommissionPercent] = useState(
    savedSplit?.commissionPercent ?? DEFAULT_SPLIT_COMMISSION_PERCENT
  );
  const [gatewayFeePercent, setGatewayFeePercent] = useState(
    savedSplit?.gatewayFeePercent ?? DEFAULT_PAYSTACK_FEE_PERCENT
  );
  const [gatewayFeeFixed, setGatewayFeeFixed] = useState(
    savedSplit?.gatewayFeeFixed ?? DEFAULT_PAYSTACK_FEE_FIXED_ZAR
  );
  const [feeBearer, setFeeBearer] = useState<SplitFeeBearer>(savedSplit?.feeBearer ?? 'salon');
  const [identityCheckConfirmed, setIdentityCheckConfirmed] = useState(
    Boolean(savedSplit?.identityCheckConfirmed)
  );
  const [sellerTermsAccepted, setSellerTermsAccepted] = useState(
    Boolean(savedSplit?.sellerTermsAccepted)
  );
  const [writtenPaystackApprovalConfirmed, setWrittenPaystackApprovalConfirmed] = useState(
    Boolean(savedSplit?.writtenPaystackApprovalConfirmed)
  );
  const [returnsPolicy, setReturnsPolicy] = useState(
    savedSplit?.returnsPolicy ?? DEFAULT_RETURNS_POLICY_TEXT
  );
  const [commissionRefundPolicy, setCommissionRefundPolicy] = useState<
    'refund_with_order' | 'keep_commission' | 'case_by_case'
  >(savedSplit?.commissionRefundPolicy ?? 'refund_with_order');
  const [categoryRates, setCategoryRates] = useState<
    Record<'hair_products' | 'fashion' | 'vitamins', number>
  >({
    hair_products:
      savedSplit?.categoryCommissionRates?.hair_products ??
      PRODUCT_CATEGORY_META.hair_products.suggestedCommissionPercent,
    fashion:
      savedSplit?.categoryCommissionRates?.fashion ??
      PRODUCT_CATEGORY_META.fashion.suggestedCommissionPercent,
    vitamins:
      savedSplit?.categoryCommissionRates?.vitamins ??
      PRODUCT_CATEGORY_META.vitamins.suggestedCommissionPercent,
  });
  const [sampleDeposit, setSampleDeposit] = useState(200);
  const [banks, setBanks] = useState(SA_PAYSTACK_BANKS);
  const [liveConfigured, setLiveConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getAuthToken();
    if (!token || !isZa) return;
    let alive = true;
    fetch('/api/payments/paystack/banks', {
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
        // Fallback to built-in SA bank list.
      });
    return () => {
      alive = false;
    };
  }, [isZa]);

  const breakdown = useMemo(
    () =>
      calculateSplitBreakdown({
        depositAmount: sampleDeposit,
        commissionPercent,
        gatewayFeePercent,
        gatewayFeeFixed,
        feeBearer,
      }),
    [sampleDeposit, commissionPercent, gatewayFeePercent, gatewayFeeFixed, feeBearer]
  );

  const selectedBankName =
    banks.find((b) => b.code === bankCode)?.name || savedSplit?.bankName || 'South African bank';

  const setMode = (nextMode: PaymentCollectionMode) => {
    if (nextMode === 'omnigrow_split' && !isZa) {
      onNotify('Split subaccounts are currently only available for South Africa (ZAR).');
      return;
    }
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
      nextMode === 'omnigrow_split'
        ? 'Switched to Collect online through OmniGrow (Paystack split deposits).'
        : 'Switched to Pay me directly (0% OmniGrow fee).'
    );
  };

  const persistLocalSplit = (patch: Partial<PaystackSplitSettings>) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        payments: {
          ...prev.settings.payments,
          collectionMode: 'omnigrow_split',
          paystackSplit: {
            businessName: businessName.trim() || prev.settings.businessName,
            bankCode,
            bankName: selectedBankName,
            accountNumber: accountNumber.replace(/\s+/g, ''),
            subaccountCode: prev.settings.payments.paystackSplit?.subaccountCode,
            verificationStatus:
              prev.settings.payments.paystackSplit?.verificationStatus || 'pending_verification',
            verifiedAccountName: prev.settings.payments.paystackSplit?.verifiedAccountName,
            commissionPercent,
            categoryCommissionRates: categoryRates,
            commissionRefundPolicy,
            returnsPolicy: returnsPolicy.trim(),
            gatewayFeePercent,
            gatewayFeeFixed,
            feeBearer,
            depositsOnly: true,
            identityCheckConfirmed,
            sellerTermsAccepted,
            writtenPaystackApprovalConfirmed,
            updatedAt: new Date().toISOString(),
            ...patch,
          },
        },
      },
    }));
  };

  const handleSaveAndVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    if (!businessName.trim()) {
      setError('Enter the business name on your settlement bank account.');
      return;
    }
    if (!/^\d{6,20}$/.test(cleanAcc)) {
      setError('Enter a valid numeric bank account number (6–20 digits).');
      return;
    }

    const token = getAuthToken();
    // In local demo mode (no server auth token), save settings locally cleanly.
    if (!token) {
      persistLocalSplit({
        verificationStatus: 'pending_verification',
      });
      onNotify('Payout setup saved locally. Connect a live Paystack account to verify the bank number.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/payments/paystack/subaccount', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId,
          businessName: businessName.trim(),
          bankCode,
          bankName: selectedBankName,
          accountNumber: cleanAcc,
          commissionPercent,
          categoryCommissionRates: categoryRates,
          commissionRefundPolicy,
          returnsPolicy: returnsPolicy.trim(),
          gatewayFeePercent,
          gatewayFeeFixed,
          feeBearer,
          identityCheckConfirmed,
          sellerTermsAccepted,
          writtenPaystackApprovalConfirmed,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        paystackSplit?: PaystackSplitSettings;
      };
      if (!res.ok) {
        setError(json.error || 'Could not save payout setup.');
        return;
      }
      if (json.paystackSplit) {
        persistLocalSplit(json.paystackSplit);
      } else {
        persistLocalSplit({});
      }
      onNotify(json.message || 'Paystack payout setup saved.');
    } catch {
      setError('Could not reach the server to save payout details.');
    } finally {
      setSaving(false);
    }
  };

  if (!isZa) {
    return (
      <FlutterwavePayoutPanel
        data={data}
        tenantId={tenantId}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Two collection options */}
      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">How customers pay deposits</h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Let a licensed payment provider split deposits automatically instead of collecting funds into OmniGrow&apos;s bank account.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
              collectionMode === 'direct'
                ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">Pay me directly</span>
              <span className="text-xs font-medium text-[#0F5C4D]">0% fee</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Customers pay EFT, Cash, or Mobile Money straight into your account. You confirm deposits manually on WhatsApp.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('omnigrow_split')}
            disabled={!isZa}
            className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
              !isZa
                ? 'border-[#E4E7EC] bg-[#F8FAFC] opacity-75 cursor-not-allowed'
                : collectionMode === 'omnigrow_split'
                ? 'border-[#0F5C4D] bg-[#EAF3F1]/45 cursor-pointer'
                : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1] cursor-pointer'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">
                Collect online through OmniGrow
              </span>
              <span className="text-xs font-medium text-[#475569]">
                {isZa ? 'ZA pilot · Deposits' : 'ZA only'}
              </span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              {isZa
                ? 'Paystack splits each deposit automatically into your subaccount and keeps OmniGrow’s commission on the main account.'
                : 'Subaccounts need bank accounts in the same country as registration. Uganda needs a separate local arrangement.'}
            </p>
          </button>
        </div>
      </div>

      {/* Payout setup form + live fee split breakdown when split mode is selected */}
      {isZa && collectionMode === 'omnigrow_split' && (
        <form
          onSubmit={handleSaveAndVerify}
          className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Landmark className="w-4 h-4 text-[#0F5C4D] mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-[#0F172A]">
                  Payout setup (Paystack subaccount)
                </h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Deposits only · South Africa (ZAR). Paystack verifies your bank account number so you don&apos;t need your own gateway.
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#475569]">
              {savedSplit?.verificationStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1 text-[#0F5C4D]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </span>
              ) : savedSplit?.accountNumber ? (
                'Pending verification'
              ) : (
                'Not set up'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Business name</span>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Sable Hair Studio"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">Bank</span>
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
                placeholder="e.g. 62812345678"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-sm"
              />
            </label>
          </div>

          {/* Commission & gateway fee controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-3 border-t border-[#E4E7EC]">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">
                OmniGrow commission (%)
              </span>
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
              <span className="block text-xs font-medium text-[#334155]">
                Est. Paystack fee (% + fixed)
              </span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.1}
                  aria-label="Paystack percentage fee"
                  value={gatewayFeePercent}
                  onChange={(e) =>
                    setGatewayFeePercent(Math.min(25, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-1/2 h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={0.5}
                  aria-label="Paystack fixed fee in ZAR"
                  value={gatewayFeeFixed}
                  onChange={(e) =>
                    setGatewayFeeFixed(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-1/2 h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-xs"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-[#334155]">
                Who pays the gateway fee
              </span>
              <select
                value={feeBearer}
                onChange={(e) => setFeeBearer(e.target.value as SplitFeeBearer)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
              >
                <option value="salon">Salon pays gateway fee</option>
                <option value="customer">Customer pays gateway fee</option>
                <option value="omnigrow">OmniGrow absorbs from commission</option>
              </select>
            </label>
          </div>

          {/* Transparent live breakdown */}
          <div className="bg-white rounded-xl border border-[#E4E7EC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A]">
                Example split breakdown (deposits only)
              </p>
              <label className="flex items-center gap-2 text-xs text-[#64748B]">
                <span>Test deposit (R)</span>
                <input
                  type="number"
                  min={10}
                  step={10}
                  value={sampleDeposit}
                  onChange={(e) => setSampleDeposit(Math.max(0, Number(e.target.value) || 0))}
                  className="w-20 h-7 px-2 rounded border border-[#D0D5DD] font-mono tabular-nums text-xs text-[#0F172A]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
              <div className="space-y-0.5">
                <p className="text-[#64748B]">Customer pays</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.customerPayment, 'ZA')}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-[#64748B]">
                  OmniGrow ({breakdown.commissionPercent}%)
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.commissionAmount, 'ZA')}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-[#64748B]">
                  Est. Paystack fee
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                  {formatMoney(breakdown.gatewayFeeAmount, 'ZA')}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-[#64748B]">Salon receives (est.)</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0F5C4D]">
                  {formatMoney(breakdown.salonNetShare, 'ZA')}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#64748B] border-t border-[#F1F5F9] pt-2">
              {formatSplitFeeBearerLabel(breakdown.feeBearer)} · Before gateway fee, the salon&apos;s share is{' '}
              <span className="font-mono tabular-nums text-[#0F172A]">
                {formatMoney(breakdown.salonShareBeforeFee, 'ZA')}
              </span>{' '}
              and OmniGrow&apos;s commission is{' '}
              <span className="font-mono tabular-nums text-[#0F172A]">
                {formatMoney(breakdown.commissionAmount, 'ZA')}
              </span>
              . Gateway rate shown is an estimate — confirm your exact rate and fee bearer in writing with Paystack.
            </p>
          </div>

          {/* Category test rates, commission refunds & buyer returns policy */}
          <div className="pt-3 border-t border-[#E4E7EC] space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0F172A]">
                Test commission rates by category (margins differ)
              </p>
              <p className="text-[11px] text-[#64748B]">
                Rollout order: Hair products first (alongside bookings) → Fashion second (once variants &amp; exchanges work) → Vitamins last (after regulatory &amp; payment-provider approval).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {RETAIL_CATEGORY_ORDER.map((catId) => {
                  const meta = PRODUCT_CATEGORY_META[catId];
                  return (
                    <label
                      key={catId}
                      className="p-3 rounded-lg bg-white border border-[#E4E7EC] space-y-1.5 text-xs"
                    >
                      <span className="block font-semibold text-[#0F172A]">{meta.label}</span>
                      <span className="block text-[11px] text-[#64748B]">{meta.rolloutLabel}</span>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          value={categoryRates[catId]}
                          onChange={(e) =>
                            setCategoryRates((prev) => ({
                              ...prev,
                              [catId]: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-20 h-8 px-2 rounded border border-[#D0D5DD] font-mono tabular-nums text-xs"
                        />
                        <span className="text-[#64748B]">%</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-[#334155]">
                  Commission on refunded orders
                </span>
                <select
                  value={commissionRefundPolicy}
                  onChange={(e) =>
                    setCommissionRefundPolicy(
                      e.target.value as 'refund_with_order' | 'keep_commission' | 'case_by_case'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                >
                  <option value="refund_with_order">Refund commission when order is refunded</option>
                  <option value="keep_commission">Keep commission on refunds (agreed with seller)</option>
                  <option value="case_by_case">Decide case by case</option>
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-[#334155]">
                  Seller returns &amp; exchanges policy (shown at checkout)
                </span>
                <textarea
                  rows={2}
                  value={returnsPolicy}
                  onChange={(e) => setReturnsPolicy(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-[#D0D5DD] bg-white text-xs leading-relaxed"
                />
                <span className="block text-[11px] text-[#64748B]">
                  South African consumer law gives rights on defective goods and many online purchases, so avoid blanket &ldquo;no refunds&rdquo; wording.
                </span>
              </label>
            </div>
          </div>

          {/* Pre-live checks & legal note */}
          <div className="space-y-2.5 text-xs text-[#334155]">
            <p className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
              Before going live with split deposits
            </p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={writtenPaystackApprovalConfirmed}
                onChange={(e) => setWrittenPaystackApprovalConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                Written confirmation from Paystack that this setup is approved, whether Reserve Bank registration is required, and who carries refunds &amp; chargebacks.
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={identityCheckConfirmed}
                onChange={(e) => setIdentityCheckConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>Seller identity check completed for this business.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sellerTermsAccepted}
                onChange={(e) => setSellerTermsAccepted(e.target.checked)}
                className="mt-0.5 accent-[#0F5C4D]"
              />
              <span>
                Seller terms accepted covering commission, cancellations, refunds, and no-shows.
              </span>
            </label>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#64748B]">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              In South Africa, collecting money for others as a regular business can trigger third-party payment provider registration (transferred to the Reserve Bank on 11 August 2026). Have a payments attorney review this setup before going live.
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
                ? 'Paystack secret key detected on server — saving will verify the account number.'
                : 'Details save now; add PAYSTACK_SECRET_KEY on the server to verify live.'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {liveConfigured ? 'Verify & save payout account' : 'Save payout details'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
