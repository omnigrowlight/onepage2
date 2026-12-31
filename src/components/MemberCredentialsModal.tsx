import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, CreditCard, Download, Printer, ShieldCheck, X } from 'lucide-react';
import type { MemberProfile, SalonClient } from '../types/omnigrow';
import { buildMembershipQrPayload } from '../utils/membershipActivation';
import { useQrDataUrl } from './CardPreviewCanvas';

export type CredentialModalTab = 'id_card' | 'certificate';

interface MemberCredentialsModalProps {
  businessName: string;
  client: SalonClient;
  membership: MemberProfile;
  loyaltyPoints: number;
  initialTab?: CredentialModalTab;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildIdCardSvg(params: {
  businessName: string;
  fullName: string;
  initials: string;
  category: string;
  memberNumber: string;
  expiresAt: string;
  discountCode: string;
  discountPercent: number;
  points: number;
  qrDataUrl: string;
}): string {
  const {
    businessName,
    fullName,
    initials,
    category,
    memberNumber,
    expiresAt,
    discountCode,
    discountPercent,
    points,
    qrDataUrl,
  } = params;
  const qrImg = qrDataUrl
    ? `<image href="${qrDataUrl}" x="520" y="190" width="136" height="136" />`
    : `<rect x="520" y="190" width="136" height="136" rx="8" fill="#F1F5F9" stroke="#CBD5E1"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="700" height="420" viewBox="0 0 700 420">
  <defs>
    <linearGradient id="hdr" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F5C4D"/>
      <stop offset="100%" stop-color="#0B3B31"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="700" height="420" rx="22" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="2"/>
  <rect x="0" y="0" width="700" height="122" rx="22" fill="url(#hdr)"/>
  <rect x="0" y="96" width="700" height="26" fill="url(#hdr)"/>
  <text x="36" y="54" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF">${escapeXml(businessName)}</text>
  <text x="36" y="82" font-family="Inter, Arial, sans-serif" font-size="13" letter-spacing="1.6" fill="#C7E4DD">DIGITAL MEMBERSHIP ID</text>
  <rect x="556" y="42" width="108" height="34" rx="17" fill="#FFFFFF" fill-opacity="0.16"/>
  <text x="610" y="64" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">ACTIVE</text>
  <circle cx="76" cy="200" r="38" fill="#EAF3F1" stroke="#C7E4DD" stroke-width="2"/>
  <text x="76" y="209" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="700" fill="#0F5C4D">${escapeXml(initials)}</text>
  <text x="134" y="192" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="700" fill="#0F172A">${escapeXml(fullName)}</text>
  <text x="134" y="220" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="500" fill="#0F5C4D">${escapeXml(category)}</text>
  <line x1="36" y1="264" x2="492" y2="264" stroke="#E4E7EC" stroke-width="1.5"/>
  <text x="36" y="294" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">MEMBERSHIP NUMBER</text>
  <text x="36" y="318" font-family="monospace" font-size="19" font-weight="700" fill="#0F172A">${escapeXml(memberNumber)}</text>
  <text x="290" y="294" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">VALID THROUGH</text>
  <text x="290" y="318" font-family="monospace" font-size="17" font-weight="600" fill="#0F172A">${escapeXml(expiresAt)}</text>
  <text x="36" y="362" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">LOYALTY POINTS</text>
  <text x="36" y="384" font-family="monospace" font-size="16" font-weight="700" fill="#0F5C4D">${points} pts</text>
  <text x="290" y="362" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">DISCOUNT CODE (${discountPercent}% OFF)</text>
  <text x="290" y="384" font-family="monospace" font-size="16" font-weight="700" fill="#0F172A">${escapeXml(discountCode)}</text>
  <rect x="508" y="178" width="160" height="160" rx="14" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="1.5"/>
  ${qrImg}
  <text x="588" y="362" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">Scan to verify</text>
</svg>`;
}

function buildCertificateSvg(params: {
  businessName: string;
  fullName: string;
  category: string;
  memberNumber: string;
  certificateNumber: string;
  activatedAt: string;
  expiresAt: string;
  qrDataUrl: string;
}): string {
  const {
    businessName,
    fullName,
    category,
    memberNumber,
    certificateNumber,
    activatedAt,
    expiresAt,
    qrDataUrl,
  } = params;
  const qrImg = qrDataUrl
    ? `<image href="${qrDataUrl}" x="794" y="472" width="112" height="112" />`
    : `<rect x="794" y="472" width="112" height="112" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700">
  <rect x="0" y="0" width="1000" height="700" fill="#FFFFFF"/>
  <rect x="24" y="24" width="952" height="652" fill="none" stroke="#0F5C4D" stroke-width="6"/>
  <rect x="38" y="38" width="924" height="624" fill="none" stroke="#B4D7CE" stroke-width="2"/>
  <text x="500" y="114" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="15" letter-spacing="3.5" font-weight="700" fill="#0F5C4D">${escapeXml(businessName.toUpperCase())}</text>
  <text x="500" y="176" text-anchor="middle" font-family="Georgia, serif" font-size="46" font-weight="700" fill="#0F172A">Certificate of Membership</text>
  <line x1="360" y1="202" x2="640" y2="202" stroke="#0F5C4D" stroke-width="2"/>
  <text x="500" y="258" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" fill="#475569">This is to certify that</text>
  <text x="500" y="324" text-anchor="middle" font-family="Georgia, serif" font-size="42" font-weight="700" fill="#0F5C4D">${escapeXml(fullName)}</text>
  <text x="500" y="376" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" fill="#334155">is an active verified member in good standing under</text>
  <text x="500" y="416" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="700" fill="#0F172A">${escapeXml(category)}</text>
  <line x1="90" y1="454" x2="910" y2="454" stroke="#E4E7EC" stroke-width="1.5"/>
  <text x="90" y="504" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">MEMBERSHIP NUMBER</text>
  <text x="90" y="528" font-family="monospace" font-size="18" font-weight="700" fill="#0F172A">${escapeXml(memberNumber)}</text>
  <text x="370" y="504" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">CERTIFICATE NO.</text>
  <text x="370" y="528" font-family="monospace" font-size="16" font-weight="600" fill="#0F172A">${escapeXml(certificateNumber)}</text>
  <text x="90" y="576" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">ISSUED DATE</text>
  <text x="90" y="600" font-family="monospace" font-size="16" font-weight="600" fill="#0F172A">${escapeXml(activatedAt)}</text>
  <text x="370" y="576" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">VALID THROUGH</text>
  <text x="370" y="600" font-family="monospace" font-size="16" font-weight="600" fill="#0F172A">${escapeXml(expiresAt)}</text>
  ${qrImg}
  <text x="850" y="604" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">Verify authenticity</text>
</svg>`;
}

function triggerSvgDownload(svgContent: string, fileName: string) {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MemberCredentialsModal: React.FC<MemberCredentialsModalProps> = ({
  businessName,
  client,
  membership,
  loyaltyPoints,
  initialTab = 'id_card',
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<CredentialModalTab>(initialTab);

  const initials = useMemo(
    () =>
      client.fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'M',
    [client.fullName]
  );

  const qrPayload = useMemo(
    () => buildMembershipQrPayload(businessName, client, membership),
    [businessName, client, membership]
  );
  const qrDataUrl = useQrDataUrl(qrPayload);

  const handleDownload = () => {
    if (tab === 'id_card') {
      const svg = buildIdCardSvg({
        businessName,
        fullName: client.fullName,
        initials,
        category: membership.category,
        memberNumber: membership.memberNumber,
        expiresAt: membership.expiresAt ?? '—',
        discountCode: membership.discountCode,
        discountPercent: membership.discountPercent,
        points: loyaltyPoints,
        qrDataUrl,
      });
      triggerSvgDownload(svg, `membership-id-${membership.memberNumber}.svg`);
      onNotify(`Downloaded Digital Membership ID (${membership.memberNumber}).`);
    } else {
      const svg = buildCertificateSvg({
        businessName,
        fullName: client.fullName,
        category: membership.category,
        memberNumber: membership.memberNumber,
        certificateNumber: membership.certificateNumber,
        activatedAt: membership.activatedAt ?? '—',
        expiresAt: membership.expiresAt ?? '—',
        qrDataUrl,
      });
      triggerSvgDownload(svg, `membership-certificate-${membership.certificateNumber}.svg`);
      onNotify(`Downloaded Membership Certificate (${membership.certificateNumber}).`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/50 flex items-center justify-center p-4 overflow-y-auto print-sheet-backdrop">
      <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden print-sheet">
        {/* Header & tabs (hidden on print) */}
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex p-1 bg-[#F2F4F7] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('id_card')}
              className={`px-3.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'id_card'
                  ? 'bg-white text-[#0F5C4D] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Digital Membership ID
            </button>
            <button
              type="button"
              onClick={() => setTab('certificate')}
              className={`px-3.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'certificate'
                  ? 'bg-white text-[#0F5C4D] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Membership Certificate
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
            aria-label="Close credentials preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable credential surface */}
        <div className="p-6 sm:p-8 bg-[#F7F8FA] print:bg-white print:p-2">
          {tab === 'id_card' ? (
            <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E4E7EC] shadow-md overflow-hidden print:shadow-none print:border-[#CBD5E1]">
              <div className="bg-gradient-to-br from-[#0F5C4D] to-[#0B3B31] px-6 py-5 text-white flex items-start justify-between gap-4">
                <div>
                  <p className="font-display text-xl font-semibold tracking-tight">
                    {businessName}
                  </p>
                  <p className="text-[11px] tracking-[0.16em] uppercase text-[#C7E4DD] mt-0.5">
                    Digital Membership ID
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Active
                </span>
              </div>

              <div className="p-6 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
                <div className="flex-1 min-w-0 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-full bg-[#EAF3F1] border border-[#C7E4DD] text-[#0F5C4D] font-display text-base font-bold flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-xl font-semibold text-[#0F172A] truncate">
                        {client.fullName}
                      </p>
                      <p className="text-xs font-medium text-[#0F5C4D] truncate">
                        {membership.category}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E4E7EC] text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Member Number
                      </p>
                      <p className="font-mono-num font-bold text-[#0F172A] mt-0.5">
                        {membership.memberNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Valid Through
                      </p>
                      <p className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                        {membership.expiresAt ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Loyalty Points
                      </p>
                      <p className="font-mono-num font-bold text-[#0F5C4D] mt-0.5">
                        {loyaltyPoints} pts
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Member Discount
                      </p>
                      <p className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                        {membership.discountCode} ({membership.discountPercent}%)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 mx-auto sm:mx-0 flex flex-col items-center gap-1.5">
                  <div className="w-28 h-28 rounded-xl border border-[#E4E7EC] bg-white p-1.5 flex items-center justify-center">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`Verification QR for ${membership.memberNumber}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-[#94A3B8]">QR loading…</span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#64748B]">Scan to verify</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border-4 border-[#0F5C4D] rounded-lg p-2 shadow-md print:shadow-none">
              <div className="border border-[#B4D7CE] rounded-sm px-6 sm:px-10 py-8 sm:py-10 text-center space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#0F5C4D]">
                    {businessName}
                  </p>
                  <div className="flex justify-center">
                    <div className="w-10 h-10 rounded-full bg-[#EAF3F1] text-[#0F5C4D] flex items-center justify-center">
                      <Award className="w-5 h-5" />
                    </div>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                    Certificate of Membership
                  </h2>
                  <div className="w-24 h-0.5 bg-[#0F5C4D] mx-auto" />
                </div>

                <div className="space-y-2 py-2">
                  <p className="text-xs text-[#64748B]">This certifies that</p>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F5C4D]">
                    {client.fullName}
                  </p>
                  <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
                    has completed registration, verified payment, and is recognized as an active member under
                  </p>
                  <p className="text-base font-semibold text-[#0F172A]">{membership.category}</p>
                </div>

                <div className="pt-5 border-t border-[#E4E7EC] flex flex-col sm:flex-row items-center justify-between gap-5 text-left">
                  <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-xs w-full sm:w-auto">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Member Number
                      </p>
                      <p className="font-mono-num font-bold text-[#0F172A] mt-0.5">
                        {membership.memberNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Certificate No.
                      </p>
                      <p className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                        {membership.certificateNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Issued Date
                      </p>
                      <p className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                        {membership.activatedAt ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Valid Through
                      </p>
                      <p className="font-mono-num font-semibold text-[#0F172A] mt-0.5">
                        {membership.expiresAt ?? '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <div className="w-20 h-20 rounded-lg border border-[#E4E7EC] bg-white p-1 flex items-center justify-center">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`Certificate verification QR for ${membership.certificateNumber}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <ShieldCheck className="w-6 h-6 text-[#0F5C4D]" />
                      )}
                    </div>
                    <p className="text-[10px] text-[#64748B]">Verified record</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions (hidden on print) */}
        <div className="px-6 py-4 bg-white border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 no-print">
          <p className="text-[11px] text-[#64748B]">
            {tab === 'id_card'
              ? `Member ID ${membership.memberNumber}`
              : `Certificate ${membership.certificateNumber}`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
