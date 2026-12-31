import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { COUNTRY_PROFILES } from '../../data/countryConfig';
import type { CountryCode, OmniGrowData, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame } from './WizardFrame';
import { PaystackPayoutPanel } from '../PaystackPayoutPanel';
import { INPUT_CLS, LABEL_CLS, getBillingEngine } from './wizardUtils';

interface PaymentsSetupWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const PaymentsSetupWizard: React.FC<PaymentsSetupWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const [step, setStep] = useState(0);
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const billing = getBillingEngine(data);
  const [copied, setCopied] = useState(false);

  const hasBank = Boolean(
    settings.payments.bankName ||
      settings.payments.accountNumber ||
      settings.payments.paystackSplit?.accountNumber
  );
  const hasMobileMoney = Boolean(settings.payments.mobileMoneyNumber);
  const connectedGateways = profile.gatewayLabels.filter(
    (g) => settings.payments.gatewayStatus[g.key]
  ).length;

  const switchCountry = (next: CountryCode) => {
    if (next === settings.country) return;
    const nextProfile = COUNTRY_PROFILES[next];
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        country: next,
        payments: {
          ...prev.settings.payments,
          mobileMoneyProvider: next === 'UG' ? 'MTN MoMo / Airtel Money' : '',
        },
      },
    }));
    onNotify(`Updated payment region to ${nextProfile.label} (${nextProfile.currencyCode}).`);
  };

  const copyCheckout = () => {
    const url = `${window.location.origin}${window.location.pathname}#/checkout/${encodeURIComponent(settings.slug)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
    onNotify('Copied One-Page Checkout link.');
  };

  const steps = [
    {
      id: 'pay-bank',
      label: 'Payout setup',
      title: 'How you get paid',
      description:
        'Choose “Pay me directly” (0% fee) or “Collect online through OmniGrow” (Paystack split deposits, South Africa pilot).',
      complete: hasBank || hasMobileMoney,
    },
    {
      id: 'pay-gateways',
      label: 'Gateways',
      title: 'Choose card & instant payment options',
      description:
        'Accept cash and EFT from day one, and turn on optional local gateways whenever you are ready.',
      complete: connectedGateways > 0,
    },
    {
      id: 'pay-rules',
      label: 'Deposits & tax',
      title: 'Set deposit & checkout defaults',
      description:
        'Decide whether bookings ask for a deposit, set your default percentage, and check your invoice numbering.',
      complete: Boolean(billing.config.invoicePrefix),
    },
    {
      id: 'pay-share',
      label: 'Test & launch',
      title: 'Preview and share your checkout',
      description:
        'Open your live One-Page Checkout to test what customers see, then share the link on WhatsApp or your website.',
      complete: hasBank || hasMobileMoney || connectedGateways > 0,
    },
  ];

  return (
    <WizardFrame
      groupLabel="Sell & engage · Payments"
      title="Payment setup wizard"
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => onNavigate('crm')}
      finishLabel="Open Approvals inbox"
    >
      {step === 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#334155] mr-1">Region &amp; currency:</span>
            {(['ZA', 'UG'] as CountryCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => switchCountry(code)}
                className={`min-h-[36px] px-3.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  settings.country === code
                    ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                    : 'bg-white text-[#475569] border-[#D0D5DD] hover:border-[#0F5C4D]'
                }`}
              >
                {COUNTRY_PROFILES[code].label} ({COUNTRY_PROFILES[code].currencyCode})
              </button>
            ))}
          </div>

          <PaystackPayoutPanel
            data={data}
            onUpdateData={onUpdateData}
            onNotify={onNotify}
          />

          <div className="pt-4 border-t border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pw-bank" className={LABEL_CLS}>
                Bank name (for EFT)
              </label>
              <input
                id="pw-bank"
                type="text"
                value={settings.payments.bankName}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: { ...prev.settings.payments, bankName: e.target.value },
                    },
                  }))
                }
                placeholder={settings.country === 'UG' ? 'e.g. Stanbic Bank Uganda' : 'e.g. FNB / Standard Bank'}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="pw-acc" className={LABEL_CLS}>
                Account number
              </label>
              <input
                id="pw-acc"
                type="text"
                value={settings.payments.accountNumber}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: { ...prev.settings.payments, accountNumber: e.target.value },
                    },
                  }))
                }
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="pw-momo" className={LABEL_CLS}>
                Mobile Money merchant or phone number (optional)
              </label>
              <input
                id="pw-momo"
                type="text"
                value={settings.payments.mobileMoneyNumber}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: { ...prev.settings.payments, mobileMoneyNumber: e.target.value },
                    },
                  }))
                }
                placeholder={settings.country === 'UG' ? '+256 772 555 010' : '+27 82 555 0100'}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {profile.gatewayLabels.map((gw) => {
            const enabled = Boolean(settings.payments.gatewayStatus[gw.key]);
            return (
              <button
                key={gw.key}
                type="button"
                onClick={() => {
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: {
                        ...prev.settings.payments,
                        gatewayStatus: {
                          ...prev.settings.payments.gatewayStatus,
                          [gw.key]: !enabled,
                        },
                      },
                    },
                  }));
                  onNotify(`${gw.name} marked as ${!enabled ? 'ready' : 'connect later'}.`);
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  enabled
                    ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                    : 'border-[#E4E7EC] bg-white hover:border-[#D0D5DD]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">{gw.name}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">{gw.note}</p>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    enabled ? 'text-[#0F5C4D]' : 'text-[#64748B]'
                  }`}
                >
                  {enabled ? 'Ready' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">Ask for a deposit at booking</p>
              <p className="text-xs text-[#64748B]">Reduces no-shows across bookings, packages, and services.</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.requireDeposit}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, requireDeposit: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-[#0F5C4D]"
              />
              {settings.requireDeposit ? 'Enabled' : 'Disabled'}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pw-dep-pct" className={LABEL_CLS}>
                Default deposit percentage (%)
              </label>
              <input
                id="pw-dep-pct"
                type="number"
                min={0}
                max={100}
                value={settings.defaultDepositPercent ?? 30}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      defaultDepositPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    },
                  }))
                }
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="pw-inv-prefix" className={LABEL_CLS}>
                Invoice prefix
              </label>
              <input
                id="pw-inv-prefix"
                type="text"
                value={billing.config.invoicePrefix}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().slice(0, 10);
                  onUpdateData((prev) => {
                    const prevB = getBillingEngine(prev);
                    return {
                      ...prev,
                      billingEngine: {
                        ...prevB,
                        config: { ...prevB.config, invoicePrefix: val },
                      },
                    };
                  });
                }}
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('billing_engine')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Open full Billing &amp; tax rules →
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">One-Page Checkout is live</p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Bank: {settings.payments.bankName || 'Not set'} · {connectedGateways} gateway
                {connectedGateways === 1 ? '' : 's'} ready · Deposits{' '}
                {settings.requireDeposit ? `${settings.defaultDepositPercent ?? 30}%` : 'off'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`#/checkout/${encodeURIComponent(settings.slug)}`}
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg"
              >
                Preview checkout <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={copyCheckout}
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </WizardFrame>
  );
};
