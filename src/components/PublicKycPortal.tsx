import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { PublicKycSession } from '../types/kyc';
import { kycApi } from '../utils/kycApi';

interface PublicKycPortalProps {
  embedToken: string;
}

export const PublicKycPortal: React.FC<PublicKycPortalProps> = ({ embedToken }) => {
  const [session, setSession] = useState<PublicKycSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [idNumber, setIdNumber] = useState('');
  const [companyRegNumber, setCompanyRegNumber] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    kycApi
      .getPublicSession(embedToken)
      .then((res) => {
        if (active) setSession(res.session);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Verification link is invalid or expired.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [embedToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentAccepted) {
      setError('Please accept the consent notice to proceed.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await kycApi.submitPublicSession(embedToken, {
        consentAccepted,
        idNumber: idNumber.trim() || undefined,
        companyRegNumber: companyRegNumber.trim() || undefined,
        bankCode: bankCode.trim() || undefined,
        accountNumber: accountNumber.trim() || undefined,
        selfieConfirmed: true,
      });
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center py-10 text-sm text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
            <span className="mt-3">Loading secure verification session...</span>
          </div>
        ) : !session ? (
          <div className="py-8 text-center">
            <XCircle className="mx-auto h-10 w-10 text-rose-500" />
            <h1 className="mt-3 text-base font-semibold text-slate-900">Link unavailable</h1>
            <p className="mt-1 text-sm text-slate-600">{error || 'This verification link is invalid or expired.'}</p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Fingerprint className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-base font-semibold text-slate-900">{session.brandingTitle}</h1>
                  <div className="text-xs text-slate-500">
                    {session.checkLabel} · Ref {session.referenceId}
                  </div>
                </div>
              </div>
              {session.environment === 'sandbox' && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  Sandbox
                </span>
              )}
            </div>

            {session.status === 'verified' ? (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 text-center">
                <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                <h2 className="mt-3 text-base font-semibold text-emerald-900">Identity verified</h2>
                <p className="mt-1 text-xs text-emerald-800">
                  {session.resultSummary || `Thank you, ${session.subjectName}. Your verification is complete.`}
                </p>
                {session.returnUrl && /^https?:\/\//i.test(session.returnUrl) && (
                  <a
                    href={session.returnUrl}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Continue to {session.businessName}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ) : session.status === 'failed' ? (
              <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50/60 p-5 text-center">
                <XCircle className="mx-auto h-10 w-10 text-rose-600" />
                <h2 className="mt-3 text-base font-semibold text-rose-900">Verification could not be completed</h2>
                <p className="mt-1 text-xs text-rose-800">
                  Please contact {session.businessName} for assistance with reference {session.referenceId}.
                </p>
              </div>
            ) : session.status === 'review_required' ? (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 text-center">
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
                <h2 className="mt-3 text-base font-semibold text-amber-900">Submitted for review</h2>
                <p className="mt-1 text-xs text-amber-800">
                  {session.businessName} has received your verification and will confirm shortly.
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <div className="font-medium text-slate-900">Hello {session.subjectName}</div>
                  <p className="mt-1">{session.checkDescription}</p>
                </div>

                {session.captureUrl && /^https?:\/\//i.test(session.captureUrl) && (
                  <a
                    href={session.captureUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Launch VerifyNow Biometric Capture
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                {(session.checkType === 'home_affairs_id' ||
                  session.checkType === 'liveness_session' ||
                  session.checkType === 'id_document_ocr' ||
                  session.checkType === 'face_match') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      SA ID / Passport number
                    </label>
                    <input
                      type="text"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="13-digit SA ID number"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {session.checkType === 'cipc_company' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      CIPC Registration Number
                    </label>
                    <input
                      type="text"
                      value={companyRegNumber}
                      onChange={(e) => setCompanyRegNumber(e.target.value)}
                      placeholder="2020/123456/07"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {session.checkType === 'bank_avs' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Branch code</label>
                      <input
                        type="text"
                        value={bankCode}
                        onChange={(e) => setBankCode(e.target.value)}
                        placeholder="250655"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Account number</label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="62000123456"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-600"
                  />
                  <span>{session.consentNote}</span>
                </label>

                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !consentAccepted}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Verifying...' : 'Complete verification'}
                </button>
              </form>
            )}

            <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <Lock className="h-3 w-3" />
              Encrypted &amp; powered by VerifyNow KYC
            </div>
          </>
        )}
      </div>
    </div>
  );
};
