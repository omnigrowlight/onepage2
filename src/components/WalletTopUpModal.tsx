import React, { useEffect, useState } from 'react';
import { Check, FileSignature, MessageSquare, Wallet, X } from 'lucide-react';
import {
  CREDIT_BUNDLE_TIERS,
  TOPUP_PRESETS,
  USAGE_UNIT_RATES,
  applyBundlePurchase,
  createTopUpTransaction,
  formatWalletMoney,
} from '../data/addonPricing';
import { COUNTRY_PROFILES, PAYMENT_METHOD_LABELS } from '../data/countryConfig';
import type { OmniGrowData, PaymentMethod } from '../types/omnigrow';

export type WalletTopUpTab = 'wallet' | 'whatsapp' | 'docuseal';

interface WalletTopUpModalProps {
  open: boolean;
  initialTab: WalletTopUpTab;
  data: OmniGrowData;
  onClose: () => void;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

export const WalletTopUpModal: React.FC<WalletTopUpModalProps> = ({
  open,
  initialTab,
  data,
  onClose,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const country = settings.country;
  const profile = COUNTRY_PROFILES[country];
  const presets = TOPUP_PRESETS[country];

  const [activeTab, setActiveTab] = useState<WalletTopUpTab>(initialTab);
  const [cashAmount, setCashAmount] = useState<string>(String(presets[1]));
  const [selectedWaTierId, setSelectedWaTierId] = useState<string>('wa-growth');
  const [selectedDsTierId, setSelectedDsTierId] = useState<string>('ds-intake');
  const [method, setMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [reference, setReference] = useState('');

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setReference('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const waTiers = CREDIT_BUNDLE_TIERS.filter((t) => t.pool === 'whatsapp');
  const dsTiers = CREDIT_BUNDLE_TIERS.filter((t) => t.pool === 'docuseal');

  const selectedTier =
    activeTab === 'whatsapp'
      ? waTiers.find((t) => t.id === selectedWaTierId) ?? waTiers[1]
      : activeTab === 'docuseal'
      ? dsTiers.find((t) => t.id === selectedDsTierId) ?? dsTiers[1]
      : null;

  const orderTotal =
    activeTab === 'wallet'
      ? Math.max(0, Math.round((Number(cashAmount) || 0) * 100) / 100)
      : selectedTier?.price[country] ?? 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(orderTotal > 0)) return;
    if (!reference.trim()) {
      onNotify('Enter a verified EFT, POS, or payment reference before logging this top-up.');
      return;
    }

    if (activeTab === 'wallet') {
      onUpdateData((prev) => createTopUpTransaction(prev, orderTotal, method, reference));
      onNotify(
        `Credited ${formatWalletMoney(orderTotal, country)} to your prepaid usage wallet (${PAYMENT_METHOD_LABELS[method]}).`
      );
    } else if (selectedTier) {
      onUpdateData((prev) => applyBundlePurchase(prev, selectedTier, method, reference));
      onNotify(
        `Added ${selectedTier.units.toLocaleString()} ${selectedTier.unitLabel} (${selectedTier.name} pack) via ${PAYMENT_METHOD_LABELS[method]}.`
      );
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-topup-title"
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white border-l border-[#E4E7EC] h-full shadow-lg overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E4E7EC] flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-[#0F5C4D]">
              Prepaid usage billing · Zero surprise bills
            </p>
            <h2
              id="wallet-topup-title"
              className="font-display text-xl font-semibold text-[#0F172A] mt-0.5"
            >
              Top up wallet &amp; credit packs
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Choose flexible cash credit or volume-discounted tiers for WhatsApp fee reminders and DocuSeal verifications.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close top-up modal"
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F2F4F7] rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Pool tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2F4F7] rounded-xl">
            {(
              [
                { id: 'whatsapp', label: 'WhatsApp tiers', icon: MessageSquare },
                { id: 'docuseal', label: 'DocuSeal tiers', icon: FileSignature },
                { id: 'wallet', label: 'Cash wallet', icon: Wallet },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0F172A] shadow-xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#0F5C4D]' : 'text-[#64748B]'}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* WhatsApp Reminder Tiers */}
          {activeTab === 'whatsapp' && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[#475569]">
                  Current balance:{' '}
                  <strong className="font-mono-num text-[#0F172A]">
                    {settings.whatsappBundleRemaining.toLocaleString()} reminders
                  </strong>
                </span>
                <span className="text-[#64748B]">
                  Standard PAYG: {formatWalletMoney(USAGE_UNIT_RATES.whatsapp_api.price[country], country)}/msg
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {waTiers.map((tier) => {
                  const selected = selectedWaTierId === tier.id;
                  const unitPrice = tier.price[country] / tier.units;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSelectedWaTierId(tier.id)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                        selected
                          ? 'border-[#0F5C4D] bg-[#EAF3F1]/35'
                          : 'border-[#E4E7EC] hover:border-[#D0D5DD] bg-white'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F172A]">{tier.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#0F5C4D]" />}
                        </div>
                        <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
                          {tier.units.toLocaleString()}
                          <span className="text-xs font-sans font-normal text-[#64748B] ml-1">
                            msgs
                          </span>
                        </p>
                        <p className="text-[11px] text-[#475569] leading-relaxed">{tier.detail}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E4E7EC]/80 space-y-0.5">
                        <p className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
                          {formatWalletMoney(tier.price[country], country)}
                        </p>
                        <p className="text-[11px] font-mono-num text-[#64748B]">
                          {formatWalletMoney(unitPrice, country)}/msg
                          {tier.savingsNote ? ` · ${tier.savingsNote}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#64748B]">
                Click-to-WhatsApp manual links remain free. Bundle credits apply only when sending via automated WhatsApp Business API.
              </p>
            </div>
          )}

          {/* DocuSeal Verification Tiers */}
          {activeTab === 'docuseal' && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[#475569]">
                  Current balance:{' '}
                  <strong className="font-mono-num text-[#0F172A]">
                    {(settings.docusealCredits ?? 0).toLocaleString()} verifications
                  </strong>
                </span>
                <span className="text-[#64748B]">
                  Multi-signer pack = 1 verification
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {dsTiers.map((tier) => {
                  const selected = selectedDsTierId === tier.id;
                  const unitPrice = tier.price[country] / tier.units;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSelectedDsTierId(tier.id)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                        selected
                          ? 'border-[#0F5C4D] bg-[#EAF3F1]/35'
                          : 'border-[#E4E7EC] hover:border-[#D0D5DD] bg-white'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F172A]">{tier.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#0F5C4D]" />}
                        </div>
                        <p className="font-mono-num text-xl font-semibold text-[#0F172A]">
                          {tier.units.toLocaleString()}
                          <span className="text-xs font-sans font-normal text-[#64748B] ml-1">
                            docs
                          </span>
                        </p>
                        <p className="text-[11px] text-[#475569] leading-relaxed">{tier.detail}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E4E7EC]/80 space-y-0.5">
                        <p className="font-mono-num text-sm font-semibold text-[#0F5C4D]">
                          {formatWalletMoney(tier.price[country], country)}
                        </p>
                        <p className="text-[11px] font-mono-num text-[#64748B]">
                          {formatWalletMoney(unitPrice, country)}/doc
                          {tier.savingsNote ? ` · ${tier.savingsNote}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#64748B]">
                Priced cleanly above DocuSeal Pro API wholesale (~$0.20 / signed doc). Credits never expire and are deducted only when a submission completes.
              </p>
            </div>
          )}

          {/* Flexible Cash Wallet */}
          {activeTab === 'wallet' && (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[#475569]">
                  Current cash wallet:{' '}
                  <strong className="font-mono-num text-[#0F172A]">
                    {formatWalletMoney(settings.walletBalance ?? 0, country)}
                  </strong>
                </span>
                <span className="text-[#64748B]">Covers OCR, WhatsApp &amp; DocuSeal PAYG</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {presets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashAmount(String(amt))}
                    className={`py-2.5 px-3 text-sm font-mono-num font-semibold rounded-xl border cursor-pointer transition-colors ${
                      Number(cashAmount) === amt
                        ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                        : 'bg-white border-[#E4E7EC] text-[#0F172A] hover:border-[#D0D5DD]'
                    }`}
                  >
                    {formatWalletMoney(amt, country)}
                  </button>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#0F172A]">
                  Custom amount ({profile.currencyCode})
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm focus:outline-none focus:border-[#0F5C4D]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-[#475569] bg-[#F7F8FA] rounded-xl p-3.5 border border-[#E4E7EC]">
                <p>
                  <strong className="text-[#0F172A]">OCR scan:</strong>{' '}
                  <span className="font-mono-num">
                    {formatWalletMoney(USAGE_UNIT_RATES.ocr_scan.price[country], country)}
                  </span>
                </p>
                <p>
                  <strong className="text-[#0F172A]">WhatsApp API:</strong>{' '}
                  <span className="font-mono-num">
                    {formatWalletMoney(USAGE_UNIT_RATES.whatsapp_api.price[country], country)}
                  </span>
                </p>
                <p>
                  <strong className="text-[#0F172A]">DocuSeal doc:</strong>{' '}
                  <span className="font-mono-num">
                    {formatWalletMoney(USAGE_UNIT_RATES.esign_completion.price[country], country)}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Payment method & proof ref */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E4E7EC]">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#0F172A]">Payment method</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 bg-white border border-[#D0D5DD] rounded-lg text-sm focus:outline-none focus:border-[#0F5C4D]"
              >
                {profile.paymentMethods.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#0F172A]">
                Verified payment / EFT reference (required)
              </span>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. EFT-TOP-410"
                className="w-full h-10 px-3 bg-white border border-[#D0D5DD] rounded-lg font-mono-num text-sm focus:outline-none focus:border-[#0F5C4D]"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#F7F8FA] border-t border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-semibold text-[#0F172A]">
              Total:{' '}
              <span className="font-mono-num text-base text-[#0F5C4D]">
                {formatWalletMoney(orderTotal, country)}
              </span>
              {selectedTier && (
                <span className="text-[#64748B] font-normal ml-1.5">
                  (+{selectedTier.units.toLocaleString()} {selectedTier.unitLabel})
                </span>
              )}
            </p>
            <p className="text-[11px] text-[#92400E]">
              Manual log only — no card or gateway is charged here. Only confirm after receiving payment.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {activeTab === 'wallet'
                ? 'Log manual top-up'
                : activeTab === 'whatsapp'
                ? 'Log WhatsApp bundle'
                : 'Log DocuSeal bundle'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
