import React from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import type { OmniGrowData } from '../types/omnigrow';
import { createDefaultCardStudio } from '../data/cardStudioPresets';
import { CardPreviewCanvas, useQrDataUrl } from './CardPreviewCanvas';

interface PublicCredentialVerifyViewProps {
  data: OmniGrowData;
  code: string;
  onExit: () => void;
}

export const PublicCredentialVerifyView: React.FC<PublicCredentialVerifyViewProps> = ({
  data,
  code,
  onExit,
}) => {
  const studio = data.cardStudio ?? createDefaultCardStudio(data.settings);
  const record = studio.issued.find(
    (item) => item.code.toLowerCase() === code.trim().toLowerCase()
  );

  const verifyUrl = `${window.location.origin}${window.location.pathname}#/verify/${encodeURIComponent(code)}`;
  const qrDataUrl = useQrDataUrl(verifyUrl);

  const isExpired = Boolean(
    record?.expiresAt && record.expiresAt < new Date().toISOString().slice(0, 10)
  );
  const isValid = Boolean(record && record.status === 'active' && !isExpired);

  const tier =
    studio.tiers.find((t) => t.id === record?.tierId) ?? studio.tiers[0];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] px-4 py-10 flex flex-col items-center">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {data.settings.businessName}
          </button>
          <span className="text-[11px] font-mono-num text-[#64748B]">
            Credential Verification
          </span>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          {!record ? (
            <div className="text-center py-6 space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#B91C1B] flex items-center justify-center mx-auto">
                <XCircle className="w-6 h-6" />
              </div>
              <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                Credential not found
              </h1>
              <p className="text-sm text-[#64748B] max-w-md mx-auto">
                No issued card, certificate, or ticket matches code{' '}
                <strong className="font-mono-num text-[#0F172A]">{code}</strong> in{' '}
                {data.settings.businessName}&apos;s registry.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E7EC]">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      isValid
                        ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                        : 'bg-[#FEF2F2] text-[#B91C1B]'
                    }`}
                  >
                    {isValid ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                      {isValid
                        ? 'Verified & authentic'
                        : record.status === 'revoked'
                        ? 'Credential revoked'
                        : 'Credential expired'}
                    </h1>
                    <p className="text-xs text-[#64748B] font-mono-num">
                      Issued by {data.settings.businessName} · Code: {record.code}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D]">
                  <ShieldCheck className="w-4 h-4" />
                  Registry match
                </span>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <dt className="text-[#64748B]">Holder</dt>
                  <dd className="font-semibold text-[#0F172A] mt-0.5">{record.holderName}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Tier / Category</dt>
                  <dd className="font-semibold text-[#0F172A] mt-0.5">{record.tierLabel}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Issued</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                    {record.issuedAt}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Expires</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                    {record.expiresAt || 'No expiry'}
                  </dd>
                </div>
              </dl>

              <div className="pt-2">
                <CardPreviewCanvas
                  format={record.format}
                  side="front"
                  businessName={data.settings.businessName}
                  holderName={record.holderName}
                  holderSubline={record.holderRoleOrChapter}
                  code={record.code}
                  issuedAt={record.issuedAt}
                  expiresAt={record.expiresAt}
                  bookingId={record.bookingRef}
                  photoDataUrl={record.photoDataUrl}
                  template={studio.template}
                  tier={tier}
                  qrDataUrl={qrDataUrl}
                  compact
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
