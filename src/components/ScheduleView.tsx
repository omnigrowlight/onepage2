import React, { useMemo, useState } from 'react';
import { Coins, ExternalLink, Users } from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl, formatMoney } from '../data/countryConfig';
import { getSectorCopy } from '../data/sectorCopy';
import { todayIso } from '../store/storage';
import type { PendingLedgerDraft } from '../types/customerLedger';
import type { OmniGrowData, WorkspaceTab } from '../types/omnigrow';

interface ScheduleViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onSendToLedger?: (draft: PendingLedgerDraft) => void;
  onNotify: (msg: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  onUpdateData,
  onNavigate,
  onSendToLedger,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const copy = getSectorCopy(settings);
  const [staffFilter, setStaffFilter] = useState('all');

  const sortedBookings = useMemo(() => {
    return data.bookings
      .filter((b) => staffFilter === 'all' || b.staffId === staffFilter)
      .slice()
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [data.bookings, staffFilter]);

  const confirmBooking = (bookingId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              stage: b.stage === 'booked' ? 'confirmed' : b.stage,
              confirmationSentAt: todayIso(0),
            }
          : b
      ),
    }));
    onNotify(`${copy.recordLabel} confirmed.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {copy.scheduleSubheading} · {data.staff.length} {copy.resourcePlural.toLowerCase()}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            {copy.scheduleHeading}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('intake')}
          className="px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copy.newBookingButtonLabel}
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setStaffFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
            staffFilter === 'all' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
          }`}
        >
          All {copy.resourcePlural.toLowerCase()}
        </button>
        {data.staff.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setStaffFilter(st.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              staffFilter === st.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
            }`}
          >
            {st.name}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-x-auto">
        {sortedBookings.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#64748B]">No {copy.scheduleHeading.toLowerCase()} scheduled yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
            >
              Take first {copy.recordLabel.toLowerCase()}
            </button>
          </div>
        ) : (
          <table className="w-full text-sm border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                <th className="py-3 px-4">Date(s) &amp; time</th>
                <th className="py-3 px-4">{copy.customerLabel}</th>
                <th className="py-3 px-4">{copy.offeringLabel}</th>
                <th className="py-3 px-4">{copy.resourceLabel}</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total / Deposit</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {sortedBookings.map((b) => {
                const client = data.clients.find((c) => c.id === b.clientId);
                const isMulti = Boolean(b.endDate && b.endDate > b.date);
                const isGroup = Boolean((b.partySize ?? 1) > 1 || b.groupName);
                const dateLabel = isMulti
                  ? `${b.date} → ${b.endDate}`
                  : `${b.date} · ${b.time}`;
                return (
                  <tr key={b.id} className="hover:bg-[#F7F8FA]">
                    <td className="py-3 px-4 font-mono-num text-[#0F172A]">
                      <div>{dateLabel}</div>
                      {isMulti && (
                        <div className="text-[11px] text-[#64748B]">
                          {b.durationDays || 1}{' '}
                          {(b.durationDays || 1) === 1 ? copy.durationUnitSingular : copy.durationUnitPlural} · Check-in {b.time}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A] flex items-center gap-1.5 flex-wrap">
                        <span>{client?.fullName}</span>
                        {isGroup && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EAF3F1] text-[#0F5C4D] text-[10px] font-semibold">
                            <Users className="w-3 h-3" />
                            {b.partySize ?? 1}
                            {b.groupName ? ` · ${b.groupName}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-xs text-[#64748B]">{client?.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-[#475569]">{b.serviceName}</td>
                    <td className="py-3 px-4 text-[#475569]">{b.staffName}</td>
                    <td className="py-3 px-4 capitalize text-[#0F172A]">{b.stage}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs">
                      <div className="font-semibold text-[#0F172A]">
                        {formatMoney(b.price, settings.country)}
                      </div>
                      {b.depositStatus === 'paid' ? (
                        <span className="text-[#15803D] font-medium">Deposit paid</span>
                      ) : b.depositStatus === 'requested' ? (
                        <span className="text-[#B45309] font-medium">
                          {formatMoney(b.depositRequired, settings.country)} due
                        </span>
                      ) : (
                        <span className="text-[#64748B]">No deposit</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {b.stage === 'booked' && (
                          <button
                            type="button"
                            onClick={() => confirmBooking(b.id)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {onSendToLedger && client && (
                          <button
                            type="button"
                            onClick={() =>
                              onSendToLedger({
                                source: 'appointment',
                                contactName: client.fullName,
                                contactPhone: client.phone,
                                contactEmail: client.email,
                                contactSourceType: 'client',
                                contactExternalRef: `client:${client.id}`,
                                serviceName: b.serviceName,
                                description: `${b.serviceName} with ${b.staffName} (${dateLabel})`,
                                qty: Math.max(1, isGroup ? b.partySize ?? 1 : 1),
                                unitAmountCents: Math.round(Math.max(0, b.price) * 100),
                                occurredAt: b.date,
                                preferRedeemPack: true,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] border border-[#CBE0DB] rounded-lg cursor-pointer whitespace-nowrap"
                            title="Log usage charge or redeem prepaid session pack"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Usage / pack
                          </button>
                        )}
                        <a
                          href={buildWhatsAppUrl(
                            client?.phone ?? '',
                            `Hi ${client?.fullName}! Reminder for your ${b.serviceName} at ${settings.businessName} on ${dateLabel} with ${b.staffName}${isGroup ? ` (group of ${b.partySize ?? 1})` : ''}.`,
                            profile.phoneCountryCode
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => confirmBooking(b.id)}
                          className="p-1.5 text-[#475569] hover:text-[#0F172A] border border-[#E4E7EC] rounded-lg"
                          title="Send WhatsApp reminder"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
