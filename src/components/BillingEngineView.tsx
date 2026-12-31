import { Fragment, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileDown,
  Globe,
  Plus,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import { AutoRemindersPanel } from './AutoRemindersPanel';
import { PaymentEngineView } from './PaymentEngineView';
import {
  BILLING_CYCLE_LABELS,
  buildInstalments,
  computeBillingTotals,
  createDefaultBillingEngine,
  formatGlobalMoney,
  GLOBAL_CURRENCIES,
} from '../data/enginesConfig';
import { downloadTextFile, toCsv, todayIso, uid } from '../store/storage';
import type {
  BillingCycle,
  BillingDiscountRule,
  BillingEngineInvoice,
  BillingEngineState,
  BillingInvoiceLine,
  GlobalCurrencyCode,
  GlobalInvoiceStatus,
  GlobalPaymentMethod,
  TaxMode,
  TaxRegime,
} from '../types/engines';
import type { OmniGrowData } from '../types/omnigrow';

interface BillingEngineViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onOpenWizard?: () => void;
  onNotify: (msg: string) => void;
}

type EngineTab = 'invoices' | 'catalog' | 'taxes' | 'cloudmode' | 'reminders' | 'settings';

export function BillingEngineView({
  data,
  onUpdateData,
  onOpenWizard,
  onNotify,
}: BillingEngineViewProps) {
  const state: BillingEngineState = useMemo(() => {
    const defaults = createDefaultBillingEngine(
      data.settings.businessName,
      data.settings.sector,
      data.settings.country
    );
    if (!data.billingEngine) return defaults;
    const rawCfg = data.billingEngine.config ?? ({} as BillingEngineState['config']);
    return {
      config: {
        ...defaults.config,
        ...rawCfg,
        taxRegimes:
          Array.isArray(rawCfg.taxRegimes) && rawCfg.taxRegimes.length > 0
            ? rawCfg.taxRegimes
            : defaults.config.taxRegimes,
        discountRules: Array.isArray(rawCfg.discountRules)
          ? rawCfg.discountRules
          : defaults.config.discountRules,
        catalog: Array.isArray(rawCfg.catalog) ? rawCfg.catalog : defaults.config.catalog,
        activeTaxRegimeId: rawCfg.activeTaxRegimeId || defaults.config.activeTaxRegimeId,
      },
      invoices: Array.isArray(data.billingEngine.invoices) ? data.billingEngine.invoices : [],
    };
  }, [data.billingEngine, data.settings.businessName, data.settings.sector, data.settings.country]);

  const [tab, setTab] = useState<EngineTab>('invoices');
  const [qrInvoice, setQrInvoice] = useState<BillingEngineInvoice | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GlobalInvoiceStatus>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create invoice draft
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custTaxId, setCustTaxId] = useState('');
  const [custCountry, setCustCountry] = useState(state.config.entityCountry);
  const [currency, setCurrency] = useState<GlobalCurrencyCode>(state.config.defaultCurrency);
  const [cycle, setCycle] = useState<BillingCycle>('one_time');
  const [taxRegimeId, setTaxRegimeId] = useState(state.config.activeTaxRegimeId);
  const [discountId, setDiscountId] = useState<string>('');
  const [instalmentCount, setInstalmentCount] = useState(1);
  const [dueDate, setDueDate] = useState(() => todayIso(state.config.paymentTermsDays));
  const [invNotes, setInvNotes] = useState('');
  const [lines, setLines] = useState<BillingInvoiceLine[]>([
    {
      id: uid('ln'),
      description: state.config.catalog[0]?.name ?? 'Service / Fee',
      qty: 1,
      unitPrice: state.config.catalog[0]?.unitPrice ?? 100,
      taxExempt: state.config.catalog[0]?.taxExempt ?? false,
    },
  ]);

  // Payment modal
  const [payingInvoice, setPayingInvoice] = useState<BillingEngineInvoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<GlobalPaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  // Catalog form
  const [catName, setCatName] = useState('');
  const [catSku, setCatSku] = useState('');
  const [catCategory, setCatCategory] = useState('Fees');
  const [catPrice, setCatPrice] = useState('');
  const [catCycle, setCatCycle] = useState<BillingCycle>('monthly');
  const [catExempt, setCatExempt] = useState(false);

  // Tax regime form
  const [taxLabel, setTaxLabel] = useState('');
  const [taxCountry, setTaxCountry] = useState('');
  const [taxRate, setTaxRate] = useState('15');
  const [taxMode, setTaxMode] = useState<TaxMode>('exclusive');
  const [taxRegLabel, setTaxRegLabel] = useState('VAT / Tax ID');

  // Discount form
  const [discName, setDiscName] = useState('');
  const [discCode, setDiscCode] = useState('');
  const [discType, setDiscType] = useState<'percent' | 'fixed'>('percent');
  const [discValue, setDiscValue] = useState('10');

  const updateEngine = (updater: (prev: BillingEngineState) => BillingEngineState) => {
    onUpdateData((prev) => {
      const current =
        prev.billingEngine ??
        createDefaultBillingEngine(
          prev.settings.businessName,
          prev.settings.sector,
          prev.settings.country
        );
      return { ...prev, billingEngine: updater(current) };
    });
  };

  const selectedRegime =
    state.config.taxRegimes.find((r) => r.id === taxRegimeId) ??
    state.config.taxRegimes[0] ?? {
      id: 'tax_none',
      label: 'No tax (0%)',
      country: 'Global',
      ratePercent: 0,
      mode: 'exclusive' as TaxMode,
      registrationLabel: 'Tax ID',
    };
  const selectedDiscount = state.config.discountRules.find((d) => d.id === discountId);
  const draftTotals = computeBillingTotals({
    lines,
    taxRatePercent: selectedRegime.ratePercent,
    taxMode: selectedRegime.mode,
    discountType: selectedDiscount?.type,
    discountValue: selectedDiscount?.value,
  });

  // KPI rollups in default currency (note mixed currency count cleanly)
  const kpis = useMemo(() => {
    const active = state.invoices.filter((i) => i.status !== 'void');
    const billed = active.reduce((s, i) => s + i.total, 0);
    const collected = active.reduce((s, i) => s + i.amountPaid, 0);
    const outstanding = active.reduce((s, i) => s + i.balanceDue, 0);
    const overdueCount = active.filter(
      (i) => i.balanceDue > 0 && i.status !== 'draft' && i.dueDate < todayIso(0)
    ).length;
    const currencies = new Set(active.map((i) => i.currency));
    return {
      billed,
      collected,
      outstanding,
      overdueCount,
      mixedCurrency: currencies.size > 1,
      count: state.invoices.length,
    };
  }, [state.invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.invoices.filter((inv) => {
      const effectiveStatus: GlobalInvoiceStatus =
        inv.status !== 'void' && inv.status !== 'draft' && inv.balanceDue > 0 && inv.dueDate < todayIso(0)
          ? 'overdue'
          : inv.status;
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.customerEmail ?? '').toLowerCase().includes(q) ||
        inv.currency.toLowerCase().includes(q)
      );
    });
  }, [state.invoices, search, statusFilter]);

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || lines.length === 0) return;

    const seq = state.config.nextInvoiceSeq;
    const invoiceNumber = `${state.config.invoicePrefix}${seq}`;
    const issueDate = todayIso(0);
    const totals = computeBillingTotals({
      lines,
      taxRatePercent: selectedRegime.ratePercent,
      taxMode: selectedRegime.mode,
      discountType: selectedDiscount?.type,
      discountValue: selectedDiscount?.value,
    });
    const newInv: BillingEngineInvoice = {
      id: uid('ginv'),
      invoiceNumber,
      customerName: custName.trim(),
      customerEmail: custEmail.trim() || undefined,
      customerPhone: custPhone.trim() || undefined,
      customerTaxId: custTaxId.trim() || undefined,
      customerCountry: custCountry.trim() || undefined,
      currency,
      billingCycle: cycle,
      status: 'issued',
      issueDate,
      dueDate,
      taxRegimeLabel: selectedRegime.label,
      taxRatePercent: selectedRegime.ratePercent,
      taxMode: selectedRegime.mode,
      discountLabel: selectedDiscount?.name,
      discountType: selectedDiscount?.type,
      discountValue: selectedDiscount?.value,
      lines: lines.map((l) => ({ ...l })),
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      total: totals.total,
      amountPaid: 0,
      balanceDue: totals.total,
      instalments: buildInstalments(totals.total, instalmentCount, dueDate, 30),
      payments: [],
      notes: invNotes.trim() || state.config.paymentInstructions,
      createdAt: issueDate,
    };

    updateEngine((prev) => ({
      config: { ...prev.config, nextInvoiceSeq: prev.config.nextInvoiceSeq + 1 },
      invoices: [newInv, ...prev.invoices],
    }));

    setShowCreateForm(false);
    setCustName('');
    setCustEmail('');
    setCustPhone('');
    setCustTaxId('');
    setInvNotes('');
    setDiscountId('');
    setInstalmentCount(1);
    onNotify(`Issued invoice ${invoiceNumber} (${formatGlobalMoney(totals.total, currency)}).`);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Enter a valid payment amount.');
      return;
    }
    const paidAt = todayIso(0);
    updateEngine((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== payingInvoice.id) return inv;
        const payments = [
          ...inv.payments,
          {
            id: uid('gpay'),
            amount: amt,
            method: payMethod,
            reference: payRef.trim() || `PAY-${Date.now().toString().slice(-5)}`,
            paidAt,
            note: payNote.trim() || undefined,
          },
        ];
        const amountPaid = Number(payments.reduce((s, p) => s + p.amount, 0).toFixed(2));
        const balanceDue = Math.max(0, Number((inv.total - amountPaid).toFixed(2)));
        const status: GlobalInvoiceStatus =
          balanceDue <= 0 ? 'paid' : amountPaid > 0 ? 'partial' : inv.status;

        // Allocate payment across instalments sequentially
        let pool = amountPaid;
        const instalments = inv.instalments.map((inst) => {
          const allocated = Math.min(inst.amount, Math.max(0, pool));
          pool = Number((pool - allocated).toFixed(2));
          return {
            ...inst,
            paidAmount: Number(allocated.toFixed(2)),
            status:
              allocated >= inst.amount
                ? ('paid' as const)
                : allocated > 0
                ? ('partial' as const)
                : ('unpaid' as const),
          };
        });

        return { ...inv, payments, amountPaid, balanceDue, status, instalments };
      }),
    }));
    onNotify(`Recorded payment of ${formatGlobalMoney(amt, payingInvoice.currency)}.`);
    setPayingInvoice(null);
    setPayAmount('');
    setPayRef('');
    setPayNote('');
  };

  const handleSyncCloudModePayment = (
    invoiceId: string,
    amount: number,
    method: GlobalPaymentMethod,
    reference: string,
    note: string
  ) => {
    const targetInv = state.invoices.find((inv) => inv.id === invoiceId);
    if (!targetInv) {
      onNotify('Linked invoice was not found.');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Payment amount must be greater than zero.');
      return;
    }
    const paidAt = todayIso(0);
    const refTrim = reference.trim() || `QR-${Date.now().toString().slice(-5)}`;
    const alreadySynced = targetInv.payments.some((p) => p.reference === refTrim);
    if (alreadySynced) {
      onNotify(`Payment ${refTrim} is already recorded on ${targetInv.invoiceNumber}.`);
      return;
    }
    updateEngine((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const payments = [
          ...inv.payments,
          {
            id: uid('gpay'),
            amount: amt,
            method,
            reference: refTrim,
            paidAt,
            note: note.trim() || undefined,
          },
        ];
        const amountPaid = Number(payments.reduce((s, p) => s + p.amount, 0).toFixed(2));
        const balanceDue = Math.max(0, Number((inv.total - amountPaid).toFixed(2)));
        const status: GlobalInvoiceStatus =
          balanceDue <= 0 ? 'paid' : amountPaid > 0 ? 'partial' : inv.status;

        let pool = amountPaid;
        const instalments = inv.instalments.map((inst) => {
          const allocated = Math.min(inst.amount, Math.max(0, pool));
          pool = Number((pool - allocated).toFixed(2));
          return {
            ...inst,
            paidAmount: Number(allocated.toFixed(2)),
            status:
              allocated >= inst.amount
                ? ('paid' as const)
                : allocated > 0
                ? ('partial' as const)
                : ('unpaid' as const),
          };
        });

        return { ...inv, payments, amountPaid, balanceDue, status, instalments };
      }),
    }));
    onNotify(
      `Synced ${formatGlobalMoney(amt, targetInv.currency)} to ${targetInv.invoiceNumber}.`
    );
  };

  const handleDownloadInvoicePdf = (inv: BillingEngineInvoice) => {
    const doc = new jsPDF();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(state.config.legalEntityName, 16, 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 100, 115);
    doc.text(
      `${state.config.entityCountry}${
        state.config.taxRegistrationNumber
          ? `  ·  ${state.config.taxRegistrationLabel}: ${state.config.taxRegistrationNumber}`
          : ''
      }`,
      16,
      28
    );

    doc.setTextColor(15, 92, 77);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(`INVOICE ${inv.invoiceNumber}`, 194, 22, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(40, 50, 65);
    doc.text(`Status: ${inv.status.toUpperCase()}`, 194, 28, { align: 'right' });
    doc.text(`Issued: ${inv.issueDate}  ·  Due: ${inv.dueDate}`, 194, 33, { align: 'right' });

    doc.setDrawColor(225, 230, 236);
    doc.line(16, 39, 194, 39);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Bill To', 16, 48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(inv.customerName, 16, 54);
    let yMeta = 59;
    if (inv.customerEmail) {
      doc.setFontSize(9);
      doc.text(inv.customerEmail, 16, yMeta);
      yMeta += 5;
    }
    if (inv.customerPhone) {
      doc.setFontSize(9);
      doc.text(inv.customerPhone, 16, yMeta);
      yMeta += 5;
    }
    if (inv.customerTaxId) {
      doc.setFontSize(9);
      doc.text(`Tax ID: ${inv.customerTaxId}`, 16, yMeta);
    }

    let y = 78;
    doc.setFillColor(247, 248, 250);
    doc.rect(16, y - 6, 178, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Description', 18, y);
    doc.text('Qty', 120, y, { align: 'right' });
    doc.text('Unit Price', 155, y, { align: 'right' });
    doc.text('Amount', 192, y, { align: 'right' });
    y += 8;

    doc.setFont('helvetica', 'normal');
    for (const line of inv.lines) {
      const amount = line.qty * line.unitPrice;
      doc.text(line.description.slice(0, 56), 18, y);
      doc.text(String(line.qty), 120, y, { align: 'right' });
      doc.text(formatGlobalMoney(line.unitPrice, inv.currency), 155, y, { align: 'right' });
      doc.text(formatGlobalMoney(amount, inv.currency), 192, y, { align: 'right' });
      y += 7;
    }

    y += 4;
    doc.line(120, y, 194, y);
    y += 6;
    const sumRow = (label: string, value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.text(label, 125, y);
      doc.text(value, 192, y, { align: 'right' });
      y += 6;
    };
    sumRow('Subtotal', formatGlobalMoney(inv.subtotal, inv.currency));
    if (inv.discountTotal > 0) {
      sumRow(`Discount (${inv.discountLabel || 'Applied'})`, `-${formatGlobalMoney(inv.discountTotal, inv.currency)}`);
    }
    sumRow(
      `${inv.taxRegimeLabel} (${inv.taxMode})`,
      formatGlobalMoney(inv.taxTotal, inv.currency)
    );
    sumRow('Total', formatGlobalMoney(inv.total, inv.currency), true);
    sumRow('Paid', formatGlobalMoney(inv.amountPaid, inv.currency));
    sumRow('Balance Due', formatGlobalMoney(inv.balanceDue, inv.currency), true);

    if (inv.notes) {
      y += 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Payment Instructions & Notes', 16, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 90, 105);
      const wrapped = doc.splitTextToSize(inv.notes, 178);
      doc.text(wrapped, 16, y + 5);
    }

    doc.save(`${inv.invoiceNumber}.pdf`);
    onNotify(`Downloaded ${inv.invoiceNumber}.pdf`);
  };

  const handleExportCsv = () => {
    const csv = toCsv(
      ['Invoice', 'Customer', 'Email', 'Currency', 'Cycle', 'Issue Date', 'Due Date', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance'],
      filteredInvoices.map((i) => [
        i.invoiceNumber,
        i.customerName,
        i.customerEmail ?? '',
        i.currency,
        i.billingCycle,
        i.issueDate,
        i.dueDate,
        i.status,
        i.subtotal,
        i.discountTotal,
        i.taxTotal,
        i.total,
        i.amountPaid,
        i.balanceDue,
      ])
    );
    downloadTextFile(`global-billing-ledger-${todayIso(0)}.csv`, csv);
    onNotify(`Exported ${filteredInvoices.length} invoice(s).`);
  };

  const handleVoidInvoice = (invId: string) => {
    updateEngine((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) =>
        i.id === invId ? { ...i, status: 'void', balanceDue: 0 } : i
      ),
    }));
    onNotify('Invoice voided.');
  };

  const handleAddCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(catPrice);
    if (!catName.trim() || !Number.isFinite(price) || price < 0) return;
    updateEngine((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        catalog: [
          {
            id: uid('cat'),
            name: catName.trim(),
            sku: catSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
            category: catCategory.trim() || 'General',
            unitPrice: price,
            billingCycle: catCycle,
            taxExempt: catExempt,
            description: `${BILLING_CYCLE_LABELS[catCycle]} fee item.`,
          },
          ...prev.config.catalog,
        ],
      },
    }));
    setCatName('');
    setCatSku('');
    setCatPrice('');
    onNotify('Added catalog item.');
  };

  const handleAddTaxRegime = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(taxRate);
    if (!taxLabel.trim() || !Number.isFinite(rate) || rate < 0 || rate > 50) return;
    const newReg: TaxRegime = {
      id: uid('tax'),
      label: taxLabel.trim(),
      country: taxCountry.trim() || 'Custom',
      ratePercent: rate,
      mode: taxMode,
      registrationLabel: taxRegLabel.trim() || 'Tax ID',
    };
    updateEngine((prev) => ({
      ...prev,
      config: { ...prev.config, taxRegimes: [...prev.config.taxRegimes, newReg] },
    }));
    setTaxLabel('');
    setTaxCountry('');
    onNotify(`Added tax regime: ${newReg.label}`);
  };

  const handleAddDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(discValue);
    if (!discName.trim() || !Number.isFinite(value) || value <= 0) return;
    const rule: BillingDiscountRule = {
      id: uid('disc'),
      name: discName.trim(),
      code: discCode.trim().toUpperCase() || discName.trim().slice(0, 6).toUpperCase(),
      type: discType,
      value,
      active: true,
    };
    updateEngine((prev) => ({
      ...prev,
      config: { ...prev.config, discountRules: [...prev.config.discountRules, rule] },
    }));
    setDiscName('');
    setDiscCode('');
    onNotify(`Added discount rule: ${rule.name}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F5C4D] flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            Global Fees &amp; Billing Engine
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] mt-1">
            Multi-currency billing, tax &amp; instalments
          </h1>
          <p className="text-xs text-[#64748B] mt-1">
            15 currencies · VAT / GST / Sales Tax (inclusive or exclusive) · instalments · discounts · PDF invoices
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onOpenWizard && (
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F5C4D] bg-white border border-[#0F5C4D] hover:bg-[#EAF3F1] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Setup wizard
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('invoices');
              setShowCreateForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New invoice
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex border-b border-[#E4E7EC] gap-1 overflow-x-auto">
        {(
          [
            { id: 'invoices', label: 'Invoices & ledger' },
            { id: 'catalog', label: 'Fee catalog & plans' },
            { id: 'taxes', label: 'Taxes & discounts' },
            { id: 'cloudmode', label: 'CloudMode & QR' },
            { id: 'reminders', label: 'Auto Reminders' },
            { id: 'settings', label: 'Entity & rules' },
          ] as { id: EngineTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'border-[#0F5C4D] text-[#0F5C4D]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'invoices' && (
        <div className="space-y-5">
          {/* KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Total billed</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {formatGlobalMoney(kpis.billed, state.config.defaultCurrency)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {kpis.mixedCurrency ? 'Mixed currencies' : `${kpis.count} invoice(s)`}
              </p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Collected</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F5C4D] mt-1">
                {formatGlobalMoney(kpis.collected, state.config.defaultCurrency)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">Recorded payments</p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Outstanding</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#0F172A] mt-1">
                {formatGlobalMoney(kpis.outstanding, state.config.defaultCurrency)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">Open balances</p>
            </div>
            <div className="p-4 bg-white border border-[#E4E7EC] rounded-xl">
              <p className="text-xs text-[#64748B]">Overdue</p>
              <p className="font-display text-2xl font-bold font-mono-num text-[#B91C1C] mt-1">
                {kpis.overdueCount}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Late fee rule: {state.config.lateFeeEnabled ? `${state.config.lateFeePercent}%` : 'Off'}
              </p>
            </div>
          </div>

          {/* Create Invoice Form */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateInvoice}
              className="bg-white border border-[#0F5C4D]/30 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Create global invoice ({state.config.invoicePrefix}
                  {state.config.nextInvoiceSeq})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Customer / guardian name *"
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="email"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="Phone / WhatsApp"
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={custTaxId}
                  onChange={(e) => setCustTaxId(e.target.value)}
                  placeholder="Customer Tax / VAT ID"
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
              </div>

              <div className="grid sm:grid-cols-5 gap-3">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as GlobalCurrencyCode)}
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {GLOBAL_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={taxRegimeId}
                  onChange={(e) => setTaxRegimeId(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {state.config.taxRegimes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.mode})
                    </option>
                  ))}
                </select>
                <select
                  value={discountId}
                  onChange={(e) => setDiscountId(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  <option value="">No discount</option>
                  {state.config.discountRules
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.type === 'percent' ? `${d.value}%` : formatGlobalMoney(d.value, currency)})
                      </option>
                    ))}
                </select>
                <select
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value as BillingCycle)}
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
                >
                  {Object.entries(BILLING_CYCLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
                />
              </div>

              {/* Line items */}
              <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#334155]">Line items</p>
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const item = state.config.catalog.find((c) => c.id === e.target.value);
                        if (!item) return;
                        setLines((prev) => [
                          ...prev,
                          {
                            id: uid('ln'),
                            description: item.name,
                            qty: 1,
                            unitPrice: item.unitPrice,
                            taxExempt: item.taxExempt,
                          },
                        ]);
                        e.target.value = '';
                      }}
                      className="px-2.5 py-1 text-xs border border-[#E4E7EC] rounded-md bg-white"
                    >
                      <option value="">+ Add from catalog…</option>
                      {state.config.catalog.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatGlobalMoney(c.unitPrice, currency)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          { id: uid('ln'), description: '', qty: 1, unitPrice: 0, taxExempt: false },
                        ])
                      }
                      className="px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-md cursor-pointer"
                    >
                      + Custom line
                    </button>
                  </div>
                </div>

                {lines.map((line) => (
                  <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      required
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l))
                        )
                      }
                      placeholder="Item / fee description"
                      className="col-span-5 px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
                    />
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.id === line.id ? { ...l, qty: Math.max(1, Number(e.target.value) || 1) } : l
                          )
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.id === line.id ? { ...l, unitPrice: Number(e.target.value) || 0 } : l
                          )
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md font-mono-num"
                    />
                    <label className="col-span-2 flex items-center gap-1 text-[11px] text-[#475569] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={line.taxExempt}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, taxExempt: e.target.checked } : l
                            )
                          )
                        }
                        className="accent-[#0F5C4D]"
                      />
                      Exempt
                    </label>
                    <button
                      type="button"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
                      className="col-span-1 flex justify-end text-[#94A3B8] hover:text-[#B91C1C] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[#F1F5F9]">
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Split into instalments
                      </label>
                      <select
                        value={instalmentCount}
                        onChange={(e) => setInstalmentCount(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md bg-white"
                      >
                        <option value={1}>Full payment (1)</option>
                        <option value={2}>2 instalments</option>
                        <option value={3}>3 instalments</option>
                        <option value={4}>4 instalments</option>
                        <option value={6}>6 instalments</option>
                        <option value={12}>12 monthly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#475569] mb-1">
                        Customer country
                      </label>
                      <input
                        type="text"
                        value={custCountry}
                        onChange={(e) => setCustCountry(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={invNotes}
                    onChange={(e) => setInvNotes(e.target.value)}
                    placeholder="Custom payment note or wire instructions (optional)"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
                  />
                </div>

                <div className="bg-[#F7F8FA] rounded-lg p-3.5 text-xs space-y-1.5 font-mono-num">
                  <div className="flex justify-between text-[#475569]">
                    <span>Subtotal</span>
                    <span>{formatGlobalMoney(draftTotals.subtotal, currency)}</span>
                  </div>
                  {draftTotals.discountTotal > 0 && (
                    <div className="flex justify-between text-[#0F5C4D]">
                      <span>Discount ({selectedDiscount?.name})</span>
                      <span>-{formatGlobalMoney(draftTotals.discountTotal, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#475569]">
                    <span>
                      {selectedRegime.label} ({selectedRegime.mode})
                    </span>
                    <span>{formatGlobalMoney(draftTotals.taxTotal, currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#0F172A] pt-1.5 border-t border-[#E4E7EC] text-sm">
                    <span>Total due</span>
                    <span>{formatGlobalMoney(draftTotals.total, currency)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
                >
                  Issue invoice
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="flex flex-wrap gap-2.5 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, customer, email, or currency…"
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | GlobalInvoiceStatus)}
              className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            >
              <option value="all">All statuses</option>
              <option value="issued">Issued</option>
              <option value="partial">Part-paid</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
              <option value="draft">Draft</option>
              <option value="void">Void</option>
            </select>
          </div>

          {/* Invoice Table */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                    <th className="py-2.5 px-4 font-medium">Invoice</th>
                    <th className="py-2.5 px-3 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Cycle</th>
                    <th className="py-2.5 px-3 font-medium">Due date</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total</th>
                    <th className="py-2.5 px-3 font-medium text-right">Balance</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-[#64748B]">
                        No invoices match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => {
                      const isOverdue =
                        inv.status !== 'void' &&
                        inv.status !== 'draft' &&
                        inv.balanceDue > 0 &&
                        inv.dueDate < todayIso(0);
                      const statusLabel = isOverdue ? 'overdue' : inv.status;
                      return (
                        <Fragment key={inv.id}>
                        <tr className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F7F8FA]/60">
                          <td className="py-3 px-4">
                            <p className="font-mono-num font-semibold text-[#0F172A]">
                              {inv.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {inv.currency} · {inv.taxRatePercent}% {inv.taxMode}
                            </p>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-[#0F172A]">{inv.customerName}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {inv.instalments.length > 1
                                ? `${inv.instalments.filter((x) => x.status === 'paid').length}/${inv.instalments.length} instalments paid`
                                : inv.customerEmail || inv.customerPhone || '—'}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-[#475569]">
                            {BILLING_CYCLE_LABELS[inv.billingCycle]}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-[#475569]">{inv.dueDate}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`font-semibold capitalize ${
                                statusLabel === 'paid'
                                  ? 'text-[#0F5C4D]'
                                  : statusLabel === 'overdue'
                                  ? 'text-[#B91C1C]'
                                  : statusLabel === 'partial'
                                  ? 'text-[#B45309]'
                                  : statusLabel === 'void'
                                  ? 'text-[#94A3B8]'
                                  : 'text-[#334155]'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-[#0F172A]">
                            {formatGlobalMoney(inv.total, inv.currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#0F172A]">
                            {formatGlobalMoney(inv.balanceDue, inv.currency)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {inv.balanceDue > 0 && inv.status !== 'void' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setQrInvoice(inv);
                                      setTab('cloudmode');
                                    }}
                                    title="Generate QR code or push to CloudMode terminal"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-md cursor-pointer"
                                  >
                                    <QrCode className="w-3 h-3" />
                                    QR / Push
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayingInvoice(inv);
                                      setPayAmount(String(inv.balanceDue));
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer"
                                  >
                                    <CreditCard className="w-3 h-3" />
                                    Pay
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoicePdf(inv)}
                                title="Download PDF invoice"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md cursor-pointer"
                              >
                                <FileDown className="w-3 h-3" />
                                PDF
                              </button>
                              {inv.status !== 'void' && inv.amountPaid === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleVoidInvoice(inv.id)}
                                  className="px-2 py-1 text-[11px] text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                                >
                                  Void
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {payingInvoice?.id === inv.id && (
                          <tr className="bg-[#F7FBF9] border-b border-[#DCECE8]">
                            <td colSpan={8} className="p-4">
                              <form
                                onSubmit={handleRecordPayment}
                                className="flex flex-col gap-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-semibold text-[#0F172A]">
                                      Record payment · {inv.invoiceNumber}
                                    </p>
                                    <p className="text-[11px] text-[#64748B]">
                                      {inv.customerName} · Balance due:{' '}
                                      <strong className="font-mono-num text-[#0F172A]">
                                        {formatGlobalMoney(inv.balanceDue, inv.currency)}
                                      </strong>
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setPayingInvoice(null)}
                                    className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                                <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
                                  <div>
                                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                      Amount ({inv.currency})
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min={0.01}
                                      required
                                      value={payAmount}
                                      onChange={(e) => setPayAmount(e.target.value)}
                                      className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                      Method
                                    </label>
                                    <select
                                      value={payMethod}
                                      onChange={(e) => setPayMethod(e.target.value as GlobalPaymentMethod)}
                                      className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                                    >
                                      <option value="bank_transfer">Bank transfer / EFT</option>
                                      <option value="card">Card / Stripe / Yoco</option>
                                      <option value="mobile_money">Mobile Money (MoMo / M-Pesa)</option>
                                      <option value="online_link">Payment link / PayFast</option>
                                      <option value="wire_swift">SWIFT / International wire</option>
                                      <option value="cash">Cash</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                      Reference
                                    </label>
                                    <input
                                      type="text"
                                      value={payRef}
                                      onChange={(e) => setPayRef(e.target.value)}
                                      placeholder="Receipt / EFT ref"
                                      className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                                      Note (optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={payNote}
                                      onChange={(e) => setPayNote(e.target.value)}
                                      placeholder="Optional note"
                                      className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPayingInvoice(null)}
                                    className="px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B473C] rounded-lg cursor-pointer"
                                  >
                                    Save payment
                                  </button>
                                </div>
                              </form>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddCatalogItem}
            className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Item / fee name
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Monthly Retainer"
                className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">SKU</label>
              <input
                type="text"
                value={catSku}
                onChange={(e) => setCatSku(e.target.value)}
                placeholder="FEE-01"
                className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Unit price ({state.config.defaultCurrency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={catPrice}
                onChange={(e) => setCatPrice(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">Cycle</label>
              <select
                value={catCycle}
                onChange={(e) => setCatCycle(e.target.value as BillingCycle)}
                className="w-full px-2.5 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-white"
              >
                {Object.entries(BILLING_CYCLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-[11px] text-[#475569] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={catExempt}
                  onChange={(e) => setCatExempt(e.target.checked)}
                  className="accent-[#0F5C4D]"
                />
                Exempt
              </label>
              <button
                type="submit"
                className="px-3 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#64748B] border-b border-[#E4E7EC]">
                  <th className="py-2.5 px-4 font-medium">SKU</th>
                  <th className="py-2.5 px-4 font-medium">Item</th>
                  <th className="py-2.5 px-4 font-medium">Cycle</th>
                  <th className="py-2.5 px-4 font-medium">Tax rule</th>
                  <th className="py-2.5 px-4 font-medium text-right">Price</th>
                  <th className="py-2.5 px-4 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody>
                {state.config.catalog.map((item) => (
                  <tr key={item.id} className="border-b border-[#F1F5F9] last:border-0">
                    <td className="py-3 px-4 font-mono-num text-[#64748B]">{item.sku}</td>
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{item.name}</td>
                    <td className="py-3 px-4 text-[#475569]">
                      {BILLING_CYCLE_LABELS[item.billingCycle]}
                    </td>
                    <td className="py-3 px-4 text-[#64748B]">
                      {item.taxExempt ? 'Tax exempt' : 'Taxable'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#0F172A]">
                      {formatGlobalMoney(item.unitPrice, state.config.defaultCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          updateEngine((prev) => ({
                            ...prev,
                            config: {
                              ...prev.config,
                              catalog: prev.config.catalog.filter((c) => c.id !== item.id),
                            },
                          }))
                        }
                        className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'taxes' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Global tax regimes</h2>
            <form onSubmit={handleAddTaxRegime} className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={taxLabel}
                onChange={(e) => setTaxLabel(e.target.value)}
                placeholder="e.g. Canada HST (13%)"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
              />
              <input
                type="text"
                value={taxCountry}
                onChange={(e) => setTaxCountry(e.target.value)}
                placeholder="Country / region"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
              />
              <input
                type="number"
                step="0.01"
                min={0}
                max={50}
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                placeholder="Rate %"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md font-mono-num"
              />
              <select
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md bg-white"
              >
                <option value="exclusive">Exclusive (added on top)</option>
                <option value="inclusive">Inclusive (in price)</option>
              </select>
              <input
                type="text"
                value={taxRegLabel}
                onChange={(e) => setTaxRegLabel(e.target.value)}
                placeholder="Reg. label (VAT/GST/TIN)"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-md cursor-pointer"
              >
                Add tax regime
              </button>
            </form>
            <div className="divide-y divide-[#F1F5F9] text-xs">
              {state.config.taxRegimes.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#0F172A]">{r.label}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {r.country} · {r.mode} · {r.registrationLabel}
                    </p>
                  </div>
                  <span className="font-mono-num font-semibold text-[#0F5C4D]">
                    {r.ratePercent}%
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Discounts &amp; scholarships</h2>
            <form onSubmit={handleAddDiscount} className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={discName}
                onChange={(e) => setDiscName(e.target.value)}
                placeholder="Rule name"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
              />
              <input
                type="text"
                value={discCode}
                onChange={(e) => setDiscCode(e.target.value)}
                placeholder="Code (e.g. EARLY10)"
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md"
              />
              <select
                value={discType}
                onChange={(e) => setDiscType(e.target.value as 'percent' | 'fixed')}
                className="px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md bg-white"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed amount</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={discValue}
                  onChange={(e) => setDiscValue(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E4E7EC] rounded-md font-mono-num"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-md shrink-0 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>
            <div className="divide-y divide-[#F1F5F9] text-xs">
              {state.config.discountRules.map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#0F172A]">{d.name}</p>
                    <p className="text-[11px] font-mono-num text-[#64748B]">Code: {d.code}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-semibold text-[#0F5C4D]">
                      {d.type === 'percent'
                        ? `${d.value}%`
                        : formatGlobalMoney(d.value, state.config.defaultCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateEngine((prev) => ({
                          ...prev,
                          config: {
                            ...prev.config,
                            discountRules: prev.config.discountRules.filter((x) => x.id !== d.id),
                          },
                        }))
                      }
                      className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <div className="max-w-2xl bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Legal entity &amp; global billing defaults
          </h2>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#334155] mb-1">Legal entity name</label>
              <input
                type="text"
                value={state.config.legalEntityName}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, legalEntityName: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#334155] mb-1">Country / jurisdiction</label>
              <input
                type="text"
                value={state.config.entityCountry}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, entityCountry: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#334155] mb-1">Default currency</label>
              <select
                value={state.config.defaultCurrency}
                onChange={(e) => {
                  const code = e.target.value as GlobalCurrencyCode;
                  setCurrency(code);
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, defaultCurrency: code },
                  }));
                }}
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
              >
                {GLOBAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.region})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#334155] mb-1">
                {state.config.taxRegistrationLabel}
              </label>
              <input
                type="text"
                value={state.config.taxRegistrationNumber}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, taxRegistrationNumber: e.target.value },
                  }))
                }
                placeholder="Tax / VAT / GST registration #"
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#334155] mb-1">Invoice prefix</label>
              <input
                type="text"
                value={state.config.invoicePrefix}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, invoicePrefix: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#334155] mb-1">
                Default payment terms (days)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={state.config.paymentTermsDays}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, paymentTermsDays: Number(e.target.value) || 14 },
                  }))
                }
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-[#334155]">
              <input
                type="checkbox"
                checked={state.config.lateFeeEnabled}
                onChange={(e) =>
                  updateEngine((p) => ({
                    ...p,
                    config: { ...p.config, lateFeeEnabled: e.target.checked },
                  }))
                }
                className="accent-[#0F5C4D]"
              />
              Enable late fee rule
            </label>
            {state.config.lateFeeEnabled && (
              <>
                <span className="text-[#64748B]">
                  Fee %:
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={25}
                    value={state.config.lateFeePercent}
                    onChange={(e) =>
                      updateEngine((p) => ({
                        ...p,
                        config: { ...p.config, lateFeePercent: Number(e.target.value) || 0 },
                      }))
                    }
                    className="ml-1.5 w-16 px-2 py-1 border border-[#E4E7EC] rounded-md font-mono-num"
                  />
                </span>
                <span className="text-[#64748B]">
                  Grace days:
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={state.config.lateFeeGraceDays}
                    onChange={(e) =>
                      updateEngine((p) => ({
                        ...p,
                        config: { ...p.config, lateFeeGraceDays: Number(e.target.value) || 0 },
                      }))
                    }
                    className="ml-1.5 w-16 px-2 py-1 border border-[#E4E7EC] rounded-md font-mono-num"
                  />
                </span>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">
              Bank / SWIFT / Mobile Money / Stripe instructions printed on PDFs
            </label>
            <textarea
              rows={3}
              value={state.config.paymentInstructions}
              onChange={(e) =>
                updateEngine((p) => ({
                  ...p,
                  config: { ...p.config, paymentInstructions: e.target.value },
                }))
              }
              className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg"
            />
          </div>

          <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg text-[11px] text-[#475569] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
            <span>
              <strong>PostgreSQL / AlloyDB ready:</strong> Monetary lines use explicit ISO 4217
              currency codes, exact rounding, immutable payment records, and tenant-scoped IDs so
              this ledger maps directly onto <code>NUMERIC(14,2)</code> columns when you move to
              Cloud SQL PostgreSQL or AlloyDB.
            </span>
          </div>
        </div>
      )}
      {tab === 'cloudmode' && (
        <PaymentEngineView
          defaultCurrency={state.config.defaultCurrency}
          defaultMerchantName={state.config.legalEntityName}
          invoices={state.invoices}
          initialInvoice={qrInvoice}
          onClearInitialInvoice={() => setQrInvoice(null)}
          onSyncPaidToInvoice={handleSyncCloudModePayment}
          onNotify={onNotify}
        />
      )}
      {tab === 'reminders' && <AutoRemindersPanel onNotify={onNotify} />}
    </div>
  );
}
