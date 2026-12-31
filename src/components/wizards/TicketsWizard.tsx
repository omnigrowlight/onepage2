import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../../data/countryConfig';
import { uid } from '../../store/storage';
import type { OmniGrowData, SalonService, WorkspaceTab } from '../../types/omnigrow';
import { WizardFrame } from './WizardFrame';
import { INPUT_CLS, LABEL_CLS } from './wizardUtils';

interface TicketsWizardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onBackToHub: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

const STARTER_TIERS = [
  { name: 'General admission', price: 150, zone: 'Main floor' },
  { name: 'VIP pass', price: 450, zone: 'Front section' },
  { name: 'Early bird ticket', price: 100, zone: 'Main floor' },
];

export const TicketsWizard: React.FC<TicketsWizardProps> = ({
  data,
  onUpdateData,
  onBackToHub,
  onNavigate,
  onNotify,
}) => {
  const [step, setStep] = useState(0);
  const { settings } = data;
  const currencyCode = settings.country === 'UG' ? 'UGX' : 'ZAR';
  const ticketTiers = (data.services ?? []).filter((s) => s.fulfillmentKind === 'event');

  const [tName, setTName] = useState('');
  const [tPrice, setTPrice] = useState('');
  const [tDeposit, setTDeposit] = useState('0');
  const [tVenue, setTVenue] = useState('');
  const [tZone, setTZone] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pendingTicketBookings = (data.bookings ?? []).filter(
    (b) =>
      b.depositStatus !== 'paid' &&
      (b.serviceName.toLowerCase().includes('ticket') ||
        b.serviceName.toLowerCase().includes('pass') ||
        ticketTiers.some((t) => t.id === b.serviceId))
  ).length;

  const copyLink = (key: string, hash: string, label: string) => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    onNotify(`Copied ${label}.`);
  };

  const addTicket = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tName.trim();
    if (!clean) {
      onNotify('Enter a ticket tier name.');
      return;
    }
    const created: SalonService = {
      id: uid('svc'),
      name: clean,
      durationMinutes: 120,
      price: Math.max(0, Number(tPrice) || 0),
      depositAmount: Math.max(0, Number(tDeposit) || 0),
      fulfillmentKind: 'event',
      eventVenue: tVenue.trim() || undefined,
      eventZone: tZone.trim() || undefined,
    };
    onUpdateData((prev) => ({ ...prev, services: [...prev.services, created] }));
    setTName('');
    setTPrice('');
    setTDeposit('0');
    setTZone('');
    onNotify(`Added "${clean}" ticket tier.`);
  };

  const addStarterSet = () => {
    onUpdateData((prev) => {
      const existingNames = new Set(prev.services.map((s) => s.name.toLowerCase()));
      const additions: SalonService[] = STARTER_TIERS.filter(
        (t) => !existingNames.has(t.name.toLowerCase())
      ).map((t) => ({
        id: uid('svc'),
        name: t.name,
        durationMinutes: 120,
        price: t.price,
        depositAmount: 0,
        fulfillmentKind: 'event',
        eventZone: t.zone,
      }));
      return { ...prev, services: [...prev.services, ...additions] };
    });
    onNotify('Added starter ticket tiers.');
  };

  const updateTier = (id: string, patch: Partial<SalonService>) => {
    onUpdateData((prev) => ({
      ...prev,
      services: prev.services.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const steps = [
    {
      id: 'ticket-tiers',
      label: 'Ticket tiers',
      title: 'Create your ticket types',
      description:
        'Add General, VIP, Early Bird, or Table tickets. Every tier listed here issues a unique scannable QR ticket after payment.',
      complete: ticketTiers.length > 0,
    },
    {
      id: 'ticket-pricing',
      label: 'Prices & zones',
      title: 'Adjust prices, deposits & seating',
      description:
        'Fine-tune pricing, optional deposits, venue name, and seating zones in one table—no need to open another screen.',
      complete: ticketTiers.length > 0,
    },
    {
      id: 'ticket-qr',
      label: 'QR & check-in',
      title: 'Verify payments & scan at the door',
      description:
        'Paid orders generate random, unguessable QR codes customers can view in their portal. Staff approve pending orders in one click.',
      complete: true,
    },
    {
      id: 'ticket-share',
      label: 'Sell & share',
      title: 'Send buyers straight to checkout',
      description:
        'Share your checkout page to sell tickets online, or share the Customer Portal where buyers find their issued QR codes.',
      complete: ticketTiers.length > 0,
    },
  ];

  const holdPolicy = settings.calendarHoldPolicy ?? 'approved_or_paid';

  return (
    <WizardFrame
      groupLabel="Sell & engage · Tickets"
      title="Tickets & QR check-in wizard"
      steps={steps}
      activeStep={step}
      onSelectStep={setStep}
      onBackToHub={onBackToHub}
      onFinish={() => onNavigate('crm')}
      finishLabel="Open Approvals inbox"
    >
      {step === 0 && (
        <div className="space-y-6">
          <form
            onSubmit={addTicket}
            className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-6 border-b border-[#E4E7EC]"
          >
            <div>
              <label htmlFor="tk-name" className={LABEL_CLS}>
                Ticket tier name
              </label>
              <input
                id="tk-name"
                type="text"
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="e.g. General Admission"
                className={INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tk-price" className={LABEL_CLS}>
                  Price ({currencyCode})
                </label>
                <input
                  id="tk-price"
                  type="number"
                  min={0}
                  value={tPrice}
                  onChange={(e) => setTPrice(e.target.value)}
                  placeholder="150"
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="tk-dep" className={LABEL_CLS}>
                  Deposit ({currencyCode})
                </label>
                <input
                  id="tk-dep"
                  type="number"
                  min={0}
                  value={tDeposit}
                  onChange={(e) => setTDeposit(e.target.value)}
                  placeholder="0"
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="tk-venue" className={LABEL_CLS}>
                Venue (optional)
              </label>
              <input
                id="tk-venue"
                type="text"
                value={tVenue}
                onChange={(e) => setTVenue(e.target.value)}
                placeholder="e.g. Grand Hall"
                className={INPUT_CLS}
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="tk-zone" className={LABEL_CLS}>
                  Section / zone (optional)
                </label>
                <input
                  id="tk-zone"
                  type="text"
                  value={tZone}
                  onChange={(e) => setTZone(e.target.value)}
                  placeholder="e.g. VIP Lounge"
                  className={INPUT_CLS}
                />
              </div>
              <button
                type="submit"
                className="h-10 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add tier
              </button>
            </div>
          </form>

          {ticketTiers.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-sm text-[#64748B]">
                No ticket tiers configured yet. Add one above or load 3 starter tiers.
              </p>
              <button
                type="button"
                onClick={addStarterSet}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
              >
                Add starter tiers
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
              {ticketTiers.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{t.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {[t.eventVenue, t.eventZone, 'QR ticket fulfillment'].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                      {formatMoney(t.price, settings.country)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData((prev) => ({
                          ...prev,
                          services: prev.services.filter((x) => x.id !== t.id),
                        }))
                      }
                      aria-label={`Remove ${t.name}`}
                      className="p-2 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {ticketTiers.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              Go back to Step 1 to add at least one ticket tier first.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-b border-[#E4E7EC]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 pr-4">Ticket tier</th>
                    <th className="py-2.5 px-3">Price ({currencyCode})</th>
                    <th className="py-2.5 px-3">Deposit</th>
                    <th className="py-2.5 pl-3">Venue / Zone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {ticketTiers.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 font-medium text-[#0F172A]">{t.name}</td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          value={t.price}
                          onChange={(e) =>
                            updateTier(t.id, { price: Math.max(0, Number(e.target.value) || 0) })
                          }
                          aria-label={`Price for ${t.name}`}
                          className="w-28 h-9 px-2.5 border border-[#D0D5DD] rounded-lg font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          value={t.depositAmount}
                          onChange={(e) =>
                            updateTier(t.id, {
                              depositAmount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          aria-label={`Deposit for ${t.name}`}
                          className="w-24 h-9 px-2.5 border border-[#D0D5DD] rounded-lg font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-3 pl-3">
                        <input
                          type="text"
                          value={t.eventZone ?? ''}
                          onChange={(e) => updateTier(t.id, { eventZone: e.target.value })}
                          placeholder="Main floor"
                          aria-label={`Zone for ${t.name}`}
                          className="w-40 h-9 px-2.5 border border-[#D0D5DD] rounded-lg text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[#E4E7EC]">
            <div>
              <p className="text-xs text-[#64748B]">Active ticket tiers</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A] mt-0.5">
                {ticketTiers.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Pending ticket orders</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A] mt-0.5">
                {pendingTicketBookings}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-lg">
              <p className="text-sm font-semibold text-[#0F172A]">
                Require payment approval before issuing QR ticket
              </p>
              <p className="text-xs text-[#475569] mt-0.5">
                When enabled, unpaid ticket orders stay pending in Approvals until staff verify payment and generate the real QR code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = holdPolicy === 'approved_or_paid' ? 'immediate' : 'approved_or_paid';
                onUpdateData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, calendarHoldPolicy: next },
                }));
                onNotify(
                  next === 'approved_or_paid'
                    ? 'QR tickets now wait for staff payment approval.'
                    : 'Orders reserve seats immediately.'
                );
              }}
              className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg border cursor-pointer shrink-0 ${
                holdPolicy === 'approved_or_paid'
                  ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                  : 'bg-white text-[#334155] border-[#D0D5DD]'
              }`}
            >
              {holdPolicy === 'approved_or_paid' ? 'Approval required' : 'Immediate hold'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('crm')}
              className="min-h-[40px] px-4 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Review pending approvals
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="min-h-[40px] px-4 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Open ticket forms &amp; door check-in
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
          {[
            {
              key: 'checkout',
              title: 'One-Page Ticket Checkout',
              desc: 'Customers pick a ticket tier, apply promo codes, and submit payment.',
              hash: `#/checkout/${encodeURIComponent(settings.slug)}`,
            },
            {
              key: 'portal',
              title: 'Customer Portal (QR Tickets)',
              desc: 'Signed-in buyers open and show their issued QR tickets at the door.',
              hash: `#/portal/customer?tenant=${encodeURIComponent(settings.slug)}`,
            },
            {
              key: 'intake',
              title: 'Public Booking & Event Form',
              desc: 'Direct form link for WhatsApp broadcasts and Instagram bio.',
              hash: `#/intake/${encodeURIComponent(settings.slug)}`,
            },
          ].map((item) => (
            <div key={item.key} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{item.title}</p>
                <p className="text-xs text-[#64748B]">{item.desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={item.hash}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] border border-[#D0D5DD] rounded-lg hover:border-[#0F5C4D]"
                >
                  Open <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => copyLink(item.key, item.hash, item.title)}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                >
                  {copiedKey === item.key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === item.key ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </WizardFrame>
  );
};
