import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  Award,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileBadge,
  GitBranch,
  IdCard,
  ImagePlus,
  Layers,
  Palette,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  CARD_SECTOR_PRESETS,
  buildPresetTemplate,
  createDefaultCardStudio,
} from '../data/cardStudioPresets';
import { todayIso, uid } from '../store/storage';
import type {
  BorderPatternStyle,
  CardSectorPresetId,
  CardStudioState,
  CredentialFormat,
  CredentialSide,
  IssuedCredential,
} from '../types/cardStudio';
import type { OmniGrowData } from '../types/omnigrow';
import { addDaysIso } from '../utils/availability';
import { exportCredentialPdf } from '../utils/cardStudioPdf';
import { CardPreviewCanvas, useQrDataUrl } from './CardPreviewCanvas';

interface CardStudioViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
  onOpenVerifyLink?: (code: string) => void;
}

type StudioTab = 'design' | 'tiers' | 'registry' | 'workflow';

interface HolderOption {
  key: string;
  label: string;
  type: 'learner' | 'client' | 'staff' | 'booking';
  id: string;
  name: string;
  subline: string;
  phone?: string;
  bookingRef?: string;
}

function formatSeq(prefix: string, seq: number, suffix?: string): string {
  const padded = String(seq).padStart(6, '0');
  return suffix ? `${prefix}-${suffix}-${padded}` : `${prefix}-${padded}`;
}

export const CardStudioView: React.FC<CardStudioViewProps> = ({
  data,
  onUpdateData,
  onNotify,
  onOpenVerifyLink,
}) => {
  const { settings } = data;
  const studio: CardStudioState = useMemo(
    () => data.cardStudio ?? createDefaultCardStudio(settings),
    [data.cardStudio, settings]
  );

  const [tab, setTab] = useState<StudioTab>('design');
  const [format, setFormat] = useState<CredentialFormat>('id_card');
  const [side, setSide] = useState<CredentialSide>('front');
  const [selectedTierId, setSelectedTierId] = useState<string>(studio.tiers[3]?.id ?? studio.tiers[0].id);

  // Build live CRM holder options across learners, clients, staff, and bookings
  const holderOptions: HolderOption[] = useMemo(() => {
    const opts: HolderOption[] = [];
    for (const l of data.learners) {
      const enr = data.enrolments.find((e) => e.learnerId === l.id);
      opts.push({
        key: `learner:${l.id}`,
        label: `${l.fullName} (Learner)`,
        type: 'learner',
        id: l.id,
        name: l.fullName,
        subline: enr?.gradeLabel ?? 'Enrolled Learner',
        phone: l.payerPhone,
      });
    }
    for (const c of data.clients) {
      opts.push({
        key: `client:${c.id}`,
        label: `${c.fullName} (Client / Member)`,
        type: 'client',
        id: c.id,
        name: c.fullName,
        subline: c.email || 'Registered Member',
        phone: c.phone,
      });
    }
    for (const st of data.staff) {
      opts.push({
        key: `staff:${st.id}`,
        label: `${st.name} (Staff)`,
        type: 'staff',
        id: st.id,
        name: st.name,
        subline: st.role || st.chairLabel || 'Team Member',
        phone: st.phone,
      });
    }
    for (const b of data.bookings.slice(0, 12)) {
      const cli = data.clients.find((c) => c.id === b.clientId);
      if (cli) {
        opts.push({
          key: `booking:${b.id}`,
          label: `${cli.fullName} — ${b.serviceName} (${b.date})`,
          type: 'booking',
          id: b.id,
          name: cli.fullName,
          subline: `${b.serviceName} · ${b.date}`,
          phone: cli.phone,
          bookingRef: b.id.slice(-6).toUpperCase(),
        });
      }
    }
    return opts;
  }, [data.learners, data.enrolments, data.clients, data.staff, data.bookings]);

  const defaultHolder = holderOptions[0];
  const [selectedHolderKey, setSelectedHolderKey] = useState<string>(defaultHolder?.key ?? 'custom');
  const [holderName, setHolderName] = useState<string>(defaultHolder?.name ?? 'Amahle Dlamini');
  const [holderSubline, setHolderSubline] = useState<string>(
    defaultHolder?.subline ?? (settings.sector === 'school' ? 'Grade 4A' : 'Active Chapter')
  );
  const [bookingRef, setBookingRef] = useState<string>(defaultHolder?.bookingRef ?? '255');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [issuedAt, setIssuedAt] = useState<string>(todayIso(0));
  const [expiresAt, setExpiresAt] = useState<string>(
    addDaysIso(todayIso(0), studio.automation.defaultValidityDays || 365)
  );
  const [registrySearch, setRegistrySearch] = useState('');
  const [registryFormatFilter, setRegistryFormatFilter] = useState<'all' | CredentialFormat>('all');

  const activeTier =
    studio.tiers.find((t) => t.id === selectedTierId) ?? studio.tiers[0];

  const previewSuffix =
    format === 'certificate' ? 'CERT' : format === 'ticket' ? 'EVT' : format === 'lanyard' ? 'DEL' : '';
  const previewCode = formatSeq(studio.template.idPrefix, studio.sequenceCounter, previewSuffix);
  const verifyUrl = `${window.location.origin}${window.location.pathname}#/verify/${encodeURIComponent(previewCode)}`;
  const qrDataUrl = useQrDataUrl(verifyUrl);

  const patchStudio = (updater: (prev: CardStudioState) => CardStudioState) => {
    onUpdateData((prev) => {
      const current = prev.cardStudio ?? createDefaultCardStudio(prev.settings);
      return { ...prev, cardStudio: updater(current) };
    });
  };

  const handleApplySectorPreset = (presetId: CardSectorPresetId) => {
    const nextTpl = buildPresetTemplate(presetId, settings);
    patchStudio((prev) => ({
      ...prev,
      template: { ...nextTpl, logoDataUrl: prev.template.logoDataUrl },
    }));
    const presetLabel = CARD_SECTOR_PRESETS.find((p) => p.id === presetId)?.label ?? presetId;
    onNotify(`Applied "${presetLabel}" card & certificate template.`);
  };

  const handlePickHolder = (key: string) => {
    setSelectedHolderKey(key);
    const found = holderOptions.find((o) => o.key === key);
    if (found) {
      setHolderName(found.name);
      setHolderSubline(found.subline);
      if (found.bookingRef) setBookingRef(found.bookingRef);
    }
  };

  const handleImageFile = (
    file: File | undefined,
    target: 'photo' | 'logo'
  ) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('Please choose an image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? '');
      if (target === 'photo') setPhotoDataUrl(url);
      else {
        patchStudio((prev) => ({
          ...prev,
          template: { ...prev.template, logoDataUrl: url },
        }));
      }
      onNotify(target === 'photo' ? 'Holder photo updated.' : 'Organization logo updated.');
    };
    reader.readAsDataURL(file);
  };

  const handleIssueCurrent = () => {
    if (!holderName.trim()) {
      onNotify('Enter a holder name before issuing.');
      return;
    }
    const nowIso = new Date().toISOString();
    const matchedHolder = holderOptions.find((o) => o.key === selectedHolderKey);
    const pointsToAward =
      studio.automation.awardLoyaltyPoints ? activeTier.bonusPoints : 0;

    let issuedCode = previewCode;

    onUpdateData((prev) => {
      const current = prev.cardStudio ?? createDefaultCardStudio(prev.settings);
      const code = formatSeq(current.template.idPrefix, current.sequenceCounter, previewSuffix);
      issuedCode = code;

      const record: IssuedCredential = {
        id: uid('crd'),
        format,
        code,
        holderName: holderName.trim(),
        holderRoleOrChapter: holderSubline.trim(),
        holderPhone: matchedHolder?.phone,
        linkedRecordType: matchedHolder?.type ?? 'custom',
        linkedRecordId: matchedHolder?.id,
        tierId: activeTier.id,
        tierLabel: activeTier.label,
        issuedAt,
        expiresAt: format === 'ticket' ? undefined : expiresAt,
        bookingRef: format === 'ticket' ? bookingRef : undefined,
        eventTitle: current.template.eventTitle,
        eventDateRange: current.template.eventDateRange,
        eventVenue: current.template.eventVenue,
        photoDataUrl: photoDataUrl || undefined,
        status: 'active',
        loyaltyPointsAwarded: pointsToAward,
        createdAt: nowIso,
      };

      // Award loyalty points to Rewards ledger when enabled and rewards module exists
      const nextRewards =
        pointsToAward > 0 && prev.rewards
          ? {
              ...prev.rewards,
              ledger: [
                {
                  id: uid('rwd'),
                  type: 'points_earn' as const,
                  customerName: record.holderName,
                  label: `Auto-awarded for ${record.tierLabel} credential (${code})`,
                  amount: pointsToAward,
                  unit: 'points' as const,
                  createdAt: nowIso,
                },
                ...prev.rewards.ledger,
              ],
            }
          : prev.rewards;

      return {
        ...prev,
        cardStudio: {
          ...current,
          sequenceCounter: current.sequenceCounter + 1,
          issued: [record, ...current.issued],
        },
        rewards: nextRewards,
      };
    });

    onNotify(
      `Issued ${issuedCode} for ${holderName.trim()}${
        pointsToAward > 0 ? ` (+${pointsToAward} loyalty pts)` : ''
      }.`
    );
  };

  const handleBulkIssuePaid = () => {
    const nowIso = new Date().toISOString();
    let createdCount = 0;

    onUpdateData((prev) => {
      const current = prev.cardStudio ?? createDefaultCardStudio(prev.settings);
      let seq = current.sequenceCounter;
      const newCreds: IssuedCredential[] = [];
      const existingNames = new Set(
        current.issued.filter((i) => i.format === 'id_card').map((i) => i.holderName.toLowerCase())
      );

      // Paid learners from invoices
      for (const inv of prev.invoices) {
        const paid = inv.payments.reduce((s, p) => s + p.amount, 0);
        if (paid <= 0) continue;
        const learner = prev.learners.find((l) => l.id === inv.learnerId);
        if (!learner || existingNames.has(learner.fullName.toLowerCase())) continue;
        existingNames.add(learner.fullName.toLowerCase());
        const enr = prev.enrolments.find((e) => e.learnerId === learner.id);
        newCreds.push({
          id: uid('crd'),
          format: 'id_card',
          code: formatSeq(current.template.idPrefix, seq++),
          holderName: learner.fullName,
          holderRoleOrChapter: enr?.gradeLabel ?? 'Active Learner',
          holderPhone: learner.payerPhone,
          linkedRecordType: 'learner',
          linkedRecordId: learner.id,
          tierId: activeTier.id,
          tierLabel: activeTier.label,
          issuedAt: todayIso(0),
          expiresAt: addDaysIso(todayIso(0), current.automation.defaultValidityDays || 365),
          status: 'active',
          loyaltyPointsAwarded: current.automation.awardLoyaltyPoints ? activeTier.bonusPoints : 0,
          createdAt: nowIso,
        });
        createdCount++;
      }

      // Paid clients from bookings
      for (const b of prev.bookings) {
        const paid = b.payments.reduce((s, p) => s + p.amount, 0);
        if (paid <= 0 && b.depositStatus !== 'paid') continue;
        const cli = prev.clients.find((c) => c.id === b.clientId);
        if (!cli || existingNames.has(cli.fullName.toLowerCase())) continue;
        existingNames.add(cli.fullName.toLowerCase());
        newCreds.push({
          id: uid('crd'),
          format: 'id_card',
          code: formatSeq(current.template.idPrefix, seq++),
          holderName: cli.fullName,
          holderRoleOrChapter: b.serviceName,
          holderPhone: cli.phone,
          linkedRecordType: 'client',
          linkedRecordId: cli.id,
          tierId: activeTier.id,
          tierLabel: activeTier.label,
          issuedAt: todayIso(0),
          expiresAt: addDaysIso(todayIso(0), current.automation.defaultValidityDays || 365),
          status: 'active',
          loyaltyPointsAwarded: current.automation.awardLoyaltyPoints ? activeTier.bonusPoints : 0,
          createdAt: nowIso,
        });
        createdCount++;
      }

      if (newCreds.length === 0) return prev;
      return {
        ...prev,
        cardStudio: {
          ...current,
          sequenceCounter: seq,
          issued: [...newCreds, ...current.issued],
        },
      };
    });

    if (createdCount > 0) {
      onNotify(`Auto-issued ${createdCount} new ID card${createdCount === 1 ? '' : 's'} for verified paid records.`);
    } else {
      onNotify('All paid learners and clients already have active ID cards.');
    }
  };

  const handleDownloadPdf = async (override?: {
    format: CredentialFormat;
    side?: CredentialSide;
    holderName: string;
    holderSubline: string;
    code: string;
    issuedAt: string;
    expiresAt?: string;
    bookingRef?: string;
    tierId: string;
  }) => {
    const targetTier =
      (override && studio.tiers.find((t) => t.id === override.tierId)) || activeTier;
    try {
      await exportCredentialPdf({
        format: override?.format ?? format,
        side: override?.side ?? side,
        businessName: settings.businessName,
        holderName: override?.holderName ?? holderName,
        holderSubline: override?.holderSubline ?? holderSubline,
        code: override?.code ?? previewCode,
        issuedAt: override?.issuedAt ?? issuedAt,
        expiresAt: override?.expiresAt ?? expiresAt,
        bookingId: override?.bookingRef ?? bookingRef,
        template: studio.template,
        tier: targetTier,
        qrDataUrl,
      });
      onNotify('Downloaded print-ready PDF.');
    } catch {
      onNotify('Could not generate PDF. Try the Print button instead.');
    }
  };

  const filteredIssued = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    return studio.issued.filter((item) => {
      if (registryFormatFilter !== 'all' && item.format !== registryFormatFilter) return false;
      if (!q) return true;
      return (
        item.holderName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.tierLabel.toLowerCase().includes(q)
      );
    });
  }, [studio.issued, registrySearch, registryFormatFilter]);

  const paidRecordsCount = useMemo(() => {
    const paidInvoices = data.invoices.filter((i) => i.payments.reduce((s, p) => s + p.amount, 0) > 0).length;
    const paidBookings = data.bookings.filter(
      (b) => b.depositStatus === 'paid' || b.payments.reduce((s, p) => s + p.amount, 0) > 0
    ).length;
    return paidInvoices + paidBookings;
  }, [data.invoices, data.bookings]);

  return (
    <div className="space-y-6">
      {/* Header + Sector Preset Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            Credential &amp; design studio · Works across all sectors
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Card, certificate &amp; ticket studio
          </h1>
          <p className="text-sm text-[#475569]">
            Design front &amp; back ID cards, A4 certificates, event e-tickets, and lanyard badges with live QR verification and tier color themes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-[#475569] bg-white border border-[#E4E7EC] rounded-lg px-3 py-2">
            <Layers className="w-3.5 h-3.5 text-[#0F5C4D]" />
            <span>Sector preset:</span>
            <select
              value={studio.template.presetId}
              onChange={(e) => handleApplySectorPreset(e.target.value as CardSectorPresetId)}
              className="font-semibold text-[#0F172A] bg-transparent focus:outline-none cursor-pointer"
            >
              {CARD_SECTOR_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={handleBulkIssuePaid}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-issue paid ({paidRecordsCount})
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E4E7EC] gap-1 overflow-x-auto no-print">
        {(
          [
            { id: 'design', label: 'Design studio', icon: IdCard },
            { id: 'tiers', label: `Tier colors (${studio.tiers.length})`, icon: Palette },
            { id: 'registry', label: `Issued registry (${studio.issued.length})`, icon: ShieldCheck },
            { id: 'workflow', label: 'Automation flow', icon: GitBranch },
          ] as { id: StudioTab; label: string; icon: React.ElementType }[]
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                tab === t.id
                  ? 'border-[#0F5C4D] text-[#0F5C4D]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DESIGN STUDIO */}
      {tab === 'design' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left editor controls */}
          <div className="xl:col-span-5 bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-5 no-print">
            {/* Format selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#0F172A]">Credential format</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(
                  [
                    { f: 'id_card', s: 'front', label: 'ID Front', icon: IdCard },
                    { f: 'id_card', s: 'back', label: 'ID Back', icon: CreditCard },
                    { f: 'certificate', s: 'front', label: 'Certificate', icon: Award },
                    { f: 'ticket', s: 'front', label: 'E-Ticket', icon: Ticket },
                    { f: 'lanyard', s: 'front', label: 'Lanyard Badge', icon: FileBadge },
                  ] as { f: CredentialFormat; s: CredentialSide; label: string; icon: React.ElementType }[]
                ).map((item) => {
                  const Icon = item.icon;
                  const active = format === item.f && side === item.s;
                  return (
                    <button
                      key={`${item.f}-${item.s}`}
                      type="button"
                      onClick={() => {
                        setFormat(item.f);
                        setSide(item.s);
                      }}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                          : 'bg-white border-[#E4E7EC] text-[#475569] hover:border-[#94A3B8]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Holder data source */}
            <div className="space-y-3 pt-3 border-t border-[#E4E7EC]">
              <p className="text-xs font-semibold text-[#0F172A]">Holder details (linked to CRM)</p>
              {holderOptions.length > 0 && (
                <select
                  value={selectedHolderKey}
                  onChange={(e) => handlePickHolder(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                >
                  {holderOptions.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                  <option value="custom">Custom / Manual entry</option>
                </select>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#64748B] mb-1">Full name</label>
                  <input
                    type="text"
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[#64748B] mb-1">Chapter / Class / Role</label>
                  <input
                    type="text"
                    value={holderSubline}
                    onChange={(e) => setHolderSubline(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#64748B] mb-1">Issued date</label>
                  <input
                    type="date"
                    value={issuedAt}
                    onChange={(e) => setIssuedAt(e.target.value)}
                    className="w-full px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                {format !== 'ticket' ? (
                  <div>
                    <label className="block text-[#64748B] mb-1">Expiry date</label>
                    <input
                      type="date"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[#64748B] mb-1">Booking ID</label>
                    <input
                      type="text"
                      value={bookingRef}
                      onChange={(e) => setBookingRef(e.target.value)}
                      className="w-full px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Photo & logo upload */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="px-3 py-2 border border-dashed border-[#CBD5E1] hover:border-[#0F5C4D] rounded-lg inline-flex items-center justify-center gap-1.5 text-[#475569] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  {photoDataUrl ? 'Change photo' : 'Upload photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageFile(e.target.files?.[0], 'photo')}
                  />
                </label>
                <label className="px-3 py-2 border border-dashed border-[#CBD5E1] hover:border-[#0F5C4D] rounded-lg inline-flex items-center justify-center gap-1.5 text-[#475569] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  {studio.template.logoDataUrl ? 'Change logo' : 'Upload logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageFile(e.target.files?.[0], 'logo')}
                  />
                </label>
              </div>
            </div>

            {/* Tier color swatches */}
            <div className="space-y-2 pt-3 border-t border-[#E4E7EC]">
              <label className="block text-xs font-semibold text-[#0F172A]">Tier &amp; card color</label>
              <div className="grid grid-cols-3 gap-1.5">
                {studio.tiers.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                      selectedTierId === tier.id
                        ? 'border-[#0F172A] ring-1 ring-[#0F172A]'
                        : 'border-[#E4E7EC] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div
                      className="h-4 w-full rounded-sm mb-1"
                      style={{
                        background: `linear-gradient(90deg, ${tier.primaryHex}, ${tier.accentHex})`,
                      }}
                    />
                    <p className="text-[10px] font-semibold text-[#0F172A] truncate">{tier.label}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Format-specific copy fields */}
            <div className="space-y-3 pt-3 border-t border-[#E4E7EC] text-xs">
              <div>
                <label className="block text-[#64748B] mb-1">ID code prefix</label>
                <input
                  type="text"
                  value={studio.template.idPrefix}
                  onChange={(e) =>
                    patchStudio((prev) => ({
                      ...prev,
                      template: { ...prev.template, idPrefix: e.target.value.toUpperCase() },
                    }))
                  }
                  className="w-full px-3 py-2 font-mono-num uppercase border border-[#E4E7EC] rounded-lg"
                />
              </div>

              {format === 'id_card' && side === 'front' && (
                <div>
                  <label className="block text-[#64748B] mb-1">Card heading</label>
                  <input
                    type="text"
                    value={studio.template.idCardHeading}
                    onChange={(e) =>
                      patchStudio((prev) => ({
                        ...prev,
                        template: { ...prev.template, idCardHeading: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              )}

              {format === 'id_card' && side === 'back' && (
                <>
                  <div>
                    <label className="block text-[#64748B] mb-1">Organization tagline</label>
                    <input
                      type="text"
                      value={studio.template.organizationTagline}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          template: { ...prev.template, organizationTagline: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[#64748B] mb-1">Benefits (one per line)</label>
                    <textarea
                      rows={4}
                      value={studio.template.benefitsList.join('\n')}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          template: {
                            ...prev.template,
                            benefitsList: e.target.value.split('\n').filter(Boolean),
                          },
                        }))
                      }
                      className="w-full p-2.5 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                </>
              )}

              {format === 'certificate' && (
                <>
                  <div>
                    <label className="block text-[#64748B] mb-1">Certificate heading</label>
                    <input
                      type="text"
                      value={studio.template.certificateHeading}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          template: { ...prev.template, certificateHeading: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[#64748B] mb-1">Border style</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['geometric', 'classic', 'minimal'] as BorderPatternStyle[]).map((bp) => (
                        <button
                          key={bp}
                          type="button"
                          onClick={() =>
                            patchStudio((prev) => ({
                              ...prev,
                              template: { ...prev.template, borderPattern: bp },
                            }))
                          }
                          className={`px-2 py-1.5 rounded-md border capitalize cursor-pointer ${
                            studio.template.borderPattern === bp
                              ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                              : 'border-[#E4E7EC] text-[#475569]'
                          }`}
                        >
                          {bp}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[#64748B] mb-1">Citation text</label>
                    <textarea
                      rows={3}
                      value={studio.template.certificateCitation}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          template: { ...prev.template, certificateCitation: e.target.value },
                        }))
                      }
                      className="w-full p-2.5 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#64748B] mb-1">Signatory name</label>
                      <input
                        type="text"
                        value={studio.template.signatoryName}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            template: { ...prev.template, signatoryName: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#64748B] mb-1">Title</label>
                      <input
                        type="text"
                        value={studio.template.signatoryTitle}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            template: { ...prev.template, signatoryTitle: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}

              {(format === 'ticket' || format === 'lanyard') && (
                <>
                  <div>
                    <label className="block text-[#64748B] mb-1">Event / Programme title</label>
                    <input
                      type="text"
                      value={studio.template.eventTitle}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          template: { ...prev.template, eventTitle: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#64748B] mb-1">Date / Schedule</label>
                      <input
                        type="text"
                        value={studio.template.eventDateRange}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            template: { ...prev.template, eventDateRange: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#64748B] mb-1">Venue / Campus</label>
                      <input
                        type="text"
                        value={studio.template.eventVenue}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            template: { ...prev.template, eventVenue: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right live preview stage */}
          <div className="xl:col-span-7 space-y-4 xl:sticky xl:top-6">
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E4E7EC] no-print">
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Live print-ready preview
                  </p>
                  <p className="text-[11px] text-[#64748B] font-mono-num">
                    Next code: {previewCode} · Tier: {activeTier.label} ({activeTier.discountPercent}% off, +{activeTier.bonusPoints} pts)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf()}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleIssueCurrent}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Issue &amp; save
                  </button>
                </div>
              </div>

              <div className="py-4 bg-[#F7F8FA] rounded-xl px-4 border border-[#E4E7EC]">
                <CardPreviewCanvas
                  format={format}
                  side={side}
                  businessName={settings.businessName}
                  holderName={holderName}
                  holderSubline={holderSubline}
                  holderSublineLabel={
                    studio.template.presetId === 'education'
                      ? 'Class / Grade'
                      : studio.template.presetId === 'membership'
                      ? 'Chapter'
                      : 'Role / Unit'
                  }
                  code={previewCode}
                  issuedAt={issuedAt}
                  expiresAt={expiresAt}
                  bookingId={bookingRef}
                  photoDataUrl={photoDataUrl}
                  template={studio.template}
                  tier={activeTier}
                  qrDataUrl={qrDataUrl}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] no-print">
                <span className="inline-flex items-center gap-1.5 font-mono-num">
                  <QrCode className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  QR links to #/verify/{previewCode}
                </span>
                {onOpenVerifyLink && (
                  <button
                    type="button"
                    onClick={() => {
                      const exists = studio.issued.some((i) => i.code === previewCode);
                      if (!exists) {
                        onNotify('Click "Issue & save" first so this code appears in the verification registry.');
                        return;
                      }
                      onOpenVerifyLink(previewCode);
                    }}
                    className="text-[#0F5C4D] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    Test verify page
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TIER COLORS */}
      {tab === 'tiers' && (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Credential tier colors &amp; rewards
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Customize labels, metallic swatch themes, member discounts, and auto-awarded loyalty points across all 6 tiers.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {studio.tiers.map((tier) => (
              <div
                key={tier.id}
                className="border border-[#E4E7EC] rounded-xl p-4 space-y-3 bg-[#F7F8FA]/50"
              >
                <div
                  className="h-14 rounded-lg px-4 flex items-center justify-between text-white shadow-xs"
                  style={{
                    background: `linear-gradient(125deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
                    borderBottom: `3px solid ${tier.accentHex}`,
                  }}
                >
                  <span className="font-display text-sm font-bold truncate">
                    {settings.businessName}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-90">
                    {tier.colorName}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="block text-[#64748B] mb-1">Tier display label</label>
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) =>
                        patchStudio((prev) => ({
                          ...prev,
                          tiers: prev.tiers.map((t) =>
                            t.id === tier.id ? { ...t, label: e.target.value } : t
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-lg font-medium"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#64748B] mb-1">Discount %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={tier.discountPercent}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            tiers: prev.tiers.map((t) =>
                              t.id === tier.id
                                ? { ...t, discountPercent: Math.max(0, Number(e.target.value) || 0) }
                                : t
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[#64748B] mb-1">Bonus points</label>
                      <input
                        type="number"
                        min={0}
                        value={tier.bonusPoints}
                        onChange={(e) =>
                          patchStudio((prev) => ({
                            ...prev,
                            tiers: prev.tiers.map((t) =>
                              t.id === tier.id
                                ? { ...t, bonusPoints: Math.max(0, Number(e.target.value) || 0) }
                                : t
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTierId(tier.id);
                      setTab('design');
                    }}
                    className="w-full py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                  >
                    Preview in studio
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ISSUED REGISTRY */}
      {tab === 'registry' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={registrySearch}
                onChange={(e) => setRegistrySearch(e.target.value)}
                placeholder="Search holder name, code or tier…"
                className="w-full pl-9 pr-3 py-2 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={registryFormatFilter}
                onChange={(e) => setRegistryFormatFilter(e.target.value as 'all' | CredentialFormat)}
                className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
              >
                <option value="all">All formats</option>
                <option value="id_card">ID Cards</option>
                <option value="certificate">Certificates</option>
                <option value="ticket">E-Tickets</option>
                <option value="lanyard">Lanyard Badges</option>
              </select>
              <button
                type="button"
                onClick={handleBulkIssuePaid}
                className="px-3 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
              >
                Auto-issue paid records
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            {filteredIssued.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-[#475569]">
                <p>No issued credentials yet.</p>
                <p className="text-xs text-[#64748B]">
                  Use the Design studio to issue an individual card, certificate, or e-ticket, or click Auto-issue paid records.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-5 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Holder</th>
                      <th className="px-4 py-3 font-medium">Format</th>
                      <th className="px-4 py-3 font-medium">Tier</th>
                      <th className="px-4 py-3 font-medium">Issued / Expiry</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {filteredIssued.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F7F8FA]/60">
                        <td className="px-5 py-3 font-mono-num font-semibold text-[#0F172A]">
                          {item.code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0F172A]">{item.holderName}</p>
                          <p className="text-[11px] text-[#64748B]">{item.holderRoleOrChapter}</p>
                        </td>
                        <td className="px-4 py-3 capitalize text-[#475569]">
                          {item.format.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#0F172A]">
                          {item.tierLabel}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#475569]">
                          {item.issuedAt}
                          {item.expiresAt ? ` → ${item.expiresAt}` : ''}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              patchStudio((prev) => ({
                                ...prev,
                                issued: prev.issued.map((r) =>
                                  r.id === item.id
                                    ? { ...r, status: r.status === 'active' ? 'revoked' : 'active' }
                                    : r
                                ),
                              }))
                            }
                            className={`font-semibold capitalize cursor-pointer ${
                              item.status === 'active' ? 'text-[#15803D]' : 'text-[#B91C1B]'
                            }`}
                          >
                            {item.status}
                          </button>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadPdf({
                                  format: item.format,
                                  side: 'front',
                                  holderName: item.holderName,
                                  holderSubline: item.holderRoleOrChapter,
                                  code: item.code,
                                  issuedAt: item.issuedAt,
                                  expiresAt: item.expiresAt,
                                  bookingRef: item.bookingRef,
                                  tierId: item.tierId,
                                })
                              }
                              className="text-[#0F5C4D] hover:underline font-medium cursor-pointer"
                            >
                              PDF
                            </button>
                            {onOpenVerifyLink && (
                              <button
                                type="button"
                                onClick={() => onOpenVerifyLink(item.code)}
                                className="text-[#475569] hover:text-[#0F172A] font-medium cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                patchStudio((prev) => ({
                                  ...prev,
                                  issued: prev.issued.filter((r) => r.id !== item.id),
                                }))
                              }
                              className="text-[#94A3B8] hover:text-[#B91C1B] cursor-pointer"
                              aria-label="Delete credential"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUTOMATION WORKFLOW */}
      {tab === 'workflow' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Visual end-to-end flow */}
          <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-3">
            <div className="pb-2">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Automated credential issuance flow
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Sector-agnostic pipeline from public intake form to verified digital ID, certificate, loyalty points, and portal download.
              </p>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-xs">
              {[
                'Visit Website / Share Link',
                'Select Tier / Category / Programme',
                'Complete Registration / Intake Form',
                'Create Record / Portal Account',
                'Proceed to Payment',
              ].map((step) => (
                <React.Fragment key={step}>
                  <div className="w-full max-w-sm px-4 py-2.5 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg text-center font-medium text-[#0F172A]">
                    {step}
                  </div>
                  <ArrowDown className="w-3.5 h-3.5 text-[#94A3B8]" />
                </React.Fragment>
              ))}

              {/* Decision gate */}
              <div className="w-full max-w-sm px-4 py-3 bg-[#EAF3F1] border-2 border-[#0F5C4D] rounded-xl text-center font-bold text-[#0F5C4D]">
                Payment Verified?
              </div>

              <div className="w-full max-w-lg grid grid-cols-2 gap-4 pt-2">
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#B45309]">NO</span>
                  <div className="w-full px-3 py-3 bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-lg text-center text-[#92400E] font-medium">
                    Pending Payment / Retry Reminder
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#0F5C4D]">YES</span>
                  {[
                    { label: 'Auto-Activate Record', active: studio.automation.autoIssueOnPayment },
                    { label: 'Generate Unique ID Number', active: studio.automation.autoIssueOnPayment },
                    { label: 'Generate Digital ID Card', active: studio.automation.autoIssueOnPayment },
                    { label: 'Generate Certificate', active: studio.automation.autoGenerateCert },
                    { label: 'Award Loyalty Points', active: studio.automation.awardLoyaltyPoints },
                    { label: 'Apply Tier Discounts', active: studio.automation.applyTierDiscount },
                    { label: 'Send Welcome Message', active: studio.automation.sendWelcomeNotice },
                    { label: 'Portal Access → Download / Print', active: true },
                  ].map((s, idx, arr) => (
                    <React.Fragment key={s.label}>
                      <div
                        className={`w-full px-3 py-2 rounded-lg border text-center font-medium ${
                          s.active
                            ? 'bg-white border-[#0F5C4D]/40 text-[#0F172A]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
                        }`}
                      >
                        {s.label}
                      </div>
                      {idx < arr.length - 1 && (
                        <ArrowDown className="w-3 h-3 text-[#94A3B8]" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Automation Toggles */}
          <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Automation rules
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Control which steps run automatically when payments are verified.
              </p>
            </div>
            <div className="divide-y divide-[#E4E7EC] text-xs">
              {(
                [
                  {
                    key: 'autoIssueOnPayment',
                    label: 'Auto-issue ID card on payment',
                    desc: 'Creates a unique ID code and QR card immediately when payment is logged.',
                  },
                  {
                    key: 'autoGenerateCert',
                    label: 'Auto-generate A4 certificate',
                    desc: 'Generates a matching certificate ready for download in the portal.',
                  },
                  {
                    key: 'awardLoyaltyPoints',
                    label: 'Award tier loyalty points',
                    desc: 'Credits bonus points straight into Rewards & eWallet.',
                  },
                  {
                    key: 'applyTierDiscount',
                    label: 'Apply tier discount rate',
                    desc: 'Links active tier discount % to bookings and renewals.',
                  },
                  {
                    key: 'sendWelcomeNotice',
                    label: 'Queue welcome email / WhatsApp',
                    desc: 'Prepares a welcome confirmation with portal & verification links.',
                  },
                ] as {
                  key: keyof Omit<CardStudioState['automation'], 'defaultValidityDays'>;
                  label: string;
                  desc: string;
                }[]
              ).map((toggle) => (
                <label
                  key={toggle.key}
                  className="py-3.5 flex items-start justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <p className="font-semibold text-[#0F172A]">{toggle.label}</p>
                    <p className="text-[#64748B] mt-0.5">{toggle.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={studio.automation[toggle.key]}
                    onChange={(e) =>
                      patchStudio((prev) => ({
                        ...prev,
                        automation: { ...prev.automation, [toggle.key]: e.target.checked },
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-[#0F5C4D] cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="pt-2 border-t border-[#E4E7EC] text-xs space-y-2">
              <label className="block font-semibold text-[#0F172A]">
                Default card validity (days)
              </label>
              <input
                type="number"
                min={30}
                max={3650}
                value={studio.automation.defaultValidityDays}
                onChange={(e) =>
                  patchStudio((prev) => ({
                    ...prev,
                    automation: {
                      ...prev.automation,
                      defaultValidityDays: Math.max(30, Number(e.target.value) || 365),
                    },
                  }))
                }
                className="w-32 px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
              />
            </div>

            <button
              type="button"
              onClick={handleBulkIssuePaid}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
            >
              Run flow for {paidRecordsCount} verified paid record{paidRecordsCount === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
