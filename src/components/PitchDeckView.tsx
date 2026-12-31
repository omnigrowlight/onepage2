import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Printer } from 'lucide-react';
import { buildPitchSlides, downloadPitchDeckPdf } from '../utils/pitchDeckPdf';
import type { OmniGrowData } from '../types/omnigrow';

interface PitchDeckViewProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
}

export const PitchDeckView: React.FC<PitchDeckViewProps> = ({ data, onNotify }) => {
  const slides = useMemo(() => buildPitchSlides(data), [data]);
  const [activeIndex, setActiveIndex] = useState(0);
  const slide = slides[activeIndex] ?? slides[0];

  const handleDownloadPdf = () => {
    const filename = downloadPitchDeckPdf(data);
    onNotify(`Downloaded 10-slide PDF pitch deck: ${filename}`);
  };

  const isDark = slide.theme === 'dark';
  const isAccent = slide.theme === 'accent';

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#64748B]">
            10 slides · 16:9 widescreen · Personalized for {data.settings.businessName}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Pitch deck generator
          </h1>
          <p className="text-sm text-[#475569]">
            Preview every slide with your live workspace numbers and export a crisp vector PDF directly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#D0D5DD] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print view
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Pitch Deck (.pdf)
          </button>
        </div>
      </div>

      {/* Live 16:9 Slide Canvas */}
      <div
        className={`rounded-2xl border overflow-hidden aspect-[16/9] min-h-[380px] p-7 sm:p-10 md:p-12 flex flex-col justify-between transition-colors ${
          isDark
            ? 'bg-[#0F172A] border-[#0F172A] text-white'
            : isAccent
            ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
            : 'bg-white border-[#E4E7EC] text-[#0F172A]'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 text-xs">
            <span
              className={`font-semibold ${
                isDark
                  ? 'text-[#6EE7B7]'
                  : isAccent
                  ? 'text-[#D1FAE5]'
                  : 'text-[#0F5C4D]'
              }`}
            >
              {slide.kicker}
            </span>
            <span
              className={`font-mono-num ${
                isDark || isAccent ? 'text-white/60' : 'text-[#64748B]'
              }`}
            >
              {String(slide.index).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
            </span>
          </div>

          <h2
            className={`font-display font-bold tracking-tight leading-[1.1] text-balance ${
              slide.index === 1
                ? 'text-4xl sm:text-5xl md:text-6xl'
                : 'text-2xl sm:text-3xl md:text-4xl'
            }`}
          >
            {slide.title}
          </h2>

          {slide.subtitle && (
            <p
              className={`text-sm sm:text-base max-w-3xl leading-relaxed ${
                isDark || isAccent ? 'text-white/80' : 'text-[#475569]'
              }`}
            >
              {slide.subtitle}
            </p>
          )}
        </div>

        {/* Slide Body Content */}
        <div className="space-y-5 my-auto pt-4">
          {slide.metrics && slide.metrics.length > 0 && (
            <div
              className={`grid gap-3 ${
                slide.metrics.length === 4 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {slide.metrics.map((m) => (
                <div
                  key={m.label}
                  className={`rounded-xl p-4 border ${
                    isDark
                      ? 'bg-white/5 border-white/10'
                      : isAccent
                      ? 'bg-black/15 border-white/15'
                      : 'bg-[#F7F8FA] border-[#E4E7EC]'
                  }`}
                >
                  <p
                    className={`text-[11px] ${
                      isDark || isAccent ? 'text-white/70' : 'text-[#64748B]'
                    }`}
                  >
                    {m.label}
                  </p>
                  <p className="font-mono-num text-lg sm:text-xl font-semibold mt-1 truncate">
                    {m.value}
                  </p>
                  {m.note && (
                    <p
                      className={`text-[11px] mt-0.5 truncate ${
                        isDark || isAccent ? 'text-white/60' : 'text-[#64748B]'
                      }`}
                    >
                      {m.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {slide.columns && slide.columns.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {slide.columns.map((col) => (
                <div
                  key={col.title}
                  className={`rounded-xl p-4 border space-y-2.5 ${
                    isAccent
                      ? 'bg-[#0B4A3E] border-white/15 text-white'
                      : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#0F172A]'
                  }`}
                >
                  <h3 className="text-sm font-semibold">{col.title}</h3>
                  <ul
                    className={`space-y-1.5 text-xs leading-relaxed ${
                      isAccent ? 'text-white/85' : 'text-[#475569]'
                    }`}
                  >
                    {col.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {slide.bullets && !slide.columns && (
            <div
              className={`grid gap-3 ${
                slide.bullets.length >= 4 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {slide.bullets.map((b) => (
                <div
                  key={b.heading}
                  className="rounded-xl p-4 border border-[#E4E7EC] bg-[#F7F8FA] space-y-1"
                >
                  <h3 className="text-sm font-semibold text-[#0F172A]">{b.heading}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{b.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Slide footer */}
        <div
          className={`flex items-center justify-between gap-4 text-[11px] pt-4 border-t ${
            isDark || isAccent
              ? 'border-white/10 text-white/60'
              : 'border-[#E4E7EC] text-[#64748B]'
          }`}
        >
          <span>{slide.footerNote ?? `OmniGrow · ${data.settings.businessName}`}</span>
          <span>Confidential Overview</span>
        </div>
      </div>

      {/* Controls & Slide Strip */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] disabled:opacity-40 rounded-lg inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>
          <button
            type="button"
            disabled={activeIndex === slides.length - 1}
            onClick={() => setActiveIndex((i) => Math.min(slides.length - 1, i + 1))}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] disabled:opacity-40 rounded-lg inline-flex items-center gap-1 cursor-pointer"
          >
            Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {slides.map((s, idx) => (
            <button
              key={s.index}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`w-8 h-8 text-xs font-mono-num font-medium rounded-lg border cursor-pointer transition-colors ${
                idx === activeIndex
                  ? 'bg-[#0F5C4D] text-white border-[#0F5C4D]'
                  : 'bg-white text-[#475569] border-[#E4E7EC] hover:border-[#0F5C4D]'
              }`}
              aria-label={`Go to slide ${s.index}: ${s.title}`}
            >
              {s.index}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
