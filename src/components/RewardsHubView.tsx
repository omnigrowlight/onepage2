import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Percent,
  Plus,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AgentOrdersPanel } from './AgentOrdersPanel';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  POS_PROVIDER_OPTIONS,
  buildWhatsAppUrl,
  formatMoney,
} from '../data/countryConfig';
import {
  buildAgentReadyCommerceFeed,
  computeLoyaltyTier,
  createDefaultRewardsState,
} from '../data/rewardsConfig';
import { downloadTextFile, todayIso, uid } from '../store/storage';
import type {
  CouponRecord,
  LoyaltyAccount,
  OmniGrowData,
  PaymentMethod,
  PromotionCampaign,
  PromotionChannel,
  PromotionDiscountType,
  RewardLedgerEntry,
  RewardsState,
  VoucherRecord,
} from '../types/omnigrow';

type RewardsTab = 'promotions' | 'coupons' | 'vouchers' | 'ewallet' | 'agent_feed';

interface RewardsHubViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

const CHANNEL_LABELS: Record<PromotionChannel, string> = {
  all: 'All channels',
  online_booking: 'Online booking',
  pos: 'In-person POS',
  whatsapp: 'WhatsApp',
  ai_agent: 'AI Agent Ready',
};

const LEDGER_LABELS: Record<RewardLedgerEntry['type'], string> = {
  points_earn: 'Points earned',
  points_redeem: 'Points redeemed',
  ewallet_topup: 'eWallet top-up',
  ewallet_spend: 'eWallet spend',
  coupon_redeem: 'Coupon redeemed',
  voucher_issue: 'Voucher issued',
  voucher_redeem: 'Voucher redeemed',
};

function generateVoucherCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(100 + Math.random() * 900);
  return `VCH-${year}-${suffix}`;
}

function formatDiscount(
  type: PromotionDiscountType | 'percent' | 'fixed',
  value: number,
  country: OmniGrowData['settings']['country']
): string {
  if (type === 'bogo') return 'Buy 1 Get 1';
  if (type === 'percent') return `${value}% off`;
  return `${formatMoney(value, country)} off`;
}

export function RewardsHubView({ data, onUpdateData, onNotify }: RewardsHubViewProps) {
  const isSchool = data.settings.sector === 'school';
  const country = data.settings.country;
  const profile = COUNTRY_PROFILES[country];
  const rewards: RewardsState = useMemo(
    () => data.rewards ?? createDefaultRewardsState(data),
    [data]
  );

  const [subTab, setSubTab] = useState<RewardsTab>('promotions');

  // Inline creation panels
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<PromotionDiscountType>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinSpend, setPromoMinSpend] = useState(country === 'UG' ? '50000' : '250');
  const [promoEndsAt, setPromoEndsAt] = useState(todayIso(30));
  const [promoChannel, setPromoChannel] = useState<PromotionChannel>('all');
  const [promoLimit, setPromoLimit] = useState('50');
  const [promoDesc, setPromoDesc] = useState('');

  const [showCouponForm, setShowCouponForm] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponLabel, setCouponLabel] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('10');
  const [couponMinSpend, setCouponMinSpend] = useState(country === 'UG' ? '50000' : '250');
  const [couponMaxUses, setCouponMaxUses] = useState('50');
  const [couponExpires, setCouponExpires] = useState(todayIso(60));
  const [couponScope, setCouponScope] = useState(
    isSchool ? 'Term fees & levies' : 'All salon services'
  );

  // Quick Code Tester / Discount Calculator
  const [testCode, setTestCode] = useState('');
  const [testBasket, setTestBasket] = useState(country === 'UG' ? '120000' : '650');
  const [testCustomer, setTestCustomer] = useState('');

  // Vouchers
  const [showVoucherForm, setShowVoucherForm] = useState(false);
  const [voucherCode, setVoucherCode] = useState(generateVoucherCode());
  const [voucherName, setVoucherName] = useState('');
  const [voucherPhone, setVoucherPhone] = useState('');
  const [voucherAmount, setVoucherAmount] = useState(country === 'UG' ? '100000' : '350');
  const [voucherExpires, setVoucherExpires] = useState(todayIso(90));
  const [voucherNote, setVoucherNote] = useState(
    isSchool ? 'Prepaid tuition credit voucher' : 'Gift voucher'
  );
  const [redeemVoucherTarget, setRedeemVoucherTarget] = useState<VoucherRecord | null>(null);
  const [redeemVoucherAmt, setRedeemVoucherAmt] = useState('');

  // Loyalty & eWallet drawers
  const [showAccountDrawer, setShowAccountDrawer] = useState(false);
  const [acctPickId, setAcctPickId] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctPhone, setAcctPhone] = useState('');
  const [acctInitialEwallet, setAcctInitialEwallet] = useState('0');
  const [acctInitialPoints, setAcctInitialPoints] = useState('0');

  const [walletDrawer, setWalletDrawer] = useState<{
    account: LoyaltyAccount;
    mode: 'topup' | 'spend';
  } | null>(null);
  const [walletAmount, setWalletAmount] = useState('');
  const [walletMethod, setWalletMethod] = useState<PaymentMethod>(
    profile.paymentMethods[0] ?? 'cash'
  );
  const [walletPosProvider, setWalletPosProvider] = useState(
    country === 'UG' ? 'MTN Mobile Money' : 'Yoco'
  );
  const [walletRef, setWalletRef] = useState('');

  const [pointsDrawer, setPointsDrawer] = useState<{
    account: LoyaltyAccount;
    mode: 'earn' | 'redeem';
  } | null>(null);
  const [pointsQty, setPointsQty] = useState('50');
  const [pointsNote, setPointsNote] = useState('');

  // Earn/redeem rate draft inputs
  const [rateEarn, setRateEarn] = useState(String(rewards.pointsPerHundred));
  const [rateValue, setRateValue] = useState(String(rewards.currencyPerPoint));

  useEffect(() => {
    setRateEarn(String(rewards.pointsPerHundred));
    setRateValue(String(rewards.currencyPerPoint));
  }, [rewards.pointsPerHundred, rewards.currencyPerPoint]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (redeemVoucherTarget) setRedeemVoucherTarget(null);
      else if (walletDrawer) setWalletDrawer(null);
      else if (pointsDrawer) setPointsDrawer(null);
      else if (showAccountDrawer) setShowAccountDrawer(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redeemVoucherTarget, walletDrawer, pointsDrawer, showAccountDrawer]);

  const updateRewards = (fn: (curr: RewardsState) => RewardsState) => {
    onUpdateData((prev) => {
      const curr = prev.rewards ?? createDefaultRewardsState(prev);
      return { ...prev, rewards: fn(curr) };
    });
  };

  // KPI metrics
  const activePromosCount =
    rewards.promotions.filter((p) => p.active).length +
    rewards.coupons.filter((c) => c.active).length;
  const openVoucherBalance = rewards.vouchers
    .filter((v) => v.status === 'active')
    .reduce((sum, v) => sum + v.balance, 0);
  const totalPoints = rewards.accounts.reduce((sum, a) => sum + a.pointsBalance, 0);
  const totalEwallet = rewards.accounts.reduce((sum, a) => sum + a.ewalletBalance, 0);

  // Known directory people for quick account creation
  const directoryPeople = useMemo(() => {
    if (isSchool) {
      return data.learners.map((l) => ({
        id: l.id,
        name: l.payerName || l.fullName,
        phone: l.payerPhone,
        subtitle: l.fullName,
      }));
    }
    return data.clients.map((c) => ({
      id: c.id,
      name: c.fullName,
      phone: c.phone,
      subtitle: 'Salon client',
    }));
  }, [data.learners, data.clients, isSchool]);

  // Code tester result
  const codeTestResult = useMemo<
    | {
        valid: true;
        kind: 'coupon' | 'promotion' | 'voucher';
        id: string;
        code: string;
        label: string;
        discount: number;
        finalTotal: number;
      }
    | { valid: false; message: string }
    | null
  >(() => {
    const clean = testCode.trim().toUpperCase();
    const basket = Number(testBasket) || 0;
    if (!clean) return null;
    const today = todayIso(0);

    const cpn = rewards.coupons.find((c) => c.code.toUpperCase() === clean);
    if (cpn) {
      if (!cpn.active) return { valid: false, message: 'This coupon is currently paused.' };
      if (cpn.expiresAt < today) return { valid: false, message: `Expired on ${cpn.expiresAt}.` };
      if (cpn.usedCount >= cpn.maxUses)
        return { valid: false, message: 'Usage limit has been reached.' };
      if (basket < cpn.minSpend) {
        return {
          valid: false,
          message: `Minimum spend is ${formatMoney(cpn.minSpend, country)}.`,
        };
      }
      const discount =
        cpn.discountType === 'percent'
          ? Math.round((basket * cpn.value) / 100)
          : Math.min(basket, cpn.value);
      return {
        valid: true,
        kind: 'coupon' as const,
        id: cpn.id,
        code: cpn.code,
        label: cpn.label,
        discount,
        finalTotal: Math.max(0, basket - discount),
      };
    }

    const promo = rewards.promotions.find((p) => p.code.toUpperCase() === clean);
    if (promo) {
      if (!promo.active) return { valid: false, message: 'This promotion is paused.' };
      if (promo.endsAt < today) return { valid: false, message: `Ended on ${promo.endsAt}.` };
      if (promo.redemptions >= promo.usageLimit)
        return { valid: false, message: 'Campaign limit reached.' };
      if (basket < promo.minSpend) {
        return {
          valid: false,
          message: `Minimum spend is ${formatMoney(promo.minSpend, country)}.`,
        };
      }
      const discount =
        promo.discountType === 'bogo'
          ? Math.round(basket / 2)
          : promo.discountType === 'percent'
          ? Math.round((basket * promo.value) / 100)
          : Math.min(basket, promo.value);
      return {
        valid: true,
        kind: 'promotion' as const,
        id: promo.id,
        code: promo.code,
        label: promo.title,
        discount,
        finalTotal: Math.max(0, basket - discount),
      };
    }

    const vch = rewards.vouchers.find((v) => v.code.toUpperCase() === clean);
    if (vch) {
      if (vch.status !== 'active' || vch.balance <= 0) {
        return { valid: false, message: 'Voucher has already been redeemed or expired.' };
      }
      if (vch.expiresAt < today) return { valid: false, message: `Expired on ${vch.expiresAt}.` };
      const discount = Math.min(basket, vch.balance);
      return {
        valid: true,
        kind: 'voucher' as const,
        id: vch.id,
        code: vch.code,
        label: `Voucher for ${vch.issuedToName}`,
        discount,
        finalTotal: Math.max(0, basket - discount),
      };
    }

    return { valid: false, message: `No promotion, coupon, or voucher matches "${clean}".` };
  }, [testCode, testBasket, rewards.coupons, rewards.promotions, rewards.vouchers, country]);

  // Agent feed
  const agentFeedObj = useMemo(
    () => buildAgentReadyCommerceFeed(data, rewards),
    [data, rewards]
  );
  const agentFeedJson = useMemo(() => JSON.stringify(agentFeedObj, null, 2), [agentFeedObj]);

  const checklistItems = [
    {
      label: isSchool
        ? 'Active tuition/fee catalog offers'
        : 'Active service catalog with pricing',
      done: agentFeedObj.offers.length > 0,
      detail: `${agentFeedObj.offers.length} offer(s) exposed`,
    },
    {
      label: 'Active promotions & coupon rules',
      done:
        agentFeedObj.activePromotions.length > 0 || agentFeedObj.activeCoupons.length > 0,
      detail: `${agentFeedObj.activePromotions.length} promo(s), ${agentFeedObj.activeCoupons.length} coupon(s)`,
    },
    {
      label: 'Multi-rail POS, Mobile Money & eWallet enabled',
      done: agentFeedObj.acceptedPaymentRails.length >= 4,
      detail: `${agentFeedObj.acceptedPaymentRails.length} rails listed`,
    },
    {
      label: 'Direct booking / intake endpoint configured',
      done: Boolean(data.settings.slug),
      detail: agentFeedObj.bookingEndpoint,
    },
  ];

  // Handlers
  const copyText = (text: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    onNotify(msg);
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoTitle.trim() || !promoCode.trim()) {
      onNotify('Enter both a campaign title and promo code.');
      return;
    }
    const next: PromotionCampaign = {
      id: uid('promo'),
      title: promoTitle.trim(),
      code: promoCode.trim().toUpperCase().replace(/\s+/g, ''),
      discountType: promoType,
      value: promoType === 'bogo' ? 0 : Math.max(1, Number(promoValue) || 0),
      minSpend: Math.max(0, Number(promoMinSpend) || 0),
      startsAt: todayIso(0),
      endsAt: promoEndsAt || todayIso(30),
      channel: promoChannel,
      active: true,
      redemptions: 0,
      usageLimit: Math.max(1, Number(promoLimit) || 50),
      description: promoDesc.trim() || 'Limited-time promotional offer.',
    };
    updateRewards((curr) => ({ ...curr, promotions: [next, ...curr.promotions] }));
    setShowPromoForm(false);
    setPromoTitle('');
    setPromoCode('');
    setPromoDesc('');
    onNotify(`Created promotion ${next.code}.`);
  };

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim() || !couponLabel.trim()) {
      onNotify('Enter a coupon code and short description.');
      return;
    }
    const next: CouponRecord = {
      id: uid('cpn'),
      code: couponCode.trim().toUpperCase().replace(/\s+/g, ''),
      label: couponLabel.trim(),
      discountType: couponType,
      value: Math.max(1, Number(couponValue) || 0),
      minSpend: Math.max(0, Number(couponMinSpend) || 0),
      maxUses: Math.max(1, Number(couponMaxUses) || 50),
      usedCount: 0,
      expiresAt: couponExpires || todayIso(60),
      active: true,
      applicableTo: couponScope.trim() || 'All eligible items',
    };
    updateRewards((curr) => ({ ...curr, coupons: [next, ...curr.coupons] }));
    setShowCouponForm(false);
    setCouponCode('');
    setCouponLabel('');
    onNotify(`Created coupon code ${next.code}.`);
  };

  const handleRecordTestRedemption = () => {
    if (!codeTestResult || !codeTestResult.valid) return;
    const customerName = testCustomer.trim() || 'Walk-in customer';
    const today = todayIso(0);
    if (codeTestResult.kind === 'voucher') {
      const target = rewards.vouchers.find((v) => v.id === codeTestResult.id);
      if (target) {
        setRedeemVoucherTarget(target);
        setRedeemVoucherAmt(String(codeTestResult.discount));
      }
      return;
    }
    updateRewards((curr) => {
      const ledgerEntry: RewardLedgerEntry = {
        id: uid('led'),
        type: 'coupon_redeem',
        customerName,
        label: `Applied ${codeTestResult.code} (${codeTestResult.label})`,
        amount: -codeTestResult.discount,
        unit: 'currency',
        reference: codeTestResult.code,
        createdAt: today,
      };
      return {
        ...curr,
        coupons:
          codeTestResult.kind === 'coupon'
            ? curr.coupons.map((c) =>
                c.id === codeTestResult.id ? { ...c, usedCount: c.usedCount + 1 } : c
              )
            : curr.coupons,
        promotions:
          codeTestResult.kind === 'promotion'
            ? curr.promotions.map((p) =>
                p.id === codeTestResult.id ? { ...p, redemptions: p.redemptions + 1 } : p
              )
            : curr.promotions,
        ledger: [ledgerEntry, ...curr.ledger],
      };
    });
    setTestCustomer('');
    onNotify(`Redeemed ${codeTestResult.code} for ${formatMoney(codeTestResult.discount, country)} off.`);
  };

  const handleIssueVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(voucherAmount) || 0;
    if (!voucherName.trim() || amount <= 0) {
      onNotify('Enter recipient name and a voucher amount above 0.');
      return;
    }
    const today = todayIso(0);
    const code = (voucherCode.trim() || generateVoucherCode()).toUpperCase();
    const next: VoucherRecord = {
      id: uid('vch'),
      code,
      issuedToName: voucherName.trim(),
      issuedToPhone: voucherPhone.trim(),
      initialAmount: amount,
      balance: amount,
      expiresAt: voucherExpires || todayIso(90),
      status: 'active',
      issuedAt: today,
      note: voucherNote.trim() || undefined,
    };
    const entry: RewardLedgerEntry = {
      id: uid('led'),
      type: 'voucher_issue',
      customerName: next.issuedToName,
      label: `Issued voucher ${next.code}`,
      amount: next.initialAmount,
      unit: 'currency',
      reference: next.code,
      createdAt: today,
    };
    updateRewards((curr) => ({
      ...curr,
      vouchers: [next, ...curr.vouchers],
      ledger: [entry, ...curr.ledger],
    }));
    setShowVoucherForm(false);
    setVoucherCode(generateVoucherCode());
    setVoucherName('');
    setVoucherPhone('');
    onNotify(`Issued voucher ${next.code} for ${formatMoney(amount, country)}.`);
  };

  const handleConfirmRedeemVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemVoucherTarget) return;
    const amt = Number(redeemVoucherAmt) || 0;
    if (amt <= 0 || amt > redeemVoucherTarget.balance) {
      onNotify(
        `Enter an amount between 1 and ${formatMoney(redeemVoucherTarget.balance, country)}.`
      );
      return;
    }
    const newBal = redeemVoucherTarget.balance - amt;
    const today = todayIso(0);
    updateRewards((curr) => ({
      ...curr,
      vouchers: curr.vouchers.map((v) =>
        v.id === redeemVoucherTarget.id
          ? { ...v, balance: newBal, status: newBal <= 0 ? 'redeemed' : 'active' }
          : v
      ),
      ledger: [
        {
          id: uid('led'),
          type: 'voucher_redeem',
          customerName: redeemVoucherTarget.issuedToName,
          label: `Redeemed against ${redeemVoucherTarget.code}`,
          amount: -amt,
          unit: 'currency',
          reference: redeemVoucherTarget.code,
          createdAt: today,
        },
        ...curr.ledger,
      ],
    }));
    onNotify(
      `Redeemed ${formatMoney(amt, country)} from ${redeemVoucherTarget.code}. Remaining: ${formatMoney(
        newBal,
        country
      )}.`
    );
    setRedeemVoucherTarget(null);
    setRedeemVoucherAmt('');
  };

  const handleSaveRates = () => {
    const pph = Math.max(1, Number(rateEarn) || 10);
    const cpp = Math.max(0.01, Number(rateValue) || 1);
    updateRewards((curr) => ({ ...curr, pointsPerHundred: pph, currencyPerPoint: cpp }));
    onNotify('Updated loyalty earn and redemption rates.');
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctName.trim()) {
      onNotify('Enter a customer or family name.');
      return;
    }
    const pts = Math.max(0, Math.round(Number(acctInitialPoints) || 0));
    const ew = Math.max(0, Number(acctInitialEwallet) || 0);
    const today = todayIso(0);
    const next: LoyaltyAccount = {
      id: uid('loy'),
      customerId: acctPickId || undefined,
      customerName: acctName.trim(),
      customerPhone: acctPhone.trim(),
      pointsBalance: pts,
      lifetimePoints: pts,
      ewalletBalance: ew,
      tier: computeLoyaltyTier(pts),
      updatedAt: today,
    };
    const newLedger: RewardLedgerEntry[] = [];
    if (ew > 0) {
      newLedger.push({
        id: uid('led'),
        type: 'ewallet_topup',
        customerName: next.customerName,
        label: 'Opening eWallet balance',
        amount: ew,
        unit: 'currency',
        createdAt: today,
      });
    }
    if (pts > 0) {
      newLedger.push({
        id: uid('led'),
        type: 'points_earn',
        customerName: next.customerName,
        label: 'Opening loyalty points',
        amount: pts,
        unit: 'points',
        createdAt: today,
      });
    }
    updateRewards((curr) => ({
      ...curr,
      accounts: [next, ...curr.accounts],
      ledger: [...newLedger, ...curr.ledger],
    }));
    setShowAccountDrawer(false);
    setAcctPickId('');
    setAcctName('');
    setAcctPhone('');
    setAcctInitialEwallet('0');
    setAcctInitialPoints('0');
    onNotify(`Added rewards account for ${next.customerName}.`);
  };

  const handleConfirmWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletDrawer) return;
    const amt = Number(walletAmount) || 0;
    if (amt <= 0) {
      onNotify('Enter an amount greater than 0.');
      return;
    }
    if (walletDrawer.mode === 'spend' && amt > walletDrawer.account.ewalletBalance) {
      onNotify(
        `Insufficient eWallet balance (${formatMoney(
          walletDrawer.account.ewalletBalance,
          country
        )} available).`
      );
      return;
    }
    const today = todayIso(0);
    const delta = walletDrawer.mode === 'topup' ? amt : -amt;
    const isExternalPos = ['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(walletMethod);
    const refLabel = [
      isExternalPos ? walletPosProvider : undefined,
      walletRef.trim() || undefined,
    ]
      .filter(Boolean)
      .join(' · ');

    updateRewards((curr) => ({
      ...curr,
      accounts: curr.accounts.map((a) =>
        a.id === walletDrawer.account.id
          ? { ...a, ewalletBalance: Math.max(0, a.ewalletBalance + delta), updatedAt: today }
          : a
      ),
      ledger: [
        {
          id: uid('led'),
          type: walletDrawer.mode === 'topup' ? 'ewallet_topup' : 'ewallet_spend',
          customerName: walletDrawer.account.customerName,
          label:
            walletDrawer.mode === 'topup'
              ? `eWallet top-up via ${PAYMENT_METHOD_LABELS[walletMethod]}`
              : isSchool
              ? 'Applied eWallet to tuition/fees'
              : 'Applied eWallet to booking/service',
          amount: delta,
          unit: 'currency',
          method: walletDrawer.mode === 'topup' ? walletMethod : undefined,
          reference: refLabel || undefined,
          createdAt: today,
        },
        ...curr.ledger,
      ],
    }));
    onNotify(
      walletDrawer.mode === 'topup'
        ? `Added ${formatMoney(amt, country)} to ${walletDrawer.account.customerName}'s eWallet.`
        : `Deducted ${formatMoney(amt, country)} from ${walletDrawer.account.customerName}'s eWallet.`
    );
    setWalletDrawer(null);
    setWalletAmount('');
    setWalletRef('');
  };

  const handleConfirmPoints = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pointsDrawer) return;
    const pts = Math.round(Number(pointsQty) || 0);
    if (pts <= 0) {
      onNotify('Enter a positive number of points.');
      return;
    }
    if (pointsDrawer.mode === 'redeem' && pts > pointsDrawer.account.pointsBalance) {
      onNotify(`Only ${pointsDrawer.account.pointsBalance} points available.`);
      return;
    }
    const today = todayIso(0);
    const delta = pointsDrawer.mode === 'earn' ? pts : -pts;
    const valueNote =
      pointsDrawer.mode === 'redeem'
        ? ` (${formatMoney(pts * rewards.currencyPerPoint, country)} value)`
        : '';

    updateRewards((curr) => ({
      ...curr,
      accounts: curr.accounts.map((a) => {
        if (a.id !== pointsDrawer.account.id) return a;
        const nextLifetime =
          pointsDrawer.mode === 'earn' ? a.lifetimePoints + pts : a.lifetimePoints;
        return {
          ...a,
          pointsBalance: Math.max(0, a.pointsBalance + delta),
          lifetimePoints: nextLifetime,
          tier: computeLoyaltyTier(nextLifetime),
          updatedAt: today,
        };
      }),
      ledger: [
        {
          id: uid('led'),
          type: pointsDrawer.mode === 'earn' ? 'points_earn' : 'points_redeem',
          customerName: pointsDrawer.account.customerName,
          label:
            pointsNote.trim() ||
            (pointsDrawer.mode === 'earn'
              ? 'Loyalty points awarded'
              : `Loyalty points redeemed${valueNote}`),
          amount: delta,
          unit: 'points',
          createdAt: today,
        },
        ...curr.ledger,
      ],
    }));
    onNotify(
      pointsDrawer.mode === 'earn'
        ? `Awarded ${pts} points to ${pointsDrawer.account.customerName}.`
        : `Redeemed ${pts} points${valueNote} for ${pointsDrawer.account.customerName}.`
    );
    setPointsDrawer(null);
    setPointsNote('');
  };

  const tabs: { id: RewardsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    [
      { id: 'promotions', label: 'Promotions', icon: Sparkles },
      { id: 'coupons', label: 'Coupons', icon: Tag },
      { id: 'vouchers', label: 'Vouchers', icon: Ticket },
      { id: 'ewallet', label: 'Points & eWallet', icon: Wallet },
      { id: 'agent_feed', label: 'AI Order Desk', icon: Bot },
    ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] tracking-tight">
            {isSchool ? 'Rewards, Vouchers & Family eWallet' : 'Promotions, Vouchers & eWallet'}
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            {isSchool
              ? 'Manage early-bird fee promos, sibling coupons, prepaid tuition vouchers, loyalty points, and family eWallet credits.'
              : 'Run promotions, promo codes, gift vouchers, client loyalty points, prepaid eWallets, and an agent-ready store feed.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('vouchers');
              setShowVoucherForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <Gift className="w-3.5 h-3.5" />
            Issue voucher
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('promotions');
              setShowPromoForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New promotion
          </button>
        </div>
      </div>

      {/* 4-stat KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Active promos & coupons</p>
          <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
            {activePromosCount}
          </p>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            {rewards.promotions.filter((p) => p.active).length} campaigns ·{' '}
            {rewards.coupons.filter((c) => c.active).length} codes
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Open voucher balance</p>
          <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
            {formatMoney(openVoucherBalance, country)}
          </p>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            {rewards.vouchers.filter((v) => v.status === 'active').length} active voucher(s)
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Total loyalty points</p>
          <p className="font-mono-num text-xl font-semibold text-[#0F172A] mt-1">
            {totalPoints.toLocaleString('en-US')}
          </p>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            Value ≈ {formatMoney(totalPoints * rewards.currencyPerPoint, country)}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Customer eWallet total</p>
          <p className="font-mono-num text-xl font-semibold text-[#0F5C4D] mt-1">
            {formatMoney(totalEwallet, country)}
          </p>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            {rewards.accounts.length} member account(s)
          </p>
        </div>
      </div>

      {/* Segmented sub-tabs */}
      <div className="border-b border-[#E4E7EC] overflow-x-auto">
        <div className="flex items-center gap-1" role="tablist" aria-label="Rewards sections">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PROMOTIONS */}
      {subTab === 'promotions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Active & paused campaigns</h2>
            <button
              type="button"
              onClick={() => setShowPromoForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showPromoForm ? 'Close form' : 'Add promotion'}
            </button>
          </div>

          {showPromoForm && (
            <form
              onSubmit={handleCreatePromo}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Campaign title
                  <input
                    required
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder={isSchool ? 'Early-Bird Term 2' : 'Weekend Glow Special'}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Promo code
                  <input
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="MIDWEEK15"
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Channel
                  <select
                    value={promoChannel}
                    onChange={(e) => setPromoChannel(e.target.value as PromotionChannel)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    {(Object.keys(CHANNEL_LABELS) as PromotionChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Discount type
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as PromotionDiscountType)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed ({profile.currencyCode})</option>
                    <option value="bogo">Buy 1 Get 1</option>
                  </select>
                </label>
                {promoType !== 'bogo' && (
                  <label className="block text-xs font-medium text-[#475569]">
                    Value {promoType === 'percent' ? '(%)' : `(${profile.currencySymbol.trim()})`}
                    <input
                      type="number"
                      min="1"
                      value={promoValue}
                      onChange={(e) => setPromoValue(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                    />
                  </label>
                )}
                <label className="block text-xs font-medium text-[#475569]">
                  Minimum spend ({profile.currencyCode})
                  <input
                    type="number"
                    min="0"
                    value={promoMinSpend}
                    onChange={(e) => setPromoMinSpend(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Ends on
                  <input
                    type="date"
                    value={promoEndsAt}
                    onChange={(e) => setPromoEndsAt(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Usage limit
                  <input
                    type="number"
                    min="1"
                    value={promoLimit}
                    onChange={(e) => setPromoLimit(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <label className="block text-xs font-medium text-[#475569]">
                Short offer summary
                <input
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  placeholder="Shown on WhatsApp blasts and your agent-ready JSON catalog."
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPromoForm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  Save promotion
                </button>
              </div>
            </form>
          )}

          {rewards.promotions.length === 0 ? (
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center text-sm text-[#64748B]">
              No promotions yet. Create your first campaign to share on WhatsApp or via AI agents.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rewards.promotions.map((promo) => {
                const blastMsg = `${data.settings.businessName}: ${promo.title} — ${formatDiscount(
                  promo.discountType,
                  promo.value,
                  country
                )}. Use code ${promo.code}${
                  promo.minSpend > 0 ? ` (min ${formatMoney(promo.minSpend, country)})` : ''
                }. Valid until ${promo.endsAt}.`;
                return (
                  <div
                    key={promo.id}
                    className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#0F172A]">{promo.title}</h3>
                          <p className="text-xs text-[#64748B] mt-0.5">{promo.description}</p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            promo.active ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {promo.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
                        <span className="font-mono-num font-semibold text-[#0F172A]">
                          {promo.code}
                        </span>
                        <span className="text-[#0F5C4D] font-medium">
                          {formatDiscount(promo.discountType, promo.value, country)}
                        </span>
                        <span className="text-[#64748B]">{CHANNEL_LABELS[promo.channel]}</span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] font-mono-num">
                        Min {formatMoney(promo.minSpend, country)} · {promo.redemptions}/
                        {promo.usageLimit} used · Ends {promo.endsAt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E7EC]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyText(blastMsg, `Copied WhatsApp blast for ${promo.code}.`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copy text
                        </button>
                        <a
                          href={buildWhatsAppUrl('', blastMsg, country)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg"
                        >
                          <ExternalLink className="w-3 h-3" />
                          WhatsApp
                        </a>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateRewards((curr) => ({
                              ...curr,
                              promotions: curr.promotions.map((p) =>
                                p.id === promo.id ? { ...p, active: !p.active } : p
                              ),
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                        >
                          {promo.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${promo.title}`}
                          onClick={() => {
                            updateRewards((curr) => ({
                              ...curr,
                              promotions: curr.promotions.filter((p) => p.id !== promo.id),
                            }));
                            onNotify(`Removed promotion ${promo.code}.`);
                          }}
                          className="p-1.5 text-[#94A3B8] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COUPONS */}
      {subTab === 'coupons' && (
        <div className="space-y-5">
          {/* Quick Code Tester / Discount Calculator */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Percent className="w-4 h-4 text-[#0F5C4D]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Quick code tester & discount calculator
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block text-xs font-medium text-[#475569]">
                Promo, coupon, or voucher code
                <input
                  value={testCode}
                  onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                  placeholder={isSchool ? 'WELCOME5 or VCH-...' : 'FIRST10 or MIDWEEK15'}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Basket / invoice amount ({profile.currencyCode})
                <input
                  type="number"
                  min="0"
                  value={testBasket}
                  onChange={(e) => setTestBasket(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Customer name (optional, to record use)
                <input
                  value={testCustomer}
                  onChange={(e) => setTestCustomer(e.target.value)}
                  placeholder="e.g. Naledi Maseko"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
            </div>
            {codeTestResult && (
              <div
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border text-xs ${
                  codeTestResult.valid
                    ? 'bg-[#EAF3F1] border-[#B7DCD4] text-[#0F172A]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {codeTestResult.valid ? (
                  <>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#0F5C4D]">
                        Valid {codeTestResult.kind}: {codeTestResult.code} — {codeTestResult.label}
                      </p>
                      <p className="font-mono-num text-[#0F172A]">
                        Discount: <strong>-{formatMoney(codeTestResult.discount, country)}</strong> ·
                        Payable total:{' '}
                        <strong>{formatMoney(codeTestResult.finalTotal, country)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRecordTestRedemption}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Apply & record use
                    </button>
                  </>
                ) : (
                  <p className="font-medium">{codeTestResult.message}</p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Coupon codes</h2>
            <button
              type="button"
              onClick={() => setShowCouponForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showCouponForm ? 'Close form' : 'New coupon'}
            </button>
          </div>

          {showCouponForm && (
            <form
              onSubmit={handleCreateCoupon}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Coupon code
                  <input
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="SAVE10"
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Label
                  <input
                    required
                    value={couponLabel}
                    onChange={(e) => setCouponLabel(e.target.value)}
                    placeholder="Returning client 10% off"
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Applicable to
                  <input
                    value={couponScope}
                    onChange={(e) => setCouponScope(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Type
                  <select
                    value={couponType}
                    onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed ({profile.currencyCode})</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Value
                  <input
                    type="number"
                    min="1"
                    value={couponValue}
                    onChange={(e) => setCouponValue(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Min spend
                  <input
                    type="number"
                    min="0"
                    value={couponMinSpend}
                    onChange={(e) => setCouponMinSpend(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Max uses
                  <input
                    type="number"
                    min="1"
                    value={couponMaxUses}
                    onChange={(e) => setCouponMaxUses(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Expires
                  <input
                    type="date"
                    value={couponExpires}
                    onChange={(e) => setCouponExpires(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCouponForm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  Create coupon
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-[#64748B]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Code</th>
                    <th className="py-3 px-4 font-medium">Discount</th>
                    <th className="py-3 px-4 font-medium">Scope</th>
                    <th className="py-3 px-4 font-medium">Uses</th>
                    <th className="py-3 px-4 font-medium">Expires</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {rewards.coupons.map((cpn) => (
                    <tr key={cpn.id} className="hover:bg-[#F7F8FA]/60">
                      <td className="py-3 px-4">
                        <p className="font-mono-num font-semibold text-[#0F172A]">{cpn.code}</p>
                        <p className="text-[11px] text-[#64748B]">{cpn.label}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F5C4D]">
                        {formatDiscount(cpn.discountType, cpn.value, country)}
                        <p className="text-[11px] text-[#94A3B8] font-normal font-mono-num">
                          Min {formatMoney(cpn.minSpend, country)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#475569]">{cpn.applicableTo}</td>
                      <td className="py-3 px-4 font-mono-num text-[#0F172A]">
                        {cpn.usedCount}/{cpn.maxUses}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[#64748B]">{cpn.expiresAt}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            cpn.active ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {cpn.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => copyText(cpn.code, `Copied code ${cpn.code}.`)}
                          className="text-[#0F172A] hover:text-[#0F5C4D] font-medium mr-3 cursor-pointer"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateRewards((curr) => ({
                              ...curr,
                              coupons: curr.coupons.map((c) =>
                                c.id === cpn.id ? { ...c, active: !c.active } : c
                              ),
                            }))
                          }
                          className="text-[#475569] hover:text-[#0F172A] font-medium mr-3 cursor-pointer"
                        >
                          {cpn.active ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete coupon ${cpn.code}`}
                          onClick={() => {
                            updateRewards((curr) => ({
                              ...curr,
                              coupons: curr.coupons.filter((c) => c.id !== cpn.id),
                            }));
                            onNotify(`Deleted coupon ${cpn.code}.`);
                          }}
                          className="text-[#94A3B8] hover:text-red-600 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rewards.coupons.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        No coupon codes created yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VOUCHERS */}
      {subTab === 'vouchers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              {isSchool ? 'Prepaid fee-credit vouchers' : 'Digital gift & prepaid vouchers'}
            </h2>
            <button
              type="button"
              onClick={() => setShowVoucherForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5" />
              {showVoucherForm ? 'Close form' : 'Issue voucher'}
            </button>
          </div>

          {showVoucherForm && (
            <form
              onSubmit={handleIssueVoucher}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Voucher code
                  <input
                    required
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Issued to (name)
                  <input
                    required
                    value={voucherName}
                    onChange={(e) => setVoucherName(e.target.value)}
                    placeholder={isSchool ? 'Parent / family name' : 'Recipient name'}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  WhatsApp / phone
                  <input
                    value={voucherPhone}
                    onChange={(e) => setVoucherPhone(e.target.value)}
                    placeholder={profile.phonePlaceholder}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Amount ({profile.currencyCode})
                  <input
                    required
                    type="number"
                    min="1"
                    value={voucherAmount}
                    onChange={(e) => setVoucherAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Expiry date
                  <input
                    type="date"
                    value={voucherExpires}
                    onChange={(e) => setVoucherExpires(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Note (optional)
                  <input
                    value={voucherNote}
                    onChange={(e) => setVoucherNote(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowVoucherForm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  Issue voucher
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rewards.vouchers.map((v) => {
              const slipMsg = `${data.settings.businessName} Digital Voucher\nCode: ${v.code}\nFor: ${v.issuedToName}\nBalance: ${formatMoney(
                v.balance,
                country
              )} (of ${formatMoney(v.initialAmount, country)})\nExpires: ${v.expiresAt}${
                v.note ? `\nNote: ${v.note}` : ''
              }`;
              return (
                <div
                  key={v.id}
                  className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                          {v.code}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {v.issuedToName}
                          {v.issuedToPhone ? ` · ${v.issuedToPhone}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          v.status === 'active'
                            ? 'text-[#0F5C4D]'
                            : v.status === 'redeemed'
                            ? 'text-[#64748B]'
                            : 'text-red-600'
                        }`}
                      >
                        {v.status}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="font-mono-num text-xl font-semibold text-[#0F172A]">
                        {formatMoney(v.balance, country)}
                      </span>
                      <span className="text-xs text-[#94A3B8] font-mono-num">
                        remaining of {formatMoney(v.initialAmount, country)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      Issued {v.issuedAt} · Expires {v.expiresAt}
                      {v.note ? ` · ${v.note}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E7EC]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(slipMsg, `Copied voucher slip for ${v.code}.`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy slip
                      </button>
                      <a
                        href={buildWhatsAppUrl(v.issuedToPhone, slipMsg, country)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg"
                      >
                        <ExternalLink className="w-3 h-3" />
                        WhatsApp
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      {v.status === 'active' && v.balance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRedeemVoucherTarget(v);
                            setRedeemVoucherAmt(String(v.balance));
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                        >
                          Redeem
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete voucher ${v.code}`}
                        onClick={() => {
                          updateRewards((curr) => ({
                            ...curr,
                            vouchers: curr.vouchers.filter((x) => x.id !== v.id),
                          }));
                          onNotify(`Removed voucher ${v.code}.`);
                        }}
                        className="p-1.5 text-[#94A3B8] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {rewards.vouchers.length === 0 && (
              <div className="md:col-span-2 bg-white border border-[#E4E7EC] rounded-xl p-8 text-center text-sm text-[#64748B]">
                No vouchers issued yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: POINTS & EWALLET */}
      {subTab === 'ewallet' && (
        <div className="space-y-5">
          {/* Loyalty rate configuration */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#0F172A]">Loyalty earn & redeem rules</h2>
              <p className="text-xs text-[#64748B]">
                Tiers auto-upgrade based on lifetime points: Bronze (0–499), Silver (500–1,499),
                Gold (1,500+).
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-medium text-[#475569]">
                Pts earned per {country === 'UG' ? '10,000 UGX' : 'R100'}
                <input
                  type="number"
                  min="1"
                  value={rateEarn}
                  onChange={(e) => setRateEarn(e.target.value)}
                  className="mt-1 block w-28 px-2.5 py-1.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <label className="text-xs font-medium text-[#475569]">
                Value per 1 pt ({profile.currencyCode})
                <input
                  type="number"
                  min="0.01"
                  step="0.5"
                  value={rateValue}
                  onChange={(e) => setRateValue(e.target.value)}
                  className="mt-1 block w-28 px-2.5 py-1.5 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <button
                type="button"
                onClick={handleSaveRates}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
              >
                Save rules
              </button>
            </div>
          </div>

          {/* Accounts list */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {isSchool ? 'Family loyalty & eWallet accounts' : 'Client loyalty & eWallet accounts'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAccountDrawer(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add account
              </button>
            </div>

            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-[#64748B]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Customer</th>
                      <th className="py-3 px-4 font-medium">Tier</th>
                      <th className="py-3 px-4 font-medium">Points</th>
                      <th className="py-3 px-4 font-medium">eWallet balance</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {rewards.accounts.map((acct) => (
                      <tr key={acct.id} className="hover:bg-[#F7F8FA]/60">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0F172A]">{acct.customerName}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {acct.customerPhone || 'No phone on file'}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              acct.tier === 'Gold'
                                ? 'text-amber-700'
                                : acct.tier === 'Silver'
                                ? 'text-[#475569]'
                                : 'text-[#78716C]'
                            }`}
                          >
                            {acct.tier}
                          </span>
                          <p className="text-[11px] text-[#94A3B8] font-mono-num">
                            {acct.lifetimePoints.toLocaleString('en-US')} lifetime pts
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono-num font-semibold text-[#0F172A]">
                            {acct.pointsBalance.toLocaleString('en-US')} pts
                          </p>
                          <p className="text-[11px] text-[#94A3B8] font-mono-num">
                            ≈ {formatMoney(acct.pointsBalance * rewards.currencyPerPoint, country)}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-sm font-semibold text-[#0F5C4D]">
                          {formatMoney(acct.ewalletBalance, country)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setWalletDrawer({ account: acct, mode: 'topup' });
                              setWalletAmount('');
                              setWalletRef('');
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg mr-1.5 cursor-pointer"
                          >
                            Top up
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWalletDrawer({ account: acct, mode: 'spend' });
                              setWalletAmount('');
                              setWalletRef('');
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F7F8FA] hover:bg-[#E4E7EC] border border-[#E4E7EC] rounded-lg mr-1.5 cursor-pointer"
                          >
                            Spend
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPointsDrawer({ account: acct, mode: 'earn' });
                              setPointsQty('50');
                              setPointsNote('');
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                          >
                            ± Pts
                          </button>
                        </td>
                      </tr>
                    ))}
                    {rewards.accounts.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#64748B]">
                          No loyalty or eWallet accounts yet. Click &ldquo;Add account&rdquo; to
                          begin.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Ledger */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Reward & eWallet ledger</h2>
            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-[#64748B]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Activity</th>
                      <th className="py-2.5 px-4 font-medium">Customer</th>
                      <th className="py-2.5 px-4 font-medium">Rail / Reference</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {rewards.ledger.slice(0, 30).map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 px-4 font-mono-num text-[#64748B]">
                          {entry.createdAt}
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-[#0F172A]">{LEDGER_LABELS[entry.type]}</p>
                          <p className="text-[11px] text-[#64748B]">{entry.label}</p>
                        </td>
                        <td className="py-2.5 px-4 text-[#0F172A]">{entry.customerName}</td>
                        <td className="py-2.5 px-4 text-[#64748B]">
                          {entry.method ? PAYMENT_METHOD_LABELS[entry.method] : ''}
                          {entry.method && entry.reference ? ' · ' : ''}
                          <span className="font-mono-num">{entry.reference || '—'}</span>
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono-num font-semibold ${
                            entry.amount >= 0 ? 'text-[#0F5C4D]' : 'text-[#0F172A]'
                          }`}
                        >
                          {entry.unit === 'points'
                            ? `${entry.amount >= 0 ? '+' : ''}${entry.amount} pts`
                            : `${entry.amount >= 0 ? '+' : '-'}${formatMoney(
                                Math.abs(entry.amount),
                                country
                              )}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PRACTICAL LIVE AI ORDER DESK */}
      {subTab === 'agent_feed' && (
        <AgentOrdersPanel
          data={data}
          rewards={rewards}
          updateRewards={updateRewards}
          onUpdateData={onUpdateData}
          onNotify={onNotify}
        />
      )}

      {/* SLIDE-OVER: REDEEM VOUCHER */}
      {redeemVoucherTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setRedeemVoucherTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] shadow-2xl p-6 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleConfirmRedeemVoucher} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                    Redeem voucher
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5 font-mono-num">
                    {redeemVoucherTarget.code} · {redeemVoucherTarget.issuedToName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRedeemVoucherTarget(null)}
                  aria-label="Close drawer"
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Available balance</span>
                <span className="font-mono-num font-semibold text-[#0F5C4D] text-sm">
                  {formatMoney(redeemVoucherTarget.balance, country)}
                </span>
              </div>
              <label className="block text-xs font-medium text-[#475569]">
                Amount to redeem ({profile.currencyCode})
                <input
                  required
                  type="number"
                  min="1"
                  max={redeemVoucherTarget.balance}
                  value={redeemVoucherAmt}
                  onChange={(e) => setRedeemVoucherAmt(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRedeemVoucherAmt(String(redeemVoucherTarget.balance))}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg cursor-pointer"
                >
                  Redeem full balance
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setRedeemVoucherTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  Confirm redemption
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER: ADD ACCOUNT */}
      {showAccountDrawer && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setShowAccountDrawer(false)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] shadow-2xl p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                    Add loyalty & eWallet account
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Pick an existing record or enter a new member.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAccountDrawer(false)}
                  aria-label="Close drawer"
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {directoryPeople.length > 0 && (
                <label className="block text-xs font-medium text-[#475569]">
                  Select existing {isSchool ? 'family / learner' : 'client'} (optional)
                  <select
                    value={acctPickId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAcctPickId(val);
                      const found = directoryPeople.find((p) => p.id === val);
                      if (found) {
                        setAcctName(found.name);
                        setAcctPhone(found.phone);
                      }
                    }}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                  >
                    <option value="">— Enter manually —</option>
                    {directoryPeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.subtitle})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-xs font-medium text-[#475569]">
                Full name
                <input
                  required
                  value={acctName}
                  onChange={(e) => setAcctName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                WhatsApp / phone
                <input
                  value={acctPhone}
                  onChange={(e) => setAcctPhone(e.target.value)}
                  placeholder={profile.phonePlaceholder}
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-[#475569]">
                  Opening eWallet ({profile.currencyCode})
                  <input
                    type="number"
                    min="0"
                    value={acctInitialEwallet}
                    onChange={(e) => setAcctInitialEwallet(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#475569]">
                  Opening points
                  <input
                    type="number"
                    min="0"
                    value={acctInitialPoints}
                    onChange={(e) => setAcctInitialPoints(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setShowAccountDrawer(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  Create account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER: EWALLET TOP UP / SPEND */}
      {walletDrawer && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setWalletDrawer(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] shadow-2xl p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleConfirmWallet} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                    {walletDrawer.mode === 'topup' ? 'Top up eWallet' : 'Spend from eWallet'}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {walletDrawer.account.customerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWalletDrawer(null)}
                  aria-label="Close drawer"
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWalletDrawer({ ...walletDrawer, mode: 'topup' })}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    walletDrawer.mode === 'topup'
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  Top up funds
                </button>
                <button
                  type="button"
                  onClick={() => setWalletDrawer({ ...walletDrawer, mode: 'spend' })}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    walletDrawer.mode === 'spend'
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  Spend balance
                </button>
              </div>

              <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Current eWallet balance</span>
                <span className="font-mono-num font-semibold text-[#0F5C4D] text-sm">
                  {formatMoney(walletDrawer.account.ewalletBalance, country)}
                </span>
              </div>

              <label className="block text-xs font-medium text-[#475569]">
                Amount ({profile.currencyCode})
                <input
                  required
                  type="number"
                  min="1"
                  max={
                    walletDrawer.mode === 'spend' ? walletDrawer.account.ewalletBalance : undefined
                  }
                  value={walletAmount}
                  onChange={(e) => setWalletAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>

              {walletDrawer.mode === 'topup' && (
                <>
                  <label className="block text-xs font-medium text-[#475569]">
                    Payment rail
                    <select
                      value={walletMethod}
                      onChange={(e) => setWalletMethod(e.target.value as PaymentMethod)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                    >
                      {profile.paymentMethods.map((pm) => (
                        <option key={pm} value={pm}>
                          {PAYMENT_METHOD_LABELS[pm]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {['yoco', 'ikhokho', 'card_pos', 'other_pos'].includes(walletMethod) && (
                    <label className="block text-xs font-medium text-[#475569]">
                      External POS provider
                      <select
                        value={walletPosProvider}
                        onChange={(e) => setWalletPosProvider(e.target.value)}
                        className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F5C4D]"
                      >
                        {POS_PROVIDER_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}

              <label className="block text-xs font-medium text-[#475569]">
                Reference / receipt note (optional)
                <input
                  value={walletRef}
                  onChange={(e) => setWalletRef(e.target.value)}
                  placeholder="e.g. YOCO-8821 or INV-104"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setWalletDrawer(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  {walletDrawer.mode === 'topup' ? 'Record top-up' : 'Confirm spend'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER: ADJUST POINTS */}
      {pointsDrawer && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex justify-end"
          onClick={() => setPointsDrawer(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E7EC] shadow-2xl p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleConfirmPoints} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                    Adjust loyalty points
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {pointsDrawer.account.customerName} · {pointsDrawer.account.tier} tier
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPointsDrawer(null)}
                  aria-label="Close drawer"
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPointsDrawer({ ...pointsDrawer, mode: 'earn' })}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    pointsDrawer.mode === 'earn'
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  Award points
                </button>
                <button
                  type="button"
                  onClick={() => setPointsDrawer({ ...pointsDrawer, mode: 'redeem' })}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    pointsDrawer.mode === 'redeem'
                      ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                      : 'bg-white border-[#E4E7EC] text-[#64748B]'
                  }`}
                >
                  Redeem points
                </button>
              </div>

              <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Current points balance</span>
                <span className="font-mono-num font-semibold text-[#0F172A] text-sm">
                  {pointsDrawer.account.pointsBalance.toLocaleString('en-US')} pts
                </span>
              </div>

              <label className="block text-xs font-medium text-[#475569]">
                Points quantity
                <input
                  required
                  type="number"
                  min="1"
                  max={
                    pointsDrawer.mode === 'redeem' ? pointsDrawer.account.pointsBalance : undefined
                  }
                  value={pointsQty}
                  onChange={(e) => setPointsQty(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
                <span className="text-[11px] text-[#94A3B8] mt-1 block font-mono-num">
                  Monetary value ≈{' '}
                  {formatMoney((Number(pointsQty) || 0) * rewards.currencyPerPoint, country)}
                </span>
              </label>

              <label className="block text-xs font-medium text-[#475569]">
                Reason / note (optional)
                <input
                  value={pointsNote}
                  onChange={(e) => setPointsNote(e.target.value)}
                  placeholder={
                    pointsDrawer.mode === 'earn' ? 'Referral bonus / visit reward' : 'Applied to bill'
                  }
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setPointsDrawer(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473B] rounded-lg cursor-pointer"
                >
                  {pointsDrawer.mode === 'earn' ? 'Award points' : 'Redeem points'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
