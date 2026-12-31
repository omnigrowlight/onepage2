import { useMemo, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Shuffle,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatMoney } from '../data/countryConfig';
import {
  getSectorCopyPack,
  getThemesForSector,
  resolveSectorCategory,
  type StarterTheme,
} from '../data/siteThemes';
import {
  SECTOR_TEMPLATE_CATEGORIES,
  type SectorTemplateCategory,
} from '../types/sectorTemplates';
import type { OmniGrowData } from '../types/omnigrow';
import {
  WP_FONT_PAIRINGS,
  WP_RADIUS_VALUES,
  WP_VIBE_PRESETS,
  compressImageFileToDataUrl,
  computeSoftTint,
  isRasterDataUrl,
  sanitizeSafeImageUrl,
  type WpFontPairingKey,
  type WpHeroLayout,
  type WpRadiusVibe,
  type WpThemeVibeConfig,
  type WpVibePreset,
} from '../types/wpVibe';
import {
  buildDefaultWpVibe,
  resolveGlanceItemsForTheme,
  resolveShopItemsForTheme,
} from '../utils/wpThemeGenerator';

interface WpVibeDesignerProps {
  data: OmniGrowData;
  vibe: WpThemeVibeConfig;
  onChange: (next: WpThemeVibeConfig) => void;
  onReset: () => void;
  onGoToPush: () => void;
  onNotify?: (msg: string) => void;
}

type DesignerTab = 'style' | 'content' | 'images' | 'sections';

const ACCENT_SWATCHES = ['#0F5C4D', '#6B4423', '#1D4ED8', '#BE123C', '#B45309', '#111827', '#6D28D9'];

interface ImageFieldControlProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (val: string) => void;
  damImages: Array<{ id: string; title: string; url: string }>;
  onError: (msg: string) => void;
}

function ImageFieldControl({
  label,
  hint,
  value,
  onChange,
  damImages,
  onError,
}: ImageFieldControlProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const safePreview = sanitizeSafeImageUrl(value);
  const isData = Boolean(safePreview && isRasterDataUrl(safePreview));

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1200, 0.82);
      onChange(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-3 border border-[#E4E7EC] rounded-lg space-y-2 bg-[#FBFDFE]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold text-[#0F172A]">{label}</p>
          {hint && <p className="text-[10px] text-[#64748B]">{hint}</p>}
        </div>
        {safePreview && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
            Remove
          </button>
        )}
      </div>

      {safePreview && (
        <div className="relative rounded-md overflow-hidden border border-[#E4E7EC] bg-white">
          <img
            src={safePreview}
            alt={label}
            className="w-full h-24 object-cover block"
          />
          {isData && (
            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#0F172A]/75 text-white text-[9px] font-medium">
              Bundled in ZIP
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="file"
          ref={fileRef}
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded-md inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
        >
          <Upload className="w-3 h-3" />
          {busy ? 'Resizing…' : 'Upload photo'}
        </button>

        {damImages.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
            className="h-7 px-2 text-[11px] border border-[#E4E7EC] rounded-md bg-white max-w-[160px]"
          >
            <option value="">Pick from Vault…</option>
            {damImages.map((img) => (
              <option key={img.id} value={img.url}>
                {img.title}
              </option>
            ))}
          </select>
        )}
      </div>

      <input
        type="url"
        value={isData ? '' : value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={isData ? 'Uploaded image active (paste https:// URL to replace)' : 'Or paste https:// image URL'}
        className="w-full h-8 px-2.5 text-[11px] border border-[#E4E7EC] rounded-md bg-white focus:outline-none focus:border-[#0F5C4D]"
      />
    </div>
  );
}

export function WpVibeDesigner({
  data,
  vibe,
  onChange,
  onReset,
  onGoToPush,
  onNotify,
}: WpVibeDesignerProps) {
  const { settings } = data;
  const [designerTab, setDesignerTab] = useState<DesignerTab>('style');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [imgError, setImgError] = useState<string | null>(null);
  const galleryFileRef = useRef<HTMLInputElement | null>(null);

  const resolvedCategory =
    vibe.sectorCategory ?? resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const sectorThemes = useMemo(
    () => getThemesForSector(settings.sector, resolvedCategory),
    [settings.sector, resolvedCategory]
  );
  const activeTheme: StarterTheme =
    sectorThemes.find((t) => t.id === vibe.themeId) ?? sectorThemes[0];
  const copy = useMemo(
    () => getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology),
    [settings.sector, resolvedCategory, settings.sectorTemplateTerminology]
  );

  const activeFont =
    WP_FONT_PAIRINGS.find((f) => f.key === vibe.fontPairing) ?? WP_FONT_PAIRINGS[0];
  const radiusDef = WP_RADIUS_VALUES[vibe.radius];
  const softTint = computeSoftTint(vibe.accentHex);

  const host =
    data.siteLaunch?.domainMode === 'vanity_domain'
      ? data.siteLaunch.selectedDomain
      : data.siteLaunch?.freeSubdomain || `${settings.slug}.omnigrow365.com`;

  const damImages = useMemo(
    () =>
      (data.damAssets ?? [])
        .filter((a) => a.previewDataUrl && sanitizeSafeImageUrl(a.previewDataUrl))
        .map((a) => ({
          id: a.id,
          title: a.title,
          url: a.previewDataUrl as string,
        })),
    [data.damAssets]
  );

  const navLabels = {
    home: vibe.navLabels?.home ?? 'Home',
    offerings: vibe.navLabels?.offerings ?? copy.navOfferingsLabel,
    shop: vibe.navLabels?.shop ?? copy.navShopLabel,
    contact: vibe.navLabels?.contact ?? copy.navContactLabel,
  };

  const glanceItems = resolveGlanceItemsForTheme(data, resolvedCategory, vibe);
  const shopItems = resolveShopItemsForTheme(data, activeTheme, vibe);
  const trustItems =
    vibe.trustItems && vibe.trustItems.length === 3 ? vibe.trustItems : copy.trustItems;
  const galleryImages = vibe.galleryImages ?? [];

  const safeLogoUrl = sanitizeSafeImageUrl(vibe.logoUrl);
  const safeHeroUrl = sanitizeSafeImageUrl(vibe.heroImageUrl);
  const safeAboutUrl = sanitizeSafeImageUrl(vibe.aboutImageUrl);

  const notifyErr = (msg: string) => {
    setImgError(msg);
    onNotify?.(msg);
    window.setTimeout(() => setImgError((curr) => (curr === msg ? null : curr)), 4000);
  };

  const handleSwitchSectorCategory = (cat: SectorTemplateCategory) => {
    const fresh = buildDefaultWpVibe(data, cat);
    onChange({
      ...fresh,
      logoUrl: vibe.logoUrl || '',
      heroImageUrl: vibe.heroImageUrl || '',
      aboutImageUrl: vibe.aboutImageUrl || '',
      galleryImages: vibe.galleryImages ?? [],
    });
    onNotify?.(`Switched WordPress starter theme & copy to ${SECTOR_TEMPLATE_CATEGORIES.find((c) => c.id === cat)?.label ?? cat}.`);
  };

  const handlePickTheme = (theme: StarterTheme) => {
    onChange({
      ...vibe,
      presetId: 'custom',
      sectorCategory: theme.category,
      themeId: theme.id,
      accentHex: theme.accentHex,
      surfaceHex: theme.surfaceHex,
      textHex: theme.textHex,
      heroKicker: theme.heroKicker,
      heroHeading: theme.heroHeading,
      heroSubheading: theme.heroSubheading,
      ctaLabel: theme.ctaLabel,
      secondaryCtaLabel: theme.secondaryCtaLabel,
    });
  };

  const applyPreset = (preset: WpVibePreset) => {
    onChange({
      ...vibe,
      presetId: preset.id,
      accentHex: preset.accentHex,
      surfaceHex: preset.surfaceHex,
      textHex: preset.textHex,
      fontPairing: preset.fontPairing,
      radius: preset.radius,
      heroLayout: preset.heroLayout,
      buttonStyle: preset.buttonStyle,
    });
  };

  const handleShuffleVibe = () => {
    const others = WP_VIBE_PRESETS.filter((p) => p.id !== vibe.presetId);
    const pick = others[Math.floor(Math.random() * others.length)] ?? WP_VIBE_PRESETS[0];
    applyPreset(pick);
  };

  const ensureEditableGlanceItems = () => {
    if (vibe.glanceItems && vibe.glanceItems.length > 0) return vibe.glanceItems;
    return glanceItems.map((item) => ({ ...item }));
  };

  const ensureEditableShopItems = () => {
    if (vibe.customShopItems && vibe.customShopItems.length > 0) return vibe.customShopItems;
    return shopItems.map((item) => ({ ...item }));
  };

  const handleAddGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1000, 0.78);
      const nextCaption = copy.sampleGalleryCaptions[galleryImages.length % copy.sampleGalleryCaptions.length] || `Photo ${galleryImages.length + 1}`;
      onChange({
        ...vibe,
        showGallerySection: true,
        galleryImages: [
          ...galleryImages,
          { id: `gal-${Date.now()}`, url: dataUrl, caption: nextCaption },
        ],
      });
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'Could not add gallery photo.');
    }
  };

  const primaryBtnStyle: React.CSSProperties =
    vibe.buttonStyle === 'outline'
      ? {
          color: vibe.accentHex,
          border: `1.5px solid ${vibe.accentHex}`,
          backgroundColor: 'transparent',
          borderRadius: `${radiusDef.btnPx}px`,
        }
      : {
          color: '#FFFFFF',
          backgroundColor: vibe.accentHex,
          border: `1.5px solid ${vibe.accentHex}`,
          borderRadius: `${radiusDef.btnPx}px`,
        };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 min-h-[580px]">
      {/* Left Controls */}
      <div className="xl:col-span-5 border-b xl:border-b-0 xl:border-r border-[#E4E7EC] flex flex-col max-h-[780px] bg-white">
        {/* Control Sub-navigation */}
        <div className="px-4 pt-3 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'style', label: 'Style', icon: Palette },
                { id: 'content', label: 'Content', icon: FileText },
                { id: 'images', label: 'Images', icon: ImageIcon },
                { id: 'sections', label: 'Sections', icon: LayoutGrid },
              ] as Array<{ id: DesignerTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              const active = designerTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDesignerTab(t.id)}
                  className={`px-2.5 py-2 text-[11px] font-semibold border-b-2 -mb-px inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#0F5C4D] text-[#0F5C4D]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onReset}
            className="px-1.5 py-1 text-[10px] font-medium text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer shrink-0 mb-1"
            title="Reset to sector theme defaults"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        {/* Scrollable tab body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {imgError && (
            <div className="p-2.5 text-[11px] bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
              {imgError}
            </div>
          )}

          {/* TAB 1: STYLE */}
          {designerTab === 'style' && (
            <>
              {/* Sector template & theme picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#0F172A]">
                    Sector &amp; starter theme
                  </p>
                  <button
                    type="button"
                    onClick={handleShuffleVibe}
                    className="px-2 py-0.5 text-[10px] font-medium text-[#0F5C4D] bg-[#EAF3F1] hover:bg-[#DCECE8] rounded inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    Shuffle vibe
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-[#64748B]">Business sector template</span>
                  <select
                    value={resolvedCategory}
                    onChange={(e) => handleSwitchSectorCategory(e.target.value as SectorTemplateCategory)}
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  >
                    {SECTOR_TEMPLATE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sectorThemes.map((t) => {
                    const active = activeTheme.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handlePickTheme(t)}
                        className={`text-left p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                            : 'border-[#E4E7EC] hover:border-[#CBD5E1] bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <div className="flex items-center gap-1">
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: t.accentHex }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: t.surfaceHex }}
                            />
                          </div>
                          {active && <Check className="w-3 h-3 text-[#0F5C4D]" />}
                        </div>
                        <p className="text-[11px] font-semibold text-[#0F172A] leading-tight">
                          {t.name}
                        </p>
                        <p className="text-[10px] text-[#64748B] line-clamp-1">{t.tagline}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1-click Vibe Presets */}
              <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-medium text-[#475569]">Color &amp; font mood presets</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {WP_VIBE_PRESETS.map((preset) => {
                    const active = vibe.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                            : 'border-[#E4E7EC] hover:border-[#CBD5E1] bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <div className="flex items-center gap-1">
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.accentHex }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.surfaceHex }}
                            />
                          </div>
                          {active && <Check className="w-3 h-3 text-[#0F5C4D]" />}
                        </div>
                        <p className="text-[10px] font-semibold text-[#0F172A] leading-tight">
                          {preset.name}
                        </p>
                        <p className="text-[9px] text-[#64748B]">{preset.tag}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Colors */}
              <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-medium text-[#475569]">Brand colors</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChange({ ...vibe, presetId: 'custom', accentHex: hex })}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        vibe.accentHex.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-offset-1 ring-[#0F5C4D] border-white'
                          : 'border-black/15'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Set accent color ${hex}`}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <label className="space-y-1">
                    <span className="text-[#64748B] block">Accent</span>
                    <input
                      type="color"
                      value={vibe.accentHex}
                      onChange={(e) => onChange({ ...vibe, presetId: 'custom', accentHex: e.target.value })}
                      className="w-full h-8 rounded border border-[#E4E7EC] cursor-pointer bg-white p-0.5"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] block">Surface</span>
                    <input
                      type="color"
                      value={vibe.surfaceHex}
                      onChange={(e) => onChange({ ...vibe, presetId: 'custom', surfaceHex: e.target.value })}
                      className="w-full h-8 rounded border border-[#E4E7EC] cursor-pointer bg-white p-0.5"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] block">Text ink</span>
                    <input
                      type="color"
                      value={vibe.textHex}
                      onChange={(e) => onChange({ ...vibe, presetId: 'custom', textHex: e.target.value })}
                      className="w-full h-8 rounded border border-[#E4E7EC] cursor-pointer bg-white p-0.5"
                    />
                  </label>
                </div>
              </div>

              {/* Typography, Corners, Layout */}
              <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569]">Typography pairing</span>
                  <select
                    value={vibe.fontPairing}
                    onChange={(e) =>
                      onChange({ ...vibe, presetId: 'custom', fontPairing: e.target.value as WpFontPairingKey })
                    }
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                  >
                    {WP_FONT_PAIRINGS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label} — {f.vibe}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#475569] block">Corners</span>
                    <div className="grid grid-cols-2 gap-1">
                      {(['sharp', 'balanced', 'soft', 'pill'] as WpRadiusVibe[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onChange({ ...vibe, presetId: 'custom', radius: r })}
                          className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                            vibe.radius === r
                              ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                              : 'bg-white border-[#E4E7EC] text-[#475569]'
                          }`}
                        >
                          {WP_RADIUS_VALUES[r].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#475569] block">Hero layout</span>
                    <div className="grid grid-cols-1 gap-1">
                      {(
                        [
                          { key: 'split', label: 'Split showcase' },
                          { key: 'centered', label: 'Centered hero' },
                          { key: 'editorial', label: 'Editorial stack' },
                        ] as Array<{ key: WpHeroLayout; label: string }>
                      ).map((l) => (
                        <button
                          key={l.key}
                          type="button"
                          onClick={() => onChange({ ...vibe, heroLayout: l.key })}
                          className={`px-2 py-1 text-[11px] rounded border text-left cursor-pointer ${
                            vibe.heroLayout === l.key
                              ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                              : 'bg-white border-[#E4E7EC] text-[#475569]'
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[11px] font-medium text-[#475569]">Button style:</span>
                  {(['solid', 'outline'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onChange({ ...vibe, buttonStyle: st })}
                      className={`px-2.5 py-1 text-[11px] rounded border cursor-pointer capitalize ${
                        vibe.buttonStyle === st
                          ? 'bg-[#EAF3F1] border-[#0F5C4D] text-[#0F5C4D] font-semibold'
                          : 'bg-white border-[#E4E7EC] text-[#475569]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: CONTENT */}
          {designerTab === 'content' && (
            <div className="space-y-4">
              {/* Hero Copy */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#0F172A]">Hero headline &amp; buttons</p>
                <input
                  type="text"
                  value={vibe.heroKicker ?? copy.badgeText}
                  onChange={(e) => onChange({ ...vibe, heroKicker: e.target.value })}
                  placeholder="Top badge / kicker text"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
                <input
                  type="text"
                  value={vibe.heroHeading}
                  onChange={(e) => onChange({ ...vibe, heroHeading: e.target.value })}
                  placeholder="Hero headline"
                  className="w-full h-9 px-3 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
                />
                <textarea
                  rows={2}
                  value={vibe.heroSubheading}
                  onChange={(e) => onChange({ ...vibe, heroSubheading: e.target.value })}
                  placeholder="Short subheading"
                  className="w-full p-2.5 text-xs border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F5C4D] resize-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vibe.ctaLabel}
                    onChange={(e) => onChange({ ...vibe, ctaLabel: e.target.value })}
                    placeholder="Primary CTA"
                    className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                  <input
                    type="text"
                    value={vibe.secondaryCtaLabel}
                    onChange={(e) => onChange({ ...vibe, secondaryCtaLabel: e.target.value })}
                    placeholder="Secondary CTA"
                    className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>

              {/* Navigation Labels */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold text-[#0F172A]">Header navigation labels</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['home', 'Link 1 (Home)'],
                      ['offerings', 'Link 2 (Offerings)'],
                      ['shop', 'Link 3 (Shop)'],
                      ['contact', 'Link 4 (Contact)'],
                    ] as const
                  ).map(([key, ph]) => (
                    <input
                      key={key}
                      type="text"
                      value={navLabels[key]}
                      onChange={(e) =>
                        onChange({
                          ...vibe,
                          navLabels: { ...navLabels, [key]: e.target.value },
                        })
                      }
                      placeholder={ph}
                      className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                    />
                  ))}
                </div>
              </div>

              {/* Glance Card Items */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#0F172A]">Featured rates / glance list</p>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...vibe,
                        glanceItems: [
                          ...ensureEditableGlanceItems(),
                          { id: `gl-${Date.now()}`, title: 'New item', meta: 'Details', price: formatMoney(0, settings.country) },
                        ],
                      })
                    }
                    className="text-[10px] font-semibold text-[#0F5C4D] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add row
                  </button>
                </div>
                <input
                  type="text"
                  value={vibe.glanceTitle ?? copy.glanceTitle}
                  onChange={(e) => onChange({ ...vibe, glanceTitle: e.target.value })}
                  placeholder="Card heading"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <div className="space-y-1.5">
                  {glanceItems.map((item, idx) => (
                    <div key={item.id} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const next = ensureEditableGlanceItems();
                          next[idx] = { ...next[idx], title: e.target.value };
                          onChange({ ...vibe, glanceItems: next });
                        }}
                        placeholder="Title"
                        className="col-span-5 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                      />
                      <input
                        type="text"
                        value={item.meta}
                        onChange={(e) => {
                          const next = ensureEditableGlanceItems();
                          next[idx] = { ...next[idx], meta: e.target.value };
                          onChange({ ...vibe, glanceItems: next });
                        }}
                        placeholder="Meta"
                        className="col-span-3 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                      />
                      <input
                        type="text"
                        value={item.price}
                        onChange={(e) => {
                          const next = ensureEditableGlanceItems();
                          next[idx] = { ...next[idx], price: e.target.value };
                          onChange({ ...vibe, glanceItems: next });
                        }}
                        placeholder="Price"
                        className="col-span-3 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = ensureEditableGlanceItems().filter((_, i) => i !== idx);
                          onChange({ ...vibe, glanceItems: next });
                        }}
                        className="col-span-1 text-[#94A3B8] hover:text-rose-600 flex justify-center cursor-pointer"
                        aria-label="Remove glance row"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Trust Strip */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold text-[#0F172A]">Trust highlights (3 items)</p>
                {trustItems.map((tr, idx) => (
                  <div key={idx} className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={tr.title}
                      onChange={(e) => {
                        const next = trustItems.map((x) => ({ ...x }));
                        next[idx].title = e.target.value;
                        onChange({ ...vibe, trustItems: next });
                      }}
                      placeholder={`Highlight ${idx + 1} title`}
                      className="h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                    />
                    <input
                      type="text"
                      value={tr.detail}
                      onChange={(e) => {
                        const next = trustItems.map((x) => ({ ...x }));
                        next[idx].detail = e.target.value;
                        onChange({ ...vibe, trustItems: next });
                      }}
                      placeholder="Short note"
                      className="h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                    />
                  </div>
                ))}
              </div>

              {/* About / Story */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold text-[#0F172A]">About / story section</p>
                <input
                  type="text"
                  value={vibe.aboutHeading ?? copy.aboutHeading}
                  onChange={(e) => onChange({ ...vibe, aboutHeading: e.target.value, showAboutSection: true })}
                  placeholder="About heading"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <textarea
                  rows={3}
                  value={vibe.aboutBody ?? copy.aboutBody}
                  onChange={(e) => onChange({ ...vibe, aboutBody: e.target.value, showAboutSection: true })}
                  placeholder="Tell visitors your story"
                  className="w-full p-2.5 text-xs border border-[#E4E7EC] rounded-lg resize-none"
                />
              </div>

              {/* Shop / WooCommerce Cards */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#0F172A]">WooCommerce featured cards</p>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...vibe,
                        customShopItems: [
                          ...ensureEditableShopItems(),
                          { id: `shp-${Date.now()}`, name: 'Featured item', category: 'Offerings', price: 250, imageUrl: '' },
                        ],
                      })
                    }
                    className="text-[10px] font-semibold text-[#0F5C4D] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add card
                  </button>
                </div>
                <input
                  type="text"
                  value={vibe.shopHeading ?? copy.shopHeading}
                  onChange={(e) => onChange({ ...vibe, shopHeading: e.target.value })}
                  placeholder="Shop section title"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={vibe.shopSubheading ?? copy.shopSubheading}
                  onChange={(e) => onChange({ ...vibe, shopSubheading: e.target.value })}
                  placeholder="Shop subheading"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <div className="space-y-1.5">
                  {shopItems.map((card, idx) => (
                    <div key={card.id} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        value={card.name}
                        onChange={(e) => {
                          const next = ensureEditableShopItems();
                          next[idx] = { ...next[idx], name: e.target.value };
                          onChange({ ...vibe, customShopItems: next });
                        }}
                        placeholder="Item name"
                        className="col-span-5 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                      />
                      <input
                        type="text"
                        value={card.category}
                        onChange={(e) => {
                          const next = ensureEditableShopItems();
                          next[idx] = { ...next[idx], category: e.target.value };
                          onChange({ ...vibe, customShopItems: next });
                        }}
                        placeholder="Category"
                        className="col-span-3 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                      />
                      <input
                        type="number"
                        min={0}
                        value={card.price}
                        onChange={(e) => {
                          const next = ensureEditableShopItems();
                          next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                          onChange({ ...vibe, customShopItems: next });
                        }}
                        className="col-span-3 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = ensureEditableShopItems().filter((_, i) => i !== idx);
                          onChange({ ...vibe, customShopItems: next });
                        }}
                        className="col-span-1 text-[#94A3B8] hover:text-rose-600 flex justify-center cursor-pointer"
                        aria-label="Remove product card"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Enquiry & Footer */}
              <div className="space-y-2 pt-3 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold text-[#0F172A]">Enquiry form &amp; footer</p>
                <input
                  type="text"
                  value={vibe.enquiryHeading ?? copy.enquiryHeading}
                  onChange={(e) => onChange({ ...vibe, enquiryHeading: e.target.value })}
                  placeholder="Enquiry heading"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={vibe.enquirySubheading ?? copy.enquirySubheading}
                  onChange={(e) => onChange({ ...vibe, enquirySubheading: e.target.value })}
                  placeholder="Enquiry subtitle"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <input
                  type="text"
                  value={vibe.footerTagline ?? copy.footerTagline}
                  onChange={(e) => onChange({ ...vibe, footerTagline: e.target.value })}
                  placeholder="Footer tagline"
                  className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={vibe.contactEmail ?? ''}
                    onChange={(e) => onChange({ ...vibe, contactEmail: e.target.value })}
                    placeholder="Contact email"
                    className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                  <input
                    type="text"
                    value={vibe.contactAddress ?? ''}
                    onChange={(e) => onChange({ ...vibe, contactAddress: e.target.value })}
                    placeholder="City / address"
                    className="w-full h-8 px-2.5 text-xs border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: IMAGES */}
          {designerTab === 'images' && (
            <div className="space-y-4">
              <p className="text-[11px] text-[#64748B]">
                Upload photos from your computer (automatically resized &amp; bundled inside the ZIP),
                pick from your Asset Vault, or paste public <span className="font-mono-num">https://</span> image URLs.
              </p>

              <ImageFieldControl
                label="Brand logo"
                hint="Shown in the WordPress header next to your business name."
                value={vibe.logoUrl ?? ''}
                onChange={(logoUrl) => onChange({ ...vibe, logoUrl })}
                damImages={damImages}
                onError={notifyErr}
              />

              <ImageFieldControl
                label="Hero feature image"
                hint="Replaces the hero right panel when set (rates card moves cleanly below)."
                value={vibe.heroImageUrl ?? ''}
                onChange={(heroImageUrl) => onChange({ ...vibe, heroImageUrl })}
                damImages={damImages}
                onError={notifyErr}
              />

              <ImageFieldControl
                label="About / story photo"
                hint="Appears beside your story section."
                value={vibe.aboutImageUrl ?? ''}
                onChange={(aboutImageUrl) =>
                  onChange({ ...vibe, aboutImageUrl, showAboutSection: true })
                }
                damImages={damImages}
                onError={notifyErr}
              />

              {/* Gallery Manager */}
              <div className="p-3 border border-[#E4E7EC] rounded-lg space-y-2.5 bg-[#FBFDFE]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#0F172A]">
                      Photo gallery ({galleryImages.length})
                    </p>
                    <p className="text-[10px] text-[#64748B]">
                      Showcase rooms, tours, events, or past work.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="file"
                      ref={galleryFileRef}
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleAddGalleryUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => galleryFileRef.current?.click()}
                      className="px-2 py-1 text-[10px] font-semibold text-[#0F5C4D] bg-[#EAF3F1] rounded inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Upload
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...vibe,
                          showGallerySection: true,
                          galleryImages: [
                            ...galleryImages,
                            {
                              id: `gal-${Date.now()}`,
                              url: '',
                              caption: copy.sampleGalleryCaptions[galleryImages.length % copy.sampleGalleryCaptions.length] || 'Gallery photo',
                            },
                          ],
                        })
                      }
                      className="px-2 py-1 text-[10px] font-medium bg-white border border-[#E4E7EC] rounded cursor-pointer"
                    >
                      + URL
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={vibe.galleryHeading ?? copy.galleryHeading}
                  onChange={(e) => onChange({ ...vibe, galleryHeading: e.target.value })}
                  placeholder="Gallery section heading"
                  className="w-full h-8 px-2.5 text-[11px] border border-[#E4E7EC] rounded-md bg-white"
                />

                {galleryImages.map((g, idx) => {
                  const preview = sanitizeSafeImageUrl(g.url);
                  return (
                    <div key={g.id} className="p-2 bg-white border border-[#E4E7EC] rounded-md space-y-1.5">
                      <div className="flex items-center gap-2">
                        {preview ? (
                          <img src={preview} alt={g.caption} className="w-12 h-10 object-cover rounded border border-[#E4E7EC] shrink-0" />
                        ) : (
                          <div className="w-12 h-10 rounded bg-[#F1F5F9] flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-[#94A3B8]" />
                          </div>
                        )}
                        <input
                          type="text"
                          value={g.caption}
                          onChange={(e) => {
                            const next = galleryImages.map((item, i) =>
                              i === idx ? { ...item, caption: e.target.value } : item
                            );
                            onChange({ ...vibe, galleryImages: next });
                          }}
                          placeholder="Photo caption"
                          className="flex-1 h-7 px-2 text-[11px] border border-[#E4E7EC] rounded"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...vibe,
                              galleryImages: galleryImages.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-[#94A3B8] hover:text-rose-600 p-1 cursor-pointer"
                          aria-label="Remove gallery photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {!isRasterDataUrl(preview) && (
                        <input
                          type="url"
                          value={g.url}
                          onChange={(e) => {
                            const next = galleryImages.map((item, i) =>
                              i === idx ? { ...item, url: e.target.value } : item
                            );
                            onChange({ ...vibe, galleryImages: next });
                          }}
                          placeholder="https://... image URL"
                          className="w-full h-7 px-2 text-[10px] border border-[#E4E7EC] rounded"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Per-product Card Images */}
              <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                <p className="text-[11px] font-semibold text-[#0F172A]">Featured product / package photos</p>
                {shopItems.map((card, idx) => (
                  <ImageFieldControl
                    key={card.id}
                    label={card.name}
                    hint={`${card.category} · ${formatMoney(card.price, settings.country)}`}
                    value={card.imageUrl ?? ''}
                    onChange={(imageUrl) => {
                      const next = ensureEditableShopItems();
                      next[idx] = { ...next[idx], imageUrl };
                      onChange({ ...vibe, customShopItems: next });
                    }}
                    damImages={damImages}
                    onError={notifyErr}
                  />
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: SECTIONS */}
          {designerTab === 'sections' && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold text-[#0F172A]">
                Show or hide homepage sections
              </p>
              <p className="text-[11px] text-[#64748B]">
                Changes update both this live preview and your exported <code className="font-mono-num">front-page.php</code>.
              </p>
              <div className="space-y-2 pt-1 text-xs text-[#334155]">
                {(
                  [
                    { key: 'showGlanceCard', label: copy.glanceTitle, desc: 'Featured prices, suites, tickets, or plans card.' },
                    { key: 'showTrustStrip', label: 'Trust highlights bar', desc: '3-column selling points below the hero.' },
                    { key: 'showAboutSection', label: 'About / story section', desc: 'Editorial intro with optional photo.' },
                    { key: 'showGallerySection', label: 'Photo gallery grid', desc: 'Displays your uploaded gallery images with captions.' },
                    { key: 'showShopSection', label: 'WooCommerce featured store', desc: 'Live WooCommerce loop with custom fallback cards.' },
                    { key: 'showEnquirySection', label: 'Enquiry / booking form', desc: 'Embeds [omnigrow_enquiry] connected to CRM.' },
                    { key: 'showWhatsappBar', label: 'WhatsApp contact strip', desc: 'High-contrast quick chat callout above footer.' },
                  ] as const
                ).map((item) => {
                  const defaultVal =
                    item.key === 'showGallerySection'
                      ? false
                      : item.key === 'showAboutSection'
                        ? true
                        : true;
                  const checked = (vibe[item.key] as boolean | undefined) ?? defaultVal;
                  return (
                    <label
                      key={item.key}
                      className="flex items-start gap-2.5 p-3 border border-[#E4E7EC] rounded-lg cursor-pointer hover:bg-[#F7F8FA]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => onChange({ ...vibe, [item.key]: e.target.checked })}
                        className="mt-0.5 accent-[#0F5C4D]"
                      />
                      <span>
                        <strong className="text-[#0F172A] block text-xs">{item.label}</strong>
                        <span className="text-[11px] text-[#64748B]">{item.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Push CTA */}
        <div className="p-4 border-t border-[#E4E7EC] bg-[#F7F8FA]">
          <button
            type="button"
            onClick={onGoToPush}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            Push this design to Enhance
          </button>
        </div>
      </div>

      {/* Right Live Preview Canvas */}
      <div className="xl:col-span-7 bg-[#EEF1F4] p-4 sm:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#475569]">
            <Sparkles className="w-3.5 h-3.5 text-[#0F5C4D]" />
            <span className="font-medium text-[#0F172A]">
              {copy.sectorLabel} · {activeTheme.name}
            </span>
            <span className="font-mono-num text-[11px] text-[#64748B]">
              · {activeFont.googleFontsHint} · {radiusDef.cardPx}px
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-[#D0D5DD] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`px-2.5 py-1 inline-flex items-center gap-1 text-[11px] cursor-pointer ${
                viewport === 'desktop'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#64748B]'
              }`}
            >
              <Monitor className="w-3 h-3" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`px-2.5 py-1 border-l border-[#D0D5DD] inline-flex items-center gap-1 text-[11px] cursor-pointer ${
                viewport === 'mobile'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#64748B]'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              Mobile
            </button>
          </div>
        </div>

        <div className="flex-1 flex justify-center items-start overflow-x-auto">
          <div
            className={`bg-white border border-[#D0D5DD] shadow-lg overflow-hidden transition-all duration-200 ${
              viewport === 'mobile' ? 'w-[340px]' : 'w-full'
            }`}
            style={{
              borderRadius: `${Math.min(radiusDef.cardPx + 2, 18)}px`,
              fontFamily: activeFont.bodyCss,
              color: vibe.textHex,
            }}
          >
            {/* Browser chrome */}
            <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E4E7EC] flex items-center gap-2 text-[10px] text-[#64748B]">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
                <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
                <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
              </div>
              <span className="font-mono-num truncate bg-white border border-[#E4E7EC] rounded px-2 py-0.5 flex-1 text-center">
                https://{host}
              </span>
            </div>

            {/* WordPress site header */}
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {safeLogoUrl ? (
                  <img
                    src={safeLogoUrl}
                    alt={settings.businessName}
                    className="h-7 w-auto max-w-[100px] object-contain rounded shrink-0"
                  />
                ) : (
                  <span
                    className="w-7 h-7 flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{
                      backgroundColor: vibe.accentHex,
                      borderRadius: `${radiusDef.btnPx === 999 ? 999 : Math.max(radiusDef.btnPx - 2, 4)}px`,
                    }}
                  >
                    {(settings.businessName || 'O').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span
                  className="font-bold text-sm truncate"
                  style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}
                >
                  {settings.businessName}
                </span>
              </div>
              {viewport === 'desktop' && (
                <div className="flex items-center gap-3.5 text-[11px] text-[#475569]">
                  <span>{navLabels.home}</span>
                  <span>{navLabels.offerings}</span>
                  <span>{navLabels.shop}</span>
                  <span>{navLabels.contact}</span>
                </div>
              )}
              <span
                className="px-3 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0"
                style={primaryBtnStyle}
              >
                {vibe.ctaLabel || activeTheme.ctaLabel}
              </span>
            </div>

            {/* Hero section */}
            <div className="p-6 sm:p-8" style={{ backgroundColor: vibe.surfaceHex }}>
              <div
                className={
                  vibe.heroLayout === 'centered' || viewport === 'mobile'
                    ? 'flex flex-col items-center text-center gap-6'
                    : vibe.heroLayout === 'editorial'
                      ? 'flex flex-col gap-6'
                      : 'grid grid-cols-12 gap-6 items-center'
                }
              >
                <div
                  className={
                    vibe.heroLayout === 'split' && viewport === 'desktop'
                      ? 'col-span-7 space-y-3.5'
                      : 'space-y-3.5 max-w-xl'
                  }
                >
                  <span
                    className="inline-block px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                    style={{
                      backgroundColor: softTint,
                      color: vibe.accentHex,
                      borderRadius: `${radiusDef.btnPx}px`,
                    }}
                  >
                    {vibe.heroKicker || copy.badgeText}
                  </span>
                  <h4
                    className={`font-bold leading-tight tracking-tight ${
                      viewport === 'mobile' ? 'text-2xl' : 'text-3xl'
                    }`}
                    style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}
                  >
                    {vibe.heroHeading}
                  </h4>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {vibe.heroSubheading}
                  </p>
                  <div
                    className={`flex flex-wrap gap-2.5 pt-1 ${
                      vibe.heroLayout === 'centered' || viewport === 'mobile'
                        ? 'justify-center'
                        : ''
                    }`}
                  >
                    <span className="px-4 py-2 text-xs font-semibold" style={primaryBtnStyle}>
                      {vibe.ctaLabel || activeTheme.ctaLabel}
                    </span>
                    <span
                      className="px-4 py-2 text-xs font-medium bg-white border border-[#D0D5DD] text-[#0F172A]"
                      style={{ borderRadius: `${radiusDef.btnPx}px` }}
                    >
                      {vibe.secondaryCtaLabel || activeTheme.secondaryCtaLabel}
                    </span>
                  </div>
                </div>

                {safeHeroUrl ? (
                  <div
                    className={`overflow-hidden border border-[#E4E7EC] bg-white w-full ${
                      vibe.heroLayout === 'split' && viewport === 'desktop' ? 'col-span-5' : ''
                    }`}
                    style={{ borderRadius: `${radiusDef.cardPx}px` }}
                  >
                    <img
                      src={safeHeroUrl}
                      alt={vibe.heroHeading}
                      className="w-full h-52 object-cover block"
                    />
                  </div>
                ) : (
                  vibe.showGlanceCard && (
                    <div
                      className={`bg-white border border-[#E4E7EC] p-4 space-y-2.5 w-full ${
                        vibe.heroLayout === 'split' && viewport === 'desktop' ? 'col-span-5' : ''
                      }`}
                      style={{ borderRadius: `${radiusDef.cardPx}px` }}
                    >
                      <p
                        className="text-xs font-semibold"
                        style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}
                      >
                        {vibe.glanceTitle || copy.glanceTitle}
                      </p>
                      <div className="divide-y divide-[#F1F5F9]">
                        {glanceItems.map((item) => (
                          <div
                            key={item.id}
                            className="py-2 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0 text-left">
                              <p className="font-medium text-[#0F172A] truncate">{item.title}</p>
                              <p className="text-[10px] text-[#64748B] truncate">{item.meta}</p>
                            </div>
                            <span
                              className="font-mono-num font-semibold shrink-0"
                              style={{ color: vibe.accentHex }}
                            >
                              {item.price}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>

            {vibe.showTrustStrip && (
              <div className="px-5 py-3 bg-white border-t border-b border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-3 gap-3 text-[10px]">
                {trustItems.map((tr, idx) => (
                  <div key={idx}>
                    <p className="font-semibold text-[#0F172A]">{tr.title}</p>
                    <p className="text-[#64748B]">{tr.detail}</p>
                  </div>
                ))}
              </div>
            )}

            {safeHeroUrl && vibe.showGlanceCard && (
              <div className="p-5 bg-white border-b border-[#E4E7EC]">
                <div
                  className="border border-[#E4E7EC] p-4 space-y-2"
                  style={{ borderRadius: `${radiusDef.cardPx}px` }}
                >
                  <p
                    className="text-xs font-semibold"
                    style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}
                  >
                    {vibe.glanceTitle || copy.glanceTitle}
                  </p>
                  <div className="divide-y divide-[#F1F5F9]">
                    {glanceItems.map((item) => (
                      <div key={item.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A] truncate">{item.title}</p>
                          <p className="text-[10px] text-[#64748B]">{item.meta}</p>
                        </div>
                        <span className="font-mono-num font-semibold shrink-0" style={{ color: vibe.accentHex }}>
                          {item.price}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(vibe.showAboutSection ?? true) && (
              <div className={`p-5 bg-white border-b border-[#E4E7EC] ${safeAboutUrl && viewport === 'desktop' ? 'grid grid-cols-12 gap-4 items-center' : 'space-y-2'}`}>
                {safeAboutUrl && (
                  <div className={viewport === 'desktop' ? 'col-span-5' : ''}>
                    <img
                      src={safeAboutUrl}
                      alt={vibe.aboutHeading || copy.aboutHeading}
                      className="w-full h-36 object-cover border border-[#E4E7EC]"
                      style={{ borderRadius: `${radiusDef.cardPx}px` }}
                    />
                  </div>
                )}
                <div className={safeAboutUrl && viewport === 'desktop' ? 'col-span-7 space-y-1.5' : 'space-y-1.5'}>
                  <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: vibe.accentHex }}>
                    {copy.sectorLabel}
                  </p>
                  <h5 className="text-sm font-bold" style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}>
                    {vibe.aboutHeading || copy.aboutHeading}
                  </h5>
                  <p className="text-[11px] text-[#475569] leading-relaxed">
                    {vibe.aboutBody || copy.aboutBody}
                  </p>
                </div>
              </div>
            )}

            {vibe.showGallerySection && galleryImages.some((g) => sanitizeSafeImageUrl(g.url)) && (
              <div className="p-5 border-b border-[#E4E7EC] space-y-2.5" style={{ backgroundColor: vibe.surfaceHex }}>
                <p className="text-xs font-semibold" style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}>
                  {vibe.galleryHeading || copy.galleryHeading}
                </p>
                <div className={`grid gap-2.5 ${viewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {galleryImages
                    .map((g) => ({ ...g, safeUrl: sanitizeSafeImageUrl(g.url) }))
                    .filter((g) => Boolean(g.safeUrl))
                    .map((g) => (
                      <figure
                        key={g.id}
                        className="bg-white border border-[#E4E7EC] overflow-hidden m-0"
                        style={{ borderRadius: `${radiusDef.cardPx}px` }}
                      >
                        <img src={g.safeUrl} alt={g.caption} className="w-full h-24 object-cover block" />
                        <figcaption className="px-2 py-1.5 text-[10px] text-[#475569] truncate">
                          {g.caption}
                        </figcaption>
                      </figure>
                    ))}
                </div>
              </div>
            )}

            {vibe.showShopSection && (
              <div className="p-5 bg-white space-y-3 border-b border-[#E4E7EC]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p
                      className="text-xs font-semibold"
                      style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}
                    >
                      {vibe.shopHeading || copy.shopHeading}
                    </p>
                    <p className="text-[10px] text-[#64748B]">
                      {vibe.shopSubheading || copy.shopSubheading}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold shrink-0" style={{ color: vibe.accentHex }}>
                    WooCommerce →
                  </span>
                </div>
                <div className={`grid gap-2.5 ${viewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {shopItems.map((card) => {
                    const cardImg = sanitizeSafeImageUrl(card.imageUrl);
                    return (
                      <div
                        key={card.id}
                        className="border border-[#E4E7EC] p-2.5 space-y-1.5"
                        style={{ borderRadius: `${radiusDef.cardPx}px` }}
                      >
                        {cardImg ? (
                          <img
                            src={cardImg}
                            alt={card.name}
                            className="w-full h-20 object-cover block"
                            style={{ borderRadius: `${Math.max(radiusDef.cardPx - 4, 4)}px` }}
                          />
                        ) : (
                          <div
                            className="h-16 flex items-center justify-center text-[10px] font-medium"
                            style={{
                              backgroundColor: softTint,
                              color: vibe.accentHex,
                              borderRadius: `${Math.max(radiusDef.cardPx - 4, 4)}px`,
                            }}
                          >
                            {card.category}
                          </div>
                        )}
                        <p className="text-[11px] font-medium text-[#0F172A] truncate">{card.name}</p>
                        <p className="font-mono-num text-[11px] font-semibold" style={{ color: vibe.accentHex }}>
                          {formatMoney(card.price, settings.country)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(vibe.showEnquirySection ?? true) && (
              <div className="p-5 bg-white">
                <div
                  className="border border-[#E4E7EC] p-4 space-y-1.5"
                  style={{ borderRadius: `${radiusDef.cardPx}px` }}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: vibe.accentHex }}>
                    [omnigrow_enquiry]
                  </p>
                  <p className="text-xs font-bold" style={{ fontFamily: activeFont.displayCss, color: vibe.textHex }}>
                    {vibe.enquiryHeading || copy.enquiryHeading}
                  </p>
                  <p className="text-[10px] text-[#64748B]">
                    {vibe.enquirySubheading || copy.enquirySubheading}
                  </p>
                </div>
              </div>
            )}

            {vibe.showWhatsappBar && (
              <div
                className="px-5 py-3 flex items-center justify-between gap-2 text-white text-[11px]"
                style={{ backgroundColor: vibe.textHex }}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{vibe.footerTagline || copy.footerTagline}</p>
                  <p className="text-[10px] text-white/70 truncate">
                    WhatsApp {settings.whatsappNumber}
                    {vibe.contactEmail ? ` · ${vibe.contactEmail}` : ''}
                    {vibe.contactAddress ? ` · ${vibe.contactAddress}` : ''}
                  </p>
                </div>
                <span
                  className="px-2.5 py-1 text-[10px] font-semibold shrink-0"
                  style={{ backgroundColor: vibe.accentHex, borderRadius: `${radiusDef.btnPx}px` }}
                >
                  Chat now
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
