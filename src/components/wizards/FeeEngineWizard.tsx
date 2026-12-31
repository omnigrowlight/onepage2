import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  BILLING_CYCLE_LABELS,
  GLOBAL_CURRENCIES,
  formatGlobalMoney,
} from '../../data/enginesConfig';
import { formatMoney } from '../../data/countryConfig';
import { todayIso, uid } from '../../store/storage';
import type { BillingCycle, GlobalCurrencyCode } from '../../types/engines';
import type { FeeCadence, OmniGrowData, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame, type WizardStepDef } from './WizardFrame';
import { getBillingEngine, INPUT_CLS, LABEL_CLS, SELECT_CLS } from './wizardUtils';

interface FeeEngineWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

export const FeeEngineWizard: React.FC<FeeEngineWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const isSchool = data.settings.sector === 'school';
  const billing = getBillingEngine(data);
  const cfg = billing.config;
  const [step, setStep] = useState(0);

  // Quick-add fee plan (schools)
  const [planName, setPlanName] = useState('');
  const [planAmount, setPlanAmount] = useState('');
  const [planCadence, setPlanCadence] = useState<FeeCadence>('term');

  // Quick-add catalog item
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState(isSchool ? 'Levies & fees' : 'Packages');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCycle, setItemCycle] = useState<BillingCycle>(isSchool ? 'termly' : 'one_time');
  const [itemTaxExempt, setItemTaxExempt] = useState(isSchool);

  // Quick-add discount rule
  const [discName, setDiscName] = useState('');
  const [discCode, setDiscCode] = useState('');
  const [discType, setDiscType] = useState<'percent' | 'fixed'>('percent');
  const [discValue, setDiscValue] = useState('10');

  const updateBillingConfig = (patch: Partial<typeof cfg>) => {
    onUpdateData((prev) => {
      const current = getBillingEngine(prev);
      return {
        ...prev,
        billingEngine: {
          ...current,
          config: { ...current.config, ...patch },
        },
      };
    });
  };

  const hasPaymentAccount = Boolean(
    data.settings.payments.bankName ||
      data.settings.payments.accountNumber ||
      data.settings.payments.mobileMoneyNumber ||
      data.settings.payments.gatewayStatus.yoco ||
      data.settings.payments.gatewayStatus.payfast ||
      data.settings.payments.gatewayStatus.onegate ||
      data.settings.payments.gatewayStatus.pawapay
  );

  const steps: WizardStepDef[] = [
    {
      id: 'rules',
      label: 'Currency & tax',
      title: 'Set your currency, tax regime & invoice rules',
      description:
        'Define the legal entity, default currency, tax rate, numbering prefix, and payment terms used across invoices.',
      complete: Boolean(cfg.defaultCurrency && cfg.invoicePrefix && cfg.legalEntityName),
    },
    {
      id: 'schedule',
      label: isSchool ? 'Fee schedule' : 'Billable items',
      title: isSchool ? 'Configure termly & monthly fee plans' : 'Configure billable items & packages',
      description: isSchool
        ? 'Add tuition tiers for school terms or monthly crèche billing, plus any extra billable items.'
        : 'Add core billing items, retainers, or packages that appear when issuing invoices.',
      complete: isSchool ? data.feePlans.length > 0 : cfg.catalog.length > 0,
    },
    {
      id: 'discounts',
      label: 'Discounts & bank',
      title: 'Discounts & direct payment details',
      description:
        'Set standing discount codes (e.g. sibling or early-bird) and confirm where families or clients pay you directly.',
      complete: hasPaymentAccount || cfg.discountRules.length > 0,
    },
    {
      id: 'review',
      label: 'Review',
      title: 'Review & open your fee engine',
      description: 'Everything saves live to Global billing and your invoice screens.',
      complete: true,
    },
  ];

  const handleAddFeePlan = () => {
    const amount = Number(planAmount);
    if (!planName.trim() || !amount) return;
    onUpdateData((prev) => ({
      ...prev,
      feePlans: [
        ...prev.feePlans,
        { id: uid('fp'), name: planName.trim(), amount, cadence: planCadence },
      ],
    }));
    setPlanName('');
    setPlanAmount('');
    onNotify('Fee plan added.');
  };

  const handleAddCatalogItem = () => {
    const price = Number(itemPrice);
    if (!itemName.trim() || Number.isNaN(price) || price < 0) return;
    onUpdateData((prev) => {
      const current = getBillingEngine(prev);
      return {
        ...prev,
        billingEngine: {
          ...current,
          config: {
            ...current.config,
            catalog: [
              ...current.config.catalog,
              {
                id: uid('cat'),
                name: itemName.trim(),
                sku: `${isSchool ? 'SCH' : 'SAL'}-${String(current.config.catalog.length + 1).padStart(3, '0')}`,
                category: itemCategory.trim() || 'General',
                unitPrice: price,
                billingCycle: itemCycle,
                taxExempt: itemTaxExempt,
                description: '',
              },
            ],
          },
        },
      };
    });
    setItemName('');
    setItemPrice('');
    onNotify('Billable item added to catalog.');
  };

  const handleAddDiscount = () => {
    const value = Number(discValue);
    if (!discName.trim() || !discCode.trim() || !value) return;
    onUpdateData((prev) => {
      const current = getBillingEngine(prev);
      return {
        ...prev,
        billingEngine: {
          ...current,
          config: {
            ...current.config,
            discountRules: [
              ...current.config.discountRules,
              {
                id: uid('disc'),
                name: discName.trim(),
                code: discCode.trim().toUpperCase(),
                type: discType,
                value,
                active: true,
              },
            ],
          },
        },
      };
    });
    setDiscName('');
    setDiscCode('');
    onNotify('Discount rule added.');
  };

  const handleFinish = () => {
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, setupReviewedAt: todayIso(0) },
    }));
    onNotify('Fee engine wizard completed.');
    onNavigate('billing_engine');
  };

  return (
    <WizardFrame
      groupLabel="Finance & admin"
      title={isSchool ? 'Fee engine & billing rules' : 'Billing, tax & payment rules'}
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={handleFinish}
      finishLabel="Finish & open Global billing"
    >
      {step === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wiz-legal-name" className={LABEL_CLS}>
              Legal entity name
            </label>
            <input
              id="wiz-legal-name"
              type="text"
              value={cfg.legalEntityName}
              onChange={(e) => updateBillingConfig({ legalEntityName: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="wiz-currency" className={LABEL_CLS}>
              Default billing currency
            </label>
            <select
              id="wiz-currency"
              value={cfg.defaultCurrency}
              onChange={(e) =>
                updateBillingConfig({ defaultCurrency: e.target.value as GlobalCurrencyCode })
              }
              className={SELECT_CLS}
            >
              {GLOBAL_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol.trim()})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wiz-tax-regime" className={LABEL_CLS}>
              Active tax regime
            </label>
            <select
              id="wiz-tax-regime"
              value={cfg.activeTaxRegimeId}
              onChange={(e) => updateBillingConfig({ activeTaxRegimeId: e.target.value })}
              className={SELECT_CLS}
            >
              {cfg.taxRegimes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} · {t.mode}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wiz-tax-no" className={LABEL_CLS}>
              {cfg.taxRegistrationLabel || 'Tax registration number'}
            </label>
            <input
              id="wiz-tax-no"
              type="text"
              value={cfg.taxRegistrationNumber}
              onChange={(e) => updateBillingConfig({ taxRegistrationNumber: e.target.value })}
              placeholder="Optional"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="wiz-prefix" className={LABEL_CLS}>
              Invoice prefix
            </label>
            <input
              id="wiz-prefix"
              type="text"
              value={cfg.invoicePrefix}
              onChange={(e) => updateBillingConfig({ invoicePrefix: e.target.value.toUpperCase() })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="wiz-terms" className={LABEL_CLS}>
              Payment terms (days)
            </label>
            <input
              id="wiz-terms"
              type="number"
              min={0}
              max={180}
              value={cfg.paymentTermsDays}
              onChange={(e) =>
                updateBillingConfig({ paymentTermsDays: Math.max(0, Number(e.target.value) || 0) })
              }
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div className="md:col-span-2 pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.lateFeeEnabled}
                onChange={(e) => updateBillingConfig({ lateFeeEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#0F5C4D]"
              />
              Enable automatic late fee percentage
            </label>
            {cfg.lateFeeEnabled && (
              <div className="flex items-center gap-3">
                <label htmlFor="wiz-late-pct" className="text-xs text-[#475569]">
                  Rate (%)
                </label>
                <input
                  id="wiz-late-pct"
                  type="number"
                  min={0}
                  max={50}
                  value={cfg.lateFeePercent}
                  onChange={(e) =>
                    updateBillingConfig({ lateFeePercent: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-20 h-9 px-2.5 text-sm border border-[#D0D5DD] rounded-lg tabular-nums"
                />
                <label htmlFor="wiz-grace" className="text-xs text-[#475569]">
                  Grace days
                </label>
                <input
                  id="wiz-grace"
                  type="number"
                  min={0}
                  max={90}
                  value={cfg.lateFeeGraceDays}
                  onChange={(e) =>
                    updateBillingConfig({
                      lateFeeGraceDays: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-20 h-9 px-2.5 text-sm border border-[#D0D5DD] rounded-lg tabular-nums"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          {isSchool && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Tuition &amp; fee plans ({data.feePlans.length})
              </h3>
              <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
                {data.feePlans.map((fp) => (
                  <div key={fp.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <span className="font-medium text-[#0F172A]">{fp.name}</span>
                      <span className="text-xs text-[#64748B] ml-2">
                        · {(fp.cadence ?? 'term') === 'term' ? 'Per term' : 'Per month'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {formatMoney(fp.amount, data.settings.country)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${fp.name}`}
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            feePlans: prev.feePlans.filter((x) => x.id !== fp.id),
                          }))
                        }
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  placeholder="Plan name (e.g. Boarding)"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className={`${INPUT_CLS} sm:col-span-2`}
                />
                <input
                  type="number"
                  placeholder="Amount"
                  value={planAmount}
                  onChange={(e) => setPlanAmount(e.target.value)}
                  className={`${INPUT_CLS} tabular-nums`}
                />
                <div className="flex gap-2">
                  <select
                    aria-label="Fee cadence"
                    value={planCadence}
                    onChange={(e) => setPlanCadence(e.target.value as FeeCadence)}
                    className={SELECT_CLS}
                  >
                    <option value="term">Termly</option>
                    <option value="month">Monthly</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddFeePlan}
                    className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Billing engine catalog ({cfg.catalog.length})
            </h3>
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {cfg.catalog.length === 0 ? (
                <p className="py-4 text-xs text-[#64748B]">
                  No billable items yet. Add one below so staff can invoice in one click.
                </p>
              ) : (
                cfg.catalog.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{item.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {item.category} · {BILLING_CYCLE_LABELS[item.billingCycle]} ·{' '}
                        {item.taxExempt ? 'Tax-exempt' : 'Taxable'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {formatGlobalMoney(item.unitPrice, cfg.defaultCurrency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() =>
                          updateBillingConfig({
                            catalog: cfg.catalog.filter((c) => c.id !== item.id),
                          })
                        }
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                type="text"
                placeholder="Item name"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                placeholder="Category"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                type="number"
                placeholder="Price"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
              <button
                type="button"
                onClick={handleAddCatalogItem}
                className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add item
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
              <label className="inline-flex items-center gap-2">
                Cycle
                <select
                  value={itemCycle}
                  onChange={(e) => setItemCycle(e.target.value as BillingCycle)}
                  className="h-8 px-2 border border-[#D0D5DD] rounded-md bg-white text-xs"
                >
                  {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map((cy) => (
                    <option key={cy} value={cy}>
                      {BILLING_CYCLE_LABELS[cy]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemTaxExempt}
                  onChange={(e) => setItemTaxExempt(e.target.checked)}
                  className="w-4 h-4 accent-[#0F5C4D]"
                />
                Tax-exempt item
              </label>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Standing discount rules ({cfg.discountRules.length})
            </h3>
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {cfg.discountRules.length === 0 ? (
                <p className="py-4 text-xs text-[#64748B]">No discount rules configured yet.</p>
              ) : (
                cfg.discountRules.map((d) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-medium text-[#0F172A]">{d.name}</span>
                      <span className="text-xs font-mono text-[#64748B] ml-2">
                        · {d.code} · {d.type === 'percent' ? `${d.value}%` : formatGlobalMoney(d.value, cfg.defaultCurrency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#475569] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={d.active}
                          onChange={(e) =>
                            updateBillingConfig({
                              discountRules: cfg.discountRules.map((r) =>
                                r.id === d.id ? { ...r, active: e.target.checked } : r
                              ),
                            })
                          }
                          className="accent-[#0F5C4D]"
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        aria-label={`Remove ${d.name}`}
                        onClick={() =>
                          updateBillingConfig({
                            discountRules: cfg.discountRules.filter((r) => r.id !== d.id),
                          })
                        }
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                type="text"
                placeholder="Rule name"
                value={discName}
                onChange={(e) => setDiscName(e.target.value)}
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                placeholder="CODE"
                value={discCode}
                onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
                className={`${INPUT_CLS} font-mono`}
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={discValue}
                  onChange={(e) => setDiscValue(e.target.value)}
                  aria-label="Discount value"
                  className={`${INPUT_CLS} tabular-nums`}
                />
                <select
                  aria-label="Discount type"
                  value={discType}
                  onChange={(e) => setDiscType(e.target.value as 'percent' | 'fixed')}
                  className="h-10 px-2 border border-[#D0D5DD] rounded-lg bg-white text-xs"
                >
                  <option value="percent">%</option>
                  <option value="fixed">{cfg.defaultCurrency}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddDiscount}
                className="min-h-[40px] px-3.5 bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E4E7EC] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wiz-bank-name" className={LABEL_CLS}>
                Bank / EFT provider
              </label>
              <input
                id="wiz-bank-name"
                type="text"
                value={data.settings.payments.bankName}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: { ...prev.settings.payments, bankName: e.target.value },
                    },
                  }))
                }
                placeholder="e.g. FNB / Stanbic"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="wiz-bank-acct" className={LABEL_CLS}>
                Account number
              </label>
              <input
                id="wiz-bank-acct"
                type="text"
                value={data.settings.payments.accountNumber}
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
            <div>
              <label htmlFor="wiz-momo" className={LABEL_CLS}>
                Mobile Money / Yoco / POS reference
              </label>
              <input
                id="wiz-momo"
                type="text"
                value={data.settings.payments.mobileMoneyNumber}
                onChange={(e) =>
                  onUpdateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      payments: { ...prev.settings.payments, mobileMoneyNumber: e.target.value },
                    },
                  }))
                }
                placeholder="Merchant code or MoMo number"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="wiz-pay-note" className={LABEL_CLS}>
                Invoice payment instructions
              </label>
              <input
                id="wiz-pay-note"
                type="text"
                value={cfg.paymentInstructions}
                onChange={(e) => updateBillingConfig({ paymentInstructions: e.target.value })}
                placeholder="Use invoice number as payment reference."
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E7EC] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Currency</p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                {cfg.defaultCurrency}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Invoice prefix</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A]">
                {cfg.invoicePrefix}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">
                {isSchool ? 'Fee plans / catalog' : 'Catalog items'}
              </p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                {isSchool ? `${data.feePlans.length} / ${cfg.catalog.length}` : cfg.catalog.length}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Active discounts</p>
              <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0F5C4D]">
                {cfg.discountRules.filter((d) => d.active).length}
              </p>
            </div>
          </div>
          <p className="text-sm text-[#475569]">
            Your tax rules, payment instructions, and catalog items are live. Use{' '}
            <span className="font-semibold text-[#0F172A]">Global billing</span> to issue invoices
            or <span className="font-semibold text-[#0F172A]">Promos &amp; eWallet</span> for
            coupons and gift vouchers.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {isSchool && (
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Open Invoices &amp; AR
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('rewards')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Open {isSchool ? 'Rewards & eWallet' : 'Promos & eWallet'}
            </button>
          </div>
        </div>
      )}
    </WizardFrame>
  );
};
