import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Calendar, Check, MapPin, ShieldCheck, User } from 'lucide-react';
import type {
  CardStudioTemplate,
  CredentialFormat,
  CredentialSide,
  CredentialTierDef,
} from '../types/cardStudio';

export function useQrDataUrl(value: string): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setUrl('');
      return;
    }
    QRCode.toDataURL(value, { width: 240, margin: 1, errorCorrectionLevel: 'M' })
      .then((res) => {
        if (!cancelled) setUrl(res);
      })
      .catch(() => {
        if (!cancelled) setUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value]);
  return url;
}

/** Deterministic SVG barcode rendered from the credential code */
const BarcodeSvg: React.FC<{ code: string; className?: string }> = ({ code, className }) => {
  const bars: number[] = [];
  for (let i = 0; i < Math.max(24, code.length * 3); i++) {
    const ch = code.charCodeAt(i % Math.max(1, code.length)) || 65;
    bars.push(((ch + i * 7) % 3) + 1);
  }
  const totalWidth = bars.reduce((s, w) => s + w + 1, 0);
  let x = 0;
  return (
    <svg
      viewBox={`0 0 ${totalWidth} 28`}
      className={className ?? 'w-full h-7'}
      preserveAspectRatio="none"
      aria-label={`Barcode ${code}`}
    >
      {bars.map((w, idx) => {
        const curX = x;
        x += w + 1;
        return idx % 2 === 0 ? (
          <rect key={idx} x={curX} y={0} width={w} height={28} fill="#0F172A" />
        ) : null;
      })}
    </svg>
  );
};

interface CardPreviewCanvasProps {
  format: CredentialFormat;
  side?: CredentialSide;
  businessName: string;
  holderName: string;
  holderSubline: string;
  holderSublineLabel?: string;
  code: string;
  issuedAt: string;
  expiresAt?: string;
  bookingId?: string;
  photoDataUrl?: string;
  template: CardStudioTemplate;
  tier: CredentialTierDef;
  qrDataUrl: string;
  compact?: boolean;
}

export const CardPreviewCanvas: React.FC<CardPreviewCanvasProps> = ({
  format,
  side = 'front',
  businessName,
  holderName,
  holderSubline,
  holderSublineLabel = 'Branch / Class',
  code,
  issuedAt,
  expiresAt,
  bookingId = '—',
  photoDataUrl,
  template,
  tier,
  qrDataUrl,
  compact = false,
}) => {
  const initials = businessName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'OG';

  const renderLogoBadge = (sizeClass = 'w-9 h-9 text-xs') =>
    template.logoDataUrl ? (
      <img
        src={template.logoDataUrl}
        alt={businessName}
        className={`${sizeClass} rounded-lg object-contain bg-white border border-black/10 p-0.5 shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} rounded-lg flex items-center justify-center font-display font-bold text-white shrink-0`}
        style={{ background: `linear-gradient(135deg, ${tier.primaryHex}, ${tier.secondaryHex})` }}
      >
        {initials}
      </div>
    );

  const renderAvatar = (cls: string) =>
    photoDataUrl ? (
      <img
        src={photoDataUrl}
        alt={holderName}
        className={`${cls} object-cover`}
      />
    ) : (
      <div
        className={`${cls} flex items-center justify-center bg-[#F1F5F9] text-[#64748B]`}
      >
        <User className="w-1/2 h-1/2 opacity-60" />
      </div>
    );

  // 1. ID CARD — FRONT
  if (format === 'id_card' && side === 'front') {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border border-[#CBD5E1] bg-[#FFFDF8] shadow-md select-none ${
          compact ? 'w-full max-w-[400px]' : 'w-full max-w-[540px]'
        } aspect-[85.6/54] mx-auto`}
      >
        {/* Top/bottom decorative accent ribbons */}
        <div
          className="absolute bottom-0 right-0 w-36 h-20 opacity-15 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 100% 100%, ${tier.accentHex}, transparent 70%)`,
          }}
        />
        <div
          className="absolute top-0 right-0 left-0 h-2"
          style={{ background: `linear-gradient(90deg, ${tier.secondaryHex}, ${tier.primaryHex}, ${tier.accentHex})` }}
        />

        {/* Curved left portrait panel */}
        <div
          className="absolute left-0 top-0 bottom-0 w-[34%] overflow-hidden"
          style={{
            clipPath: 'ellipse(92% 100% at 8% 50%)',
            background: `linear-gradient(160deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
          }}
        >
          <div className="w-full h-full pr-1.5">
            {renderAvatar('w-full h-full')}
          </div>
        </div>
        <div
          className="absolute left-[31%] top-0 bottom-0 w-2 opacity-80 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, ${tier.accentHex}, ${tier.primaryHex})`,
            clipPath: 'ellipse(100% 100% at 0% 50%)',
          }}
        />

        {/* Right card details */}
        <div className="absolute left-[36%] right-4 top-4 bottom-3 flex flex-col justify-between">
          <div className="flex items-center gap-2 min-w-0">
            {renderLogoBadge('w-8 h-8 text-[11px]')}
            <div className="min-w-0">
              <p
                className="font-display font-bold text-xs sm:text-sm leading-tight truncate"
                style={{ color: tier.secondaryHex }}
              >
                {businessName}
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#64748B] truncate">
                {template.idCardHeading}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <p className="font-display text-base sm:text-xl font-bold text-[#0F172A] leading-tight truncate">
              {holderName || 'Full Name'}
            </p>
            <span
              className="inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-xs"
              style={{
                background: `linear-gradient(90deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
                color: tier.textHex,
                border: `1px solid ${tier.accentHex}`,
              }}
            >
              {tier.label}
            </span>
          </div>

          <div className="flex items-end justify-between gap-2">
            <div className="space-y-0.5 text-[10px] sm:text-[11px] text-[#334155] min-w-0">
              <p className="truncate">
                <span className="text-[#64748B]">ID No:</span>{' '}
                <strong className="font-mono-num text-[#0F172A]">{code}</strong>
              </p>
              <p className="truncate">
                <span className="text-[#64748B]">{holderSublineLabel}:</span>{' '}
                <strong className="text-[#0F172A]">{holderSubline || '—'}</strong>
              </p>
              <p className="text-[9.5px] font-mono-num text-[#475569] pt-0.5">
                Issued: <strong>{issuedAt}</strong>
                {expiresAt ? (
                  <>
                    {' '}· Exp: <strong>{expiresAt}</strong>
                  </>
                ) : null}
              </p>
            </div>

            {qrDataUrl && (
              <div className="bg-white p-1 rounded-md border border-[#E2E8F0] shrink-0">
                <img src={qrDataUrl} alt="Verify QR" className="w-12 h-12 sm:w-14 sm:h-14" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. ID CARD — BACK
  if (format === 'id_card' && side === 'back') {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-md select-none flex flex-col justify-between ${
          compact ? 'w-full max-w-[400px]' : 'w-full max-w-[540px]'
        } aspect-[85.6/54] mx-auto`}
      >
        {/* Top banner */}
        <div
          className="px-5 py-3 flex items-center justify-between gap-3"
          style={{ background: `linear-gradient(120deg, ${tier.secondaryHex}, ${tier.primaryHex})` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {renderLogoBadge('w-7 h-7 text-[10px]')}
            <span className="font-display font-bold text-white text-xs sm:text-sm truncate">
              {businessName}
            </span>
          </div>
          <p className="text-[9.5px] sm:text-[10.5px] italic text-white/90 text-right truncate">
            {template.organizationTagline}
          </p>
        </div>

        {/* Center 2-column body */}
        <div className="flex-1 px-5 py-3 grid grid-cols-12 gap-3 items-center">
          <div className="col-span-7 space-y-2 border-r border-[#E2E8F0] pr-3">
            <span
              className="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: tier.primaryHex }}
            >
              {template.benefitsHeading}
            </span>
            <ul className="space-y-1 text-[9.5px] sm:text-[10.5px] text-[#334155]">
              {template.benefitsList.slice(0, 5).map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-snug">
                  <Check
                    className="w-3 h-3 shrink-0 mt-0.5"
                    style={{ color: tier.primaryHex }}
                  />
                  <span className="line-clamp-1">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-5 flex flex-col items-center text-center gap-1.5">
            <span
              className="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: tier.secondaryHex }}
            >
              Verify Credential
            </span>
            {qrDataUrl && (
              <div className="bg-white p-1.5 rounded-lg border border-[#E2E8F0]">
                <img src={qrDataUrl} alt="Verify QR" className="w-16 h-16 sm:w-20 sm:h-20" />
              </div>
            )}
            <p className="text-[8.5px] text-[#64748B] leading-tight">
              Scan to verify at
              <br />
              <span className="font-mono-num text-[#0F172A] font-medium">
                {template.verifyUrlLabel}
              </span>
            </p>
          </div>
        </div>

        {/* Footer code strip */}
        <div
          className="px-5 py-2 flex items-center justify-between text-white text-[10px] font-mono-num font-bold tracking-wider"
          style={{
            background: `linear-gradient(90deg, ${tier.primaryHex}, ${tier.secondaryHex}, ${tier.primaryHex})`,
            borderTop: `2px solid ${tier.accentHex}`,
          }}
        >
          <span className="opacity-80 text-[9px] uppercase tracking-widest">Official Pass</span>
          <span>{code}</span>
          <span className="opacity-80 text-[9px] uppercase tracking-widest">{tier.colorName}</span>
        </div>
      </div>
    );
  }

  // 3. A4 CERTIFICATE
  if (format === 'certificate') {
    const borderOuterClass =
      template.borderPattern === 'geometric'
        ? 'p-3.5'
        : template.borderPattern === 'classic'
        ? 'p-2.5'
        : 'p-1.5';

    return (
      <div
        className={`relative rounded-xl shadow-md overflow-hidden select-none mx-auto ${
          compact ? 'w-full max-w-[460px]' : 'w-full max-w-[680px]'
        } aspect-[297/210] ${borderOuterClass}`}
        style={{
          background:
            template.borderPattern === 'geometric'
              ? `repeating-linear-gradient(45deg, ${tier.primaryHex} 0 10px, ${tier.accentHex} 10px 20px, ${tier.secondaryHex} 20px 30px)`
              : template.borderPattern === 'classic'
              ? tier.secondaryHex
              : '#E2E8F0',
        }}
      >
        <div
          className="w-full h-full bg-[#FFFDF7] p-5 sm:p-8 flex flex-col justify-between relative"
          style={{
            border: `2px solid ${tier.accentHex}`,
          }}
        >
          {/* Header */}
          <div className="flex flex-col items-center text-center gap-1.5">
            {renderLogoBadge('w-10 h-10 text-sm')}
            <p
              className="text-[10px] font-bold uppercase tracking-[0.2em]"
              style={{ color: tier.secondaryHex }}
            >
              {businessName}
            </p>
            <h2
              className="font-display text-lg sm:text-2xl md:text-[26px] font-bold tracking-wide uppercase mt-1 leading-tight"
              style={{ color: tier.primaryHex }}
            >
              {template.certificateHeading}
            </h2>
          </div>

          {/* Body */}
          <div className="text-center space-y-2 sm:space-y-3 my-auto">
            <p className="text-[11px] sm:text-xs text-[#64748B]">{template.certificateIntro}</p>
            <p
              className="text-2xl sm:text-4xl font-semibold text-[#0F172A] leading-tight"
              style={{ fontFamily: "'Playfair Display', Georgia, serif", fontStyle: 'italic' }}
            >
              {holderName || 'Recipient Name'}
            </p>
            <div className="flex justify-center pt-1">
              <div
                className="px-8 py-1.5 text-xs sm:text-sm font-bold uppercase tracking-[0.16em] rounded-xs shadow-xs"
                style={{
                  background: `linear-gradient(90deg, ${tier.accentHex}, ${tier.primaryHex}, ${tier.accentHex})`,
                  color: '#FFFFFF',
                }}
              >
                {tier.label}
              </div>
            </div>
            <p className="text-[10.5px] sm:text-xs text-[#475569] italic max-w-md mx-auto leading-relaxed pt-1">
              {template.certificateCitation}
            </p>
          </div>

          {/* Footer: QR + Gold Seal + Signature */}
          <div className="grid grid-cols-3 items-end gap-2 pt-2">
            <div className="flex items-end gap-2 text-[9px] text-[#475569]">
              {qrDataUrl && (
                <div className="bg-white p-1 border border-[#E2E8F0] rounded-md shrink-0">
                  <img src={qrDataUrl} alt="Verify QR" className="w-11 h-11 sm:w-14 sm:h-14" />
                </div>
              )}
              <div className="leading-snug min-w-0">
                <p className="font-semibold text-[#0F172A]">Certificate No.</p>
                <p className="font-mono-num truncate">{code}</p>
                <p className="text-[#64748B] font-mono-num mt-0.5">Issued: {issuedAt}</p>
              </div>
            </div>

            <div className="flex justify-center">
              <div
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center border-2 shadow-sm"
                style={{
                  background: `radial-gradient(circle, ${tier.accentHex}, ${tier.primaryHex})`,
                  borderColor: tier.secondaryHex,
                  color: '#FFFFFF',
                }}
              >
                <Award className="w-6 h-6 sm:w-7 sm:h-7" />
                <span className="text-[7px] font-bold uppercase tracking-widest leading-none">
                  Verified
                </span>
              </div>
            </div>

            <div className="text-right space-y-0.5">
              <div className="border-b border-[#94A3B8] pb-1 mb-1 inline-block min-w-[110px] sm:min-w-[140px]">
                <span
                  className="text-sm sm:text-base text-[#0F172A]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif", fontStyle: 'italic' }}
                >
                  {template.signatoryName.split(' ').slice(0, 2).join(' ')}
                </span>
              </div>
              <p className="text-[10px] font-bold text-[#0F172A] leading-tight">
                {template.signatoryName}
              </p>
              <p className="text-[9px] text-[#64748B] leading-tight">{template.signatoryTitle}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. EVENT E-TICKET
  if (format === 'ticket') {
    return (
      <div
        className={`relative rounded-xl border border-[#CBD5E1] bg-[#FFFDF8] shadow-md overflow-hidden select-none grid grid-cols-12 mx-auto ${
          compact ? 'w-full max-w-[440px]' : 'w-full max-w-[640px]'
        } min-h-[190px] sm:min-h-[210px]`}
      >
        {/* Left scenic panel */}
        <div
          className="col-span-3 p-4 flex flex-col justify-between text-white relative"
          style={{
            background: `linear-gradient(155deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
          }}
        >
          <div>{renderLogoBadge('w-9 h-9 text-xs')}</div>
          <div>
            <p className="text-[9px] uppercase tracking-widest opacity-80">Admit One</p>
            <p className="font-display font-bold text-xs sm:text-sm leading-tight mt-0.5">
              {businessName}
            </p>
          </div>
          <div
            className="h-1 w-full rounded-full"
            style={{ backgroundColor: tier.accentHex }}
          />
        </div>

        {/* Center event details */}
        <div className="col-span-6 p-4 sm:p-5 flex flex-col justify-between border-r-2 border-dashed border-[#CBD5E1] min-w-0">
          <div className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-lg font-bold text-[#0F172A] leading-tight">
              {template.eventTitle}
            </h3>
            <p className="text-[10.5px] sm:text-xs text-[#475569] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: tier.primaryHex }} />
              {template.eventDateRange}
            </p>
            <p className="text-[10.5px] sm:text-xs text-[#475569] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: tier.primaryHex }} />
              <span className="truncate">{template.eventVenue}</span>
            </p>
          </div>

          <div className="pt-2">
            <span
              className="inline-block px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: tier.primaryHex }}
            >
              {tier.label}
            </span>
          </div>

          <div className="space-y-0.5 pt-2 text-[10px] sm:text-[11px]">
            <p className="truncate">
              <span className="text-[#64748B]">Holder:</span>{' '}
              <strong className="text-[#0F172A]">{holderName || 'Guest Name'}</strong>
            </p>
            <p className="font-mono-num">
              <span className="text-[#64748B]">Ticket No:</span>{' '}
              <strong className="text-[#0F172A]">{code}</strong>
            </p>
            <p className="font-mono-num">
              <span className="text-[#64748B]">Booking ID:</span>{' '}
              <strong className="text-[#0F172A]">{bookingId}</strong>
            </p>
          </div>
        </div>

        {/* Right stub: QR + Barcode */}
        <div className="col-span-3 p-3.5 flex flex-col items-center justify-between gap-2 bg-white">
          <span
            className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-sm text-white"
            style={{ backgroundColor: tier.secondaryHex }}
          >
            E-Ticket
          </span>
          {qrDataUrl && (
            <img src={qrDataUrl} alt="Ticket QR" className="w-20 h-20 sm:w-24 sm:h-24" />
          )}
          <div className="w-full space-y-1 text-center">
            <BarcodeSvg code={code} className="w-full h-6" />
            <p className="font-mono-num text-[8px] text-[#64748B] truncate">{code}</p>
          </div>
        </div>
      </div>
    );
  }

  // 5. LANYARD / DELEGATE BADGE (Portrait)
  return (
    <div
      className={`relative rounded-2xl border border-[#CBD5E1] bg-white shadow-md overflow-hidden select-none mx-auto flex flex-col justify-between ${
        compact ? 'w-[240px]' : 'w-[300px]'
      } aspect-[2/3]`}
    >
      {/* Top curved header + punch hole slot */}
      <div
        className="pt-3 pb-10 px-4 text-center text-white relative"
        style={{
          background: `linear-gradient(160deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
          clipPath: 'ellipse(115% 88% at 50% 10%)',
        }}
      >
        <div className="w-12 h-3 rounded-full bg-white/90 mx-auto mb-3 shadow-inner" />
        <div className="flex justify-center mb-1.5">{renderLogoBadge('w-8 h-8 text-[11px]')}</div>
        <p className="font-display font-bold text-xs leading-tight truncate">{businessName}</p>
        <p className="text-[9.5px] text-white/85 mt-0.5 line-clamp-2">{template.eventTitle}</p>
        <p className="text-[8.5px] text-white/75 mt-0.5">{template.eventDateRange}</p>
      </div>

      {/* Circular portrait overlapping wave */}
      <div className="-mt-10 flex justify-center relative z-10">
        <div
          className="w-24 h-24 rounded-full p-1 bg-white shadow-md"
          style={{ border: `2px solid ${tier.accentHex}` }}
        >
          {renderAvatar('w-full h-full rounded-full')}
        </div>
      </div>

      {/* Name & tier */}
      <div className="px-4 text-center space-y-2 my-auto">
        <p className="font-display text-lg font-bold text-[#0F172A] leading-tight truncate">
          {holderName || 'Delegate Name'}
        </p>
        <span
          className="inline-block px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-xs"
          style={{
            background: `linear-gradient(90deg, ${tier.primaryHex}, ${tier.secondaryHex})`,
            color: tier.textHex,
          }}
        >
          {tier.label}
        </span>
        <p className="text-[11px] text-[#64748B] truncate">{holderSubline || template.eventVenue}</p>
      </div>

      {/* Footer ID + QR */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 text-white"
        style={{
          background: `linear-gradient(120deg, ${tier.secondaryHex}, ${tier.primaryHex})`,
          borderTop: `2px solid ${tier.accentHex}`,
        }}
      >
        <div className="min-w-0">
          <p className="text-[8.5px] uppercase tracking-wider opacity-80 inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Verified ID
          </p>
          <p className="font-mono-num text-[11px] font-bold truncate mt-0.5">{code}</p>
        </div>
        {qrDataUrl && (
          <div className="bg-white p-1 rounded-md shrink-0">
            <img src={qrDataUrl} alt="Badge QR" className="w-11 h-11" />
          </div>
        )}
      </div>
    </div>
  );
};
