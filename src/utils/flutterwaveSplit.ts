export interface UgBankOption {
  code: string;
  name: string;
}

/** Curated Uganda banks for Flutterwave subaccount fallback when live key is not set. */
export const UG_FLUTTERWAVE_BANKS: UgBankOption[] = [
  { code: 'STANBIC_UG', name: 'Stanbic Bank Uganda' },
  { code: 'CENTENARY_UG', name: 'Centenary Bank' },
  { code: 'DFCU_UG', name: 'dfcu Bank' },
  { code: 'EQUITY_UG', name: 'Equity Bank Uganda' },
  { code: 'ABSA_UG', name: 'Absa Bank Uganda' },
  { code: 'STANCHART_UG', name: 'Standard Chartered Uganda' },
  { code: 'DTB_UG', name: 'Diamond Trust Bank Uganda' },
  { code: 'POSTBANK_UG', name: 'PostBank Uganda' },
  { code: 'CAIRO_UG', name: 'Cairo Bank Uganda' },
  { code: 'MPS_UG', name: 'MTN Mobile Money / Airtel Money (confirm split support)' },
];

export const DEFAULT_FLUTTERWAVE_COMMISSION_PERCENT = 5;
export const DEFAULT_FLUTTERWAVE_FEE_PERCENT = 3.0; // Typical UGX mobile money / card estimate — confirm exact rate with Flutterwave

export type FlutterwaveFeeBearer = 'seller' | 'customer' | 'omnigrow';
export type FlutterwavePayoutChannel = 'bank_account' | 'mobile_money';
export type EventPayoutSchedule = 'after_event' | 'staged';

export interface FlutterwaveSplitInput {
  amountUgx: number;
  commissionPercent: number;
  gatewayFeePercent: number;
  feeBearer: FlutterwaveFeeBearer;
}

export interface FlutterwaveSplitBreakdown {
  baseAmount: number;
  customerPayment: number;
  commissionPercent: number;
  commissionAmount: number;
  gatewayFeePercent: number;
  gatewayFeeAmount: number;
  feeBearer: FlutterwaveFeeBearer;
  sellerShareBeforeFee: number;
  sellerNetShare: number;
  omnigrowNetShare: number;
}

function roundUgx(val: number): number {
  return Math.round(Number.isFinite(val) ? val : 0);
}

export function calculateFlutterwaveSplitBreakdown(
  input: FlutterwaveSplitInput
): FlutterwaveSplitBreakdown {
  const base = Math.max(0, roundUgx(input.amountUgx));
  const commissionPercent = Math.min(50, Math.max(0, Number(input.commissionPercent) || 0));
  const gatewayFeePercent = Math.min(25, Math.max(0, Number(input.gatewayFeePercent) || 0));
  const feeBearer: FlutterwaveFeeBearer =
    input.feeBearer === 'customer' || input.feeBearer === 'omnigrow' ? input.feeBearer : 'seller';

  const commissionAmount = roundUgx((base * commissionPercent) / 100);
  const sellerShareBeforeFee = Math.max(0, base - commissionAmount);

  let customerPayment = base;
  let gatewayFeeAmount = roundUgx((base * gatewayFeePercent) / 100);

  if (feeBearer === 'customer') {
    const rate = gatewayFeePercent / 100;
    customerPayment = rate < 0.9 ? roundUgx(base / (1 - rate)) : base;
    gatewayFeeAmount = Math.max(0, customerPayment - base);
  }

  const sellerNetShare =
    feeBearer === 'seller'
      ? Math.max(0, sellerShareBeforeFee - gatewayFeeAmount)
      : sellerShareBeforeFee;
  const omnigrowNetShare =
    feeBearer === 'omnigrow' ? commissionAmount - gatewayFeeAmount : commissionAmount;

  return {
    baseAmount: base,
    customerPayment,
    commissionPercent,
    commissionAmount,
    gatewayFeePercent,
    gatewayFeeAmount,
    feeBearer,
    sellerShareBeforeFee,
    sellerNetShare,
    omnigrowNetShare,
  };
}

export function formatFlutterwaveFeeBearerLabel(bearer: FlutterwaveFeeBearer): string {
  if (bearer === 'customer') return 'Customer pays estimated Flutterwave fee';
  if (bearer === 'omnigrow') return 'OmniGrow absorbs Flutterwave fee from commission';
  return 'Seller pays estimated Flutterwave fee';
}
