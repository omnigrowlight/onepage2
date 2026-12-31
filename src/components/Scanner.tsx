import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { getAuthToken } from '../utils/saasApi';

export function Scanner({ tenantId, onCheckIn }: { tenantId: string; onCheckIn: () => void }) {
  const [on, setOn] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | undefined;
    let timer = 0;
    let last = '';
    let stopped = false;
    const canvas = document.createElement('canvas');

    const checkIn = async (code: string) => {
      const r = await fetch(`/api/forms/${tenantId}/checkin-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ code }),
      }).catch(() => null);
      const out = await r?.json().catch(() => null);
      if (!r) last = '';
      setResult(r?.ok ? { ok: true, text: `Welcome ${out.name}, ${out.type}` } : { ok: false, text: out?.error || 'No connection. Scan again.' });
      if (r?.ok) onCheckIn();
    };

    const tick = () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.videoWidth) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0);
          const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          const code = found?.data.match(/#\/ticket\/([a-f0-9]{32})/)?.[1];
          if (code && code !== last) { last = code; void checkIn(code); }
        }
      }
      timer = window.setTimeout(tick, 300);
    };

    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        if (stopped || !video.current) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current.srcObject = s;
        void video.current.play().catch(() => {});
        tick();
      })
      .catch(() => setResult({ ok: false, text: 'Camera blocked. Allow camera access and try again.' }));

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on, tenantId]);

  return (
    <div className="space-y-2">
      <button className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D0D5DD] bg-white cursor-pointer" onClick={() => { setOn(!on); setResult(null); }}>
        {on ? 'Close scanner' : 'Scan tickets'}
      </button>
      {on && <video ref={video} playsInline muted className="w-full max-w-sm rounded-lg bg-black" />}
      {result && <p role="alert" className={`text-lg font-semibold ${result.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>{result.text}</p>}
    </div>
  );
}
