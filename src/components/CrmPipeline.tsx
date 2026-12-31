import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSignature,
  GripVertical,
  MessageCircle,
  Phone,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  PAYMENT_METHOD_LABELS,
  SALON_STAGES,
  SCHOOL_STAGES,
  buildWhatsAppUrl,
  formatMoney,
  normalizePhone,
} from '../data/countryConfig';
import { getPipelineStageLabels, getSectorCopy } from '../data/sectorCopy';
import { applyQuickReplyTemplate, getDefaultQuickReplies } from '../data/whatsappDefaults';
import { whatsappApi, type WhatsAppMode, type WhatsAppThreadMessage } from '../utils/whatsappApi';
import {
  MODULE_ORDER_DEFAULT,
  ROLE_PRESETS,
  createModuleConfig,
  getInvoiceBalance,
  getInvoiceDisplayStatus,
  getInvoicePaidTotal,
  isInvoiceOverdue,
  nextInvoiceNumber,
  todayIso,
  uid,
} from '../store/storage';
import {
  addMonthsIso,
  createDefaultContracts,
  getTemplatesForSector,
  renderContractTemplate,
} from '../data/contractsConfig';
import type {
  ContractRecord,
  FeatureKey,
  ModuleKey,
  OmniGrowData,
  PaymentMethod,
  PortalKind,
  RolePresetName,
  SalonStage,
  SchoolStage,
  WorkspaceTab,
} from '../types/omnigrow';
import {
  buildContractSigningUrl,
  getContractSummaryStatus,
  matchContractsForRecord,
} from '../utils/contractLinks';
import { IntakeForm } from './IntakeForm';
import type { PrintDocumentTarget } from './PrintDocumentModal';
import { RecordAiBriefCard } from './RecordAiBriefCard';
import { isModuleEnabled } from '../data/modulesConfig';

interface CrmPipelineProps {
  data: OmniGrowData;
  tenantId?: string;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenDoc?: (refCode: string) => void;
  onOpenPrint: (target: PrintDocumentTarget) => void;
  onOpenContractPortal?: (portal: PortalKind, contractId: string, recordId?: string) => void;
  onNotify: (msg: string) => void;
}

const MODULE_LABELS: Record<ModuleKey | FeatureKey, string> = {
  stats: 'Summary',
  addbox: 'Quick add',
  board: 'Contacts & pipeline',
  forms: 'Intake form',
  comm: 'Staff commissions',
  tasks: 'Follow-up tasks',
  pay: 'Payments',
  remind: 'WhatsApp reminders',
};

function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getFirstName(name: string): string {
  return (name || '').trim().split(/\s+/)[0] || 'there';
}

export const CrmPipeline: React.FC<CrmPipelineProps> = ({
  data,
  tenantId,
  onUpdateData,
  onNavigate,
  onOpenDoc,
  onOpenPrint,
  onOpenContractPortal,
  onNotify,
}) => {
  const { settings } = data;
  const copy = getSectorCopy(settings);
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const modules = settings.modules ?? createModuleConfig('Owner');
  const allContracts = useMemo(
    () =>
      data.contracts ??
      createDefaultContracts(settings.sector, settings.country, settings.businessName),
    [data.contracts, settings.sector, settings.country, settings.businessName]
  );

  const createAndSendLearnerContract = (learnerId: string): ContractRecord | null => {
    const learner = data.learners.find((l) => l.id === learnerId);
    if (!learner) return null;
    const enrolment = data.enrolments.find((e) => e.learnerId === learnerId);
    const tpl =
      getTemplatesForSector('school').find((t) => t.category === 'enrolment_agreement') ??
      getTemplatesForSector('school')[0];
    const startDate = todayIso(0);
    const endDate = addMonthsIso(startDate, 12);
    const feeVal = enrolment?.feeAmount ?? 0;
    const nowIso = new Date().toISOString();
    const refNum = 100 + allContracts.length + 1;
    const bodyText = tpl
      ? renderContractTemplate(tpl.bodyTemplate, {
          businessName: settings.businessName,
          counterpartyName: `${learner.payerName} (Guardian of ${learner.fullName})`,
          value: formatMoney(feeVal, settings.country),
          billingCycle: 'termly',
          startDate,
          endDate,
          noticePeriodDays: tpl.defaultNoticeDays ?? 30,
          privacyLaw: profile.privacyLaw,
        })
      : `Enrolment & fee agreement between ${settings.businessName} and ${learner.payerName} for learner ${learner.fullName}. Protected under ${profile.privacyLaw}.`;
    const record: ContractRecord = {
      id: uid('ctr'),
      referenceCode: `SCH-${refNum}`,
      title: `Enrolment & Fee Agreement — ${learner.fullName}`,
      category: 'enrolment_agreement',
      status: 'awaiting_signature',
      counterpartyName: learner.payerName || learner.fullName,
      counterpartyRole: 'Parent / Guardian',
      counterpartyPhone: learner.payerPhone,
      value: feeVal,
      billingCycle: 'termly',
      startDate,
      endDate,
      autoRenew: true,
      noticePeriodDays: 30,
      ownerName: 'Admissions',
      bodyText,
      tags: ['crm', 'parent-signing'],
      auditTrail: [
        {
          id: uid('aud'),
          timestamp: nowIso,
          actor: 'CRM Workflow',
          action: 'Created & sent for parent signature',
          note: `Linked to ${learner.fullName}`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      contracts: [
        record,
        ...(prev.contracts ??
          createDefaultContracts(prev.settings.sector, prev.settings.country, prev.settings.businessName)),
      ],
    }));
    onNotify(`Agreement ${record.referenceCode} created and ready for parent signature.`);
    return record;
  };

  const createAndSendClientContract = (bookingId: string): ContractRecord | null => {
    const booking = data.bookings.find((b) => b.id === bookingId);
    const client = booking ? data.clients.find((c) => c.id === booking.clientId) : undefined;
    if (!booking || !client) return null;
    const startDate = booking.date || todayIso(0);
    const endDate = addMonthsIso(startDate, 3);
    const nowIso = new Date().toISOString();
    const refNum = 200 + allContracts.length + 1;
    const record: ContractRecord = {
      id: uid('ctr'),
      referenceCode: `SAL-${refNum}`,
      title: `Service & Deposit Agreement — ${client.fullName}`,
      category: 'event_booking',
      status: 'awaiting_signature',
      counterpartyName: client.fullName,
      counterpartyRole: 'Client',
      counterpartyPhone: client.phone,
      value: booking.price,
      billingCycle: 'once_off',
      depositAmount: booking.depositRequired,
      startDate,
      endDate,
      autoRenew: false,
      noticePeriodDays: 7,
      ownerName: 'Reception',
      bodyText: `Service agreement between ${settings.businessName} and ${client.fullName} for ${booking.serviceName} on ${booking.date} at ${booking.time}. Total price: ${formatMoney(booking.price, settings.country)}. Deposit: ${formatMoney(booking.depositRequired, settings.country)}. Protected under ${profile.privacyLaw}.`,
      tags: ['crm', 'client-signing'],
      auditTrail: [
        {
          id: uid('aud'),
          timestamp: nowIso,
          actor: 'CRM Workflow',
          action: 'Created & sent for client signature',
          note: `Linked to ${booking.serviceName}`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      contracts: [
        record,
        ...(prev.contracts ??
          createDefaultContracts(prev.settings.sector, prev.settings.country, prev.settings.businessName)),
      ],
    }));
    onNotify(`Agreement ${record.referenceCode} ready for client signature.`);
    return record;
  };

  const [viewMode, setViewMode] = useState<'inbox' | 'board' | 'table'>('inbox');
  const [inboxSelectedId, setInboxSelectedId] = useState<string | null>(null);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'action'>('all');
  const [inboxMessage, setInboxMessage] = useState('');
  const [selectedReplyId, setSelectedReplyId] = useState<string>('');
  const [waMode, setWaMode] = useState<WhatsAppMode>(settings.whatsappMode ?? 'number');
  const [waApiReady, setWaApiReady] = useState(false);
  const [waMessages, setWaMessages] = useState<WhatsAppThreadMessage[]>([]);
  const [waUnreadPhones, setWaUnreadPhones] = useState<string[]>([]);
  const [waSending, setWaSending] = useState(false);
  const [waLoadingMsgs, setWaLoadingMsgs] = useState(false);
  const [showModulesPanel, setShowModulesPanel] = useState(false);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [kpiFilter, setKpiFilter] = useState<'all' | 'outstanding' | 'paid'>('all');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const pinnedIds = useMemo(() => new Set(settings.pinnedCrmIds ?? []), [settings.pinnedCrmIds]);
  const quickReplies = useMemo(
    () =>
      settings.whatsappQuickReplies && settings.whatsappQuickReplies.length > 0
        ? settings.whatsappQuickReplies
        : getDefaultQuickReplies(settings),
    [settings]
  );

  const togglePin = (id: string) => {
    onUpdateData((prev) => {
      const existing = prev.settings.pinnedCrmIds ?? [];
      const next = existing.includes(id)
        ? existing.filter((x) => x !== id)
        : [id, ...existing];
      return {
        ...prev,
        settings: { ...prev.settings, pinnedCrmIds: next },
      };
    });
  };

  const phoneMatches = (a?: string, b?: string): boolean => {
    const da = (a || '').replace(/\D/g, '');
    const db = (b || '').replace(/\D/g, '');
    if (!da || !db) return false;
    return da === db || (da.length >= 8 && db.length >= 8 && (da.endsWith(db.slice(-9)) || db.endsWith(da.slice(-9))));
  };

  const refreshWaData = async (silent = false) => {
    if (!silent) setWaLoadingMsgs(true);
    try {
      const [{ config }, { messages, unreadPhones }] = await Promise.all([
        whatsappApi.getConfig(),
        whatsappApi.listMessages(),
      ]);
      setWaMode(config.mode);
      setWaApiReady(config.mode === 'cloud_api' && config.hasAccessToken && Boolean(config.phoneNumberId));
      setWaMessages(messages);
      setWaUnreadPhones(unreadPhones);
    } catch {
      // Remain cleanly in direct WhatsApp number mode if unauthenticated/offline
      setWaApiReady(false);
    } finally {
      if (!silent) setWaLoadingMsgs(false);
    }
  };

  useEffect(() => {
    void refreshWaData(true);
  }, [settings.whatsappMode]);

  // Quick add state
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickInfo, setQuickInfo] = useState('');
  const [quickAmount, setQuickAmount] = useState('');

  // Inline reminder / validation message banner
  const [draftBanner, setDraftBanner] = useState<{
    text: string;
    phone?: string;
    kind: 'reminder' | 'warning';
  } | null>(null);

  // Inline card payment draft values keyed by record id
  const [inlinePayDrafts, setInlinePayDrafts] = useState<Record<string, string>>({});

  // Task quick-add
  const [newTaskText, setNewTaskText] = useState('');

  // Drag state
  const [draggedCard, setDraggedCard] = useState<{ id: string; stage: string } | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [draggedModule, setDraggedModule] = useState<ModuleKey | null>(null);

  // Detail drawer state
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(profile.paymentMethods[0]);
  const [payRef, setPayRef] = useState('');

  // Per-staff payout state
  const [payoutMethod, setPayoutMethod] = useState<PaymentMethod>('eft');

  // Joined records
  const learnerRows = useMemo(() => {
    return data.learners.map((learner) => {
      const guardians = data.guardians.filter((g) => learner.guardianIds.includes(g.id));
      const enrolment = data.enrolments.find((e) => e.learnerId === learner.id);
      const invoices = data.invoices.filter((i) => i.learnerId === learner.id);
      const primaryInvoice = invoices[0];
      const totalFee = invoices.reduce((s, i) => s + i.amountDue, 0);
      const totalPaid = invoices.reduce((s, i) => s + getInvoicePaidTotal(i), 0);
      const balance = invoices.reduce((sum, i) => sum + getInvoiceBalance(i), 0);
      const hasOverdue = invoices.some((i) => isInvoiceOverdue(i));
      const hasDraft = invoices.some((i) => i.status === 'draft');
      return {
        learner,
        guardians,
        enrolment,
        invoices,
        primaryInvoice,
        totalFee,
        totalPaid,
        balance,
        hasOverdue,
        hasDraft,
      };
    });
  }, [data.learners, data.guardians, data.enrolments, data.invoices]);

  const filteredLearners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learnerRows.filter((row) => {
      if (stageFilter !== 'all' && row.learner.stage !== stageFilter) return false;
      if (kpiFilter === 'outstanding' && row.balance <= 0) return false;
      if (kpiFilter === 'paid' && row.totalPaid <= 0) return false;
      if (overdueOnly && !row.hasOverdue) return false;
      if (!q) return true;
      const gText = row.guardians.map((g) => `${g.fullName} ${g.phone}`).join(' ').toLowerCase();
      return (
        row.learner.fullName.toLowerCase().includes(q) ||
        (row.learner.externalId ?? '').toLowerCase().includes(q) ||
        (row.enrolment?.gradeLabel ?? '').toLowerCase().includes(q) ||
        row.learner.payerName.toLowerCase().includes(q) ||
        gText.includes(q)
      );
    });
  }, [learnerRows, search, stageFilter, kpiFilter, overdueOnly]);

  const bookingRows = useMemo(() => {
    return data.bookings.map((booking) => {
      const client = data.clients.find((c) => c.id === booking.clientId);
      const paidTotal = booking.payments.reduce((s, p) => s + p.amount, 0);
      const balance = Math.max(0, booking.price - paidTotal);
      return { booking, client, paidTotal, balance };
    });
  }, [data.bookings, data.clients]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookingRows.filter((row) => {
      if (stageFilter !== 'all' && row.booking.stage !== stageFilter) return false;
      if (kpiFilter === 'outstanding' && row.balance <= 0) return false;
      if (kpiFilter === 'paid' && row.paidTotal <= 0) return false;
      if (!q) return true;
      return (
        (row.client?.fullName ?? '').toLowerCase().includes(q) ||
        (row.client?.phone ?? '').toLowerCase().includes(q) ||
        row.booking.serviceName.toLowerCase().includes(q) ||
        row.booking.staffName.toLowerCase().includes(q)
      );
    });
  }, [bookingRows, search, stageFilter, kpiFilter]);

  const summaryStats = useMemo(() => {
    if (isSchool) {
      return {
        count: learnerRows.length,
        outstanding: learnerRows.reduce((s, r) => s + r.balance, 0),
        paid: learnerRows.reduce((s, r) => s + r.totalPaid, 0),
      };
    }
    return {
      count: bookingRows.length,
      outstanding: bookingRows.reduce((s, r) => s + r.balance, 0),
      paid: bookingRows.reduce((s, r) => s + r.paidTotal, 0),
    };
  }, [isSchool, learnerRows, bookingRows]);

  const overdueCount = learnerRows.filter((r) => r.hasOverdue).length;
  const selectedLearnerRow = learnerRows.find((r) => r.learner.id === selectedLearnerId) ?? null;
  const selectedBookingRow = bookingRows.find((r) => r.booking.id === selectedBookingId) ?? null;

  const isUnreadPhone = (phone?: string) => waUnreadPhones.some((u) => phoneMatches(u, phone));

  const inboxLearners = useMemo(() => {
    const base = filteredLearners.filter((r) => {
      if (inboxFilter !== 'action') return true;
      const phone = r.guardians[0]?.phone || r.learner.payerPhone;
      return r.hasOverdue || r.balance > 0 || r.learner.stage === 'applied' || isUnreadPhone(phone);
    });
    return [...base].sort((a, b) => {
      const pa = pinnedIds.has(a.learner.id) ? 1 : 0;
      const pb = pinnedIds.has(b.learner.id) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const ua = isUnreadPhone(a.guardians[0]?.phone || a.learner.payerPhone) ? 1 : 0;
      const ub = isUnreadPhone(b.guardians[0]?.phone || b.learner.payerPhone) ? 1 : 0;
      return ub - ua;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredLearners, inboxFilter, pinnedIds, waUnreadPhones]);

  const inboxBookings = useMemo(() => {
    const base = filteredBookings.filter((r) => {
      if (inboxFilter !== 'action') return true;
      return r.balance > 0 || r.booking.stage === 'booked' || r.booking.stage === 'rebook' || isUnreadPhone(r.client?.phone);
    });
    return [...base].sort((a, b) => {
      const pa = pinnedIds.has(a.booking.id) ? 1 : 0;
      const pb = pinnedIds.has(b.booking.id) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const ua = isUnreadPhone(a.client?.phone) ? 1 : 0;
      const ub = isUnreadPhone(b.client?.phone) ? 1 : 0;
      return ub - ua;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredBookings, inboxFilter, pinnedIds, waUnreadPhones]);

  const effectiveInboxId =
    inboxSelectedId ||
    (viewMode === 'inbox'
      ? isSchool
        ? inboxLearners[0]?.learner.id ?? null
        : inboxBookings[0]?.booking.id ?? null
      : null);

  const activeInboxLearner = isSchool
    ? learnerRows.find((r) => r.learner.id === effectiveInboxId) ?? null
    : null;
  const activeInboxBooking = !isSchool
    ? bookingRows.find((r) => r.booking.id === effectiveInboxId) ?? null
    : null;

  const activeInboxPhone = isSchool
    ? activeInboxLearner?.guardians[0]?.phone || activeInboxLearner?.learner.payerPhone || ''
    : activeInboxBooking?.client?.phone || '';

  const activeThreadMessages = useMemo(() => {
    if (!activeInboxPhone) return [];
    return waMessages.filter((m) => phoneMatches(m.phone, activeInboxPhone));
  }, [waMessages, activeInboxPhone]);

  useEffect(() => {
    if (activeInboxPhone && isUnreadPhone(activeInboxPhone)) {
      setWaUnreadPhones((prev) => prev.filter((u) => !phoneMatches(u, activeInboxPhone)));
      whatsappApi.markThreadRead(activeInboxPhone).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInboxPhone]);

  const buildInterpolatedReply = (
    replyId: string,
    schoolRow: (typeof learnerRows)[number] | null,
    salonRow: (typeof bookingRows)[number] | null
  ): string => {
    const reply = quickReplies.find((q) => q.id === replyId) ?? quickReplies[0];
    if (!reply) return '';
    if (isSchool && schoolRow) {
      return applyQuickReplyTemplate(reply.text, {
        name: getFirstName(schoolRow.learner.payerName || schoolRow.learner.fullName),
        business: settings.businessName,
        subject: schoolRow.learner.fullName,
        balance: formatMoney(schoolRow.balance, settings.country),
        when: schoolRow.enrolment?.gradeLabel || '',
      });
    }
    if (!isSchool && salonRow) {
      return applyQuickReplyTemplate(reply.text, {
        name: getFirstName(salonRow.client?.fullName || ''),
        business: settings.businessName,
        subject: salonRow.booking.serviceName,
        balance: formatMoney(salonRow.balance, settings.country),
        when: `${salonRow.booking.date} at ${salonRow.booking.time}`,
      });
    }
    return '';
  };

  useEffect(() => {
    const activeId = selectedReplyId || quickReplies[0]?.id || '';
    if (!activeId) return;
    if (!selectedReplyId) setSelectedReplyId(activeId);
    setInboxMessage(buildInterpolatedReply(activeId, activeInboxLearner, activeInboxBooking));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inboxSelectedId, selectedReplyId, isSchool, settings.businessName, settings.country, quickReplies]);

  const handleSendViaCloudApi = async (
    phone: string,
    contactName: string,
    onSuccess?: () => void
  ) => {
    if (!phone.trim() || !inboxMessage.trim()) return;
    setWaSending(true);
    try {
      const res = await whatsappApi.sendMessage({
        to: phone,
        body: inboxMessage.trim(),
        contactName,
      });
      if (res.message) {
        setWaMessages((prev) => [...prev, res.message!]);
      }
      if (res.sent) {
        onNotify(`Sent via WhatsApp Business API to ${contactName}.`);
        onSuccess?.();
      } else {
        onNotify(res.error || 'Could not send via API — you can use the WhatsApp app button instead.');
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `${err.message} — use the WhatsApp app link as fallback.`
          : 'Could not send via WhatsApp Business API.'
      );
    } finally {
      setWaSending(false);
    }
  };

  // Module controls
  const updateModules = (updater: (prev: typeof modules) => typeof modules) => {
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        modules: updater(prev.settings.modules ?? createModuleConfig('Owner')),
      },
    }));
  };

  const applyPreset = (preset: RolePresetName) => {
    updateModules(() => createModuleConfig(preset));
    if (!ROLE_PRESETS[preset].includes('remind')) setDraftBanner(null);
    onNotify(`Applied ${preset} workspace preset.`);
  };

  const toggleModuleKey = (key: ModuleKey | FeatureKey) => {
    updateModules((prev) => {
      const nextEnabled = { ...prev.enabled, [key]: !prev.enabled[key] };
      if (key === 'remind' && prev.enabled.remind) setDraftBanner(null);
      return { ...prev, activePreset: 'Custom', enabled: nextEnabled };
    });
  };

  const toggleCollapse = (key: ModuleKey) => {
    updateModules((prev) => ({
      ...prev,
      collapsed: { ...prev.collapsed, [key]: !prev.collapsed[key] },
    }));
  };

  const shiftModule = (key: ModuleKey, dir: -1 | 1) => {
    updateModules((prev) => {
      const order = prev.order.length ? [...prev.order] : [...MODULE_ORDER_DEFAULT];
      const visible = order.filter((k) => prev.enabled[k] && (isSchool ? k !== 'comm' : true));
      const idxInVisible = visible.indexOf(key);
      const swapKey = visible[idxInVisible + dir];
      if (!swapKey) return prev;
      const a = order.indexOf(key);
      const b = order.indexOf(swapKey);
      [order[a], order[b]] = [order[b], order[a]];
      return { ...prev, order };
    });
  };

  const reorderModuleDrop = (targetKey: ModuleKey) => {
    if (!draggedModule || draggedModule === targetKey) {
      setDraggedModule(null);
      return;
    }
    updateModules((prev) => {
      const order = prev.order.length ? [...prev.order] : [...MODULE_ORDER_DEFAULT];
      const from = order.indexOf(draggedModule);
      const to = order.indexOf(targetKey);
      if (from < 0 || to < 0) return prev;
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      return { ...prev, order };
    });
    setDraggedModule(null);
  };

  // Quick Add handler
  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = quickName.trim();
    if (!name) return;
    const phoneRaw = quickPhone.trim();
    const phoneNorm = phoneRaw ? normalizePhone(phoneRaw, profile.phoneCountryCode) : '';
    const amt = Math.max(0, Math.round((Number(quickAmount) || 0) * 100) / 100);

    if (isSchool) {
      const learnerId = uid('lrn');
      const guardianId = uid('grd');
      const enrolmentId = uid('enr');
      const defaultGrade = data.grades[0];
      const defaultPlan = data.feePlans[0];
      const note = quickInfo.trim();

      onUpdateData((prev) => {
        const inv =
          amt > 0
            ? [
                {
                  id: uid('inv'),
                  invoiceNumber: nextInvoiceNumber(prev.invoices, prev.settings.currentYear),
                  learnerId,
                  enrolmentId,
                  payerName: note || `${name} guardian`,
                  payerPhone: phoneRaw,
                  description: `${prev.settings.currentTerm} fees — ${note || defaultGrade?.className || 'Class'}`,
                  term: prev.settings.currentTerm,
                  year: prev.settings.currentYear,
                  amountDue: amt,
                  dueDate: todayIso(14),
                  status: 'draft' as const,
                  payments: [],
                  createdAt: todayIso(0),
                },
              ]
            : [];
        return {
          ...prev,
          guardians: [
            {
              id: guardianId,
              fullName: note || `${name} guardian`,
              phone: phoneRaw,
              normalizedPhone: phoneNorm,
              relationship: 'Guardian',
              createdAt: todayIso(0),
            },
            ...prev.guardians,
          ],
          learners: [
            {
              id: learnerId,
              fullName: name,
              stage: 'applied',
              guardianIds: [guardianId],
              payerGuardianId: guardianId,
              payerName: note || `${name} guardian`,
              payerPhone: phoneRaw,
              consentCaptured: true,
              consentLaw: profile.privacyLaw,
              consentTimestamp: todayIso(0),
              notes: note || undefined,
              createdAt: todayIso(0),
            },
            ...prev.learners,
          ],
          enrolments: [
            {
              id: enrolmentId,
              learnerId,
              year: prev.settings.currentYear,
              term: prev.settings.currentTerm,
              gradeClassId: defaultGrade?.id ?? '',
              gradeLabel: note || defaultGrade?.className || 'Unassigned',
              feePlanId: defaultPlan?.id ?? '',
              feePlanName: defaultPlan?.name ?? 'Standard',
              feeAmount: amt,
              status: 'pending',
              createdAt: todayIso(0),
            },
            ...prev.enrolments,
          ],
          invoices: [...inv, ...prev.invoices],
        };
      });
      setInboxSelectedId(learnerId);
    } else {
      const clientId = uid('cli');
      const bookingId = uid('bk');
      const svc = data.services[0];
      const stf = data.staff[0];
      onUpdateData((prev) => ({
        ...prev,
        clients: [
          {
            id: clientId,
            fullName: name,
            phone: phoneRaw,
            normalizedPhone: phoneNorm,
            notes: quickInfo.trim() || undefined,
            createdAt: todayIso(0),
          },
          ...prev.clients,
        ],
        bookings: [
          {
            id: bookingId,
            clientId,
            serviceId: svc?.id ?? '',
            serviceName: quickInfo.trim() || svc?.name || copy.recordLabel,
            staffId: stf?.id ?? '',
            staffName: stf?.name ?? 'Unassigned',
            date: todayIso(0),
            time: '10:00',
            price: amt,
            depositRequired: 0,
            depositStatus: 'none',
            stage: 'booked',
            payments: [],
            createdAt: todayIso(0),
          },
          ...prev.bookings,
        ],
      }));
      setInboxSelectedId(bookingId);
    }

    setQuickName('');
    setQuickPhone('');
    setQuickInfo('');
    setQuickAmount('');
    onNotify(`${name} added to ${isSchool ? 'Applied' : 'Booked'}.`);
  };

  // School mutations
  const setLearnerStage = (learnerId: string, stage: SchoolStage) => {
    onUpdateData((prev) => ({
      ...prev,
      learners: prev.learners.map((l) => (l.id === learnerId ? { ...l, stage } : l)),
      enrolments:
        stage === 'enrolled' || stage === 'invoiced' || stage === 'paid'
          ? prev.enrolments.map((e) =>
              e.learnerId === learnerId ? { ...e, status: 'active' } : e
            )
          : prev.enrolments,
    }));
    onNotify(`Moved learner to ${SCHOOL_STAGES.find((s) => s.id === stage)?.label}.`);
  };

  const approveAndSendInvoice = (invoiceId: string, learnerId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) =>
        i.id === invoiceId ? { ...i, status: 'sent', sentAt: todayIso(0) } : i
      ),
      learners: prev.learners.map((l) =>
        l.id === learnerId && (l.stage === 'applied' || l.stage === 'enrolled')
          ? { ...l, stage: 'invoiced' }
          : l
      ),
      enrolments: prev.enrolments.map((e) =>
        e.learnerId === learnerId ? { ...e, status: 'active' } : e
      ),
    }));
    onNotify('Invoice approved and marked as sent.');
  };

  const handleInlineSchoolPay = (row: (typeof learnerRows)[number]) => {
    const raw = inlinePayDrafts[row.learner.id] ?? (row.totalFee ? String(row.balance) : '');
    const amount = Math.round((Number(raw) || 0) * 100) / 100;
    if (!(amount > 0)) return;

    // If no fee invoice exists yet, "Set amount" creates one!
    if (!row.primaryInvoice) {
      onUpdateData((prev) => ({
        ...prev,
        enrolments: prev.enrolments.map((e) =>
          e.learnerId === row.learner.id ? { ...e, feeAmount: amount } : e
        ),
        invoices: [
          {
            id: uid('inv'),
            invoiceNumber: nextInvoiceNumber(prev.invoices, prev.settings.currentYear),
            learnerId: row.learner.id,
            enrolmentId: row.enrolment?.id ?? '',
            payerName: row.learner.payerName,
            payerPhone: row.learner.payerPhone,
            description: `${prev.settings.currentTerm} fees — ${row.enrolment?.gradeLabel || 'Class'}`,
            term: prev.settings.currentTerm,
            year: prev.settings.currentYear,
            amountDue: amount,
            dueDate: todayIso(14),
            status: 'sent',
            sentAt: todayIso(0),
            payments: [],
            createdAt: todayIso(0),
          },
          ...prev.invoices,
        ],
      }));
      setInlinePayDrafts((p) => ({ ...p, [row.learner.id]: '' }));
      setDraftBanner(null);
      onNotify(`Fee amount set to ${formatMoney(amount, settings.country)} for ${row.learner.fullName}.`);
      return;
    }

    const invBal = getInvoiceBalance(row.primaryInvoice);
    if (amount > invBal + 0.005) {
      setDraftBanner({
        kind: 'warning',
        text: `That is more than the remaining balance of ${formatMoney(invBal, settings.country)} for ${row.learner.fullName}.`,
      });
      return;
    }

    const ref = `${profile.paymentMethods[0].toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateData((prev) => {
      const updatedInvoices = prev.invoices.map((i) => {
        if (i.id !== row.primaryInvoice!.id) return i;
        const payments = [
          ...i.payments,
          {
            id: uid('pay'),
            amount,
            method: profile.paymentMethods[0],
            reference: ref,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        return {
          ...i,
          payments,
          status: total >= i.amountDue - 0.005 ? ('paid' as const) : ('part_paid' as const),
        };
      });
      const updatedInv = updatedInvoices.find((i) => i.id === row.primaryInvoice!.id);
      const isNowPaid = updatedInv?.status === 'paid';
      return {
        ...prev,
        invoices: updatedInvoices,
        learners: prev.learners.map((l) =>
          l.id === row.learner.id ? { ...l, stage: isNowPaid ? 'paid' : 'invoiced' } : l
        ),
      };
    });
    setInlinePayDrafts((p) => ({ ...p, [row.learner.id]: '' }));
    setDraftBanner(null);
    onNotify(`Recorded ${formatMoney(amount, settings.country)} for ${row.learner.fullName}.`);
  };

  const handleInlineSalonPay = (row: (typeof bookingRows)[number]) => {
    const raw = inlinePayDrafts[row.booking.id] ?? (row.booking.price ? String(row.balance) : '');
    const amount = Math.round((Number(raw) || 0) * 100) / 100;
    if (!(amount > 0)) return;

    if (!row.booking.price) {
      onUpdateData((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === row.booking.id ? { ...b, price: amount } : b
        ),
      }));
      setInlinePayDrafts((p) => ({ ...p, [row.booking.id]: '' }));
      setDraftBanner(null);
      onNotify(`Service amount set to ${formatMoney(amount, settings.country)}.`);
      return;
    }

    if (amount > row.balance + 0.005) {
      setDraftBanner({
        kind: 'warning',
        text: `That is more than the remaining balance of ${formatMoney(row.balance, settings.country)} for ${row.client?.fullName || 'this client'}.`,
      });
      return;
    }

    const ref = `CASH-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => {
        if (b.id !== row.booking.id) return b;
        const payments = [
          ...b.payments,
          {
            id: uid('pay'),
            amount,
            method: 'cash' as PaymentMethod,
            reference: ref,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        const fullyPaid = total >= b.price - 0.005;
        const depositPaid = b.depositRequired > 0 && total >= b.depositRequired;
        return {
          ...b,
          payments,
          depositStatus: depositPaid ? 'paid' : b.depositStatus,
          stage: fullyPaid ? 'visited' : b.stage === 'booked' && depositPaid ? 'confirmed' : b.stage,
        };
      }),
    }));
    setInlinePayDrafts((p) => ({ ...p, [row.booking.id]: '' }));
    setDraftBanner(null);
    onNotify(`Recorded ${formatMoney(amount, settings.country)}.`);
  };

  const recordInvoicePaymentDrawer = (invoiceId: string, learnerId: string, maxBalance: number) => {
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    if (amt > maxBalance + 0.005) {
      setDraftBanner({
        kind: 'warning',
        text: `That is more than the balance of ${formatMoney(maxBalance, settings.country)}.`,
      });
      return;
    }
    const ref = payRef.trim() || `${payMethod.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateData((prev) => {
      const updatedInvoices = prev.invoices.map((i) => {
        if (i.id !== invoiceId) return i;
        const payments = [
          ...i.payments,
          {
            id: uid('pay'),
            amount: amt,
            method: payMethod,
            reference: ref,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        return {
          ...i,
          payments,
          status: total >= i.amountDue - 0.005 ? ('paid' as const) : ('part_paid' as const),
        };
      });
      const inv = updatedInvoices.find((i) => i.id === invoiceId);
      return {
        ...prev,
        invoices: updatedInvoices,
        learners: prev.learners.map((l) =>
          l.id === learnerId ? { ...l, stage: inv?.status === 'paid' ? 'paid' : 'invoiced' } : l
        ),
      };
    });
    setPayAmount('');
    setPayRef('');
    onNotify(`Recorded ${formatMoney(amt, settings.country)} (${PAYMENT_METHOD_LABELS[payMethod]}).`);
  };

  // Salon mutations
  const setBookingStage = (bookingId: string, stage: SalonStage) => {
    const holdsNow = stage === 'confirmed' || stage === 'visited';
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              stage,
              ...(holdsNow ? { holdStatus: 'held', approvedAt: b.approvedAt ?? todayIso(0) } : {}),
            }
          : b
      ),
    }));
    onNotify(
      holdsNow
        ? `Moved ${copy.recordLabel.toLowerCase()} to ${sectorSalonStages.find((s) => s.id === stage)?.label} and held the ${copy.resourceLabel.toLowerCase()}.`
        : `Moved ${copy.recordLabel.toLowerCase()} to ${sectorSalonStages.find((s) => s.id === stage)?.label}.`
    );
  };

  const assignBookingStaff = (bookingId: string, staffId: string) => {
    const member = data.staff.find((st) => st.id === staffId);
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? { ...b, staffId, staffName: member?.name ?? 'Unassigned' }
          : b
      ),
    }));
  };

  const markConfirmationSent = (bookingId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              confirmationSentAt: todayIso(0),
              stage: b.stage === 'booked' ? 'confirmed' : b.stage,
            }
          : b
      ),
    }));
    onNotify('Confirmation marked as sent.');
  };

  const recordBookingPaymentDrawer = (bookingId: string, amountDefault: number, balanceMax: number) => {
    const amt = Number(payAmount) || amountDefault;
    if (!amt || amt <= 0) return;
    if (amt > balanceMax + 0.005) {
      setDraftBanner({
        kind: 'warning',
        text: `That is more than the remaining balance of ${formatMoney(balanceMax, settings.country)}.`,
      });
      return;
    }
    const ref = payRef.trim() || `${payMethod.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        const payments = [
          ...b.payments,
          {
            id: uid('pay'),
            amount: amt,
            method: payMethod,
            reference: ref,
            date: todayIso(0),
            recordedAt: new Date().toISOString(),
          },
        ];
        const total = payments.reduce((s, p) => s + p.amount, 0);
        const depositPaid = b.depositRequired > 0 && total >= b.depositRequired;
        return {
          ...b,
          payments,
          depositStatus: depositPaid ? 'paid' : b.depositStatus,
          stage: b.stage === 'booked' && depositPaid ? 'confirmed' : b.stage,
        };
      }),
    }));
    setPayAmount('');
    setPayRef('');
    onNotify(`Recorded ${formatMoney(amt, settings.country)} (${PAYMENT_METHOD_LABELS[payMethod]}).`);
  };

  // Tasks mutations
  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    onUpdateData((prev) => ({
      ...prev,
      tasks: [...prev.tasks, { id: uid('tsk'), text: newTaskText.trim(), done: false }],
    }));
    setNewTaskText('');
  };

  const toggleTask = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const deleteTask = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const sectorSalonStages = useMemo(() => {
    const labels = getPipelineStageLabels(copy);
    return SALON_STAGES.map((st) => ({
      ...st,
      label: labels[st.id] ?? st.label,
    }));
  }, [copy]);
  const stages = isSchool ? SCHOOL_STAGES : sectorSalonStages;
  const hasRecords = isSchool ? data.learners.length > 0 : data.bookings.length > 0;
  const orderedModules = (modules.order.length ? modules.order : MODULE_ORDER_DEFAULT).filter(
    (k) => modules.enabled[k] && (k !== 'comm' || !isSchool)
  );

  // Reusable wrapper for modules: clean flat layout by default; reorder/hide controls only appear when Customize is open
  const renderModuleCard = (key: ModuleKey, content: React.ReactNode) => {
    const collapsed = Boolean(modules.collapsed[key]);
    return (
      <section
        key={key}
        onDragOver={(e) => {
          if (showModulesPanel && draggedModule) e.preventDefault();
        }}
        onDrop={() => {
          if (showModulesPanel) reorderModuleDrop(key);
        }}
        className={`bg-white border border-[#E4E7EC] rounded-xl transition-opacity ${
          draggedModule === key ? 'opacity-50' : 'opacity-100'
        }`}
      >
        {showModulesPanel && (
          <div className="px-4 py-2 border-b border-[#E4E7EC] bg-[#F7F8FA] rounded-t-xl flex items-center justify-between gap-2">
            <div
              draggable
              onDragStart={() => setDraggedModule(key)}
              onDragEnd={() => setDraggedModule(null)}
              className="flex items-center gap-2 text-xs font-semibold text-[#475569] cursor-grab active:cursor-grabbing select-none"
              title="Drag to reorder section"
            >
              <GripVertical className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span>{MODULE_LABELS[key]}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftModule(key, -1)}
                aria-label={`Move ${MODULE_LABELS[key]} up`}
                className="p-1 text-[#64748B] hover:text-[#0F172A] hover:bg-white rounded cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftModule(key, 1)}
                aria-label={`Move ${MODULE_LABELS[key]} down`}
                className="p-1 text-[#64748B] hover:text-[#0F172A] hover:bg-white rounded cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleCollapse(key)}
                aria-expanded={!collapsed}
                className="px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-white rounded cursor-pointer whitespace-nowrap"
              >
                {collapsed ? 'Expand' : 'Collapse'}
              </button>
              <button
                type="button"
                onClick={() => toggleModuleKey(key)}
                aria-label={`Hide ${MODULE_LABELS[key]}`}
                className="p-1 text-[#64748B] hover:text-[#B91C1C] hover:bg-white rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {!collapsed && (
          <div className={key === 'board' && viewMode === 'inbox' ? 'p-3 md:p-4' : 'p-4 md:p-5'}>
            {content}
          </div>
        )}
      </section>
    );
  };

  const renderModuleBody = (key: ModuleKey) => {
    if (key === 'stats') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-3 -m-4 md:-m-5 overflow-hidden rounded-xl">
          <button
            type="button"
            onClick={() => {
              setKpiFilter('all');
              setStageFilter('all');
              setOverdueOnly(false);
            }}
            className={`text-left px-5 py-4 transition-colors cursor-pointer ${
              kpiFilter === 'all' && stageFilter === 'all' && !overdueOnly
                ? 'bg-[#F8FAFC]'
                : 'bg-white hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#64748B]">Records</p>
              {kpiFilter === 'all' && (
                <span className="text-[11px] font-medium text-[#0F5C4D]">Showing all</span>
              )}
            </div>
            <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-0.5">
              {summaryStats.count}
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setKpiFilter((prev) => (prev === 'outstanding' ? 'all' : 'outstanding'));
              setOverdueOnly(false);
            }}
            className={`text-left px-5 py-4 border-t sm:border-t-0 sm:border-l border-[#E4E7EC] transition-colors cursor-pointer ${
              kpiFilter === 'outstanding'
                ? 'bg-[#FEF3C7]/40'
                : 'bg-white hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#64748B]">Outstanding</p>
              <span
                className={`text-[11px] font-medium ${
                  kpiFilter === 'outstanding' ? 'text-[#B45309]' : 'text-[#94A3B8]'
                }`}
              >
                {kpiFilter === 'outstanding' ? 'Filtered' : 'Filter'}
              </span>
            </div>
            <p className="font-mono-num text-2xl font-semibold text-[#B45309] mt-0.5">
              {formatMoney(summaryStats.outstanding, settings.country)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setKpiFilter((prev) => (prev === 'paid' ? 'all' : 'paid'));
              setOverdueOnly(false);
            }}
            className={`text-left px-5 py-4 border-t sm:border-t-0 sm:border-l border-[#E4E7EC] transition-colors cursor-pointer ${
              kpiFilter === 'paid'
                ? 'bg-[#F0FDF4]'
                : 'bg-white hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#64748B]">Paid received</p>
              <span
                className={`text-[11px] font-medium ${
                  kpiFilter === 'paid' ? 'text-[#15803D]' : 'text-[#94A3B8]'
                }`}
              >
                {kpiFilter === 'paid' ? 'Filtered' : 'Filter'}
              </span>
            </div>
            <p className="font-mono-num text-2xl font-semibold text-[#15803D] mt-0.5">
              {formatMoney(summaryStats.paid, settings.country)}
            </p>
          </button>
        </div>
      );
    }

    if (key === 'addbox') {
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#475569]">
              Quick {isSchool ? 'learner' : 'walk-in / lead'} entry
            </span>
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Need dates, {copy.resourceLabel.toLowerCase()} or extra questions? Open full form →
            </button>
          </div>
          <form onSubmit={handleQuickAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder={isSchool ? 'Learner name' : `${copy.customerLabel} name`}
              aria-label="Name"
              className="sm:col-span-3 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
            />
            <input
              type="tel"
              value={quickPhone}
              onChange={(e) => setQuickPhone(e.target.value)}
              placeholder={`WhatsApp (${profile.phonePlaceholder})`}
              aria-label="WhatsApp phone number"
              className="sm:col-span-3 h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
            />
            <input
              type="text"
              value={quickInfo}
              onChange={(e) => setQuickInfo(e.target.value)}
              placeholder={isSchool ? 'Grade or guardian' : `${copy.offeringLabel}`}
              aria-label="Details"
              className="sm:col-span-2 h-10 px-3 rounded-lg border border-[#D0D5DD] text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
            />
            <div className="sm:col-span-2 relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono-num font-medium text-[#64748B] pointer-events-none">
                {profile.currencySymbol.trim()}
              </span>
              <input
                type="number"
                min={0}
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                placeholder="Amount"
                aria-label={`Amount (${profile.currencyCode})`}
                className={`w-full h-10 ${
                  profile.currencySymbol.trim().length > 1 ? 'pl-12' : 'pl-8'
                } pr-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]`}
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 h-10 px-4 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>
        </div>
      );
    }

    if (key === 'comm') {
      const payouts = data.staffPayouts ?? [];
      const recordStaffPayout = (staffId: string, staffName: string, amountOwed: number) => {
        const amt = Math.round(amountOwed * 100) / 100;
        if (!(amt > 0)) return;
        const ref = `PAYOUT-${Math.floor(1000 + Math.random() * 9000)}`;
        onUpdateData((prev) => ({
          ...prev,
          staffPayouts: [
            {
              id: uid('po'),
              staffId,
              staffName,
              amount: amt,
              method: payoutMethod,
              reference: ref,
              date: todayIso(0),
              note: 'Commission payout',
            },
            ...(prev.staffPayouts ?? []),
          ],
        }));
        onNotify(`Recorded ${formatMoney(amt, settings.country)} payout to ${staffName}.`);
      };

      const updateStaffRate = (staffId: string, val: number) => {
        const clamped = Math.min(100, Math.max(0, Number(val) || 0));
        onUpdateData((prev) => ({
          ...prev,
          staff: prev.staff.map((st) => (st.id === staffId ? { ...st, commissionRate: clamped } : st)),
        }));
      };

      const isNonStylistResource = copy.categoryKey !== 'salon';
      return (
        <div className="space-y-4">
          {isNonStylistResource && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#FEF3C7]/60 border border-[#FDE68A] text-xs text-[#92400E]">
              <span>
                This workspace uses <strong>{copy.resourcePlural.toLowerCase()}</strong> (not stylists). Turn off Staff commissions if you do not pay commission per {copy.resourceLabel.toLowerCase()}.
              </span>
              <button
                type="button"
                onClick={() => toggleModuleKey('comm')}
                className="px-2.5 py-1 rounded-md bg-white border border-[#F59E0B]/40 font-semibold text-[#92400E] hover:bg-[#FFFBEB] cursor-pointer shrink-0"
              >
                Hide panel
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
            <span>
              Set individual commission % per {isNonStylistResource ? copy.resourceLabel.toLowerCase() : 'stylist'}. Payouts are deducted from earned totals.
            </span>
            <label className="flex items-center gap-2 text-[#0F172A]">
              <span>Payout method</span>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value as PaymentMethod)}
                className="h-8 px-2 rounded border border-[#D0D5DD] bg-white text-xs"
              >
                <option value="eft">EFT</option>
                <option value="cash">Cash</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.staff.map((member) => {
              const rate = member.commissionRate ?? settings.commissionRate ?? 40;
              const memberBookings = data.bookings.filter((b) => b.staffId === member.id);
              const received = memberBookings.reduce(
                (sum, b) => sum + b.payments.reduce((ps, p) => ps + p.amount, 0),
                0
              );
              const earned = Math.round(received * rate) / 100;
              const paidOut = payouts
                .filter((p) => p.staffId === member.id)
                .reduce((sum, p) => sum + p.amount, 0);
              const owed = Math.max(0, Math.round((earned - paidOut) * 100) / 100);

              return (
                <div key={member.id} className="p-4 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{member.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {member.role} · {memberBookings.length} booking{memberBookings.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <label className="flex items-center gap-1 text-xs text-[#64748B] shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rate}
                        onChange={(e) => updateStaffRate(member.id, Number(e.target.value))}
                        aria-label={`Commission rate for ${member.name}`}
                        className="w-14 h-7 px-1.5 rounded border border-[#D0D5DD] bg-white font-mono-num text-xs text-[#0F172A]"
                      />
                      <span>%</span>
                    </label>
                  </div>

                  <dl className="grid grid-cols-2 gap-y-1 text-xs pt-2 border-t border-[#E4E7EC]">
                    <dt className="text-[#64748B]">Received</dt>
                    <dd className="text-right font-mono-num text-[#0F172A]">{formatMoney(received, settings.country)}</dd>
                    <dt className="text-[#64748B]">Earned ({rate}%)</dt>
                    <dd className="text-right font-mono-num text-[#0F172A]">{formatMoney(earned, settings.country)}</dd>
                    <dt className="text-[#64748B]">Paid out</dt>
                    <dd className="text-right font-mono-num text-[#15803D]">{formatMoney(paidOut, settings.country)}</dd>
                    <dt className="font-medium text-[#0F172A]">Owed payout</dt>
                    <dd className="text-right font-mono-num font-semibold text-[#0F5C4D]">{formatMoney(owed, settings.country)}</dd>
                  </dl>

                  {owed > 0 && (
                    <button
                      type="button"
                      onClick={() => recordStaffPayout(member.id, member.name, owed)}
                      className="w-full py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-md cursor-pointer"
                    >
                      Record {formatMoney(owed, settings.country)} payout
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {payouts.length > 0 && (
            <div className="pt-3 border-t border-[#E4E7EC] space-y-1.5">
              <p className="text-xs font-semibold text-[#64748B]">Recent payouts</p>
              {payouts.slice(0, 5).map((po) => (
                <div key={po.id} className="flex items-center justify-between text-xs text-[#475569]">
                  <span>
                    {po.date} · {po.staffName} · {PAYMENT_METHOD_LABELS[po.method]} · {po.reference}
                  </span>
                  <span className="font-mono-num font-medium text-[#0F172A]">
                    {formatMoney(po.amount, settings.country)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (key === 'tasks') {
      return (
        <div className="space-y-3">
          <div className="divide-y divide-[#E4E7EC]">
            {data.tasks.map((task) => (
              <div key={task.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => toggleTask(task.id)}
                    className="accent-[#0F5C4D]"
                  />
                  <span className={task.done ? 'line-through text-[#94A3B8]' : 'text-[#0F172A]'}>
                    {task.text}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  aria-label={`Remove task ${task.text}`}
                  className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={addTask} className="flex gap-2 pt-1 max-w-md">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder="Add follow-up task..."
              className="flex-1 h-9 px-3 rounded-lg border border-[#D0D5DD] text-xs"
            />
            <button
              type="submit"
              className="px-3 h-9 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
        </div>
      );
    }

    if (key === 'forms') {
      return (
        <IntakeForm
          data={data}
          tenantId={tenantId}
          embedded
          onUpdateData={onUpdateData}
          onNavigate={onNavigate}
          onNotify={onNotify}
        />
      );
    }

    // key === 'board'
    return (
      <div className="space-y-4">
        {/* Board toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isSchool
                  ? 'Search learner, guardian, phone, class...'
                  : `Search ${copy.customerLabel.toLowerCase()}, phone, ${copy.offeringLabel.toLowerCase()}, ${copy.resourceLabel.toLowerCase()}...`
              }
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E4E7EC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {kpiFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setKpiFilter('all')}
                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-[#EAF3F1] text-[#0F5C4D] hover:bg-[#DCECE8] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {kpiFilter === 'outstanding' ? 'Outstanding only' : 'Paid only'}
                <X className="w-3 h-3" />
              </button>
            )}
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setStageFilter('all');
                  setOverdueOnly(false);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  stageFilter === 'all' && !overdueOnly ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                All ({isSchool ? learnerRows.length : bookingRows.length})
              </button>
              {stages.map((st) => {
                const stCount = isSchool
                  ? learnerRows.filter((r) => r.learner.stage === st.id).length
                  : bookingRows.filter((r) => r.booking.stage === st.id).length;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setStageFilter(st.id);
                      setOverdueOnly(false);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                      stageFilter === st.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                    }`}
                  >
                    {st.label}
                    {stCount > 0 ? ` (${stCount})` : ''}
                  </button>
                );
              })}
              {isSchool && (
                <button
                  type="button"
                  onClick={() => {
                    setOverdueOnly(true);
                    setStageFilter('all');
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    overdueOnly ? 'bg-[#FEF2F2] text-[#B91C1C] shadow-xs' : 'text-[#B91C1C]/80 hover:text-[#B91C1C]'
                  }`}
                >
                  Overdue ({overdueCount})
                </button>
              )}
            </div>
          </div>
        </div>

        {!hasRecords ? (
          <div className="border border-dashed border-[#D0D5DD] rounded-xl p-10 text-center space-y-2">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              {isSchool ? 'No learners added yet' : `No ${copy.recordLabel.toLowerCase()}s yet`}
            </h3>
            <p className="text-sm text-[#64748B]">
              Add someone using the bar above, share your booking link, or import a CSV list.
            </p>
          </div>
        ) : viewMode === 'inbox' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#E4E7EC] rounded-xl overflow-hidden bg-white min-h-[540px]">
            {/* Left pane: WhatsApp-style contact list */}
            <div
              className={`lg:col-span-5 lg:border-r border-[#E4E7EC] flex flex-col max-h-[640px] ${
                inboxSelectedId ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="px-3 py-2 bg-[#F7F8FA] border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-[#E4E7EC]/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setInboxFilter('all')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                      inboxFilter === 'all' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                    }`}
                  >
                    All ({isSchool ? filteredLearners.length : filteredBookings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxFilter('action')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                      inboxFilter === 'action' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                    }`}
                  >
                    Needs reply / due
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('setup')}
                  title="WhatsApp number & Business API settings"
                  className="text-[11px] font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {waApiReady ? 'API on' : 'WA setup'}
                </button>
              </div>
              <div className="overflow-y-auto divide-y divide-[#F1F5F9] flex-1">
                {isSchool ? (
                  inboxLearners.length === 0 ? (
                    <p className="p-6 text-sm text-[#64748B] text-center">No contacts match this view.</p>
                  ) : (
                    inboxLearners.map((row) => {
                      const { learner, enrolment, balance, hasOverdue, guardians } = row;
                      const isSelected = effectiveInboxId === learner.id;
                      const isPinned = pinnedIds.has(learner.id);
                      const phone = guardians[0]?.phone || learner.payerPhone;
                      const unread = isUnreadPhone(phone);
                      const stageLabel = SCHOOL_STAGES.find((s) => s.id === learner.stage)?.label ?? learner.stage;
                      return (
                        <button
                          key={learner.id}
                          type="button"
                          onClick={() => setInboxSelectedId(learner.id)}
                          className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[68px] ${
                            isSelected ? 'bg-[#EAF3F1]' : 'hover:bg-[#F7F8FA]'
                          }`}
                        >
                          <div
                            className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${
                              hasOverdue
                                ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                : balance === 0
                                ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                                : 'bg-[#F2F4F7] text-[#334155]'
                            }`}
                          >
                            {getInitials(learner.fullName)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-[#0F172A] truncate inline-flex items-center gap-1">
                                {isPinned && <Pin className="w-3 h-3 text-[#0F5C4D] shrink-0" />}
                                <span className="truncate">{learner.fullName}</span>
                              </span>
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  unread
                                    ? 'text-[#15803D] font-semibold'
                                    : hasOverdue
                                    ? 'text-[#B91C1C]'
                                    : balance === 0
                                    ? 'text-[#15803D]'
                                    : 'text-[#64748B]'
                                }`}
                              >
                                {unread ? 'New reply' : hasOverdue ? 'Overdue' : stageLabel}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 mt-0.5">
                              <span className="text-xs text-[#64748B] truncate">
                                {enrolment?.gradeLabel || 'Unassigned'} · {guardians[0]?.fullName || learner.payerName || phone || 'No contact'}
                              </span>
                              <span className="text-xs font-mono-num text-[#0F172A] shrink-0">
                                {balance > 0 ? formatMoney(balance, settings.country) : 'Paid'}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )
                ) : inboxBookings.length === 0 ? (
                  <p className="p-6 text-sm text-[#64748B] text-center">No contacts match this view.</p>
                ) : (
                  inboxBookings.map((row) => {
                    const { booking, client, balance } = row;
                    const isSelected = effectiveInboxId === booking.id;
                    const isPinned = pinnedIds.has(booking.id);
                    const unread = isUnreadPhone(client?.phone);
                    const stageLabel = sectorSalonStages.find((s) => s.id === booking.stage)?.label ?? booking.stage;
                    return (
                      <button
                        key={booking.id}
                        type="button"
                        onClick={() => setInboxSelectedId(booking.id)}
                        className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[68px] ${
                          isSelected ? 'bg-[#EAF3F1]' : 'hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <div
                          className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${
                            booking.stage === 'visited' && balance === 0
                              ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                              : booking.stage === 'booked'
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : 'bg-[#F2F4F7] text-[#334155]'
                          }`}
                        >
                          {getInitials(client?.fullName || copy.customerLabel)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-[#0F172A] truncate inline-flex items-center gap-1">
                              {isPinned && <Pin className="w-3 h-3 text-[#0F5C4D] shrink-0" />}
                              <span className="truncate">{client?.fullName || copy.customerLabel}</span>
                            </span>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                unread ? 'text-[#15803D] font-semibold' : 'text-[#64748B]'
                              }`}
                            >
                              {unread ? 'New reply' : stageLabel}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 mt-0.5">
                            <span className="text-xs text-[#64748B] truncate">
                              {booking.serviceName} · {booking.date} {booking.time}
                            </span>
                            <span className="text-xs font-mono-num text-[#0F172A] shrink-0">
                              {balance > 0 ? formatMoney(balance, settings.country) : booking.price ? 'Paid' : 'Quote needed'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right pane: Instant WhatsApp-style action & message view */}
            <div
              className={`lg:col-span-7 flex flex-col bg-[#F7F8FA]/40 ${
                inboxSelectedId ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {isSchool && activeInboxLearner ? (() => {
                const row = activeInboxLearner;
                const { learner, enrolment, guardians, totalFee, totalPaid, balance, hasOverdue } = row;
                const phone = guardians[0]?.phone || learner.payerPhone;
                const isPinned = pinnedIds.has(learner.id);
                const waUrl = phone ? buildWhatsAppUrl(phone, inboxMessage, profile.phoneCountryCode) : '';
                const draftVal = inlinePayDrafts[learner.id] ?? (totalFee ? String(balance) : '');
                const linkedContracts = matchContractsForRecord(
                  allContracts,
                  learner.fullName,
                  learner.payerName,
                  learner.payerPhone
                );
                const pendingContract = linkedContracts.find(
                  (c) => !c.signedAt && c.status !== 'active' && c.status !== 'terminated'
                );

                return (
                  <div className="flex flex-col h-full">
                    {/* Chat-like top bar */}
                    <div className="px-4 py-3 bg-white border-b border-[#E4E7EC] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setInboxSelectedId(null)}
                          aria-label="Back to list"
                          className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div className="w-10 h-10 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center text-xs font-semibold shrink-0">
                          {getInitials(learner.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">{learner.fullName}</p>
                          <p className="text-xs text-[#64748B] truncate">
                            {enrolment?.gradeLabel || 'Unassigned'} · {phone || 'No phone saved'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePin(learner.id)}
                          aria-label={isPinned ? 'Unpin contact' : 'Pin contact'}
                          title={isPinned ? 'Unpin contact' : 'Pin to top'}
                          className={`p-2 rounded-lg cursor-pointer ${
                            isPinned
                              ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'bg-[#F2F4F7] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        {phone && (
                          <a
                            href={`tel:${phone.replace(/\s+/g, '')}`}
                            aria-label="Call guardian"
                            className="p-2 text-[#475569] hover:text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLearnerId(learner.id);
                            setPayAmount('');
                          }}
                          className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Full profile
                        </button>
                      </div>
                    </div>

                    <div className="p-4 md:p-5 space-y-5 flex-1 overflow-y-auto">
                      {/* 1-tap stage switcher */}
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-[#64748B]">Stage</p>
                        <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                          {SCHOOL_STAGES.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setLearnerStage(learner.id, st.id)}
                              className={`py-2 px-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                                learner.stage === st.id
                                  ? 'bg-white text-[#0F172A] shadow-xs font-semibold'
                                  : 'text-[#64748B] hover:text-[#0F172A]'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Clean balance strip */}
                      <div className="grid grid-cols-3 divide-x divide-[#E4E7EC] py-3 border-y border-[#E4E7EC]">
                        <div className="pr-3">
                          <p className="text-[11px] text-[#64748B]">Fees</p>
                          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                            {totalFee ? formatMoney(totalFee, settings.country) : 'Not set'}
                          </p>
                        </div>
                        <div className="px-3">
                          <p className="text-[11px] text-[#64748B]">Paid</p>
                          <p className="font-mono-num text-sm font-semibold text-[#15803D]">
                            {formatMoney(totalPaid, settings.country)}
                          </p>
                        </div>
                        <div className="pl-3">
                          <p className="text-[11px] text-[#64748B]">{hasOverdue ? 'Overdue' : 'Balance'}</p>
                          <p className={`font-mono-num text-sm font-semibold ${hasOverdue ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
                            {formatMoney(balance, settings.country)}
                          </p>
                        </div>
                      </div>

                      {/* Optional live Business API chat thread */}
                      {(waApiReady || activeThreadMessages.length > 0) && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F172A]">Conversation</span>
                            <button
                              type="button"
                              onClick={() => void refreshWaData(false)}
                              className="text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className={`w-3 h-3 ${waLoadingMsgs ? 'animate-spin' : ''}`} />
                              Refresh
                            </button>
                          </div>
                          <div className="max-h-48 overflow-y-auto space-y-2 p-3 rounded-xl bg-white border border-[#E4E7EC]">
                            {activeThreadMessages.length === 0 ? (
                              <p className="text-xs text-[#94A3B8] text-center py-3">
                                No WhatsApp Business API messages with this contact yet.
                              </p>
                            ) : (
                              activeThreadMessages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`max-w-[85%] px-3 py-2 rounded-xl text-xs space-y-0.5 ${
                                    m.direction === 'outbound'
                                      ? 'ml-auto bg-[#EAF3F1] text-[#0F172A]'
                                      : 'bg-[#F2F4F7] text-[#0F172A]'
                                  }`}
                                >
                                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                  <p className="text-[10px] text-[#64748B] flex items-center justify-end gap-1 font-mono-num">
                                    <span>{m.timestamp.slice(11, 16)}</span>
                                    {m.direction === 'outbound' && (
                                      <span className={m.status === 'read' ? 'text-[#0284C7]' : m.status === 'failed' ? 'text-[#B91C1C]' : ''}>
                                        {m.status === 'read' || m.status === 'delivered' ? (
                                          <CheckCheck className="w-3 h-3 inline" />
                                        ) : (
                                          m.status
                                        )}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}

                      {/* Quick WhatsApp composer */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0F172A]">Quick WhatsApp message</p>
                          <div className="flex flex-wrap items-center gap-1">
                            {quickReplies.map((qr) => (
                              <button
                                key={qr.id}
                                type="button"
                                onClick={() => setSelectedReplyId(qr.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                                  selectedReplyId === qr.id
                                    ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                                    : 'text-[#64748B] hover:bg-[#F2F4F7]'
                                }`}
                              >
                                {qr.label}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => onNavigate('setup')}
                              className="px-2 py-1 text-[11px] font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={3}
                          value={inboxMessage}
                          onChange={(e) => setInboxMessage(e.target.value)}
                          aria-label="WhatsApp message text"
                          className="w-full p-3 rounded-xl border border-[#D0D5DD] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {phone ? (
                            <>
                              {waApiReady ? (
                                <button
                                  type="button"
                                  disabled={waSending || !inboxMessage.trim()}
                                  onClick={() =>
                                    void handleSendViaCloudApi(phone, learner.payerName || learner.fullName)
                                  }
                                  className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {waSending ? 'Sending…' : 'Send via API'}
                                </button>
                              ) : null}
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={
                                  waApiReady
                                    ? 'px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5'
                                    : 'px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg inline-flex items-center gap-1.5'
                                }
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                {waApiReady ? 'Open app' : 'Send on WhatsApp'}
                              </a>
                            </>
                          ) : (
                            <span className="text-xs text-[#B45309]">Add a phone number in Full profile to open WhatsApp.</span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(inboxMessage).catch(() => {});
                              onNotify('Message copied.');
                            }}
                            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                            Copy
                          </button>
                          {waMode !== 'cloud_api' && (
                            <button
                              type="button"
                              onClick={() => onNavigate('setup')}
                              className="text-[11px] font-medium text-[#64748B] hover:text-[#0F5C4D] ml-auto cursor-pointer"
                            >
                              Connect Business API
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick payment */}
                      {modules.enabled.pay && (balance > 0 || !totalFee) && (
                        <div className="pt-4 border-t border-[#E4E7EC] space-y-2">
                          <p className="text-xs font-semibold text-[#0F172A]">
                            {totalFee ? 'Record fee payment' : 'Set term fee amount'}
                          </p>
                          <div className="flex flex-wrap sm:flex-nowrap gap-2">
                            <input
                              type="number"
                              min={1}
                              value={draftVal}
                              onChange={(e) =>
                                setInlinePayDrafts((p) => ({ ...p, [learner.id]: e.target.value }))
                              }
                              placeholder={totalFee ? String(balance) : `Amount (${profile.currencyCode})`}
                              className="flex-1 min-w-[120px] h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono-num text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => handleInlineSchoolPay(row)}
                              className="px-4 h-10 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              {totalFee ? 'Record payment' : 'Set fee'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Quick contract shortcut */}
                      <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#64748B] inline-flex items-center gap-1.5">
                          <FileSignature className="w-3.5 h-3.5 text-[#0F5C4D]" />
                          {pendingContract
                            ? `Pending agreement: ${pendingContract.referenceCode}`
                            : linkedContracts.length > 0
                            ? `${linkedContracts.length} agreement(s) on file`
                            : 'No enrolment agreement yet'}
                        </span>
                        {pendingContract && onOpenContractPortal ? (
                          <button
                            type="button"
                            onClick={() => onOpenContractPortal('parent', pendingContract.id, learner.id)}
                            className="font-semibold text-[#0F5C4D] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            Open signing link
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        ) : !pendingContract && linkedContracts.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => createAndSendLearnerContract(learner.id)}
                            className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                          >
                            Create agreement
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })() : !isSchool && activeInboxBooking ? (() => {
                const row = activeInboxBooking;
                const { booking, client, paidTotal, balance } = row;
                const phone = client?.phone || '';
                const waUrl = phone ? buildWhatsAppUrl(phone, inboxMessage, profile.phoneCountryCode) : '';
                const draftVal = inlinePayDrafts[booking.id] ?? (booking.price ? String(balance) : '');
                const linkedContracts = client
                  ? matchContractsForRecord(allContracts, client.fullName, undefined, client.phone)
                  : [];
                const pendingContract = linkedContracts.find(
                  (c) => !c.signedAt && c.status !== 'active' && c.status !== 'terminated'
                );

                return (
                  <div className="flex flex-col h-full">
                    {/* Chat-like top bar */}
                    <div className="px-4 py-3 bg-white border-b border-[#E4E7EC] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setInboxSelectedId(null)}
                          aria-label="Back to list"
                          className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div className="w-10 h-10 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center text-xs font-semibold shrink-0">
                          {getInitials(client?.fullName || copy.customerLabel)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {client?.fullName || copy.customerLabel}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {booking.serviceName} · {booking.date} {booking.time}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePin(booking.id)}
                          aria-label={pinnedIds.has(booking.id) ? 'Unpin contact' : 'Pin contact'}
                          title={pinnedIds.has(booking.id) ? 'Unpin contact' : 'Pin to top'}
                          className={`p-2 rounded-lg cursor-pointer ${
                            pinnedIds.has(booking.id)
                              ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                              : 'bg-[#F2F4F7] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        {phone && (
                          <a
                            href={`tel:${phone.replace(/\s+/g, '')}`}
                            aria-label="Call contact"
                            className="p-2 text-[#475569] hover:text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBookingId(booking.id);
                            setPayAmount('');
                          }}
                          className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Full details
                        </button>
                      </div>
                    </div>

                    <div className="p-4 md:p-5 space-y-5 flex-1 overflow-y-auto">
                      {/* 1-tap stage switcher */}
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-[#64748B]">Stage</p>
                        <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                          {sectorSalonStages.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setBookingStage(booking.id, st.id)}
                              className={`py-2 px-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                                booking.stage === st.id
                                  ? 'bg-white text-[#0F172A] shadow-xs font-semibold'
                                  : 'text-[#64748B] hover:text-[#0F172A]'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Clean balance strip */}
                      <div className="grid grid-cols-3 divide-x divide-[#E4E7EC] py-3 border-y border-[#E4E7EC]">
                        <div className="pr-3">
                          <p className="text-[11px] text-[#64748B]">Price</p>
                          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                            {booking.price ? formatMoney(booking.price, settings.country) : 'Not set'}
                          </p>
                        </div>
                        <div className="px-3">
                          <p className="text-[11px] text-[#64748B]">Paid</p>
                          <p className="font-mono-num text-sm font-semibold text-[#15803D]">
                            {formatMoney(paidTotal, settings.country)}
                          </p>
                        </div>
                        <div className="pl-3">
                          <p className="text-[11px] text-[#64748B]">Balance</p>
                          <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                            {formatMoney(balance, settings.country)}
                          </p>
                        </div>
                      </div>

                      {/* Optional live Business API chat thread */}
                      {(waApiReady || activeThreadMessages.length > 0) && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F172A]">Conversation</span>
                            <button
                              type="button"
                              onClick={() => void refreshWaData(false)}
                              className="text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className={`w-3 h-3 ${waLoadingMsgs ? 'animate-spin' : ''}`} />
                              Refresh
                            </button>
                          </div>
                          <div className="max-h-48 overflow-y-auto space-y-2 p-3 rounded-xl bg-white border border-[#E4E7EC]">
                            {activeThreadMessages.length === 0 ? (
                              <p className="text-xs text-[#94A3B8] text-center py-3">
                                No WhatsApp Business API messages with this contact yet.
                              </p>
                            ) : (
                              activeThreadMessages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`max-w-[85%] px-3 py-2 rounded-xl text-xs space-y-0.5 ${
                                    m.direction === 'outbound'
                                      ? 'ml-auto bg-[#EAF3F1] text-[#0F172A]'
                                      : 'bg-[#F2F4F7] text-[#0F172A]'
                                  }`}
                                >
                                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                  <p className="text-[10px] text-[#64748B] flex items-center justify-end gap-1 font-mono-num">
                                    <span>{m.timestamp.slice(11, 16)}</span>
                                    {m.direction === 'outbound' && (
                                      <span className={m.status === 'read' ? 'text-[#0284C7]' : m.status === 'failed' ? 'text-[#B91C1C]' : ''}>
                                        {m.status === 'read' || m.status === 'delivered' ? (
                                          <CheckCheck className="w-3 h-3 inline" />
                                        ) : (
                                          m.status
                                        )}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}

                      {/* Quick WhatsApp composer */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0F172A]">Quick WhatsApp message</p>
                          <div className="flex flex-wrap items-center gap-1">
                            {quickReplies.map((qr) => (
                              <button
                                key={qr.id}
                                type="button"
                                onClick={() => setSelectedReplyId(qr.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                                  selectedReplyId === qr.id
                                    ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                                    : 'text-[#64748B] hover:bg-[#F2F4F7]'
                                }`}
                              >
                                {qr.label}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => onNavigate('setup')}
                              className="px-2 py-1 text-[11px] font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={3}
                          value={inboxMessage}
                          onChange={(e) => setInboxMessage(e.target.value)}
                          aria-label="WhatsApp message text"
                          className="w-full p-3 rounded-xl border border-[#D0D5DD] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {phone ? (
                            <>
                              {waApiReady ? (
                                <button
                                  type="button"
                                  disabled={waSending || !inboxMessage.trim()}
                                  onClick={() =>
                                    void handleSendViaCloudApi(phone, client?.fullName || copy.customerLabel, () => {
                                      if (selectedReplyId === 'qr_confirm') markConfirmationSent(booking.id);
                                    })
                                  }
                                  className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {waSending ? 'Sending…' : 'Send via API'}
                                </button>
                              ) : null}
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  if (selectedReplyId === 'qr_confirm') markConfirmationSent(booking.id);
                                }}
                                className={
                                  waApiReady
                                    ? 'px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5'
                                    : 'px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg inline-flex items-center gap-1.5'
                                }
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                {waApiReady ? 'Open app' : 'Send on WhatsApp'}
                              </a>
                            </>
                          ) : (
                            <span className="text-xs text-[#B45309]">Add a phone number to open WhatsApp directly.</span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(inboxMessage).catch(() => {});
                              onNotify('Message copied.');
                            }}
                            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                            Copy
                          </button>
                          {waMode !== 'cloud_api' && (
                            <button
                              type="button"
                              onClick={() => onNavigate('setup')}
                              className="text-[11px] font-medium text-[#64748B] hover:text-[#0F5C4D] ml-auto cursor-pointer"
                            >
                              Connect Business API
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick payment */}
                      {modules.enabled.pay && (balance > 0 || !booking.price) && (
                        <div className="pt-4 border-t border-[#E4E7EC] space-y-2">
                          <p className="text-xs font-semibold text-[#0F172A]">
                            {booking.price ? 'Record payment' : 'Set amount'}
                          </p>
                          <div className="flex flex-wrap sm:flex-nowrap gap-2">
                            <input
                              type="number"
                              min={1}
                              value={draftVal}
                              onChange={(e) =>
                                setInlinePayDrafts((p) => ({ ...p, [booking.id]: e.target.value }))
                              }
                              placeholder={booking.price ? String(balance) : `Amount (${profile.currencyCode})`}
                              className="flex-1 min-w-[120px] h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono-num text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => handleInlineSalonPay(row)}
                              className="px-4 h-10 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              {booking.price ? 'Record payment' : 'Set price'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Quick contract shortcut */}
                      {client && (
                        <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[#64748B] inline-flex items-center gap-1.5">
                            <FileSignature className="w-3.5 h-3.5 text-[#0F5C4D]" />
                            {pendingContract
                              ? `Pending agreement: ${pendingContract.referenceCode}`
                              : linkedContracts.length > 0
                              ? `${linkedContracts.length} agreement(s) on file`
                              : 'No agreement yet'}
                          </span>
                          {pendingContract && onOpenContractPortal ? (
                            <button
                              type="button"
                              onClick={() => onOpenContractPortal('client', pendingContract.id, client.id)}
                              className="font-semibold text-[#0F5C4D] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              Open signing link
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          ) : !pendingContract && linkedContracts.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => createAndSendClientContract(booking.id)}
                              className="font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
                            >
                              Create agreement
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })() : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center">
                    <MessageCircle className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Select a contact on the left
                  </p>
                  <p className="text-xs text-[#64748B] max-w-xs">
                    Send one-tap WhatsApp reminders, update pipeline stage, or record payments right here.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'board' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
            {stages.map((stage, stageIdx) => {
              const schoolItems = isSchool
                ? filteredLearners.filter((r) => r.learner.stage === stage.id)
                : [];
              const salonItems = !isSchool
                ? filteredBookings.filter((r) => r.booking.stage === stage.id)
                : [];
              const count = isSchool ? schoolItems.length : salonItems.length;
              const isDropTarget = dragOverStage === stage.id && draggedCard !== null;

              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => {
                    if (draggedCard) {
                      e.preventDefault();
                      setDragOverStage(stage.id);
                    }
                  }}
                  onDragLeave={() => setDragOverStage((curr) => (curr === stage.id ? null : curr))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    if (!draggedCard) return;
                    if (isSchool) {
                      setLearnerStage(draggedCard.id, stage.id as SchoolStage);
                    } else {
                      setBookingStage(draggedCard.id, stage.id as SalonStage);
                    }
                    setDraggedCard(null);
                  }}
                  className={`rounded-lg border p-3 min-h-[220px] space-y-2.5 transition-colors ${
                    isDropTarget
                      ? 'border-[#0F5C4D] bg-[#EAF3F1]/60'
                      : 'border-[#E4E7EC] bg-[#F7F8FA]'
                  }`}
                >
                  <div className="flex items-baseline justify-between px-0.5 pb-1 border-b border-[#E4E7EC]">
                    <h3 className="text-xs font-semibold text-[#0F172A]">{stage.label}</h3>
                    <span className="font-mono-num text-xs text-[#64748B]">{count}</span>
                  </div>

                  {/* School cards */}
                  {isSchool &&
                    schoolItems.map((row) => {
                      const { learner, enrolment, balance, hasOverdue, totalFee } = row;
                      const draftVal = inlinePayDrafts[learner.id] ?? (totalFee ? String(balance) : '');
                      return (
                        <div
                          key={learner.id}
                          draggable
                          onDragStart={() => setDraggedCard({ id: learner.id, stage: learner.stage })}
                          onDragEnd={() => {
                            setDraggedCard(null);
                            setDragOverStage(null);
                          }}
                          className="bg-white border border-[#E4E7EC] rounded-lg p-3 space-y-2.5 cursor-grab active:cursor-grabbing"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLearnerId(learner.id);
                              setPayAmount('');
                            }}
                            className="w-full text-left space-y-1 cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-semibold text-[#0F172A] leading-snug hover:text-[#0F5C4D]">
                                {learner.fullName}
                              </span>
                              {hasOverdue && (
                                <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" aria-label="Overdue" />
                              )}
                            </div>
                            <p className="text-xs text-[#64748B]">
                              {enrolment?.gradeLabel || 'Unassigned'} · {enrolment?.feePlanName || 'No plan'}
                            </p>
                            <p className={`text-xs font-mono-num ${hasOverdue ? 'text-[#B91C1C] font-medium' : 'text-[#475569]'}`}>
                              {totalFee
                                ? `Fee ${formatMoney(totalFee, settings.country)} · Bal ${formatMoney(balance, settings.country)}`
                                : 'No amount set'}
                            </p>
                            {(() => {
                              const linked = matchContractsForRecord(
                                allContracts,
                                learner.fullName,
                                learner.payerName,
                                learner.payerPhone
                              );
                              const status = getContractSummaryStatus(linked);
                              const colorCls =
                                status.tone === 'signed'
                                  ? 'text-[#0F5C4D]'
                                  : status.tone === 'awaiting'
                                  ? 'text-[#B45309]'
                                  : 'text-[#64748B]';
                              return (
                                <p className={`text-[11px] ${colorCls}`}>
                                  {status.label} · {learner.consentCaptured ? 'Consent signed' : 'Consent needed'}
                                </p>
                              );
                            })()}
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {stageIdx > 0 && (
                              <button
                                type="button"
                                onClick={() => setLearnerStage(learner.id, SCHOOL_STAGES[stageIdx - 1].id)}
                                className="px-2 py-1 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded cursor-pointer"
                              >
                                Back
                              </button>
                            )}
                            {stageIdx < SCHOOL_STAGES.length - 1 && (
                              <button
                                type="button"
                                onClick={() => setLearnerStage(learner.id, SCHOOL_STAGES[stageIdx + 1].id)}
                                className="px-2 py-1 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded cursor-pointer"
                              >
                                Next
                              </button>
                            )}
                            {modules.enabled.remind && (learner.payerPhone ? (
                              <a
                                href={buildWhatsAppUrl(
                                  learner.payerPhone,
                                  `Hello ${getFirstName(learner.payerName)}, friendly reminder from ${settings.businessName}: ${formatMoney(balance, settings.country)} is due for ${learner.fullName}. Thank you!`,
                                  profile.phoneCountryCode
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-auto px-2 py-1 text-[11px] font-medium text-[#15803D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded inline-flex items-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftBanner({
                                    kind: 'reminder',
                                    phone: learner.payerPhone,
                                    text: `Hello ${getFirstName(learner.payerName)}, a friendly reminder that ${formatMoney(balance, settings.country)} is due for ${learner.fullName}. Thank you.`,
                                  })
                                }
                                className="ml-auto px-2 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded cursor-pointer"
                              >
                                Reminder
                              </button>
                            ))}
                          </div>

                          {modules.enabled.pay && stageIdx < 3 && (
                            <div className="flex gap-1.5 pt-1 border-t border-[#F2F4F7]">
                              <input
                                type="number"
                                min={1}
                                value={draftVal}
                                onChange={(e) =>
                                  setInlinePayDrafts((p) => ({ ...p, [learner.id]: e.target.value }))
                                }
                                placeholder={totalFee ? String(balance) : 'Amount'}
                                aria-label={`Payment amount for ${learner.fullName}`}
                                className="w-full min-w-0 h-8 px-2 rounded border border-[#D0D5DD] font-mono-num text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleInlineSchoolPay(row)}
                                className="px-2.5 h-8 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {totalFee ? 'Pay' : 'Set'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                  {/* Salon cards */}
                  {!isSchool &&
                    salonItems.map((row) => {
                      const { booking, client, balance } = row;
                      const draftVal = inlinePayDrafts[booking.id] ?? (booking.price ? String(balance) : '');
                      return (
                        <div
                          key={booking.id}
                          draggable
                          onDragStart={() => setDraggedCard({ id: booking.id, stage: booking.stage })}
                          onDragEnd={() => {
                            setDraggedCard(null);
                            setDragOverStage(null);
                          }}
                          className="bg-white border border-[#E4E7EC] rounded-lg p-3 space-y-2.5 cursor-grab active:cursor-grabbing"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBookingId(booking.id);
                              setPayAmount('');
                            }}
                            className="w-full text-left space-y-1 cursor-pointer"
                          >
                            <div className="text-sm font-semibold text-[#0F172A] hover:text-[#0F5C4D]">
                              {client?.fullName || 'Client'}
                            </div>
                            <p className="text-xs text-[#64748B]">
                              {booking.serviceName} · {booking.date} {booking.time}
                            </p>
                            <p className="text-xs font-mono-num text-[#475569]">
                              {booking.price
                                ? `${formatMoney(booking.price, settings.country)} · Bal ${formatMoney(balance, settings.country)}`
                                : 'No amount set'}
                            </p>
                          </button>

                          {/* Quick resource assignment */}
                          <select
                            aria-label={`${copy.resourceLabel} for ${client?.fullName || copy.customerLabel.toLowerCase()}`}
                            value={booking.staffId}
                            onChange={(e) => assignBookingStaff(booking.id, e.target.value)}
                            className="w-full h-8 px-2 rounded border border-[#E4E7EC] bg-white text-xs text-[#0F172A]"
                          >
                            <option value="">Choose {copy.resourceLabel.toLowerCase()}</option>
                            {data.staff.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name}
                              </option>
                            ))}
                          </select>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {stageIdx > 0 && (
                              <button
                                type="button"
                                onClick={() => setBookingStage(booking.id, sectorSalonStages[stageIdx - 1].id)}
                                className="px-2 py-1 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded cursor-pointer"
                              >
                                Back
                              </button>
                            )}
                            {stageIdx < sectorSalonStages.length - 1 && (
                              <button
                                type="button"
                                onClick={() => setBookingStage(booking.id, sectorSalonStages[stageIdx + 1].id)}
                                className="px-2 py-1 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded cursor-pointer"
                              >
                                Next
                              </button>
                            )}
                            {modules.enabled.remind && (client?.phone ? (
                              <a
                                href={buildWhatsAppUrl(
                                  client.phone,
                                  `Hi ${getFirstName(client.fullName)}, reminder about your ${booking.serviceName} on ${booking.date} at ${booking.time} with ${settings.businessName}. See you soon!`,
                                  profile.phoneCountryCode
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-auto px-2 py-1 text-[11px] font-medium text-[#15803D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded inline-flex items-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftBanner({
                                    kind: 'reminder',
                                    phone: client?.phone,
                                    text: `Hi ${getFirstName(client?.fullName || '')}, a reminder about your ${booking.serviceName} on ${booking.date} at ${booking.time}. See you soon!`,
                                  })
                                }
                                className="ml-auto px-2 py-1 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded cursor-pointer"
                              >
                                Reminder
                              </button>
                            ))}
                          </div>

                          {modules.enabled.pay && balance > 0 && (
                            <div className="flex gap-1.5 pt-1 border-t border-[#F2F4F7]">
                              <input
                                type="number"
                                min={1}
                                value={draftVal}
                                onChange={(e) =>
                                  setInlinePayDrafts((p) => ({ ...p, [booking.id]: e.target.value }))
                                }
                                placeholder={booking.price ? String(balance) : 'Amount'}
                                aria-label={`Payment amount for ${client?.fullName || 'client'}`}
                                className="w-full min-w-0 h-8 px-2 rounded border border-[#D0D5DD] font-mono-num text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleInlineSalonPay(row)}
                                className="px-2.5 h-8 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {booking.price ? 'Pay' : 'Set'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                  {count === 0 && (
                    <p className="text-xs text-[#94A3B8] py-4 text-center">No items yet</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="border border-[#E4E7EC] rounded-lg overflow-x-auto">
            {isSchool ? (
              <table className="w-full text-sm border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 px-4">Learner</th>
                    <th className="py-2.5 px-4">Class &amp; plan</th>
                    <th className="py-2.5 px-4">Guardian / payer</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4 text-right">Balance</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filteredLearners.map(({ learner, guardians, enrolment, balance, hasOverdue, hasDraft }) => {
                    const phone = guardians[0]?.phone || learner.payerPhone;
                    return (
                    <tr
                      key={learner.id}
                      onClick={() => {
                        setSelectedLearnerId(learner.id);
                        setPayAmount('');
                      }}
                      className="hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#0F172A]">{learner.fullName}</div>
                        {learner.externalId && (
                          <div className="font-mono-num text-xs text-[#64748B]">{learner.externalId}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">
                        {enrolment?.gradeLabel} · {enrolment?.feePlanName}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">
                        <div>{guardians[0]?.fullName || learner.payerName}</div>
                        <div className="font-mono-num text-xs text-[#64748B]">
                          {phone}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#0F172A]">{learner.stage}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#0F172A]">
                        {formatMoney(balance, settings.country)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium">
                        {hasOverdue ? (
                          <span className="text-[#B91C1C]">Overdue</span>
                        ) : hasDraft ? (
                          <span className="text-[#B45309]">Draft invoice</span>
                        ) : balance === 0 ? (
                          <span className="text-[#15803D]">Paid</span>
                        ) : (
                          <span className="text-[#475569]">Open</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        {phone ? (
                          <a
                            href={buildWhatsAppUrl(
                              phone,
                              `Hello ${getFirstName(learner.payerName)}, friendly update from ${settings.businessName} regarding ${learner.fullName}.`,
                              profile.phoneCountryCode
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#15803D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Chat
                          </a>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Staff</th>
                    <th className="py-2.5 px-4">Slot</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4 text-right">Balance</th>
                    <th className="py-2.5 px-4 text-right">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filteredBookings.map(({ booking, client, balance }) => (
                    <tr
                      key={booking.id}
                      onClick={() => {
                        setSelectedBookingId(booking.id);
                        setPayAmount('');
                      }}
                      className="hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#0F172A]">{client?.fullName}</div>
                        <div className="font-mono-num text-xs text-[#64748B]">{client?.phone}</div>
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">{booking.serviceName}</td>
                      <td className="py-2.5 px-4 text-[#475569]">{booking.staffName}</td>
                      <td className="py-2.5 px-4 font-mono-num text-[#0F172A]">
                        {booking.date} · {booking.time}
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#0F172A]">{booking.stage}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#0F172A]">
                        {formatMoney(balance, settings.country)}
                      </td>
                      <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        {client?.phone ? (
                          <a
                            href={buildWhatsAppUrl(
                              client.phone,
                              `Hi ${getFirstName(client.fullName)}, reminder about your ${booking.serviceName} on ${booking.date} at ${booking.time} with ${settings.businessName}.`,
                              profile.phoneCountryCode
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#15803D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Chat
                          </a>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + View Switcher + Customize */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            {isSchool
              ? `Applied → Enrolled → Invoiced → Paid · ${profile.currencyCode}`
              : `${sectorSalonStages.map((s) => s.label).join(' → ')} · ${profile.currencyCode}`}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            {isSchool ? 'Enrolment pipeline' : `${copy.customerLabel} inbox & pipeline`}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('inbox')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                viewMode === 'inbox' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Inbox
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'board' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Table
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowModulesPanel((v) => !v)}
            aria-expanded={showModulesPanel}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showModulesPanel
                ? 'border-[#0F5C4D] bg-[#EAF3F1] text-[#0F5C4D]'
                : 'border-[#E4E7EC] bg-white text-[#0F172A] hover:border-[#D0D5DD]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showModulesPanel ? 'Done' : 'Customize'}
          </button>
          {!modules.enabled.addbox && !modules.enabled.forms && (
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSchool ? 'New enrolment' : copy.newBookingButtonLabel}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Modules & Role Presets panel */}
      {showModulesPanel && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Role presets</h2>
              <p className="text-xs text-[#64748B]">
                Choose a starting layout, then toggle or reorder individual modules below.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ROLE_PRESETS) as RolePresetName[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                    modules.activePreset === preset
                      ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                      : 'bg-white border-[#E4E7EC] text-[#0F172A] hover:border-[#0F5C4D]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E4E7EC] flex flex-wrap gap-2">
            {[...MODULE_ORDER_DEFAULT.filter((k) => k !== 'comm' || !isSchool), 'pay', 'remind'].map(
              (k) => {
                const key = k as ModuleKey | FeatureKey;
                const active = Boolean(modules.enabled[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleModuleKey(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D]'
                        : 'bg-white border-[#E4E7EC] text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {MODULE_LABELS[key]}: {active ? 'On' : 'Off'}
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* Reminder Draft / Validation Banner */}
      {draftBanner && (
        <div
          role={draftBanner.kind === 'warning' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${
            draftBanner.kind === 'warning'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-white border-[#0F5C4D] text-[#0F172A]'
          }`}
        >
          <span>{draftBanner.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {draftBanner.kind === 'reminder' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(draftBanner.text).catch(() => {});
                    onNotify('Draft reminder copied.');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
                {draftBanner.phone && (
                  <a
                    href={buildWhatsAppUrl(
                      draftBanner.phone,
                      draftBanner.text,
                      profile.phoneCountryCode
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1"
                  >
                    WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setDraftBanner(null)}
              aria-label="Dismiss banner"
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Render enabled modules in user-configured order */}
      {orderedModules.map((key) => renderModuleCard(key, renderModuleBody(key)))}

      {orderedModules.length === 0 && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#475569]">All modules are hidden right now.</p>
          <button
            type="button"
            onClick={() => applyPreset('Owner')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
          >
            Restore Owner preset
          </button>
        </div>
      )}

      {/* SCHOOL DETAIL DRAWER */}
      {selectedLearnerRow && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25" onClick={() => setSelectedLearnerId(null)}>
          <div
            className="w-full max-w-lg bg-white h-full border-l border-[#E4E7EC] overflow-y-auto p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#64748B]">
                  {selectedLearnerRow.enrolment?.gradeLabel} · {selectedLearnerRow.enrolment?.feePlanName}
                  {selectedLearnerRow.learner.externalId ? ` · ${selectedLearnerRow.learner.externalId}` : ''}
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#0F172A] mt-0.5">
                  {selectedLearnerRow.learner.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLearnerId(null)}
                aria-label="Close detail panel"
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#64748B]">Pipeline stage</p>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                {SCHOOL_STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setLearnerStage(selectedLearnerRow.learner.id, st.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      selectedLearnerRow.learner.stage === st.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E4E7EC] space-y-3 text-sm">
              <h3 className="text-xs font-semibold text-[#64748B]">Linked guardian &amp; fee payer</h3>
              {selectedLearnerRow.guardians.map((g) => {
                const siblings = data.learners.filter(
                  (l) => l.id !== selectedLearnerRow.learner.id && l.guardianIds.includes(g.id)
                );
                return (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#0F172A]">
                        {g.fullName} · {g.relationship}
                      </span>
                      <span className="font-mono-num text-xs text-[#475569]">{g.phone}</span>
                    </div>
                    {siblings.length > 0 && (
                      <p className="text-xs text-[#64748B]">
                        Other learner(s) on this guardian: {siblings.map((s) => s.fullName).join(', ')}
                      </p>
                    )}
                  </div>
                );
              })}
              <div className="pt-2 text-xs text-[#475569]">
                Fee payer: <span className="font-medium text-[#0F172A]">{selectedLearnerRow.learner.payerName}</span>{' '}
                · <span className="font-mono-num">{selectedLearnerRow.learner.payerPhone}</span>
              </div>
              <div className="text-xs text-[#64748B]">
                Consent: {selectedLearnerRow.learner.consentLaw}{' '}
                {selectedLearnerRow.learner.consentCaptured ? 'captured' : 'pending'}
              </div>
            </div>

            {/* Parent contract signing & next step workflow */}
            {(() => {
              const learner = selectedLearnerRow.learner;
              const linked = matchContractsForRecord(
                allContracts,
                learner.fullName,
                learner.payerName,
                learner.payerPhone
              );
              const signedCount = linked.filter((c) => Boolean(c.signedAt) || c.status === 'active').length;
              const primaryPending = linked.find(
                (c) => !c.signedAt && c.status !== 'active' && c.status !== 'terminated'
              );
              return (
                <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                      <FileSignature className="w-3.5 h-3.5 text-[#0F5C4D]" />
                      Parent contracts &amp; e-signing
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      {signedCount}/{linked.length} signed
                    </span>
                  </div>

                  {/* Next recommended workflow step */}
                  {signedCount === 0 ? (
                    <div className="p-3 bg-[#F7F8FA] rounded-lg space-y-2">
                      <p className="text-xs text-[#0F172A]">
                        <strong>Next step:</strong>{' '}
                        {primaryPending
                          ? 'Send the pending enrolment agreement to the parent to sign electronically.'
                          : 'Generate an enrolment & fee agreement so the parent can sign online.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {!primaryPending ? (
                          <button
                            type="button"
                            onClick={() => createAndSendLearnerContract(learner.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                          >
                            Create &amp; send contract
                          </button>
                        ) : (
                          <>
                            {onOpenContractPortal && (
                              <button
                                type="button"
                                onClick={() => onOpenContractPortal('parent', primaryPending.id, learner.id)}
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                              >
                                Open parent signing view
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const url = buildContractSigningUrl({
                                  portalKind: 'parent',
                                  contractId: primaryPending.id,
                                  learnerId: learner.id,
                                });
                                navigator.clipboard?.writeText(url).catch(() => undefined);
                                onNotify('Parent signing link copied.');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              Copy link
                            </button>
                            {learner.payerPhone && (
                              <a
                                href={buildWhatsAppUrl(
                                  learner.payerPhone,
                                  `Hello ${learner.payerName}, please review and sign the enrolment agreement for ${learner.fullName} at ${settings.businessName}: ${buildContractSigningUrl({ portalKind: 'parent', contractId: primaryPending.id, learnerId: learner.id })}`,
                                  profile.phoneCountryCode
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] rounded-lg inline-flex items-center gap-1"
                              >
                                WhatsApp parent
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {linked.length > 0 && (
                    <div className="divide-y divide-[#F1F5F9]">
                      {linked.map((c) => {
                        const isSigned = Boolean(c.signedAt) || c.status === 'active';
                        return (
                          <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-medium text-[#0F172A] truncate">{c.title}</p>
                              <p className="text-[11px] text-[#64748B] font-mono">
                                {c.referenceCode} ·{' '}
                                {isSigned
                                  ? `Signed by ${c.signedByName ?? c.counterpartyName} on ${c.signedAt ?? '—'}`
                                  : c.status.replace('_', ' ')}
                              </p>
                            </div>
                            {onOpenContractPortal && !isSigned && (
                              <button
                                type="button"
                                onClick={() => onOpenContractPortal('parent', c.id, learner.id)}
                                className="text-[11px] font-semibold text-[#0F5C4D] hover:underline shrink-0 cursor-pointer"
                              >
                                Sign
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onNavigate('contracts')}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    Manage all contracts
                  </button>
                </div>
              );
            })()}

            {isModuleEnabled(settings, 'ai') && (
              <RecordAiBriefCard
                data={data}
                recordKey={selectedLearnerRow.learner.id}
                recipientName={selectedLearnerRow.learner.fullName}
                recipientPhone={selectedLearnerRow.learner.payerPhone}
                recordPayload={{
                  learner: selectedLearnerRow.learner.fullName,
                  stage: selectedLearnerRow.learner.stage,
                  grade: selectedLearnerRow.enrolment?.gradeLabel,
                  payer: selectedLearnerRow.learner.payerName,
                  consentCaptured: selectedLearnerRow.learner.consentCaptured,
                  consentLaw: selectedLearnerRow.learner.consentLaw,
                  notes: selectedLearnerRow.learner.notes,
                  totalFee: selectedLearnerRow.totalFee,
                  totalPaid: selectedLearnerRow.totalPaid,
                  balance: selectedLearnerRow.balance,
                  invoices: selectedLearnerRow.invoices.map((i) => ({
                    invoiceNumber: i.invoiceNumber,
                    status: i.status,
                    dueDate: i.dueDate,
                    balance: getInvoiceBalance(i),
                  })),
                  linkedDocs: (data.docs ?? [])
                    .filter((d) =>
                      d.linkedName.toLowerCase().includes(selectedLearnerRow.learner.fullName.toLowerCase())
                    )
                    .map((d) => ({ title: d.title, status: d.status, tool: d.recommendedTool })),
                }}
                onUpdateData={onUpdateData}
                onNotify={onNotify}
              />
            )}

            <div className="pt-4 border-t border-[#E4E7EC] space-y-4">
              <h3 className="text-xs font-semibold text-[#64748B]">Invoices &amp; fee payments</h3>
              {selectedLearnerRow.invoices.map((inv) => {
                const statusLabel = getInvoiceDisplayStatus(inv);
                const paid = getInvoicePaidTotal(inv);
                const balance = getInvoiceBalance(inv);
                const waText =
                  statusLabel === 'Overdue'
                    ? `Hello ${inv.payerName}, a friendly reminder that invoice ${inv.invoiceNumber} for ${selectedLearnerRow.learner.fullName} has an overdue balance of ${formatMoney(balance, settings.country)} (due ${inv.dueDate}).`
                    : `Hello ${inv.payerName}, here is invoice ${inv.invoiceNumber} from ${settings.businessName} for ${selectedLearnerRow.learner.fullName}: ${formatMoney(balance, settings.country)} due ${inv.dueDate}.`;

                return (
                  <div key={inv.id} className="space-y-3 pb-4 border-b border-[#E4E7EC] last:border-b-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-num text-sm font-semibold text-[#0F172A]">
                          {inv.invoiceNumber}
                        </p>
                        <p className="text-xs text-[#64748B]">{inv.description}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          statusLabel === 'Overdue'
                            ? 'text-[#B91C1C]'
                            : statusLabel === 'Paid'
                            ? 'text-[#15803D]'
                            : statusLabel === 'Draft' || statusLabel === 'Part-paid'
                            ? 'text-[#B45309]'
                            : 'text-[#475569]'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#475569]">
                      <span>
                        Total: <span className="font-mono-num text-[#0F172A]">{formatMoney(inv.amountDue, settings.country)}</span>
                        {' · '}Paid: <span className="font-mono-num text-[#0F172A]">{formatMoney(paid, settings.country)}</span>
                      </span>
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        Due {formatMoney(balance, settings.country)}
                      </span>
                    </div>

                    {inv.status === 'draft' ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => approveAndSendInvoice(inv.id, selectedLearnerRow.learner.id)}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                        >
                          Approve &amp; mark sent
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPrint({ type: 'invoice', invoice: inv })}
                          className="px-3 py-2 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#64748B]" />
                          Print invoice
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPrint({ type: 'invoice', invoice: inv })}
                          className="px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3 h-3 text-[#64748B]" />
                          Print invoice
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPrint({
                              type: 'family_statement',
                              guardianId: selectedLearnerRow.learner.guardianIds[0],
                              payerName: inv.payerName,
                              payerPhone: inv.payerPhone,
                            })
                          }
                          className="px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg cursor-pointer"
                        >
                          Family statement
                        </button>
                        <a
                          href={buildWhatsAppUrl(inv.payerPhone, waText, profile.phoneCountryCode)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1.5"
                        >
                          {statusLabel === 'Overdue' ? 'Send overdue follow-up' : 'Send on WhatsApp'}
                          <ExternalLink className="w-3 h-3 text-[#64748B]" />
                        </a>
                      </div>
                    )}

                    {inv.status !== 'draft' && balance > 0 && (
                      <div className="pt-2 space-y-2">
                        <p className="text-xs font-medium text-[#0F172A]">
                          Record payment (part payments supported)
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            placeholder={String(balance)}
                            className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] font-mono-num text-xs"
                          />
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                            className="h-9 px-2 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                          >
                            {profile.paymentMethods.map((m) => (
                              <option key={m} value={m}>
                                {PAYMENT_METHOD_LABELS[m]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={payRef}
                            onChange={(e) => setPayRef(e.target.value)}
                            placeholder="Ref / receipt"
                            className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => recordInvoicePaymentDrawer(inv.id, selectedLearnerRow.learner.id, balance)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                        >
                          Save payment
                        </button>
                      </div>
                    )}

                    {inv.payments.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <p className="text-[11px] font-medium text-[#64748B]">Payment history</p>
                        {inv.payments.map((p) => (
                          <div key={p.id} className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                            <span>
                              {p.date} · {PAYMENT_METHOD_LABELS[p.method]} · {p.reference}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono-num text-[#0F172A]">
                                {formatMoney(p.amount, settings.country)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenPrint({ type: 'school_receipt', invoice: inv, payment: p })}
                                className="text-[11px] font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                              >
                                Receipt
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SALON DETAIL DRAWER */}
      {selectedBookingRow && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25" onClick={() => setSelectedBookingId(null)}>
          <div
            className="w-full max-w-lg bg-white h-full border-l border-[#E4E7EC] overflow-y-auto p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#64748B]">
                  {selectedBookingRow.booking.serviceName} · {selectedBookingRow.booking.staffName}
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#0F172A] mt-0.5">
                  {selectedBookingRow.client?.fullName || 'Client'}
                </h2>
                <p className="font-mono-num text-xs text-[#475569] mt-1">
                  {selectedBookingRow.client?.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBookingId(null)}
                aria-label="Close detail panel"
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#64748B]">Pipeline stage</p>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                {SALON_STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setBookingStage(selectedBookingRow.booking.id, st.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      selectedBookingRow.booking.stage === st.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-[#E4E7EC] text-sm">
              <div>
                <dt className="text-xs text-[#64748B]">Date &amp; time</dt>
                <dd className="font-mono-num text-[#0F172A] mt-0.5">
                  {selectedBookingRow.booking.date} · {selectedBookingRow.booking.time}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Service price</dt>
                <dd className="font-mono-num text-[#0F172A] mt-0.5">
                  {formatMoney(selectedBookingRow.booking.price, settings.country)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Deposit</dt>
                <dd className="text-[#0F172A] mt-0.5">
                  {selectedBookingRow.booking.depositStatus === 'paid'
                    ? 'Paid'
                    : selectedBookingRow.booking.depositStatus === 'requested'
                    ? `${formatMoney(selectedBookingRow.booking.depositRequired, settings.country)} requested`
                    : 'Not required'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Remaining balance</dt>
                <dd className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                  {formatMoney(selectedBookingRow.balance, settings.country)}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 pt-2">
              <a
                href={buildWhatsAppUrl(
                  selectedBookingRow.client?.phone ?? '',
                  selectedBookingRow.booking.stage === 'rebook'
                    ? `Hi ${selectedBookingRow.client?.fullName}! Ready to rebook your ${selectedBookingRow.booking.serviceName} at ${settings.businessName}?`
                    : `Hi ${selectedBookingRow.client?.fullName}! Confirming your ${selectedBookingRow.booking.serviceName} appointment at ${settings.businessName} on ${selectedBookingRow.booking.date} at ${selectedBookingRow.booking.time}.`,
                  profile.phoneCountryCode
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => markConfirmationSent(selectedBookingRow.booking.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5"
              >
                {selectedBookingRow.booking.stage === 'rebook' ? 'Send rebook link' : 'Send WhatsApp confirmation'}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onOpenPrint({ type: 'salon_receipt', booking: selectedBookingRow.booking })}
                className="px-3.5 py-2 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#64748B]" />
                Print receipt
              </button>
            </div>

            {/* Request hold status (unpaid public requests do not block the calendar until approved or paid) */}
            {(() => {
              const bk = selectedBookingRow.booking;
              const isPaid = bk.depositStatus === 'paid' || bk.payments.length > 0;
              const isPendingHold =
                (bk.holdStatus === 'pending_request' || (bk.source === 'web_intake' && bk.holdStatus !== 'held')) &&
                bk.stage === 'booked' &&
                !isPaid;
              if (!isPendingHold) return null;
              return (
                <div className="p-3.5 rounded-lg bg-[#FEF3C7]/60 border border-[#FDE68A] flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
                  <div>
                    <p className="font-semibold">Pending request — {copy.resourceLabel.toLowerCase()} not held</p>
                    <p className="mt-0.5">
                      Approve or record a deposit payment to lock {bk.date}
                      {bk.endDate && bk.endDate !== bk.date ? ` to ${bk.endDate}` : ''} on your calendar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookingStage(bk.id, 'confirmed')}
                    className="px-3 py-1.5 rounded-lg bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white font-semibold cursor-pointer shrink-0"
                  >
                    Approve &amp; hold
                  </button>
                </div>
              );
            })()}

            {/* Booking answers & attached files — one unified record */}
            {(() => {
              const bk = selectedBookingRow.booking;
              const cli = selectedBookingRow.client;
              const answers = Array.isArray(bk.customAnswers) ? bk.customAnswers : [];
              const docRefs = Array.from(
                new Set([...(bk.attachedDocRefs ?? []), ...(cli?.attachedDocRefs ?? [])])
              );
              const linkedDocs = (data.docs ?? []).filter((d) => docRefs.includes(d.referenceCode));
              const legacyFields =
                answers.length === 0 && cli?.customFields
                  ? Object.entries(cli.customFields).filter(([, v]) => Boolean(v && String(v).trim()))
                  : [];
              if (answers.length === 0 && docRefs.length === 0 && legacyFields.length === 0) return null;
              return (
                <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#64748B]">
                      Booking answers &amp; attached files
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      {answers.length + legacyFields.length} answer{answers.length + legacyFields.length === 1 ? '' : 's'}
                      {docRefs.length > 0 ? ` · ${docRefs.length} file${docRefs.length === 1 ? '' : 's'}` : ''}
                    </span>
                  </div>
                  {(answers.length > 0 || legacyFields.length > 0) && (
                    <dl className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E4E7EC] bg-[#F7F8FA]/60 text-xs">
                      {answers.map((a, idx) => (
                        <div key={`${a.fieldId}-${idx}`} className="px-3 py-2 flex items-start justify-between gap-3">
                          <dt className="text-[#64748B]">
                            {a.label}
                            {a.sensitive && (
                              <span className="ml-1.5 text-[10px] text-[#92400E] font-medium">private</span>
                            )}
                          </dt>
                          <dd className="text-right font-medium text-[#0F172A] break-words max-w-[60%]">
                            {a.value}
                            {a.docRef && (
                              <span className="ml-1.5 font-mono-num text-[10px] text-[#0F5C4D]">
                                {a.docRef}
                              </span>
                            )}
                          </dd>
                        </div>
                      ))}
                      {legacyFields.map(([k, v]) => (
                        <div key={`legacy-${k}`} className="px-3 py-2 flex items-start justify-between gap-3">
                          <dt className="text-[#64748B]">{k}</dt>
                          <dd className="text-right font-medium text-[#0F172A] break-words max-w-[60%]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {docRefs.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {docRefs.map((ref) => {
                        const docItem = linkedDocs.find((d) => d.referenceCode === ref);
                        return (
                          <button
                            key={ref}
                            type="button"
                            onClick={() => (onOpenDoc ? onOpenDoc(ref) : onNavigate('docs'))}
                            className="px-2.5 py-1.5 rounded-lg bg-[#EAF3F1] hover:bg-[#DCECE8] text-[#0F5C4D] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span className="font-mono-num font-semibold">{ref}</span>
                            {docItem ? <span className="truncate max-w-[160px]">{docItem.fileName || docItem.title}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Client agreements & signing workflow */}
            {(() => {
              const client = selectedBookingRow.client;
              const booking = selectedBookingRow.booking;
              if (!client) return null;
              const linked = matchContractsForRecord(allContracts, client.fullName, undefined, client.phone);
              const pending = linked.find((c) => !c.signedAt && c.status !== 'active' && c.status !== 'terminated');
              return (
                <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                      <FileSignature className="w-3.5 h-3.5 text-[#0F5C4D]" />
                      Client agreements &amp; waivers
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      {linked.length} linked
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!pending && linked.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => createAndSendClientContract(booking.id)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                      >
                        Create service agreement
                      </button>
                    ) : pending && onOpenContractPortal ? (
                      <button
                        type="button"
                        onClick={() => onOpenContractPortal('client', pending.id, client.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                      >
                        Open client signing view
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onNavigate('contracts')}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg cursor-pointer"
                    >
                      All contracts
                    </button>
                  </div>
                </div>
              );
            })()}

            {isModuleEnabled(settings, 'ai') && (
              <RecordAiBriefCard
                data={data}
                recordKey={selectedBookingRow.booking.id}
                recipientName={selectedBookingRow.client?.fullName || 'Client'}
                recipientPhone={selectedBookingRow.client?.phone || ''}
                recordPayload={{
                  client: selectedBookingRow.client?.fullName,
                  notes: selectedBookingRow.client?.notes,
                  service: selectedBookingRow.booking.serviceName,
                  staff: selectedBookingRow.booking.staffName,
                  date: selectedBookingRow.booking.date,
                  time: selectedBookingRow.booking.time,
                  stage: selectedBookingRow.booking.stage,
                  price: selectedBookingRow.booking.price,
                  paidTotal: selectedBookingRow.paidTotal,
                  balance: selectedBookingRow.balance,
                  depositStatus: selectedBookingRow.booking.depositStatus,
                  linkedDocs: (data.docs ?? [])
                    .filter((d) =>
                      Boolean(selectedBookingRow.client?.fullName) &&
                      d.linkedName.toLowerCase().includes(selectedBookingRow.client!.fullName.toLowerCase())
                    )
                    .map((d) => ({ title: d.title, status: d.status, tool: d.recommendedTool })),
                }}
                onUpdateData={onUpdateData}
                onNotify={onNotify}
              />
            )}

            {selectedBookingRow.balance > 0 && (
              <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Record deposit or payment
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder={String(
                      selectedBookingRow.booking.depositStatus === 'requested'
                        ? selectedBookingRow.booking.depositRequired
                        : selectedBookingRow.balance
                    )}
                    className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] font-mono-num text-xs"
                  />
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="h-9 px-2 rounded-lg border border-[#D0D5DD] bg-white text-xs"
                  >
                    {profile.paymentMethods.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Ref"
                    className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    recordBookingPaymentDrawer(
                      selectedBookingRow.booking.id,
                      selectedBookingRow.booking.depositStatus === 'requested'
                        ? selectedBookingRow.booking.depositRequired
                        : selectedBookingRow.balance,
                      selectedBookingRow.balance
                    )
                  }
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg cursor-pointer"
                >
                  Save payment
                </button>
              </div>
            )}

            {selectedBookingRow.booking.payments.length > 0 && (
              <div className="pt-4 border-t border-[#E4E7EC] space-y-1.5">
                <p className="text-xs font-semibold text-[#64748B]">Payments recorded</p>
                {selectedBookingRow.booking.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs text-[#475569]">
                    <span>
                      {p.date} · {PAYMENT_METHOD_LABELS[p.method]} · {p.reference}
                    </span>
                    <span className="font-mono-num text-[#0F172A]">
                      {formatMoney(p.amount, settings.country)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
