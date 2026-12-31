import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, ExternalLink, Eye } from 'lucide-react';
import { COUNTRY_PROFILES, buildWhatsAppUrl } from '../data/countryConfig';
import type { OmniGrowData } from '../types/omnigrow';

interface ShareViewProps {
  data: OmniGrowData;
  onMarkShared: () => void;
  onCopyLink: () => void;
  onOpenPublicPreview: () => void;
  onNotify: (msg: string) => void;
}

export const ShareView: React.FC<ShareViewProps> = ({
  data,
  onMarkShared,
  onCopyLink,
  onOpenPublicPreview,
  onNotify,
}) => {
  const { settings } = data;
  const isSchool = settings.sector === 'school';
  const profile = COUNTRY_PROFILES[settings.country];
  const intakeUrl = `${window.location.origin}${window.location.pathname}#/intake/${settings.slug}`;

  const [message, setMessage] = useState(
    isSchool
      ? `Hello parents! Please enrol your learner with ${settings.businessName} using this quick link: ${intakeUrl}`
      : `Hi! Book your next appointment at ${settings.businessName} using our online booking link: ${intakeUrl}`
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(intakeUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [intakeUrl]);

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${settings.slug}-${isSchool ? 'enrolment' : 'booking'}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onMarkShared();
    onNotify('Downloaded QR code PNG.');
  };

  const waHref = buildWhatsAppUrl(settings.whatsappNumber, message, profile.phoneCountryCode);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs text-[#64748B]">
          Step 3 · {isSchool ? 'Parent enrolment link' : 'Client booking link & front-desk QR'}
        </p>
        <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
          Share intake link
        </h1>
        <p className="text-sm text-[#475569]">
          {isSchool
            ? 'Share your enrolment form on WhatsApp or print a QR code for your admissions desk.'
            : 'Send your booking link on WhatsApp or print the QR code so clients can book themselves.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#0F172A]">
              Direct link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={intakeUrl}
                className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] bg-[#F7F8FA] font-mono-num text-xs text-[#0F172A]"
              />
              <button
                type="button"
                onClick={() => {
                  onCopyLink();
                  onMarkShared();
                }}
                className="px-4 py-2 h-10 text-xs font-semibold text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                Copy link
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="wa-message" className="block text-sm font-medium text-[#0F172A]">
              WhatsApp message
            </label>
            <textarea
              id="wa-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#D0D5DD] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onMarkShared}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5"
            >
              Share on WhatsApp
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={onOpenPublicPreview}
              className="px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-[#64748B]" />
              Preview form as {isSchool ? 'parent' : 'client'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col items-center text-center space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              {isSchool ? 'Enrolment QR code' : 'Booking QR code'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Print and place at reception or on flyers.
            </p>
          </div>

          <div className="p-3 bg-white border border-[#E4E7EC] rounded-lg">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`${settings.businessName} intake QR code`}
                className="w-52 h-52 block"
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-xs text-[#64748B]">
                Generating QR...
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="px-4 py-2 text-xs font-semibold text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download QR PNG
          </button>
        </div>
      </div>

      {/* All Public Portal, Checkout, Directory & Package Links */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            All public portal &amp; package links
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Direct links to every customer-facing portal, checkout page, member directory, and published package.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: isSchool ? 'Parent Portal' : 'Customer Portal',
              hash: `#/portal/${isSchool ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}`,
            },
            {
              label: 'One-Page Checkout',
              hash: `#/checkout/${encodeURIComponent(settings.slug)}`,
            },
            {
              label: 'Public Member Directory',
              hash: `#/members/${encodeURIComponent(settings.slug)}`,
            },
            {
              label: 'Member Access Gate',
              hash: `#/members/${encodeURIComponent(settings.slug)}?mode=gate`,
            },
            {
              label: 'Public Website Preview',
              hash: `#/site/${encodeURIComponent(settings.slug)}`,
            },
            ...(data.reservationEngine?.packages ?? [])
              .filter((p) => p.active)
              .map((p) => ({
                label: `Package: ${p.title}`,
                hash: `#/package/${encodeURIComponent(p.slug)}`,
              })),
          ].map((item) => {
            const fullUrl = `${window.location.origin}${window.location.pathname}${item.hash}`;
            return (
              <div
                key={item.hash}
                className="p-3.5 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA]/60 flex flex-col justify-between gap-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#0F172A] truncate">{item.label}</p>
                  <p className="text-[11px] font-mono-num text-[#64748B] truncate mt-0.5">
                    {item.hash}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = item.hash;
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-[#0F5C4D] hover:bg-[#0B4A3E] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(fullUrl).catch(() => {});
                      onNotify(`Copied ${item.label} link.`);
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] text-[#0F172A] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3 text-[#64748B]" />
                    Copy
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
