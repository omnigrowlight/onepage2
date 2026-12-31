import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  FileSpreadsheet,
  History,
  Loader2,
  Save,
  ScanLine,
  Send,
  Upload,
  X,
} from 'lucide-react';
import {
  COUNTRY_PROFILES,
  buildWhatsAppUrl,
  normalizePhone,
} from '../data/countryConfig';
import { createDefaultDocs, todayIso, uid } from '../store/storage';
import type { PendingLedgerDraft } from '../types/customerLedger';
import type {
  AttendanceEntry,
  AttendanceRegisterSession,
  AttendanceStatus,
  DigitisedDocRecord,
  Enrolment,
  FeeReminderLog,
  GradeClass,
  Guardian,
  Learner,
  OmniGrowData,
} from '../types/omnigrow';

interface AttendanceViewProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onSendToLedger?: (draft: PendingLedgerDraft) => void;
  onNotify: (msg: string) => void;
}

type AttendanceTab = 'register' | 'upload' | 'scan' | 'history';

interface ParsedRosterRow {
  rowNum: number;
  gradeLabel: string;
  learnerName: string;
  externalId: string;
  guardianName: string;
  guardianPhone: string;
  date: string;
  status: AttendanceStatus | null;
  note: string;
  matchedLearnerId?: string;
}

interface ScannedRow {
  id: string;
  learnerName: string;
  status: AttendanceStatus;
  note: string;
  confidence: 'high' | 'medium' | 'low';
  matchedLearnerId: string; // empty string => create new learner on import
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeStatus(raw: string): AttendanceStatus | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (['p', 'present', '✓', 'yes', '1', 'here', 'in'].includes(s)) return 'present';
  if (['a', 'absent', 'x', 'no', '0', 'away', 'miss'].includes(s)) return 'absent';
  if (['l', 'late', 'tardy'].includes(s)) return 'late';
  if (['e', 'excused', 's', 'sick', 'medical', 'm'].includes(s)) return 'excused';
  return null;
}

function gradeLabelFor(g: GradeClass): string {
  return g.className ? `${g.grade} ${g.className}`.trim() : g.grade;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  data,
  onUpdateData,
  onSendToLedger,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const grades = data.grades ?? [];
  const sessions = data.attendanceRecords ?? [];

  const [tab, setTab] = useState<AttendanceTab>('register');
  const [selectedGradeId, setSelectedGradeId] = useState<string>(grades[0]?.id ?? 'all');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso(0));
  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceEntry>>({});
  const [dirty, setDirty] = useState(false);

  // CSV Roster / Attendance Upload state
  const [csvText, setCsvText] = useState('');
  const [defaultImportDate, setDefaultImportDate] = useState(todayIso(0));
  const [defaultImportGradeId, setDefaultImportGradeId] = useState(grades[0]?.id ?? '');

  // AI Paper Register OCR state
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanFileName, setScanFileName] = useState('');
  const [scanPreviewUrl, setScanPreviewUrl] = useState('');
  const [scanClassLabel, setScanClassLabel] = useState('');
  const [scanDate, setScanDate] = useState(todayIso(0));
  const [scanWarnings, setScanWarnings] = useState<string[]>([]);
  const [scanRows, setScanRows] = useState<ScannedRow[]>([]);
  const [scanDocRef, setScanDocRef] = useState('');

  // History filter
  const [historyGradeFilter, setHistoryGradeFilter] = useState<string>('all');

  // Batch absence alert dispatch state
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [alertDraftMessages, setAlertDraftMessages] = useState<Record<string, string>>({});

  // Resolve learners for active class
  const activeGrade = grades.find((g) => g.id === selectedGradeId);
  const activeGradeLabel = activeGrade ? gradeLabelFor(activeGrade) : 'All classes';

  const classLearners = useMemo(() => {
    if (selectedGradeId === 'all') return data.learners;
    const enrolledIds = new Set(
      data.enrolments
        .filter((e) => e.gradeClassId === selectedGradeId && e.status !== 'archived')
        .map((e) => e.learnerId)
    );
    return data.learners.filter((l) => enrolledIds.has(l.id));
  }, [data.learners, data.enrolments, selectedGradeId]);

  const existingSession = useMemo(
    () =>
      sessions.find(
        (s) => s.gradeClassId === selectedGradeId && s.date === selectedDate
      ),
    [sessions, selectedGradeId, selectedDate]
  );

  // Build effective entry map for Daily Register
  const entryMap = useMemo(() => {
    const map: Record<string, AttendanceEntry> = {};
    for (const l of classLearners) {
      const saved = existingSession?.entries.find((e) => e.learnerId === l.id);
      map[l.id] = draftEntries[l.id] ??
        saved ?? {
          learnerId: l.id,
          learnerName: l.fullName,
          status: 'present',
          note: '',
        };
    }
    return map;
  }, [classLearners, existingSession, draftEntries]);

  const dailyStats = useMemo(() => {
    const entries = classLearners.map((l) => entryMap[l.id]).filter(Boolean);
    const total = entries.length;
    const present = entries.filter((e) => e.status === 'present').length;
    const absent = entries.filter((e) => e.status === 'absent').length;
    const late = entries.filter((e) => e.status === 'late').length;
    const excused = entries.filter((e) => e.status === 'excused').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, absent, late, excused, rate };
  }, [classLearners, entryMap]);

  const alertTargets = useMemo(() => {
    return classLearners
      .map((learner) => {
        const entry = entryMap[learner.id];
        if (!entry || (entry.status !== 'absent' && entry.status !== 'late')) return null;
        return { learner, entry };
      })
      .filter((x): x is { learner: Learner; entry: AttendanceEntry } => x !== null);
  }, [classLearners, entryMap]);

  const unnotifiedAlerts = useMemo(
    () => alertTargets.filter((t) => !t.entry.notifiedParent),
    [alertTargets]
  );

  const defaultAlertMessage = (learner: Learner, entry: AttendanceEntry) =>
    `Hello ${learner.payerName || 'Parent'}, this is ${settings.businessName}. Our class register shows ${learner.fullName} was marked ${entry.status.toUpperCase()} on ${selectedDate}${
      entry.note ? ` (${entry.note})` : ''
    }. Please reply if you need assistance.`;

  const handleQueueBatchAlerts = () => {
    if (alertTargets.length === 0) return;
    const nowIso = new Date().toISOString();
    const invoiceId = `attendance-${selectedDate}`;
    const invoiceNumber = `ATT-${selectedDate}`;
    let queuedCount = 0;

    // Populate editable drafts if not yet set
    setAlertDraftMessages((prev) => {
      const next = { ...prev };
      for (const { learner, entry } of alertTargets) {
        if (!next[learner.id]) {
          next[learner.id] = defaultAlertMessage(learner, entry);
        }
      }
      return next;
    });

    onUpdateData((prev) => {
      const existingLogs = prev.reminderLogs ?? [];
      const newLogs: FeeReminderLog[] = [];

      for (const { learner, entry } of alertTargets) {
        if (entry.notifiedParent) continue;
        const alreadyQueued = existingLogs.some(
          (log) => log.invoiceId === invoiceId && log.learnerName === learner.fullName
        );
        if (alreadyQueued) continue;

        const message = alertDraftMessages[learner.id] ?? defaultAlertMessage(learner, entry);
        newLogs.push({
          id: uid('rem'),
          invoiceId,
          invoiceNumber,
          learnerName: learner.fullName,
          payerName: learner.payerName || 'Parent / Guardian',
          payerPhone: learner.payerPhone || '',
          templateId: 'attendance_alert',
          templateName: 'Class absence / late alert',
          trigger: 'manual',
          messagePreview: message,
          status: 'queued',
          channel: 'whatsapp_link',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        queuedCount++;
      }

      if (newLogs.length === 0) return prev;
      return {
        ...prev,
        reminderLogs: [...newLogs, ...existingLogs],
      };
    });

    setDispatchOpen(true);
    if (queuedCount > 0) {
      onNotify(`Queued ${queuedCount} absence/late alert${queuedCount === 1 ? '' : 's'} in Reminders.`);
    } else {
      onNotify('Dispatch queue ready. All current alerts are already queued.');
    }
  };

  const handleMarkAlertSent = (learnerIds: string[]) => {
    if (learnerIds.length === 0) return;
    const idSet = new Set(learnerIds);
    const nowIso = new Date().toISOString();
    const invoiceId = `attendance-${selectedDate}`;
    const targetNames = new Set(
      classLearners.filter((l) => idSet.has(l.id)).map((l) => l.fullName)
    );

    const updatedEntries = classLearners.map((l) => {
      const base = entryMap[l.id];
      return idSet.has(l.id) ? { ...base, notifiedParent: true } : base;
    });

    setDraftEntries((prev) => {
      const next = { ...prev };
      for (const l of classLearners) {
        if (idSet.has(l.id)) {
          next[l.id] = { ...(prev[l.id] ?? entryMap[l.id]), notifiedParent: true };
        }
      }
      return next;
    });

    onUpdateData((prev) => {
      const existingSessions = prev.attendanceRecords ?? [];
      const idx = existingSessions.findIndex(
        (s) => s.gradeClassId === selectedGradeId && s.date === selectedDate
      );
      const nextSession: AttendanceRegisterSession = {
        id: existingSessions[idx]?.id ?? uid('att'),
        date: selectedDate,
        gradeClassId: selectedGradeId,
        gradeLabel: activeGradeLabel,
        term: prev.settings.currentTerm,
        year: prev.settings.currentYear,
        recordedBy: existingSessions[idx]?.recordedBy ?? (prev.settings.activeRole === 'staff' ? 'Teacher' : 'Admin'),
        source: existingSessions[idx]?.source ?? 'manual',
        sourceDocRef: existingSessions[idx]?.sourceDocRef,
        entries: updatedEntries,
        createdAt: existingSessions[idx]?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      const nextSessions =
        idx >= 0
          ? existingSessions.map((s, i) => (i === idx ? nextSession : s))
          : [nextSession, ...existingSessions];

      const existingLogs = prev.reminderLogs ?? [];
      const nextLogs = existingLogs.map((log) =>
        log.invoiceId === invoiceId && targetNames.has(log.learnerName)
          ? { ...log, status: 'sent' as const, updatedAt: nowIso }
          : log
      );

      // Ensure logs exist even if user clicked "Mark sent" before queueing
      const addedLogs: FeeReminderLog[] = [];
      for (const l of classLearners) {
        if (!idSet.has(l.id)) continue;
        if (!nextLogs.some((log) => log.invoiceId === invoiceId && log.learnerName === l.fullName)) {
          const entry = entryMap[l.id];
          addedLogs.push({
            id: uid('rem'),
            invoiceId,
            invoiceNumber: `ATT-${selectedDate}`,
            learnerName: l.fullName,
            payerName: l.payerName || 'Parent / Guardian',
            payerPhone: l.payerPhone || '',
            templateId: 'attendance_alert',
            templateName: 'Class absence / late alert',
            trigger: 'manual',
            messagePreview: alertDraftMessages[l.id] ?? defaultAlertMessage(l, entry),
            status: 'sent',
            channel: 'whatsapp_link',
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      return {
        ...prev,
        attendanceRecords: nextSessions,
        reminderLogs: addedLogs.length > 0 ? [...addedLogs, ...nextLogs] : nextLogs,
      };
    });

    setDirty(false);
    onNotify(
      learnerIds.length === 1
        ? 'Marked parent alert as sent and logged in Reminders.'
        : `Marked ${learnerIds.length} parent alerts as sent and logged in Reminders.`
    );
  };

  const setLearnerStatus = (learner: Learner, status: AttendanceStatus) => {
    setDraftEntries((prev) => ({
      ...prev,
      [learner.id]: {
        ...(prev[learner.id] ?? entryMap[learner.id]),
        learnerId: learner.id,
        learnerName: learner.fullName,
        status,
      },
    }));
    setDirty(true);
  };

  const setLearnerNote = (learner: Learner, note: string) => {
    setDraftEntries((prev) => ({
      ...prev,
      [learner.id]: {
        ...(prev[learner.id] ?? entryMap[learner.id]),
        learnerId: learner.id,
        learnerName: learner.fullName,
        status: prev[learner.id]?.status ?? entryMap[learner.id]?.status ?? 'present',
        note,
      },
    }));
    setDirty(true);
  };

  const handleMarkAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceEntry> = {};
    for (const l of classLearners) {
      next[l.id] = {
        ...(entryMap[l.id] ?? { learnerId: l.id, learnerName: l.fullName, status }),
        status,
      };
    }
    setDraftEntries(next);
    setDirty(true);
  };

  const handleSaveRegister = () => {
    if (classLearners.length === 0) {
      onNotify('No learners in this class yet. Upload a roster CSV or enrol learners first.');
      return;
    }
    const nowIso = new Date().toISOString();
    const entries = classLearners.map((l) => entryMap[l.id]);
    const session: AttendanceRegisterSession = {
      id: existingSession?.id ?? uid('att'),
      date: selectedDate,
      gradeClassId: selectedGradeId,
      gradeLabel: activeGradeLabel,
      term: settings.currentTerm,
      year: settings.currentYear,
      recordedBy: settings.activeRole === 'staff' ? 'Teacher' : 'Admin',
      source: existingSession?.source ?? 'manual',
      sourceDocRef: existingSession?.sourceDocRef,
      entries,
      createdAt: existingSession?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onUpdateData((prev) => {
      const existing = prev.attendanceRecords ?? [];
      const idx = existing.findIndex(
        (s) => s.gradeClassId === selectedGradeId && s.date === selectedDate
      );
      const next =
        idx >= 0
          ? existing.map((s, i) => (i === idx ? session : s))
          : [session, ...existing];
      return { ...prev, attendanceRecords: next };
    });

    setDraftEntries({});
    setDirty(false);
    onNotify(`Saved attendance for ${activeGradeLabel} (${selectedDate}).`);
  };

  const handleExportDailyCsv = () => {
    const header = ['Date', 'Class', 'Learner Name', 'Learner ID', 'Status', 'Note'];
    const rows = classLearners.map((l) => {
      const e = entryMap[l.id];
      return [
        selectedDate,
        activeGradeLabel,
        l.fullName,
        l.externalId ?? '',
        e?.status ?? 'present',
        e?.note ?? '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    downloadCsv(
      `attendance_${activeGradeLabel.replace(/\s+/g, '_')}_${selectedDate}.csv`,
      [header.join(','), ...rows].join('\n')
    );
    onNotify('Exported attendance CSV.');
  };

  // --- CSV ROSTER & ATTENDANCE UPLOAD ---
  const parsedCsvRows: ParsedRosterRow[] = useMemo(() => {
    const rawLines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length === 0) return [];

    const firstCells = parseCsvLine(rawLines[0]).map((c) => c.toLowerCase());
    const looksLikeHeader = firstCells.some((c) =>
      /name|learner|student|grade|class|guardian|parent|phone|status|date/.test(c)
    );

    const findIdx = (patterns: RegExp[], fallback: number) => {
      if (!looksLikeHeader) return fallback;
      const found = firstCells.findIndex((c) => patterns.some((p) => p.test(c)));
      return found;
    };

    const nameIdx = findIdx([/learner|student|full.?name|^name$/], 1);
    const gradeIdx = findIdx([/grade|class|stream/], 0);
    const idIdx = findIdx([/lin|emis|id.?no|learner.?id|student.?id|adm/], 2);
    const guardianIdx = findIdx([/guardian|parent|payer|contact/], 3);
    const phoneIdx = findIdx([/phone|mobile|cell|whatsapp|tel/], 4);
    const dateIdx = findIdx([/^date$|day/], 5);
    const statusIdx = findIdx([/status|present|absent|attend|mark/], 6);
    const noteIdx = findIdx([/note|reason|remark|comment/], 7);

    const dataLines = looksLikeHeader ? rawLines.slice(1) : rawLines;
    const defaultGradeObj = grades.find((g) => g.id === defaultImportGradeId);
    const defaultGradeLabel = defaultGradeObj ? gradeLabelFor(defaultGradeObj) : 'Grade 1';

    return dataLines
      .map((line, i): ParsedRosterRow | null => {
        const cols = parseCsvLine(line);
        const learnerName = (nameIdx >= 0 ? cols[nameIdx] : cols[0] ?? '').trim();
        if (!learnerName) return null;
        const rawGrade = gradeIdx >= 0 ? (cols[gradeIdx] ?? '').trim() : '';
        const gradeLabel = rawGrade || defaultGradeLabel;
        const externalId = idIdx >= 0 ? (cols[idIdx] ?? '').trim() : '';
        const guardianName = guardianIdx >= 0 ? (cols[guardianIdx] ?? '').trim() : '';
        const guardianPhone = phoneIdx >= 0 ? (cols[phoneIdx] ?? '').trim() : '';
        const rawDate = dateIdx >= 0 ? (cols[dateIdx] ?? '').trim() : '';
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : defaultImportDate;
        const rawStatus = statusIdx >= 0 ? (cols[statusIdx] ?? '').trim() : '';
        const status = normalizeStatus(rawStatus);
        const note = noteIdx >= 0 ? (cols[noteIdx] ?? '').trim() : '';

        const match = data.learners.find(
          (l) =>
            l.fullName.trim().toLowerCase() === learnerName.toLowerCase() ||
            (externalId && l.externalId && l.externalId.toLowerCase() === externalId.toLowerCase())
        );

        return {
          rowNum: i + (looksLikeHeader ? 2 : 1),
          gradeLabel,
          learnerName,
          externalId,
          guardianName,
          guardianPhone,
          date: validDate,
          status,
          note,
          matchedLearnerId: match?.id,
        };
      })
      .filter((r): r is ParsedRosterRow => r !== null);
  }, [csvText, grades, defaultImportGradeId, defaultImportDate, data.learners]);

  const handleDownloadSampleCsv = () => {
    const sampleGrade = grades[0] ? gradeLabelFor(grades[0]) : 'Grade 4A';
    const sample = [
      `Grade/Class,Learner Name,${profile.learnerIdLabel},Guardian Name,Guardian Phone,Date,Status,Note`,
      `${sampleGrade},Amahle Dlamini,LIN-1021,Thandi Dlamini,${profile.phonePlaceholder},${todayIso(0)},Present,`,
      `${sampleGrade},Kabelo Mokoena,LIN-1022,Sipho Mokoena,${profile.phonePlaceholder},${todayIso(0)},Absent,Doctor visit`,
      `${sampleGrade},Lindiwe Nkosi,LIN-1023,Nomsa Nkosi,${profile.phonePlaceholder},${todayIso(0)},Late,Bus delay 15 min`,
    ].join('\n');
    downloadCsv('class_roster_attendance_template.csv', sample);
    onNotify('Downloaded sample roster & attendance CSV.');
  };

  const handleCsvFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
      onNotify(`Loaded "${file.name}". Review rows below and click Import.`);
    };
    reader.readAsText(file);
  };

  const handleCommitCsvImport = () => {
    if (parsedCsvRows.length === 0) return;
    const nowIso = new Date().toISOString();
    let newLearnersCount = 0;
    let newSessionsCount = 0;

    onUpdateData((prev) => {
      const nextGrades = [...prev.grades];
      const nextGuardians = [...prev.guardians];
      const nextLearners = [...prev.learners];
      const nextEnrolments = [...prev.enrolments];
      const nextSessions = [...(prev.attendanceRecords ?? [])];
      const defaultFeePlan = prev.feePlans[0];

      // Group attendance entries by gradeClassId + date
      const sessionBuckets = new Map<
        string,
        { gradeClassId: string; gradeLabel: string; date: string; entries: AttendanceEntry[] }
      >();

      for (const row of parsedCsvRows) {
        // Ensure grade class exists
        let gradeObj = nextGrades.find(
          (g) => gradeLabelFor(g).toLowerCase() === row.gradeLabel.toLowerCase()
        );
        if (!gradeObj) {
          const parts = row.gradeLabel.split(/\s+/);
          const gradeName = parts.length > 1 ? parts.slice(0, -1).join(' ') : row.gradeLabel;
          const className = parts.length > 1 ? parts[parts.length - 1] : '';
          gradeObj = {
            id: uid('grd'),
            grade: gradeName,
            className,
            capacity: 40,
          };
          nextGrades.push(gradeObj);
        }

        // Ensure guardian if provided
        let guardianId: string | undefined;
        if (row.guardianName || row.guardianPhone) {
          const normPhone = normalizePhone(row.guardianPhone, profile.phoneCountryCode);
          let gMatch = nextGuardians.find(
            (g) =>
              (normPhone && g.normalizedPhone === normPhone) ||
              (row.guardianName && g.fullName.toLowerCase() === row.guardianName.toLowerCase())
          );
          if (!gMatch) {
            gMatch = {
              id: uid('gdn'),
              fullName: row.guardianName || 'Guardian',
              phone: row.guardianPhone,
              normalizedPhone: normPhone,
              relationship: 'Guardian',
              createdAt: nowIso,
            };
            nextGuardians.push(gMatch);
          }
          guardianId = gMatch.id;
        }

        // Ensure learner
        let learner = nextLearners.find(
          (l) =>
            l.fullName.trim().toLowerCase() === row.learnerName.toLowerCase() ||
            (row.externalId &&
              l.externalId &&
              l.externalId.toLowerCase() === row.externalId.toLowerCase())
        );
        if (!learner) {
          learner = {
            id: uid('lrn'),
            fullName: row.learnerName,
            externalId: row.externalId || undefined,
            stage: 'enrolled',
            guardianIds: guardianId ? [guardianId] : [],
            payerGuardianId: guardianId,
            payerName: row.guardianName || 'Parent / Guardian',
            payerPhone: row.guardianPhone || '',
            consentCaptured: false,
            consentLaw: profile.privacyLaw,
            createdAt: nowIso,
          };
          nextLearners.push(learner);
          newLearnersCount++;
        }

        // Ensure enrolment links learner to class
        const hasEnrol = nextEnrolments.some(
          (e) => e.learnerId === learner!.id && e.gradeClassId === gradeObj!.id
        );
        if (!hasEnrol) {
          const enr: Enrolment = {
            id: uid('enr'),
            learnerId: learner.id,
            year: prev.settings.currentYear,
            term: prev.settings.currentTerm,
            gradeClassId: gradeObj.id,
            gradeLabel: gradeLabelFor(gradeObj),
            feePlanId: defaultFeePlan?.id ?? '',
            feePlanName: defaultFeePlan?.name ?? 'Standard Tuition',
            feeAmount: defaultFeePlan?.amount ?? 0,
            status: 'active',
            createdAt: nowIso,
          };
          nextEnrolments.push(enr);
        }

        // Collect attendance mark if status provided
        if (row.status) {
          const key = `${gradeObj.id}__${row.date}`;
          if (!sessionBuckets.has(key)) {
            sessionBuckets.set(key, {
              gradeClassId: gradeObj.id,
              gradeLabel: gradeLabelFor(gradeObj),
              date: row.date,
              entries: [],
            });
          }
          const bucket = sessionBuckets.get(key)!;
          const idx = bucket.entries.findIndex((e) => e.learnerId === learner!.id);
          const entry: AttendanceEntry = {
            learnerId: learner.id,
            learnerName: learner.fullName,
            status: row.status,
            note: row.note || undefined,
          };
          if (idx >= 0) bucket.entries[idx] = entry;
          else bucket.entries.push(entry);
        }
      }

      // Merge attendance session buckets
      for (const bucket of sessionBuckets.values()) {
        const existingIdx = nextSessions.findIndex(
          (s) => s.gradeClassId === bucket.gradeClassId && s.date === bucket.date
        );
        if (existingIdx >= 0) {
          const old = nextSessions[existingIdx];
          const merged = [...old.entries];
          for (const e of bucket.entries) {
            const ei = merged.findIndex((x) => x.learnerId === e.learnerId);
            if (ei >= 0) merged[ei] = e;
            else merged.push(e);
          }
          nextSessions[existingIdx] = { ...old, entries: merged, updatedAt: nowIso };
        } else {
          nextSessions.unshift({
            id: uid('att'),
            date: bucket.date,
            gradeClassId: bucket.gradeClassId,
            gradeLabel: bucket.gradeLabel,
            term: prev.settings.currentTerm,
            year: prev.settings.currentYear,
            recordedBy: 'Roster CSV import',
            source: 'csv_import',
            entries: bucket.entries,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          newSessionsCount++;
        }
      }

      return {
        ...prev,
        grades: nextGrades,
        guardians: nextGuardians,
        learners: nextLearners,
        enrolments: nextEnrolments,
        attendanceRecords: nextSessions,
      };
    });

    setCsvText('');
    onNotify(
      `Imported ${parsedCsvRows.length} rows (${newLearnersCount} new learners, ${newSessionsCount} new attendance register${
        newSessionsCount === 1 ? '' : 's'
      }).`
    );
    setTab('register');
  };

  // --- AI PAPER REGISTER SCAN ---
  const handleScanPaperRegister = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setScanError('File exceeds the 10 MB scan limit.');
      return;
    }
    setScanError('');
    setScanning(true);
    setScanFileName(file.name);
    setScanRows([]);
    setScanWarnings([]);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const canPreview = file.type.startsWith('image/') && dataUrl.length <= 450_000;
      setScanPreviewUrl(canPreview ? dataUrl : '');

      // Archive uploaded register sheet into Docs & signing
      const refCode = `DOC-${100 + (data.docs?.length ?? 0) + 1}`;
      setScanDocRef(refCode);
      onUpdateData((prev) => {
        const existingDocs =
          prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
        const docRecord: DigitisedDocRecord = {
          id: uid('doc'),
          referenceCode: refCode,
          title: `Attendance register — ${file.name}`,
          category: 'Attendance Register',
          linkedName: activeGradeLabel,
          sourceFormat: file.type === 'application/pdf' ? 'PDF upload' : 'Paper scan (OCR)',
          recommendedTool: 'Papermerge',
          status: 'ocr_indexed',
          retentionNote: `Class attendance scan archived for ${profile.exportFormatLabel}.`,
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          previewDataUrl: canPreview ? dataUrl : undefined,
          createdAt: todayIso(0),
        };
        return { ...prev, docs: [docRecord, ...existingDocs] };
      });

      try {
        const res = await fetch('/api/attendance-ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mimeType: file.type || 'image/jpeg',
            base64Data,
            country: settings.country,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          result?: {
            classLabel?: string;
            date?: string;
            rows?: Array<{
              learnerName: string;
              status: AttendanceStatus;
              note: string;
              confidence: 'high' | 'medium' | 'low';
            }>;
            warnings?: string[];
          };
        };

        if (!res.ok || json.error) {
          setScanError(json.error || 'Could not read this attendance register.');
          setScanning(false);
          return;
        }

        const result = json.result;
        if (result?.classLabel) setScanClassLabel(result.classLabel);
        else setScanClassLabel(activeGradeLabel === 'All classes' ? '' : activeGradeLabel);
        if (result?.date && /^\d{4}-\d{2}-\d{2}$/.test(result.date)) setScanDate(result.date);
        setScanWarnings(result?.warnings ?? []);

        const mapped: ScannedRow[] = (result?.rows ?? []).map((r) => {
          const match = data.learners.find(
            (l) => l.fullName.trim().toLowerCase() === r.learnerName.trim().toLowerCase()
          );
          return {
            id: uid('scr'),
            learnerName: r.learnerName,
            status: r.status,
            note: r.note,
            confidence: r.confidence,
            matchedLearnerId: match?.id ?? '',
          };
        });

        setScanRows(mapped);
        onNotify(`Scanned ${mapped.length} learners from "${file.name}". Review and import.`);
      } catch {
        setScanError('Network error while scanning register. Please try again.');
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImportScannedRegister = () => {
    if (scanRows.length === 0) return;
    const nowIso = new Date().toISOString();
    const targetGradeLabel = scanClassLabel.trim() || activeGradeLabel || 'Imported Class';

    onUpdateData((prev) => {
      const nextGrades = [...prev.grades];
      const nextLearners = [...prev.learners];
      const nextEnrolments = [...prev.enrolments];
      const defaultFeePlan = prev.feePlans[0];

      let gradeObj = nextGrades.find(
        (g) => gradeLabelFor(g).toLowerCase() === targetGradeLabel.toLowerCase()
      );
      if (!gradeObj) {
        const parts = targetGradeLabel.split(/\s+/);
        gradeObj = {
          id: uid('grd'),
          grade: parts.length > 1 ? parts.slice(0, -1).join(' ') : targetGradeLabel,
          className: parts.length > 1 ? parts[parts.length - 1] : '',
          capacity: 40,
        };
        nextGrades.push(gradeObj);
      }

      const entries: AttendanceEntry[] = scanRows.map((row) => {
        let learner =
          (row.matchedLearnerId && nextLearners.find((l) => l.id === row.matchedLearnerId)) ||
          nextLearners.find(
            (l) => l.fullName.trim().toLowerCase() === row.learnerName.trim().toLowerCase()
          );

        if (!learner) {
          learner = {
            id: uid('lrn'),
            fullName: row.learnerName.trim(),
            stage: 'enrolled',
            guardianIds: [],
            payerName: 'Parent / Guardian',
            payerPhone: '',
            consentCaptured: false,
            consentLaw: profile.privacyLaw,
            createdAt: nowIso,
          };
          nextLearners.push(learner);
        }

        if (!nextEnrolments.some((e) => e.learnerId === learner!.id && e.gradeClassId === gradeObj!.id)) {
          nextEnrolments.push({
            id: uid('enr'),
            learnerId: learner.id,
            year: prev.settings.currentYear,
            term: prev.settings.currentTerm,
            gradeClassId: gradeObj!.id,
            gradeLabel: gradeLabelFor(gradeObj!),
            feePlanId: defaultFeePlan?.id ?? '',
            feePlanName: defaultFeePlan?.name ?? 'Standard Tuition',
            feeAmount: defaultFeePlan?.amount ?? 0,
            status: 'active',
            createdAt: nowIso,
          });
        }

        return {
          learnerId: learner.id,
          learnerName: learner.fullName,
          status: row.status,
          note: row.note || undefined,
        };
      });

      const session: AttendanceRegisterSession = {
        id: uid('att'),
        date: scanDate,
        gradeClassId: gradeObj.id,
        gradeLabel: gradeLabelFor(gradeObj),
        term: prev.settings.currentTerm,
        year: prev.settings.currentYear,
        recordedBy: 'Paper register AI scan',
        source: 'paper_scan',
        sourceDocRef: scanDocRef || undefined,
        entries,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const existing = prev.attendanceRecords ?? [];
      const idx = existing.findIndex(
        (s) => s.gradeClassId === gradeObj!.id && s.date === scanDate
      );
      const nextSessions =
        idx >= 0 ? existing.map((s, i) => (i === idx ? session : s)) : [session, ...existing];

      return {
        ...prev,
        grades: nextGrades,
        learners: nextLearners,
        enrolments: nextEnrolments,
        attendanceRecords: nextSessions,
      };
    });

    setScanRows([]);
    setSelectedDate(scanDate);
    onNotify(`Imported ${scanRows.length} attendance rows for ${targetGradeLabel} (${scanDate}).`);
    setTab('history');
  };

  // --- ANALYTICS & HISTORY ---
  const filteredSessions = useMemo(
    () =>
      [...sessions]
        .filter((s) => historyGradeFilter === 'all' || s.gradeClassId === historyGradeFilter)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [sessions, historyGradeFilter]
  );

  const learnerSummaries = useMemo(() => {
    const map = new Map<
      string,
      { learnerName: string; days: number; present: number; absent: number; late: number; excused: number }
    >();
    for (const s of filteredSessions) {
      for (const e of s.entries) {
        const cur = map.get(e.learnerId) ?? {
          learnerName: e.learnerName,
          days: 0,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
        };
        cur.days++;
        cur[e.status]++;
        map.set(e.learnerId, cur);
      }
    }
    return [...map.entries()]
      .map(([id, v]) => ({
        learnerId: id,
        ...v,
        rate: v.days > 0 ? Math.round(((v.present + v.late) / v.days) * 100) : 0,
      }))
      .sort((a, b) => a.rate - b.rate);
  }, [filteredSessions]);

  const handleExportTermSummary = () => {
    const header = ['Learner', 'Days Recorded', 'Present', 'Absent', 'Late', 'Excused', 'Attendance %'];
    const rows = learnerSummaries.map((l) =>
      [l.learnerName, l.days, l.present, l.absent, l.late, l.excused, `${l.rate}%`]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    downloadCsv(`attendance_term_summary_${settings.currentTerm.replace(/\s+/g, '_')}.csv`, [header.join(','), ...rows].join('\n'));
    onNotify('Exported term attendance summary CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            School digitalization · {settings.currentTerm} {settings.currentYear} · {profile.exportFormatLabel}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Class attendance &amp; roster
          </h1>
          <p className="text-sm text-[#475569]">
            Take daily roll calls, upload class rosters via CSV, or snap a photo of a paper register to digitize attendance automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F5C4D]" />
            Upload roster CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('scan')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Scan paper register
          </button>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex border-b border-[#E4E7EC] gap-1 overflow-x-auto">
        {(
          [
            { id: 'register', label: 'Daily register', icon: Calendar },
            { id: 'upload', label: 'Upload roster CSV', icon: FileSpreadsheet },
            { id: 'scan', label: 'Scan paper register (AI)', icon: ScanLine },
            { id: 'history', label: `History & reports (${sessions.length})`, icon: History },
          ] as { id: AttendanceTab; label: string; icon: React.ElementType }[]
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

      {/* TAB 1: DAILY REGISTER */}
      {tab === 'register' && (
        <div className="space-y-5">
          {/* Controls bar */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Class / Grade
                </label>
                <select
                  value={selectedGradeId}
                  onChange={(e) => {
                    setSelectedGradeId(e.target.value);
                    setDraftEntries({});
                    setDirty(false);
                  }}
                  className="px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                >
                  <option value="all">All learners ({data.learners.length})</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {gradeLabelFor(g)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setDraftEntries({});
                    setDirty(false);
                  }}
                  className="px-3 py-2 text-sm font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
              {existingSession && !dirty && (
                <span className="text-xs text-[#0F5C4D] font-medium pb-2 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved ({existingSession.source.replace('_', ' ')})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleMarkAll('present')}
                className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg cursor-pointer"
              >
                Mark all present
              </button>
              <button
                type="button"
                onClick={handleExportDailyCsv}
                disabled={classLearners.length === 0}
                className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleSaveRegister}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save register
              </button>
            </div>
          </div>

          {/* 4-column tabular KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Present</p>
              <p className="font-mono-num text-2xl font-semibold text-[#15803D] mt-0.5">
                {dailyStats.present}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Absent</p>
              <p className="font-mono-num text-2xl font-semibold text-[#B91C1B] mt-0.5">
                {dailyStats.absent}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Late / Excused</p>
              <p className="font-mono-num text-2xl font-semibold text-[#B45309] mt-0.5">
                {dailyStats.late} / {dailyStats.excused}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-[#64748B]">Attendance rate</p>
              <p className="font-mono-num text-2xl font-semibold text-[#0F172A] mt-0.5">
                {dailyStats.rate}%
              </p>
            </div>
          </div>

          {/* Batch Absence Alerts bar */}
          {alertTargets.length > 0 && (
            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {alertTargets.length} absent / late learner{alertTargets.length === 1 ? '' : 's'} flagged for parent alerts
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {unnotifiedAlerts.length === 0
                        ? 'All flagged parents have been marked notified for this date.'
                        : `${unnotifiedAlerts.length} not yet notified · ${
                            unnotifiedAlerts.filter((t) => Boolean(t.learner.payerPhone)).length
                          } with WhatsApp numbers ready.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {dispatchOpen ? (
                    <button
                      type="button"
                      onClick={() => setDispatchOpen(false)}
                      className="px-3 py-1.5 text-xs font-medium text-[#475569] bg-[#F2F4F7] hover:bg-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Hide queue
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleQueueBatchAlerts}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Queue batch alerts
                    </button>
                  )}
                </div>
              </div>

              {dispatchOpen && (
                <div className="border-t border-[#E4E7EC] bg-[#F7F8FA]/60">
                  <div className="px-5 py-2.5 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#475569]">
                      WhatsApp dispatch queue · Logged in Reminders ({`ATT-${selectedDate}`})
                    </span>
                    {unnotifiedAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMarkAlertSent(unnotifiedAlerts.map((t) => t.learner.id))}
                        className="px-3 py-1 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md cursor-pointer"
                      >
                        Mark all sent ({unnotifiedAlerts.length})
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[#E4E7EC]">
                    {alertTargets.map(({ learner, entry }) => {
                      const msgText =
                        alertDraftMessages[learner.id] ?? defaultAlertMessage(learner, entry);
                      const sendUrl = learner.payerPhone
                        ? buildWhatsAppUrl(learner.payerPhone, msgText, profile.phoneCountryCode)
                        : '';
                      return (
                        <div key={learner.id} className="px-5 py-3.5 bg-white space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-sm font-semibold text-[#0F172A] truncate">
                                {learner.fullName}
                              </span>
                              <span
                                className={`text-[11px] font-semibold uppercase ${
                                  entry.status === 'absent' ? 'text-[#B91C1B]' : 'text-[#B45309]'
                                }`}
                              >
                                {entry.status}
                              </span>
                              <span className="text-xs text-[#64748B] truncate">
                                · {learner.payerName || 'Guardian'}{' '}
                                {learner.payerPhone ? `(${learner.payerPhone})` : '(no phone)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {entry.notifiedParent ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Sent
                                </span>
                              ) : (
                                <>
                                  {sendUrl && (
                                    <a
                                      href={sendUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg whitespace-nowrap"
                                    >
                                      Send WhatsApp
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleMarkAlertSent([learner.id])}
                                    className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap"
                                  >
                                    Mark sent
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            value={msgText}
                            onChange={(e) =>
                              setAlertDraftMessages((prev) => ({
                                ...prev,
                                [learner.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs text-[#334155] bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Roll call table */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            {classLearners.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#475569]">
                  No learners enrolled in {activeGradeLabel} yet.
                </p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('upload')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg cursor-pointer"
                  >
                    Upload roster CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('scan')}
                    className="px-4 py-2 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] rounded-lg cursor-pointer"
                  >
                    Scan paper sheet
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-5 py-3 font-medium">Learner</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Reason / arrival note</th>
                      <th className="px-5 py-3 font-medium text-right">Parent alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {classLearners.map((l) => {
                      const entry = entryMap[l.id];
                      const status = entry?.status ?? 'present';
                      const needsAlert = status === 'absent' || status === 'late';
                      const alertUrl =
                        l.payerPhone && needsAlert
                          ? buildWhatsAppUrl(
                              l.payerPhone,
                              `Hello ${l.payerName || 'Parent'}, this is ${settings.businessName}. Our class register shows ${l.fullName} was marked ${status.toUpperCase()} on ${selectedDate}${
                                entry?.note ? ` (${entry.note})` : ''
                              }. Please reply if you need assistance.`,
                              profile.phoneCountryCode
                            )
                          : '';

                      return (
                        <tr key={l.id} className="hover:bg-[#F7F8FA]/60">
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#0F172A] text-sm">{l.fullName}</p>
                            <p className="text-[11px] text-[#64748B] font-mono-num">
                              {l.externalId || 'No ID'} · {l.payerName || 'Guardian'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="inline-flex p-0.5 bg-[#F2F4F7] rounded-lg gap-0.5">
                              {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map(
                                (st) => {
                                  const active = status === st;
                                  const activeStyle =
                                    st === 'present'
                                      ? 'bg-[#0F5C4D] text-white'
                                      : st === 'absent'
                                      ? 'bg-[#B91C1B] text-white'
                                      : st === 'late'
                                      ? 'bg-[#B45309] text-white'
                                      : 'bg-[#334155] text-white';
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => setLearnerStatus(l, st)}
                                      className={`px-2.5 py-1.5 rounded-md font-medium capitalize cursor-pointer whitespace-nowrap transition-colors ${
                                        active
                                          ? activeStyle
                                          : 'text-[#64748B] hover:text-[#0F172A]'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              value={entry?.note ?? ''}
                              onChange={(e) => setLearnerNote(l, e.target.value)}
                              placeholder="Optional note…"
                              className="w-full max-w-[240px] px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onSendToLedger && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSendToLedger({
                                      source: 'attendance',
                                      contactName: l.payerName
                                        ? `${l.fullName} (${l.payerName})`
                                        : l.fullName,
                                      contactPhone: l.payerPhone,
                                      contactEmail: l.email,
                                      contactSourceType: 'learner',
                                      contactExternalRef: `learner:${l.id}`,
                                      serviceName:
                                        entry?.status === 'late'
                                          ? 'Late Pickup Fee'
                                          : 'Aftercare Session',
                                      description:
                                        entry?.note?.trim() ||
                                        `Attendance extra charge (${selectedDate})`,
                                      qty: 1,
                                      unitAmountCents:
                                        data.settings.country === 'UG' ? 2500000 : 12000,
                                      occurredAt: selectedDate,
                                      preferRedeemPack: true,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[#0F5C4D] bg-white hover:bg-[#EAF3F1] border border-[#CBE0DB] rounded-lg whitespace-nowrap cursor-pointer"
                                  title="Log extra charge or redeem session pack in ledger"
                                >
                                  <Coins className="w-3 h-3" />
                                  Charge
                                </button>
                              )}
                              {entry?.notifiedParent && needsAlert ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] whitespace-nowrap">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Notified
                                </span>
                              ) : alertUrl ? (
                                <a
                                  href={alertUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg whitespace-nowrap"
                                >
                                  Notify parent
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: UPLOAD ROSTER / ATTENDANCE CSV */}
      {tab === 'upload' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Upload class roster or attendance spreadsheet
                </h2>
                <p className="text-xs text-[#64748B] max-w-2xl">
                  Upload a CSV file or paste rows from Excel / Google Sheets. Missing classes, guardians, and learners are created automatically and phone-matched with zero silent duplicates.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="px-3.5 py-2 text-xs font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download CSV template
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end text-xs">
              <div>
                <label className="block font-medium text-[#475569] mb-1">
                  Fallback class (if blank in CSV)
                </label>
                <select
                  value={defaultImportGradeId}
                  onChange={(e) => setDefaultImportGradeId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E4E7EC] rounded-lg"
                >
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {gradeLabelFor(g)}
                    </option>
                  ))}
                  {grades.length === 0 && <option value="">Auto-create from CSV</option>}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#475569] mb-1">
                  Fallback date (for attendance marks)
                </label>
                <input
                  type="date"
                  value={defaultImportDate}
                  onChange={(e) => setDefaultImportDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
                />
              </div>
              <label className="px-4 py-2 font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Choose CSV file
                <input
                  type="file"
                  accept=".csv,.tsv,text/csv,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    handleCsvFileUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Or paste rows directly from Excel / Google Sheets
              </label>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={`Grade/Class,Learner Name,${profile.learnerIdLabel},Guardian Name,Guardian Phone,Date,Status,Note\nGrade 4A,Amahle Dlamini,LIN-1021,Thandi Dlamini,${profile.phonePlaceholder},${todayIso(0)},Present,`}
                className="w-full p-3 text-xs font-mono-num border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
          </div>

          {parsedCsvRows.length > 0 && (
            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#475569]">
                  <strong className="text-[#0F172A] font-mono-num">
                    {parsedCsvRows.length} rows ready
                  </strong>
                  {' · '}
                  {parsedCsvRows.filter((r) => !r.matchedLearnerId).length} new learners
                  {' · '}
                  {parsedCsvRows.filter((r) => r.status !== null).length} attendance marks
                </div>
                <button
                  type="button"
                  onClick={handleCommitCsvImport}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Import roster &amp; attendance
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-5 py-2.5 font-medium">Class</th>
                      <th className="px-4 py-2.5 font-medium">Learner</th>
                      <th className="px-4 py-2.5 font-medium">Guardian</th>
                      <th className="px-4 py-2.5 font-medium">Date</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-5 py-2.5 font-medium">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {parsedCsvRows.slice(0, 50).map((r) => (
                      <tr key={r.rowNum}>
                        <td className="px-5 py-2.5 text-[#0F172A]">{r.gradeLabel}</td>
                        <td className="px-4 py-2.5 font-medium text-[#0F172A]">{r.learnerName}</td>
                        <td className="px-4 py-2.5 text-[#64748B]">
                          {r.guardianName || '—'} {r.guardianPhone ? `(${r.guardianPhone})` : ''}
                        </td>
                        <td className="px-4 py-2.5 font-mono-num text-[#475569]">{r.date}</td>
                        <td className="px-4 py-2.5 capitalize text-[#0F172A]">
                          {r.status ?? 'Roster only'}
                        </td>
                        <td className="px-5 py-2.5">
                          <span
                            className={`font-medium ${
                              r.matchedLearnerId ? 'text-[#0F5C4D]' : 'text-[#B45309]'
                            }`}
                          >
                            {r.matchedLearnerId ? 'Existing' : 'New learner'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SCAN PAPER REGISTER (AI OCR) */}
      {tab === 'scan' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Scan handwritten or printed paper register
              </h2>
              <p className="text-xs text-[#64748B] max-w-2xl">
                Snap a clear photo of the classroom roll-call sheet (JPG, PNG, WebP, or PDF). AI extracts learner names and attendance ticks (✓, A, L, E), archives the scan in Docs &amp; signing, and prepares a review table before saving.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-2 cursor-pointer">
                {scanning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ScanLine className="w-4 h-4" />
                )}
                {scanning ? 'Scanning register…' : 'Upload / snap paper register'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  capture="environment"
                  className="hidden"
                  disabled={scanning}
                  onChange={(e) => {
                    handleScanPaperRegister(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              {scanFileName && (
                <span className="text-xs text-[#64748B]">
                  {scanFileName}
                  {scanDocRef ? ` · Archived as ${scanDocRef}` : ''}
                </span>
              )}
            </div>

            {scanError && (
              <div className="px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {scanError}
              </div>
            )}
          </div>

          {scanRows.length > 0 && (
            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">
                      Detected class
                    </label>
                    <input
                      type="text"
                      value={scanClassLabel}
                      onChange={(e) => setScanClassLabel(e.target.value)}
                      placeholder="e.g. Grade 4A"
                      className="px-3 py-2 border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">
                      Attendance date
                    </label>
                    <input
                      type="date"
                      value={scanDate}
                      onChange={(e) => setScanDate(e.target.value)}
                      className="px-3 py-2 font-mono-num border border-[#E4E7EC] rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleImportScannedRegister}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer"
                >
                  Confirm &amp; save {scanRows.length} rows
                </button>
              </div>

              {scanWarnings.length > 0 && (
                <div className="px-6 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] text-xs text-[#92400E] space-y-1">
                  {scanWarnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12">
                {scanPreviewUrl && (
                  <div className="lg:col-span-4 p-4 border-b lg:border-b-0 lg:border-r border-[#E4E7EC] bg-[#F7F8FA]">
                    <img
                      src={scanPreviewUrl}
                      alt="Scanned class register"
                      referrerPolicy="no-referrer"
                      className="w-full rounded-lg border border-[#E4E7EC] object-contain max-h-96"
                    />
                  </div>
                )}
                <div className={`${scanPreviewUrl ? 'lg:col-span-8' : 'lg:col-span-12'} overflow-x-auto`}>
                  <table className="w-full text-xs border-collapse min-w-[520px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                        <th className="px-4 py-2.5 font-medium">Scanned learner</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium">Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E7EC]">
                      {scanRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              value={row.learnerName}
                              onChange={(e) =>
                                setScanRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, learnerName: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 border border-[#E4E7EC] rounded-md"
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <select
                              value={row.status}
                              onChange={(e) =>
                                setScanRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, status: e.target.value as AttendanceStatus }
                                      : r
                                  )
                                )
                              }
                              className="px-2.5 py-1.5 bg-white border border-[#E4E7EC] rounded-md capitalize"
                            >
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                            </select>
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`font-medium ${
                                row.matchedLearnerId ? 'text-[#0F5C4D]' : 'text-[#B45309]'
                              }`}
                            >
                              {row.matchedLearnerId ? 'Matched' : 'Will create learner'}
                            </span>
                            {row.confidence === 'low' && (
                              <span className="ml-2 text-[#B91C1B]">Check spelling</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HISTORY & ANALYTICS */}
      {tab === 'history' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={historyGradeFilter}
              onChange={(e) => setHistoryGradeFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#E4E7EC] rounded-lg"
            >
              <option value="all">All classes</option>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {gradeLabelFor(g)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportTermSummary}
              disabled={learnerSummaries.length === 0}
              className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export term report CSV
            </button>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E7EC]">
              <h2 className="text-sm font-semibold text-[#0F172A]">Saved registers</h2>
            </div>
            {filteredSessions.length === 0 ? (
              <p className="p-6 text-xs text-[#64748B]">
                No registers saved yet. Save a daily register, upload a CSV roster, or scan a paper sheet.
              </p>
            ) : (
              <div className="divide-y divide-[#E4E7EC]">
                {filteredSessions.map((s) => {
                  const p = s.entries.filter((e) => e.status === 'present').length;
                  const a = s.entries.filter((e) => e.status === 'absent').length;
                  const l = s.entries.filter((e) => e.status === 'late').length;
                  const rate =
                    s.entries.length > 0 ? Math.round(((p + l) / s.entries.length) * 100) : 0;
                  return (
                    <div
                      key={s.id}
                      className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#0F172A] text-sm">
                          {s.gradeLabel} · <span className="font-mono-num">{s.date}</span>
                        </p>
                        <p className="text-[#64748B] capitalize">
                          Source: {s.source.replace('_', ' ')}
                          {s.sourceDocRef ? ` (${s.sourceDocRef})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 font-mono-num">
                        <span className="text-[#15803D]">{p} P</span>
                        <span className="text-[#B91C1B]">{a} A</span>
                        <span className="text-[#B45309]">{l} L</span>
                        <span className="font-semibold text-[#0F172A]">{rate}%</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGradeId(s.gradeClassId);
                            setSelectedDate(s.date);
                            setDraftEntries({});
                            setTab('register');
                          }}
                          className="text-[#0F5C4D] font-sans font-semibold hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {learnerSummaries.length > 0 && (
            <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4E7EC]">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Learner attendance summary
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[540px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-left text-[#64748B]">
                      <th className="px-6 py-2.5 font-medium">Learner</th>
                      <th className="px-4 py-2.5 font-medium text-right">Days</th>
                      <th className="px-4 py-2.5 font-medium text-right">Present</th>
                      <th className="px-4 py-2.5 font-medium text-right">Absent</th>
                      <th className="px-4 py-2.5 font-medium text-right">Late</th>
                      <th className="px-6 py-2.5 font-medium text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC] font-mono-num">
                    {learnerSummaries.map((l) => (
                      <tr key={l.learnerId}>
                        <td className="px-6 py-2.5 font-sans font-medium text-[#0F172A]">
                          {l.learnerName}
                          {l.rate < 80 && (
                            <span className="ml-2 text-[11px] font-semibold text-[#B91C1B]">
                              At risk
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-[#475569]">{l.days}</td>
                        <td className="px-4 py-2.5 text-right text-[#15803D]">{l.present}</td>
                        <td className="px-4 py-2.5 text-right text-[#B91C1B]">{l.absent}</td>
                        <td className="px-4 py-2.5 text-right text-[#B45309]">{l.late}</td>
                        <td
                          className={`px-6 py-2.5 text-right font-semibold ${
                            l.rate < 80 ? 'text-[#B91C1B]' : 'text-[#0F5C4D]'
                          }`}
                        >
                          {l.rate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
