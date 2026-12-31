import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool, Type, X } from 'lucide-react';
import type { ContractRecord } from '../types/omnigrow';

interface ContractSignDrawerProps {
  contract: ContractRecord;
  defaultSignerName: string;
  privacyLaw: string;
  businessName: string;
  onClose: () => void;
  onSubmitSignature: (payload: {
    signerName: string;
    signatureDataUrl: string;
    fileName: string;
  }) => void;
}

function buildTypedSignatureDataUrl(name: string): string {
  const safe = name
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="140" viewBox="0 0 520 140">
    <rect width="520" height="140" fill="#ffffff"/>
    <line x1="24" y1="108" x2="496" y2="108" stroke="#CBD5E1" stroke-width="1.5"/>
    <text x="32" y="86" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="40" fill="#0F172A">${safe}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const ContractSignDrawer: React.FC<ContractSignDrawerProps> = ({
  contract,
  defaultSignerName,
  privacyLaw,
  businessName,
  onClose,
  onSubmitSignature,
}) => {
  const [signerName, setSignerName] = useState(defaultSignerName || contract.counterpartyName || '');
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [agreed, setAgreed] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [mode]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    if (!hasDrawn) setHasDrawn(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = signerName.trim();
    if (!cleanName) {
      setError('Enter your full legal name before signing.');
      return;
    }
    if (!agreed) {
      setError('Confirm that you have read and agree to the agreement terms.');
      return;
    }
    if (mode === 'draw' && !hasDrawn) {
      setError('Draw your signature inside the box, or switch to Type signature.');
      return;
    }
    setError('');
    const signatureDataUrl =
      mode === 'draw' && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : buildTypedSignatureDataUrl(cleanName);
    const safeRef = contract.referenceCode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const fileName = `signed-${safeRef}.${mode === 'draw' ? 'png' : 'svg'}`;
    onSubmitSignature({ signerName: cleanName, signatureDataUrl, fileName });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/35"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Sign ${contract.title}`}
    >
      <div
        className="w-full max-w-xl bg-white h-full border-l border-[#E4E7EC] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#64748B]">
              {contract.referenceCode} · {businessName}
            </p>
            <h2 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5 truncate">
              {contract.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signing panel"
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F2F4F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Full agreement preview */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#334155]">Agreement terms</p>
            <div className="max-h-56 overflow-y-auto p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC]">
              <pre className="whitespace-pre-wrap font-sans text-xs text-[#0F172A] leading-relaxed">
                {contract.bodyText}
              </pre>
            </div>
          </div>

          {/* Signer full name */}
          <div>
            <label htmlFor="portal-signer-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Full name of signer (parent / guardian / client)
            </label>
            <input
              id="portal-signer-name"
              type="text"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="e.g. Nomusa Dlamini"
              className="w-full h-10 px-3 text-sm text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]"
            />
          </div>

          {/* Signature mode selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#334155]">Signature</span>
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('draw')}
                  className={`px-3 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    mode === 'draw' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Draw
                </button>
                <button
                  type="button"
                  onClick={() => setMode('type')}
                  className={`px-3 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    mode === 'type' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Type
                </button>
              </div>
            </div>

            {mode === 'draw' ? (
              <div className="space-y-1.5">
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={160}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-36 bg-white border border-[#D0D5DD] rounded-xl touch-none cursor-crosshair"
                  aria-label="Signature drawing pad"
                />
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Sign above with your mouse or finger.</span>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-[#475569] hover:text-[#0F172A] font-medium cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 bg-white border border-[#D0D5DD] rounded-xl text-center">
                <p
                  className="text-3xl italic text-[#0F172A] min-h-[40px]"
                  style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                >
                  {signerName.trim() || 'Your signature preview'}
                </p>
                <div className="mt-2 border-t border-[#CBD5E1] pt-1.5 text-[11px] text-[#64748B]">
                  Electronic signature generated from your typed name
                </div>
              </div>
            )}
          </div>

          {/* Consent checkbox */}
          <label className="flex items-start gap-2.5 text-xs text-[#334155] leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#0F5C4D] shrink-0"
            />
            <span>
              I confirm I am authorised to sign this agreement and consent to {businessName} storing
              this signed copy under {privacyLaw}.
            </span>
          </label>

          {error && <p className="text-xs text-[#DC2626] font-medium">{error}</p>}

          <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#334155] bg-white border border-[#D0D5DD] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Sign &amp; submit agreement
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
