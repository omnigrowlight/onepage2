import type { SectorTemplateCategory } from './sectorTemplates';

export type WpRadiusVibe = 'sharp' | 'balanced' | 'soft' | 'pill';
export type WpHeroLayout = 'split' | 'centered' | 'editorial';
export type WpButtonStyle = 'solid' | 'outline';
export type WpFontPairingKey = 'bricolage_dm' | 'playfair_inter' | 'space_dm' | 'fraunces_dm';

export interface WpFontPairingDef {
  key: WpFontPairingKey;
  label: string;
  vibe: string;
  displayCss: string;
  bodyCss: string;
  googleFontsHint: string;
  googleFontsQuery: string;
}

export const WP_FONT_PAIRINGS: WpFontPairingDef[] = [
  {
    key: 'bricolage_dm',
    label: 'Bricolage + DM Sans',
    vibe: 'Modern & approachable',
    displayCss: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif',
    bodyCss: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    googleFontsHint: 'Bricolage Grotesque / DM Sans',
    googleFontsQuery:
      'family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=DM+Sans:wght@400;500;600;700',
  },
  {
    key: 'playfair_inter',
    label: 'Playfair + Inter',
    vibe: 'Editorial & refined',
    displayCss: '"Playfair Display", Georgia, serif',
    bodyCss: '"Inter", ui-sans-serif, system-ui, sans-serif',
    googleFontsHint: 'Playfair Display / Inter',
    googleFontsQuery:
      'family=Playfair+Display:wght@600;700&family=Inter:wght@400;500;600;700',
  },
  {
    key: 'space_dm',
    label: 'Space Grotesk + DM Sans',
    vibe: 'Bold & geometric',
    displayCss: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif',
    bodyCss: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    googleFontsHint: 'Space Grotesk / DM Sans',
    googleFontsQuery:
      'family=Space+Grotesk:wght@500;600;700&family=DM+Sans:wght@400;500;600;700',
  },
  {
    key: 'fraunces_dm',
    label: 'Fraunces + DM Sans',
    vibe: 'Warm & boutique',
    displayCss: '"Fraunces", Georgia, serif',
    bodyCss: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    googleFontsHint: 'Fraunces / DM Sans',
    googleFontsQuery:
      'family=Fraunces:opsz,wght@9..144,600;9..144,700&family=DM+Sans:wght@400;500;600;700',
  },
];

export const WP_RADIUS_VALUES: Record<WpRadiusVibe, { label: string; cardPx: number; btnPx: number }> = {
  sharp: { label: 'Sharp', cardPx: 4, btnPx: 4 },
  balanced: { label: 'Balanced', cardPx: 12, btnPx: 8 },
  soft: { label: 'Soft', cardPx: 20, btnPx: 12 },
  pill: { label: 'Pill', cardPx: 22, btnPx: 999 },
};

export interface WpGalleryItem {
  id: string;
  url: string;
  caption: string;
}

export interface WpGlanceCustomItem {
  id: string;
  title: string;
  meta: string;
  price: string;
}

export interface WpTrustCustomItem {
  title: string;
  detail: string;
}

export interface WpShopCustomItem {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl?: string;
}

export interface WpThemeVibeConfig {
  presetId: string;
  sectorCategory?: SectorTemplateCategory;
  themeId?: string;
  accentHex: string;
  surfaceHex: string;
  textHex: string;
  fontPairing: WpFontPairingKey;
  radius: WpRadiusVibe;
  heroLayout: WpHeroLayout;
  buttonStyle: WpButtonStyle;

  // Editable branding & media
  logoUrl?: string;
  heroImageUrl?: string;
  aboutImageUrl?: string;
  galleryImages?: WpGalleryItem[];

  // Editable navigation & hero copy
  navLabels?: {
    home: string;
    offerings: string;
    shop: string;
    contact: string;
  };
  heroKicker?: string;
  heroHeading: string;
  heroSubheading: string;
  ctaLabel: string;
  secondaryCtaLabel: string;

  // Editable section content
  glanceTitle?: string;
  glanceItems?: WpGlanceCustomItem[];
  trustItems?: WpTrustCustomItem[];
  aboutHeading?: string;
  aboutBody?: string;
  galleryHeading?: string;
  shopHeading?: string;
  shopSubheading?: string;
  customShopItems?: WpShopCustomItem[];
  enquiryHeading?: string;
  enquirySubheading?: string;
  footerTagline?: string;
  contactEmail?: string;
  contactAddress?: string;

  // Section visibility toggles
  showGlanceCard: boolean;
  showTrustStrip: boolean;
  showAboutSection?: boolean;
  showGallerySection?: boolean;
  showShopSection: boolean;
  showEnquirySection?: boolean;
  showWhatsappBar: boolean;
}

export interface WpVibePreset {
  id: string;
  name: string;
  tag: string;
  accentHex: string;
  surfaceHex: string;
  textHex: string;
  fontPairing: WpFontPairingKey;
  radius: WpRadiusVibe;
  heroLayout: WpHeroLayout;
  buttonStyle: WpButtonStyle;
}

export const WP_VIBE_PRESETS: WpVibePreset[] = [
  {
    id: 'portal_emerald',
    name: 'Portal Emerald',
    tag: 'Signature',
    accentHex: '#0F5C4D',
    surfaceHex: '#F3F7F6',
    textHex: '#0F172A',
    fontPairing: 'bricolage_dm',
    radius: 'balanced',
    heroLayout: 'split',
    buttonStyle: 'solid',
  },
  {
    id: 'editorial_luxury',
    name: 'Editorial Espresso',
    tag: 'Boutique',
    accentHex: '#6B4423',
    surfaceHex: '#FAF6F1',
    textHex: '#1F1612',
    fontPairing: 'playfair_inter',
    radius: 'sharp',
    heroLayout: 'editorial',
    buttonStyle: 'solid',
  },
  {
    id: 'coastal_calm',
    name: 'Coastal Slate',
    tag: 'Airy',
    accentHex: '#1D4ED8',
    surfaceHex: '#F2F6FC',
    textHex: '#0F172A',
    fontPairing: 'bricolage_dm',
    radius: 'soft',
    heroLayout: 'centered',
    buttonStyle: 'solid',
  },
  {
    id: 'bold_studio',
    name: 'Bold Studio',
    tag: 'Modern',
    accentHex: '#BE123C',
    surfaceHex: '#FFF5F6',
    textHex: '#111827',
    fontPairing: 'space_dm',
    radius: 'pill',
    heroLayout: 'split',
    buttonStyle: 'solid',
  },
  {
    id: 'warm_heritage',
    name: 'Warm Terracotta',
    tag: 'Warm',
    accentHex: '#B45309',
    surfaceHex: '#FDF8F2',
    textHex: '#23180F',
    fontPairing: 'fraunces_dm',
    radius: 'soft',
    heroLayout: 'editorial',
    buttonStyle: 'solid',
  },
  {
    id: 'minimal_mono',
    name: 'Minimal Mono',
    tag: 'Clean',
    accentHex: '#111827',
    surfaceHex: '#F8FAFC',
    textHex: '#090D16',
    fontPairing: 'space_dm',
    radius: 'sharp',
    heroLayout: 'centered',
    buttonStyle: 'outline',
  },
];

export function computeSoftTint(hex: string): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#0F5C4D';
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  const mix = (c: number) => Math.round(c * 0.1 + 255 * 0.9);
  return `#${mix(r).toString(16).padStart(2, '0')}${mix(g).toString(16).padStart(2, '0')}${mix(b).toString(16).padStart(2, '0')}`;
}

/**
 * Allows https://, http://, root-relative /assets/... paths, and safe raster data URLs.
 * Blocks javascript:, data:text/html, data:image/svg+xml, and malformed schemes.
 */
export function sanitizeSafeImageUrl(raw?: string | null): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val;
  }
  if (/^\/(?!\/)[A-Za-z0-9._\-\/%]+$/.test(val)) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function isRasterDataUrl(url: string): boolean {
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(url);
}

export function decodeDataUrlToBytes(dataUrl: string): { ext: string; bytes: Uint8Array } | null {
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const rawExt = m[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { ext, bytes };
  } catch {
    return null;
  }
}

export function compressImageFileToDataUrl(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      reject(new Error('Please choose a PNG, JPG, WebP, or GIF image.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Image must be 8 MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Image compression unavailable in this browser.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const outMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
          let dataUrl = canvas.toDataURL(outMime, quality);
          // Fallback to JPEG if browser didn't encode webp
          if (outMime === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          // Keep payload compact for localStorage and ZIP export
          if (dataUrl.length > 420_000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.68);
          }
          resolve(dataUrl);
        } catch {
          reject(new Error('Could not process image.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
