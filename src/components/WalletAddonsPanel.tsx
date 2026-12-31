import React, { useMemo, useState } from 'react';
import { Check, FileSignature, MessageSquare, Plus, Wallet } from 'lucide-react';
import {
  ADDON_PLANS,
  USAGE_UNIT_RATES,
  formatWalletMoney,
  getEnabledAddons,
} from '../data/addonPricing';
import { WalletTopUpModal, type WalletTopUpTab } from './WalletTopUpModal';
import type { AddonKey, OmniGrowData } from '../types/omnigrow';

interface WalletAddonsPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  externalModalTab?: WalletTopUpTab | null;
  onClearExternalModal?: () => void;
}

export const WalletAddonsPanel: React.FC<WalletAddonsPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
  externalModalTab,
  onClearExternalModal,
}) => {
  const { settings } = data;
  const country = settings.country;
  const addons = getEnabledAddons(data);
  const balance = settings.walletBalance ?? 0;
  const docusealCredits = settings.docusealCredits ?? 0;
  const ledger = data.walletTransactions ?? [];

  const [localModalTab, setLocalModalTab] = useState<WalletTopUpTab | null>(null);

  const modalTab = externalModalTab ?? localModalTab;
  const openModal = (tab: WalletTopUpTab) => setLocalModalTab(tab);
  const closeModal = () => {
    setLocalModalTab(null);
    onClearExternalModal?.();
  };

  const monthlyAddonsTotal = useMemo(
    () =>
      ADDON_PLANS.reduce(
        (sum, plan) => sum + (addons[plan.key] ? plan.monthlyPrice[country] : 0),
        0
      ),
    [addons, country]
  );

  const handleToggleAddon = (key: AddonKey, name: string) => {
    const nextValue = !addons[key];
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        addons: {
          papermerge: Boolean(prev.settings.addons?.papermerge),
          docuseal: Boolean(prev.settings.addons?.docuseal),
          bookstack: Boolean(prev.settings.addons?.bookstack),
          [key]: nextValue,
        },
      },
    }));
    onNotify(
      nextValue
        ? `Enabled ${name} add-on for this workspace.`
        : `Turned off ${name} add-on (existing records stay intact).`
    );
  };

  return (
    <div className="space-y-6">
      {/* Prepaid Usage Wallet & Credit Pools */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E7EC]">
          <div className="flex items-start gap-3">
            <Wallet className="w-5 h-5 text-[#0F5C4D] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Prepaid usage wallet &amp; credit pools
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Top up flexible cash credit or buy volume-discounted bundles for WhatsApp reminders and DocuSeal verifications.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openModal('whatsapp')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Top up wallet &amp; credits
          </button>
        </div>

        {/* 3 Credit Pools */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E4E7EC]">
          <div className="p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#64748B] inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#0F5C4D]" />
                WhatsApp reminder credits
              </p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
                {settings.whatsappBundleRemaining.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Bundles from {formatWalletMoney(country === 'UG' ? 20000 : 90, country)} (up to 30% off)
              </p>
            </div>
            <button
              type="button"
              onClick={() => openModal('whatsapp')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline w-fit cursor-pointer"
            >
              Buy WhatsApp tier →
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#64748B] inline-flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5 text-[#0F5C4D]" />
                DocuSeal verification credits
              </p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
                {docusealCredits.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Packs from {formatWalletMoney(country === 'UG' ? 40000 : 175, country)} (multi-signer = 1 doc)
              </p>
            </div>
            <button
              type="button"
              onClick={() => openModal('docuseal')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline w-fit cursor-pointer"
            >
              Buy DocuSeal tier →
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#64748B] inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#0F5C4D]" />
                Flexible cash wallet
              </p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A]">
                {formatWalletMoney(balance, country)}
              </p>
              <p className="text-[11px] text-[#64748B]">
                OCR scan: {formatWalletMoney(USAGE_UNIT_RATES.ocr_scan.price[country], country)}/page
              </p>
            </div>
            <button
              type="button"
              onClick={() => openModal('wallet')}
              className="text-xs font-semibold text-[#0F5C4D] hover:underline w-fit cursor-pointer"
            >
              Add cash credit →
            </button>
          </div>
        </div>

        {/* Ledger */}
        {ledger.length > 0 && (
          <div className="border-t border-[#E4E7EC]">
            <div className="px-6 py-2.5 bg-[#F7F8FA] text-xs font-medium text-[#64748B]">
              Recent wallet &amp; bundle activity ({ledger.length})
            </div>
            <div className="divide-y divide-[#E4E7EC] max-h-56 overflow-y-auto">
              {ledger.slice(0, 12).map((tx) => (
                <div key={tx.id} className="px-6 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-[#0F172A] font-medium truncate">{tx.label}</p>
                    <p className="text-[11px] text-[#64748B] font-mono-num">
                      {tx.createdAt.slice(0, 16).replace('T', ' ')}
                      {tx.reference ? ` · ${tx.reference}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <p
                      className={
                        tx.type === 'topup' ? 'text-[#15803D] font-semibold' : 'text-[#0F172A]'
                      }
                    >
                      {tx.type === 'topup'
                        ? tx.creditUnits
                          ? `+${tx.creditUnits.toLocaleString()} credits`
                          : `+${formatWalletMoney(Math.abs(tx.amount), country)}`
                        : `-${formatWalletMoney(Math.abs(tx.amount), country)}`}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {tx.creditUnits
                        ? `Paid ${formatWalletMoney(Math.abs(tx.amount), country)}`
                        : `Bal ${formatWalletMoney(tx.balanceAfter, country)}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Optional Paid Add-on Modules */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Optional documentation add-ons
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Keep base plans affordable — turn on only the modules each school or salon actually uses.
            </p>
          </div>
          <span className="text-xs text-[#475569] font-mono-num shrink-0">
            Selected add-ons:{' '}
            <strong className="text-[#0F172A]">{formatWalletMoney(monthlyAddonsTotal, country)}/mo</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ADDON_PLANS.map((plan) => {
            const enabled = addons[plan.key];
            return (
              <div
                key={plan.key}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  enabled ? 'border-[#0F5C4D] bg-[#EAF3F1]/25' : 'border-[#E4E7EC] bg-white'
                }`}
              >
                <div className="space-y-2">
                  <div>
                    <p className="text-[11px] font-medium text-[#0F5C4D]">{plan.shortTag}</p>
                    <h3 className="text-sm font-semibold text-[#0F172A]">{plan.name}</h3>
                  </div>
                  <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
                    {formatWalletMoney(plan.monthlyPrice[country], country)}
                    <span className="text-xs font-sans font-normal text-[#64748B]"> / mo</span>
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">{plan.description}</p>
                  <div className="pt-2 border-t border-[#F1F5F9] space-y-1 text-[11px]">
                    <p className="font-mono-num font-medium text-[#0F172A]">
                      + {plan.usageLabel[country]}
                    </p>
                    <p className="text-[#64748B]">{plan.includedNote}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleAddon(plan.key, plan.name)}
                  className={`w-full py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    enabled
                      ? 'bg-[#0F5C4D] text-white hover:bg-[#0B4A3E]'
                      : 'bg-white border border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
                  }`}
                >
                  {enabled && <Check className="w-3.5 h-3.5" />}
                  {enabled ? 'Enabled on workspace' : 'Enable add-on'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing Model Comparison grounded in DocuSeal pricing */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Which billing model works best with DocuSeal&apos;s pricing?
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            DocuSeal Community (AGPL-3.0) is free without API/embedding. Unlocking API &amp; white-label needs On-Premises Pro (~$20/user/mo) plus <strong className="text-[#0F172A]">$0.20 per signed document</strong> in production.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="border border-[#E4E7EC] rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Pure flat-rate &ldquo;unlimited&rdquo;</p>
            <p className="text-[#B91C1C] font-medium">High risk</p>
            <p className="text-[#475569] leading-relaxed">
              One school bulk-sending 500 consent slips costs you ~$100 (~R1,900) in DocuSeal API fees — wiping out your monthly fee margin.
            </p>
          </div>
          <div className="border border-[#E4E7EC] rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Pure pay-as-you-go only</p>
            <p className="text-[#B45309] font-medium">Seasonal dips</p>
            <p className="text-[#475569] leading-relaxed">
              Revenue drops to near zero during school holidays even while your hosting, backups, and Pro seats still cost money.
            </p>
          </div>
          <div className="border border-[#0F5C4D] bg-[#EAF3F1]/25 rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-[#0F172A]">Hybrid: Add-on + prepaid wallet</p>
            <p className="text-[#0F5C4D] font-medium">Recommended</p>
            <p className="text-[#475569] leading-relaxed">
              Optional monthly add-on covers hosting &amp; Pro seats; prepaid wallet &amp; credit tiers cover every OCR scan, WhatsApp send, and e-sign completion with healthy margin.
            </p>
          </div>
        </div>
      </div>

      {/* Modal */}
      <WalletTopUpModal
        open={Boolean(modalTab)}
        initialTab={modalTab ?? 'whatsapp'}
        data={data}
        onClose={closeModal}
        onUpdateData={onUpdateData}
        onNotify={onNotify}
      />
    </div>
  );
};
