import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, FilePlus2, Loader2, Sparkles } from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl } from '../data/countryConfig';
import { createDefaultDocs, todayIso, uid } from '../store/storage';
import { getAuthToken } from '../utils/saasApi';
import type { AiRecordBrief } from '../types/ai';
import type { DigitisedDocRecord, OmniGrowData } from '../types/omnigrow';

interface RecordAiBriefCardProps {
  data: OmniGrowData;
  recordKey: string;
  recipientName: string;
  recipientPhone: string;
  recordPayload: Record<string, unknown>;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

export const RecordAiBriefCard: React.FC<RecordAiBriefCardProps> = ({
  data,
  recordKey,
  recipientName,
  recipientPhone,
  recordPayload,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<AiRecordBrief | null>(null);
  const [queuedDocs, setQueuedDocs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setBrief(null);
    setError(null);
    setQueuedDocs({});
  }, [recordKey]);

  const handleRunBrief = async () => {
    setLoading(true);
    setError(null);
    try {
      const authToken = getAuthToken();
      const resp = await fetch('/api/ai/record-brief', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          sector: settings.sector,
          country: settings.country,
          businessName: settings.businessName,
          record: recordPayload,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        result?: AiRecordBrief;
        error?: string;
      };
      if (!resp.ok || !json.result) {
        setError(json.error || 'Could not generate AI brief right now.');
        return;
      }
      setBrief(json.result);
    } catch {
      setError('Network error reaching AI service.');
    } finally {
      setLoading(false);
    }
  };

  const handleQueueMissingDoc = (docTitle: string) => {
    if (queuedDocs[docTitle]) return;
    onUpdateData((prev) => {
      const currentDocs =
        prev.docs ?? createDefaultDocs(prev.settings.sector, prev.settings.country);
      const refNum = 100 + currentDocs.length + 1;
      const newDoc: DigitisedDocRecord = {
        id: uid('doc'),
        referenceCode: `DOC-${refNum}`,
        title: `${docTitle} — ${recipientName}`,
        category: prev.settings.sector === 'school' ? 'Enrolment / Consent' : 'Booking Waiver',
        linkedName: recipientName,
        linkedPhone: recipientPhone || undefined,
        sourceFormat: 'E-sign form',
        recommendedTool: 'DocuSeal',
        status: 'awaiting_signature',
        retentionNote: `Queued from AI record brief · ${profile.privacyLaw}`,
        createdAt: todayIso(0),
      };
      return { ...prev, docs: [newDoc, ...currentDocs] };
    });
    setQueuedDocs((prev) => ({ ...prev, [docTitle]: true }));
    onNotify(`Queued "${docTitle}" in Docs & signing.`);
  };

  const waLink =
    brief?.whatsappDraft && recipientPhone
      ? buildWhatsAppUrl(recipientPhone, brief.whatsappDraft, profile.phoneCountryCode)
      : null;

  return (
    <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#0F5C4D]" />
          AI record brief
        </h3>
        <button
          type="button"
          onClick={handleRunBrief}
          disabled={loading}
          className="px-3 py-1.5 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              Analyzing...
            </>
          ) : brief ? (
            'Refresh brief'
          ) : (
            'Generate brief'
          )}
        </button>
      </div>

      {error && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {brief && (
        <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-xl p-3.5 space-y-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#0F172A]">Status summary</span>
              <span
                className={`font-semibold uppercase text-[10px] ${
                  brief.priority === 'high'
                    ? 'text-[#B91C1C]'
                    : brief.priority === 'medium'
                    ? 'text-[#B45309]'
                    : 'text-[#0F5C4D]'
                }`}
              >
                {brief.priority} priority
              </span>
            </div>
            <p className="text-[#334155] leading-relaxed">{brief.summary}</p>
            <p className="text-[#0F172A]">
              <strong>Next step:</strong> {brief.nextAction}
            </p>
          </div>

          {brief.whatsappDraft && (
            <div className="space-y-2 pt-2 border-t border-[#E4E7EC]">
              <p className="text-[#475569] leading-relaxed bg-white border border-[#E4E7EC] rounded-lg p-2.5">
                {brief.whatsappDraft}
              </p>
              <div className="flex flex-wrap gap-2">
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1"
                  >
                    Send WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(brief.whatsappDraft).catch(() => {});
                    onNotify('WhatsApp draft copied.');
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3 text-[#64748B]" />
                  Copy draft
                </button>
              </div>
            </div>
          )}

          {brief.missingDocs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E4E7EC]">
              <p className="font-medium text-[#0F172A]">Suggested documents to collect</p>
              {brief.missingDocs.map((docName) => {
                const queued = Boolean(queuedDocs[docName]);
                return (
                  <div key={docName} className="flex items-center justify-between gap-2">
                    <span className="text-[#475569] truncate">{docName}</span>
                    <button
                      type="button"
                      disabled={queued}
                      onClick={() => handleQueueMissingDoc(docName)}
                      className="px-2 py-1 text-[11px] font-medium text-[#0F5C4D] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-md inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {queued ? (
                        <>
                          <Check className="w-3 h-3" />
                          Queued
                        </>
                      ) : (
                        <>
                          <FilePlus2 className="w-3 h-3" />
                          Queue
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
