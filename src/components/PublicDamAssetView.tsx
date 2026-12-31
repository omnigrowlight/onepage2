import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import { todayIso } from '../store/storage';
import type { DamAsset, OmniGrowData } from '../types/omnigrow';

export interface ParsedDamHash {
  slug: string;
  assetCode: string;
  token: string;
  exp: string;
}

export function parseDamHash(hash: string): ParsedDamHash | null {
  const clean = (hash || '').trim();
  if (!clean.startsWith('#/dam/')) return null;
  const [pathPart, queryPart = ''] = clean.slice('#/dam/'.length).split('?');
  const [slug = '', assetCode = ''] = pathPart.split('/');
  if (!slug || !assetCode) return null;
  const qs = new URLSearchParams(queryPart);
  return {
    slug: decodeURIComponent(slug),
    assetCode: decodeURIComponent(assetCode),
    token: qs.get('token') ?? '',
    exp: qs.get('exp') ?? '',
  };
}

interface PublicDamAssetViewProps {
  data: OmniGrowData;
  damLink: ParsedDamHash;
  onExit: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const PublicDamAssetView: React.FC<PublicDamAssetViewProps> = ({
  data,
  damLink,
  onExit,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const asset: DamAsset | undefined = (data.damAssets ?? []).find(
    (a) => a.code.toLowerCase() === damLink.assetCode.toLowerCase()
  );

  const isExpired = Boolean(damLink.exp && damLink.exp < todayIso(0));

  const handleDownloadCsv = () => {
    if (!asset?.csvSampleText) return;
    const blob = new Blob([asset.csvSampleText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = asset.fileName || `${asset.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="h-16 bg-white border-b border-[#E4E7EC] px-6 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-base font-semibold text-[#0F172A] truncate">
            {settings.businessName}
          </p>
          <p className="text-[11px] text-[#64748B]">Shared asset viewer</p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to workspace
        </button>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10">
        {!asset ? (
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-10 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-[#B45309] mx-auto" />
            <h1 className="font-display text-xl font-semibold text-[#0F172A]">
              Asset not found
            </h1>
            <p className="text-xs text-[#64748B] max-w-md mx-auto">
              We could not locate <span className="font-mono-num">{damLink.assetCode}</span> in this workspace&apos;s vault. It may have been removed or belong to another account.
            </p>
          </div>
        ) : isExpired ? (
          <div className="bg-white border border-[#FECACA] rounded-2xl p-10 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#B91C1B] mx-auto" />
            <h1 className="font-display text-xl font-semibold text-[#0F172A]">
              Share link expired
            </h1>
            <p className="text-xs text-[#64748B] max-w-md mx-auto">
              The temporary link for <strong>{asset.title}</strong> expired on{' '}
              <span className="font-mono-num">{damLink.exp}</span>. Ask {settings.businessName} for a fresh share link.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
            <div className="p-6 border-b border-[#E4E7EC] flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-mono-num text-[#0F5C4D] font-semibold">
                  {asset.code} · v{asset.version}
                </p>
                <h1 className="font-display text-2xl font-semibold text-[#0F172A]">
                  {asset.title}
                </h1>
                <p className="text-xs text-[#64748B]">
                  {asset.fileName} · {formatBytes(asset.sizeBytes)} · Uploaded {asset.uploadedAt}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {asset.previewDataUrl && (
                  <a
                    href={asset.previewDataUrl}
                    download={asset.fileName || asset.code}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                )}
                {!asset.previewDataUrl && asset.csvSampleText && (
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download CSV
                  </button>
                )}
              </div>
            </div>

            <div className="p-6 space-y-5">
              {asset.previewDataUrl && asset.mimeType.startsWith('image/') ? (
                <img
                  src={asset.previewDataUrl}
                  alt={asset.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[480px] object-contain rounded-xl border border-[#E4E7EC] bg-[#F7F8FA]"
                />
              ) : asset.csvSampleText ? (
                <pre className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-[11px] font-mono-num text-[#0F172A] overflow-x-auto max-h-96">
                  {asset.csvSampleText}
                </pre>
              ) : (
                <div className="p-8 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-center space-y-2">
                  <FileText className="w-7 h-7 text-[#64748B] mx-auto" />
                  <p className="text-xs text-[#475569]">
                    Read-only preview metadata for {asset.fileName}.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E7EC] text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D]" />
                  Shared under {profile.privacyLaw}
                  {asset.consentVerified ? ' · Consent verified' : ''}
                </span>
                {damLink.exp && (
                  <span className="font-mono-num">Link expires {damLink.exp}</span>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
