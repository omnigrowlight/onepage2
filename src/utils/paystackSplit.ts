export type PaymentCollectionMode = 'direct' | 'omnigrow_split';

export type SplitFeeBearer = 'salon' | 'customer' | 'omnigrow';

export interface SouthAfricanBankOption {
  code: string;
  name: string;
}

/** Common South African bank codes supported by Paystack ZA settlement. */
export const SA_PAYSTACK_BANKS: SouthAfricanBankOption[] = [
  { code: '632005', name: 'Absa Bank' },
  { code: '430000', name: 'African Bank' },
  { code: '470010', name: 'Capitec Bank' },
  { code: '679000', name: 'Discovery Bank' },
  { code: '250655', name: 'First National Bank (FNB)' },
  { code: '580105', name: 'Investec Bank' },
  { code: '198765', name: 'Nedbank' },
  { code: '051001', name: 'Standard Bank' },
  { code: '678910', name: 'TymeBank' },
];

export const DEFAULT_SPLIT_COMMISSION_PERCENT = 5;
// Illustrative South African Paystack online card fee estimate (verify actual rate in writing with Paystack)
export const DEFAULT_PAYSTACK_FEE_PERCENT = 2.9;
export const DEFAULT_PAYSTACK_FEE_FIXED_ZAR = 1;

export interface SplitBreakdownInput {
  /** Deposit amount charged for the booking (before any optional customer-borne fee gross-up). */
  depositAmount: number;
  /** OmniGrow commission percentage (e.g. 5 for 5%). */
  commissionPercent?: number;
  /** Paystack percentage fee (e.g. 2.9 for 2.9%). */
  gatewayFeePercent?: number;
  /** Paystack fixed fee in currency units (e.g. 1 for R1.00). */
  gatewayFeeFixed?: number;
  /** Who pays the gateway fee. */
  feeBearer?: SplitFeeBearer;
}

export interface SplitBreakdown {
  baseDeposit: number;
  customerPayment: number;
  commissionPercent: number;
  commissionAmount: number;
  gatewayFeePercent: number;
  gatewayFeeFixed: number;
  gatewayFeeAmount: number;
  feeBearer: SplitFeeBearer;
  /** Salon share before gateway fee is deducted (baseDeposit - commission). */
  salonShareBeforeFee: number;
  /** Final estimated amount settled to the salon's bank account. */
  salonNetShare: number;
  /** Final estimated amount kept on OmniGrow's main account. */
  omnigrowNetShare: number;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function calculateSplitBreakdown(input: SplitBreakdownInput): SplitBreakdown {
  const baseDeposit = round2(Math.max(0, Number(input.depositAmount) || 0));
  const commissionPercent = clamp(
    input.commissionPercent ?? DEFAULT_SPLIT_COMMISSION_PERCENT,
    0,
    50
  );
  const gatewayFeePercent = clamp(
    input.gatewayFeePercent ?? DEFAULT_PAYSTACK_FEE_PERCENT,
    0,
    25
  );
  const gatewayFeeFixed = Math.max(0, Number(input.gatewayFeeFixed ?? DEFAULT_PAYSTACK_FEE_FIXED_ZAR) || 0);
  const feeBearer: SplitFeeBearer =
    input.feeBearer === 'customer' || input.feeBearer === 'omnigrow' ? input.feeBearer : 'salon';

  if (baseDeposit <= 0) {
    return {
      baseDeposit: 0,
      customerPayment: 0,
      commissionPercent,
      commissionAmount: 0,
      gatewayFeePercent,
      gatewayFeeFixed,
      gatewayFeeAmount: 0,
      feeBearer,
      salonShareBeforeFee: 0,
      salonNetShare: 0,
      omnigrowNetShare: 0,
    };
  }

  const commissionAmount = round2((baseDeposit * commissionPercent) / 100);
  const salonShareBeforeFee = round2(Math.max(0, baseDeposit - commissionAmount));

  let customerPayment = baseDeposit;
  let gatewayFeeAmount = round2((baseDeposit * gatewayFeePercent) / 100 + gatewayFeeFixed);

  if (feeBearer === 'customer') {
    // Gross up so baseDeposit remains intact after the gateway fee percentage + fixed fee.
    const rate = gatewayFeePercent / 100;
    const grossed = rate < 0.9 ? (baseDeposit + gatewayFeeFixed) / (1 - rate) : baseDeposit;
    customerPayment = round2(grossed);
    gatewayFeeAmount = round2(Math.max(0, customerPayment - baseDeposit));
  }

  let salonNetShare = salonShareBeforeFee;
  let omnigrowNetShare = commissionAmount;

  if (feeBearer === 'salon') {
    salonNetShare = round2(Math.max(0, salonShareBeforeFee - gatewayFeeAmount));
  } else if (feeBearer === 'omnigrow') {
    omnigrowNetShare = round2(commissionAmount - gatewayFeeAmount);
  }

  return {
    baseDeposit,
    customerPayment,
    commissionPercent,
    commissionAmount,
    gatewayFeePercent,
    gatewayFeeFixed,
    gatewayFeeAmount,
    feeBearer,
    salonShareBeforeFee,
    salonNetShare,
    omnigrowNetShare,
  };
}

export function formatSplitFeeBearerLabel(bearer: SplitFeeBearer): string {
  if (bearer === 'customer') return 'Customer pays gateway fee';
  if (bearer === 'omnigrow') return 'OmniGrow absorbs from commission';
  return 'Salon pays gateway fee';
}
