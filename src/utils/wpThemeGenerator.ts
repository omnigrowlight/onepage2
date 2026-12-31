import { WP_SYNC_AGENT_PHP } from './wpSyncAgent';
import { COUNTRY_PROFILES, formatMoney } from '../data/countryConfig';
import {
  createDefaultSiteLaunch,
  getAllStarterThemes,
  getSectorCopyPack,
  getThemesForSector,
  resolveSectorCategory,
  type StarterTheme,
} from '../data/siteThemes';
import type { OmniGrowData } from '../types/omnigrow';
import type { SectorTemplateCategory } from '../types/sectorTemplates';
import { buildZipBlob, triggerBlobDownload, type ZipEntry } from './zipBuilder';
import {
  WP_FONT_PAIRINGS,
  WP_RADIUS_VALUES,
  computeSoftTint,
  decodeDataUrlToBytes,
  isRasterDataUrl,
  sanitizeSafeImageUrl,
  type WpThemeVibeConfig,
} from '../types/wpVibe';

export interface GeneratedThemeFile {
  path: string; // relative inside theme folder, e.g. "style.css"
  label: string;
  role: string;
  content: string;
}

interface BinaryAssetEntry {
  path: string; // e.g. "assets/images/hero.jpg"
  bytes: Uint8Array;
}

function phpEscape(input: string): string {
  return String(input ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

function cssCommentEscape(input: string): string {
  return String(input ?? '').replace(/\*\//g, '* /').replace(/\r?\n/g, ' ');
}

function htmlEscape(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHex(hex: string | undefined, fallback: string): string {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim()) ? hex.trim() : fallback;
}

export function getWpVibeStorageKey(slug: string): string {
  return `omnigrow_wp_vibe_${slug || 'workspace'}`;
}

export function buildDefaultWpVibe(
  data: OmniGrowData,
  overrideCategory?: SectorTemplateCategory
): WpThemeVibeConfig {
  const { settings } = data;
  const resolvedCategory = overrideCategory ?? resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const siteCfg =
    data.siteLaunch ??
    createDefaultSiteLaunch(settings.slug, settings.sector, settings.country, resolvedCategory);
  const themes = getThemesForSector(settings.sector, resolvedCategory);
  const allThemes = getAllStarterThemes();
  const base =
    themes.find((t) => t.id === siteCfg.themeId) ??
    allThemes.find((t) => t.id === siteCfg.themeId && t.category === resolvedCategory) ??
    themes[0];
  const copy = getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology);

  return {
    presetId: 'custom',
    sectorCategory: resolvedCategory,
    themeId: base.id,
    accentHex: base.accentHex,
    surfaceHex: base.surfaceHex,
    textHex: base.textHex,
    fontPairing:
      resolvedCategory === 'bnb' || resolvedCategory === 'hospitality'
        ? 'playfair_inter'
        : resolvedCategory === 'travel' || resolvedCategory === 'ngo'
          ? 'fraunces_dm'
          : resolvedCategory === 'events_ticketing' || resolvedCategory === 'consulting'
            ? 'space_dm'
            : 'bricolage_dm',
    radius: resolvedCategory === 'bnb' || resolvedCategory === 'consulting' ? 'sharp' : 'balanced',
    heroLayout: 'split',
    buttonStyle: 'solid',
    logoUrl: '',
    heroImageUrl: '',
    aboutImageUrl: '',
    galleryImages: [],
    navLabels: {
      home: 'Home',
      offerings: copy.navOfferingsLabel,
      shop: copy.navShopLabel,
      contact: copy.navContactLabel,
    },
    heroKicker: base.heroKicker || copy.badgeText,
    heroHeading: base.heroHeading,
    heroSubheading: base.heroSubheading,
    ctaLabel: base.ctaLabel,
    secondaryCtaLabel: base.secondaryCtaLabel,
    glanceTitle: copy.glanceTitle,
    glanceItems: undefined,
    trustItems: copy.trustItems.map((t) => ({ ...t })),
    aboutHeading: copy.aboutHeading,
    aboutBody: copy.aboutBody,
    galleryHeading: copy.galleryHeading,
    shopHeading: copy.shopHeading,
    shopSubheading: copy.shopSubheading,
    customShopItems: undefined,
    enquiryHeading: copy.enquiryHeading,
    enquirySubheading: copy.enquirySubheading,
    footerTagline: copy.footerTagline,
    contactEmail: siteCfg.wpAdminEmail || `hello@${siteCfg.selectedDomain}`,
    contactAddress: `${settings.country === 'UG' ? 'Kampala, Uganda' : 'South Africa'}`,
    showGlanceCard: true,
    showTrustStrip: true,
    showAboutSection: true,
    showGallerySection: false,
    showShopSection: true,
    showEnquirySection: true,
    showWhatsappBar: true,
  };
}

export function loadSavedWpVibe(data: OmniGrowData): WpThemeVibeConfig {
  const defaults = buildDefaultWpVibe(data);
  try {
    const saved = window.localStorage.getItem(getWpVibeStorageKey(data.settings.slug));
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<WpThemeVibeConfig>;
      return {
        ...defaults,
        ...parsed,
        navLabels: {
          ...defaults.navLabels!,
          ...(parsed.navLabels ?? {}),
        },
        trustItems:
          Array.isArray(parsed.trustItems) && parsed.trustItems.length === 3
            ? parsed.trustItems
            : defaults.trustItems,
      };
    }
  } catch {
    // Ignore unreadable localStorage
  }
  return defaults;
}

export function resolveGlanceItemsForTheme(
  data: OmniGrowData,
  category: SectorTemplateCategory,
  vibe?: WpThemeVibeConfig
): Array<{ id: string; title: string; meta: string; price: string }> {
  if (vibe?.glanceItems && vibe.glanceItems.length > 0) {
    return vibe.glanceItems;
  }
  const { settings } = data;
  const copy = getSectorCopyPack(settings.sector, category, settings.sectorTemplateTerminology);

  if (category === 'education' && data.feePlans.length > 0) {
    return data.feePlans.slice(0, 4).map((fp) => ({
      id: fp.id,
      title: fp.name,
      meta: `Billed per ${fp.cadence ?? 'term'}`,
      price: formatMoney(fp.amount, settings.country),
    }));
  }

  // Prefer Reservation Engine offerings for non-school/non-salon sectors (BnB, Travel, Events, etc.)
  const resOfferings = data.reservationEngine?.config?.offerings ?? [];
  if (category !== 'beauty' && category !== 'education' && resOfferings.length > 0) {
    return resOfferings.slice(0, 4).map((off) => {
      const dur = off.durationMinutes >= 1440 ? `${Math.round(off.durationMinutes / 1440)} night` : `${off.durationMinutes} min`;
      const dep =
        off.depositType === 'percent' && off.depositValue > 0
          ? ` · ${off.depositValue}% deposit`
          : off.depositType === 'fixed' && off.depositValue > 0
            ? ` · ${formatMoney(off.depositValue, settings.country)} deposit`
            : '';
      return {
        id: off.id,
        title: off.name,
        meta: `${dur}${dep}`,
        price: formatMoney(off.price, settings.country),
      };
    });
  }

  // Prefer Billing Engine catalog if populated and tailored
  const catalog = data.billingEngine?.config?.catalog ?? [];
  if (category !== 'beauty' && category !== 'education' && catalog.length > 0) {
    return catalog.slice(0, 4).map((item) => ({
      id: item.id,
      title: item.name,
      meta: item.category || item.billingCycle.replace('_', ' '),
      price: formatMoney(item.unitPrice, settings.country),
    }));
  }

  if (category === 'beauty' && data.services.length > 0) {
    return data.services.slice(0, 4).map((svc) => ({
      id: svc.id,
      title: svc.name,
      meta:
        svc.depositAmount > 0
          ? `${svc.durationMinutes} min · ${formatMoney(svc.depositAmount, settings.country)} deposit`
          : `${svc.durationMinutes} min`,
      price: formatMoney(svc.price, settings.country),
    }));
  }

  return copy.defaultGlanceItems.map((item) => ({
    id: item.id,
    title: item.title,
    meta: item.meta,
    price: formatMoney(settings.country === 'UG' ? item.priceUgx : item.priceZar, settings.country),
  }));
}

export function resolveShopItemsForTheme(
  data: OmniGrowData,
  theme: StarterTheme,
  vibe?: WpThemeVibeConfig
): Array<{ id: string; name: string; category: string; price: number; imageUrl?: string }> {
  if (vibe?.customShopItems && vibe.customShopItems.length > 0) {
    return vibe.customShopItems;
  }
  const realCatalog = (data.billingEngine?.config?.catalog ?? []).slice(0, 3);
  if (realCatalog.length > 0) {
    return realCatalog.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category || 'Featured',
      price: item.unitPrice,
      imageUrl: '',
    }));
  }
  return theme.sampleProducts.map((p, idx) => ({
    id: `sample-${idx}`,
    name: p.name,
    category: p.category,
    price: data.settings.country === 'UG' ? p.priceUgx : p.priceZar,
    imageUrl: '',
  }));
}

function buildThemeScreenshotPng(
  businessName: string,
  theme: StarterTheme,
  navOfferingsLabel: string,
  glanceTitle: string,
  sectorLabel: string,
  domain: string,
  heroImageUrl?: string
): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const draw = (heroImg?: HTMLImageElement | null) => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 900;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.fillStyle = theme.surfaceHex;
        ctx.fillRect(0, 0, 1200, 900);

        // Top bar
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, 1200, 88);
        ctx.fillStyle = '#E4E7EC';
        ctx.fillRect(0, 88, 1200, 1);

        ctx.fillStyle = theme.accentHex;
        ctx.fillRect(64, 24, 40, 40);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.fillText((businessName || 'O').slice(0, 1).toUpperCase(), 76, 52);

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.fillText(businessName.slice(0, 28), 120, 52);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 16px system-ui, sans-serif';
        ctx.fillText('Home', 600, 51);
        ctx.fillText(navOfferingsLabel.slice(0, 12), 680, 51);
        ctx.fillText('Shop', 800, 51);
        ctx.fillText('Contact', 870, 51);

        ctx.fillStyle = theme.accentHex;
        ctx.fillRect(960, 22, 176, 44);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.fillText(theme.ctaLabel.slice(0, 18), 982, 50);

        ctx.fillStyle = theme.accentHex;
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText(`${sectorLabel} · OmniGrow WordPress Theme`, 64, 196);

        ctx.fillStyle = theme.textHex;
        ctx.font = 'bold 52px system-ui, sans-serif';
        const words = theme.heroHeading.split(' ');
        let line = '';
        let y = 266;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (test.length > 22 && line) {
            ctx.fillText(line, 64, y);
            line = word;
            y += 62;
          } else {
            line = test;
          }
        }
        if (line) ctx.fillText(line, 64, y);

        ctx.fillStyle = '#475569';
        ctx.font = '400 22px system-ui, sans-serif';
        ctx.fillText(theme.heroSubheading.slice(0, 54), 64, y + 52);

        ctx.fillStyle = theme.accentHex;
        ctx.fillRect(64, y + 92, 236, 54);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 18px system-ui, sans-serif';
        ctx.fillText(theme.ctaLabel.slice(0, 20), 92, y + 126);

        if (heroImg) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(720, 160, 416, 420);
          ctx.clip();
          const scale = Math.max(416 / (heroImg.width || 1), 420 / (heroImg.height || 1));
          const dw = heroImg.width * scale;
          const dh = heroImg.height * scale;
          ctx.drawImage(heroImg, 720 + (416 - dw) / 2, 160 + (420 - dh) / 2, dw, dh);
          ctx.restore();
          ctx.strokeStyle = '#E4E7EC';
          ctx.lineWidth = 2;
          ctx.strokeRect(720, 160, 416, 420);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(720, 170, 416, 400);
          ctx.strokeStyle = '#E4E7EC';
          ctx.lineWidth = 2;
          ctx.strokeRect(720, 170, 416, 400);

          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 18px system-ui, sans-serif';
          ctx.fillText(glanceTitle.slice(0, 30), 754, 220);

          for (let i = 0; i < 4; i++) {
            const rowY = 270 + i * 68;
            ctx.fillStyle = '#F1F5F9';
            ctx.fillRect(754, rowY, 210, 16);
            ctx.fillStyle = '#E2E8F0';
            ctx.fillRect(754, rowY + 24, 130, 10);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(1020, rowY + 4, 80, 14);
            if (i < 3) {
              ctx.fillStyle = '#F1F5F9';
              ctx.fillRect(754, rowY + 48, 348, 1);
            }
          }
        }

        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 740, 1200, 160);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 26px system-ui, sans-serif';
        ctx.fillText(`${theme.name} — ${sectorLabel}`, 64, 808);
        ctx.fillStyle = '#94A3B8';
        ctx.font = '400 18px monospace';
        ctx.fillText(`${domain} · [omnigrow_enquiry] · WooCommerce ready`, 64, 844);

        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          blob
            .arrayBuffer()
            .then((buf) => resolve(new Uint8Array(buf)))
            .catch(() => resolve(null));
        }, 'image/png');
      } catch {
        resolve(null);
      }
    };

    if (heroImageUrl && isRasterDataUrl(heroImageUrl)) {
      const img = new Image();
      img.onload = () => draw(img);
      img.onerror = () => draw(null);
      img.src = heroImageUrl;
    } else {
      draw(null);
    }
  });
}

function buildThemeBundleInternal(
  data: OmniGrowData,
  vibe: WpThemeVibeConfig | undefined,
  mode: 'zip' | 'text'
): {
  themeSlug: string;
  theme: StarterTheme;
  resolvedCategory: SectorTemplateCategory;
  files: GeneratedThemeFile[];
  binaryAssets: BinaryAssetEntry[];
} {
  const { settings } = data;
  const resolvedCategory =
    vibe?.sectorCategory ?? resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const copy = getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology);
  const profile = COUNTRY_PROFILES[settings.country];
  const siteCfg =
    data.siteLaunch ??
    createDefaultSiteLaunch(settings.slug, settings.sector, settings.country, resolvedCategory);

  const sectorThemes = getThemesForSector(settings.sector, resolvedCategory);
  const allThemes = getAllStarterThemes();
  const baseTheme =
    (vibe?.themeId ? allThemes.find((t) => t.id === vibe.themeId) : undefined) ??
    sectorThemes.find((t) => t.id === siteCfg.themeId) ??
    sectorThemes[0];

  const accentHex = sanitizeHex(vibe?.accentHex, baseTheme.accentHex);
  const surfaceHex = sanitizeHex(vibe?.surfaceHex, baseTheme.surfaceHex);
  const textHex = sanitizeHex(vibe?.textHex, baseTheme.textHex);

  const theme: StarterTheme = {
    ...baseTheme,
    accentHex,
    surfaceHex,
    textHex,
    heroKicker: vibe?.heroKicker?.trim() || baseTheme.heroKicker || copy.badgeText,
    heroHeading: vibe?.heroHeading?.trim() || baseTheme.heroHeading,
    heroSubheading: vibe?.heroSubheading?.trim() || baseTheme.heroSubheading,
    ctaLabel: vibe?.ctaLabel?.trim() || baseTheme.ctaLabel,
    secondaryCtaLabel: vibe?.secondaryCtaLabel?.trim() || baseTheme.secondaryCtaLabel,
  };

  const fontPair =
    WP_FONT_PAIRINGS.find((p) => p.key === (vibe?.fontPairing ?? 'bricolage_dm')) ??
    WP_FONT_PAIRINGS[0];
  const radiusDef = WP_RADIUS_VALUES[vibe?.radius ?? 'balanced'];
  const accentSoftHex = computeSoftTint(theme.accentHex);
  const themeSlug = `${baseTheme.slug}-wp`;
  const heroLayout = vibe?.heroLayout ?? 'split';
  const buttonStyle = vibe?.buttonStyle ?? 'solid';

  const navLabels = {
    home: vibe?.navLabels?.home?.trim() || 'Home',
    offerings: vibe?.navLabels?.offerings?.trim() || copy.navOfferingsLabel,
    shop: vibe?.navLabels?.shop?.trim() || copy.navShopLabel,
    contact: vibe?.navLabels?.contact?.trim() || copy.navContactLabel,
  };

  const showGlanceCard = vibe?.showGlanceCard ?? true;
  const showTrustStrip = vibe?.showTrustStrip ?? true;
  const showAboutSection = vibe?.showAboutSection ?? false;
  const showGallerySection = vibe?.showGallerySection ?? false;
  const showShopSection = vibe?.showShopSection ?? true;
  const showEnquirySection = vibe?.showEnquirySection ?? true;
  const showWhatsappBar = vibe?.showWhatsappBar ?? true;

  const glanceTitle = vibe?.glanceTitle?.trim() || copy.glanceTitle;
  const glanceItems = resolveGlanceItemsForTheme(data, resolvedCategory, vibe);
  const trustItems =
    vibe?.trustItems && vibe.trustItems.length > 0 ? vibe.trustItems : copy.trustItems;
  const aboutHeading = vibe?.aboutHeading?.trim() || copy.aboutHeading;
  const aboutBody = vibe?.aboutBody?.trim() || copy.aboutBody;
  const galleryHeading = vibe?.galleryHeading?.trim() || copy.galleryHeading;
  const shopHeading = vibe?.shopHeading?.trim() || copy.shopHeading;
  const shopSubheading = vibe?.shopSubheading?.trim() || copy.shopSubheading;
  const shopItems = resolveShopItemsForTheme(data, theme, vibe);
  const enquiryHeading = vibe?.enquiryHeading?.trim() || copy.enquiryHeading;
  const enquirySubheading = vibe?.enquirySubheading?.trim() || copy.enquirySubheading;
  const footerTagline = vibe?.footerTagline?.trim() || copy.footerTagline;
  const contactEmail = vibe?.contactEmail?.trim() || siteCfg.wpAdminEmail || `hello@${siteCfg.selectedDomain}`;
  const contactAddress = vibe?.contactAddress?.trim() || '';

  // Image asset mapping: in ZIP mode extract uploaded data URLs into assets/images/* binary entries.
  const binaryAssets: BinaryAssetEntry[] = [];
  const resolveImagePhpExpr = (rawUrl: string | undefined, slotName: string): string | null => {
    const safe = sanitizeSafeImageUrl(rawUrl);
    if (!safe) return null;
    if (isRasterDataUrl(safe)) {
      if (mode === 'zip') {
        const decoded = decodeDataUrlToBytes(safe);
        if (decoded) {
          const relPath = `assets/images/${slotName}.${decoded.ext}`;
          binaryAssets.push({ path: relPath, bytes: decoded.bytes });
          return `<?php echo esc_url( get_template_directory_uri() . '/${relPath}' ); ?>`;
        }
      }
      return null;
    }
    return `<?php echo esc_url( '${phpEscape(safe)}' ); ?>`;
  };

  const logoPhpExpr = resolveImagePhpExpr(vibe?.logoUrl, 'logo');
  const heroImgPhpExpr = resolveImagePhpExpr(vibe?.heroImageUrl, 'hero');
  const aboutImgPhpExpr = resolveImagePhpExpr(vibe?.aboutImageUrl, 'about');
  const galleryRendered = (vibe?.galleryImages ?? [])
    .map((g, idx) => ({
      id: g.id,
      caption: g.caption || `Gallery photo ${idx + 1}`,
      expr: resolveImagePhpExpr(g.url, `gallery-${idx + 1}`),
    }))
    .filter((g): g is { id: string; caption: string; expr: string } => Boolean(g.expr));

  const shopCardsRendered = shopItems.map((item, idx) => ({
    ...item,
    imgExpr: resolveImagePhpExpr(item.imageUrl, `product-${idx + 1}`),
  }));

  const glanceHtml = glanceItems
    .map(
      (item) => `        <div class="og-glance-row">
          <div>
            <p class="og-glance-title">${htmlEscape(item.title)}</p>
            <p class="og-glance-meta">${htmlEscape(item.meta)}</p>
          </div>
          <span class="og-price">${htmlEscape(item.price)}</span>
        </div>`
    )
    .join('\n');

  const trustHtml = trustItems
    .slice(0, 3)
    .map(
      (item) => `			<div>
				<h3>${htmlEscape(item.title)}</h3>
				<p>${htmlEscape(item.detail)}</p>
			</div>`
    )
    .join('\n');

  const primaryBtnCss =
    buttonStyle === 'outline'
      ? `  background: transparent;\n  color: var(--og-accent);\n  border-color: var(--og-accent);`
      : `  background: var(--og-accent);\n  color: #ffffff;\n  border-color: var(--og-accent);`;

  const heroLayoutClass =
    heroLayout === 'centered'
      ? 'og-hero-centered'
      : heroLayout === 'editorial'
        ? 'og-hero-editorial'
        : 'og-hero-grid';

  const styleCss = `/*
Theme Name: OmniGrow Portal — ${cssCommentEscape(theme.name)} (${cssCommentEscape(copy.sectorLabel)})
Theme URI: https://${cssCommentEscape(siteCfg.selectedDomain)}
Author: ${cssCommentEscape(settings.businessName)} / OmniGrow
Author URI: https://${cssCommentEscape(siteCfg.selectedDomain)}
Description: Sector-specific WordPress & WooCommerce theme generated by OmniGrow for ${cssCommentEscape(copy.sectorLabel)}. Includes custom colors, typography (${cssCommentEscape(fontPair.label)}), images, [omnigrow_enquiry] shortcode, and WooCommerce shop/cart/checkout styling.
Version: 1.1.0
Requires at least: 6.2
Tested up to: 6.7
Requires PHP: 8.1
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Text Domain: omnigrow-portal
Tags: e-commerce, woocommerce, custom-logo, custom-menu, featured-images, full-width-template, block-styles
*/

:root {
  --og-canvas: #f7f8fa;
  --og-surface: #ffffff;
  --og-surface-tint: ${theme.surfaceHex};
  --og-ink: ${theme.textHex};
  --og-ink-secondary: #475569;
  --og-ink-muted: #64748b;
  --og-hairline: #e4e7ec;
  --og-hairline-strong: #d0d5dd;
  --og-accent: ${theme.accentHex};
  --og-accent-soft: ${accentSoftHex};
  --og-radius: ${radiusDef.cardPx}px;
  --og-radius-sm: ${radiusDef.btnPx}px;
  --og-font-display: ${fontPair.displayCss};
  --og-font-sans: ${fontPair.bodyCss};
  --og-font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  font-family: var(--og-font-sans);
  background: var(--og-canvas);
  color: var(--og-ink);
  -webkit-font-smoothing: antialiased;
}

body {
  margin: 0;
  background: var(--og-canvas);
  color: var(--og-ink);
  line-height: 1.55;
  font-size: 15px;
}

img {
  max-width: 100%;
  height: auto;
}

h1, h2, h3, h4, .og-display {
  font-family: var(--og-font-display);
  letter-spacing: -0.02em;
  color: var(--og-ink);
  margin: 0;
}

a {
  color: var(--og-accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

.og-container {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 24px;
}

.og-mono, .og-price, .woocommerce .price {
  font-family: var(--og-font-mono);
  font-variant-numeric: tabular-nums;
}

.og-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: var(--og-surface);
  border-bottom: 1px solid var(--og-hairline);
}

.og-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 70px;
}

.og-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--og-ink);
  font-family: var(--og-font-display);
  font-weight: 700;
  font-size: 18px;
  white-space: nowrap;
  flex-shrink: 0;
  text-decoration: none !important;
}

.og-brand-logo {
  max-height: 40px;
  width: auto;
  border-radius: 6px;
  object-fit: contain;
}

.og-brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--og-accent);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
}

.og-nav {
  display: flex;
  align-items: center;
  gap: 24px;
}

.og-nav ul {
  display: flex;
  list-style: none;
  margin: 0;
  padding: 0;
  gap: 24px;
}

.og-nav a {
  color: var(--og-ink-secondary);
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
}

.og-nav a:hover, .og-nav .current-menu-item a {
  color: var(--og-ink);
  text-decoration: none;
}

.og-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.og-menu-toggle {
  display: none;
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius-sm);
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.og-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 18px;
  font-size: 13px;
  font-weight: 600;
  border-radius: var(--og-radius-sm);
  border: 1.5px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  text-decoration: none !important;
  transition: opacity 0.15s ease, border-color 0.15s ease;
}

.og-btn-primary {
${primaryBtnCss}
}

.og-btn-primary:hover {
  opacity: 0.9;
}

.og-btn-secondary {
  background: var(--og-surface);
  color: var(--og-ink);
  border-color: var(--og-hairline-strong);
}

.og-btn-secondary:hover {
  border-color: var(--og-accent);
  color: var(--og-accent);
}

.og-hero {
  background: var(--og-surface-tint);
  border-bottom: 1px solid var(--og-hairline);
  padding: 64px 0;
}

.og-hero-grid {
  display: grid;
  grid-template-columns: 7fr 5fr;
  gap: 40px;
  align-items: center;
}

.og-hero-centered {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 32px;
}

.og-hero-centered .og-hero-copy {
  margin-left: auto;
  margin-right: auto;
}

.og-hero-centered .og-actions-row {
  justify-content: center;
}

.og-hero-editorial {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.og-hero-media {
  width: 100%;
  border-radius: var(--og-radius);
  overflow: hidden;
  border: 1px solid var(--og-hairline);
  background: var(--og-surface);
}

.og-hero-media img {
  display: block;
  width: 100%;
  height: 360px;
  object-fit: cover;
}

.og-kicker {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  color: var(--og-accent);
  background: var(--og-accent-soft);
  padding: 4px 10px;
  border-radius: var(--og-radius-sm);
  margin: 0 0 14px;
}

.og-hero h1 {
  font-size: clamp(2.1rem, 4vw, 3.2rem);
  line-height: 1.08;
  text-wrap: balance;
  margin-bottom: 16px;
}

.og-hero-copy {
  color: var(--og-ink-secondary);
  font-size: 16px;
  max-width: 56ch;
  margin: 0 0 24px;
}

.og-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.og-card {
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius);
  padding: 24px;
}

.og-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--og-hairline);
  font-size: 13px;
  font-weight: 600;
}

.og-glance-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid #f1f5f9;
}

.og-glance-row:last-child {
  border-bottom: 0;
}

.og-glance-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--og-ink);
}

.og-glance-meta {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--og-ink-muted);
}

.og-price {
  font-size: 14px;
  font-weight: 600;
  color: var(--og-accent);
  white-space: nowrap;
}

.og-strip {
  background: var(--og-surface);
  border-bottom: 1px solid var(--og-hairline);
  padding: 28px 0;
}

.og-strip-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
}

.og-strip h3 {
  font-size: 15px;
  margin-bottom: 4px;
}

.og-strip p {
  margin: 0;
  font-size: 13px;
  color: var(--og-ink-muted);
}

.og-section {
  padding: 56px 0;
}

.og-section-tint {
  background: var(--og-surface-tint);
  border-top: 1px solid var(--og-hairline);
  border-bottom: 1px solid var(--og-hairline);
}

.og-about-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 36px;
  align-items: center;
}

.og-about-grid img {
  width: 100%;
  height: 320px;
  object-fit: cover;
  border-radius: var(--og-radius);
  border: 1px solid var(--og-hairline);
}

.og-gallery-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
  margin-top: 24px;
}

.og-gallery-card {
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius);
  overflow: hidden;
  margin: 0;
}

.og-gallery-card img {
  width: 100%;
  height: 220px;
  object-fit: cover;
  display: block;
}

.og-gallery-card figcaption {
  padding: 10px 14px;
  font-size: 13px;
  color: var(--og-ink-secondary);
}

.og-shop-fallback-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
}

.og-product-card {
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.og-product-thumb {
  width: 100%;
  height: 180px;
  border-radius: var(--og-radius-sm);
  background: var(--og-accent-soft);
  object-fit: cover;
  display: block;
}

.og-wa-strip {
  background: var(--og-ink);
  color: #ffffff;
  padding: 20px 0;
}

.og-wa-strip-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.og-enquiry-card {
  max-width: 720px;
  margin: 0 auto;
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius);
  padding: 36px;
}

.og-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 20px;
}

.og-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.og-field-full {
  grid-column: 1 / -1;
}

.og-field label {
  font-size: 12px;
  font-weight: 600;
  color: var(--og-ink-secondary);
}

.og-field input,
.og-field select,
.og-field textarea {
  width: 100%;
  padding: 10px 12px;
  font-family: inherit;
  font-size: 14px;
  border: 1px solid var(--og-hairline-strong);
  border-radius: var(--og-radius-sm);
  background: #fff;
  color: var(--og-ink);
}

.og-field input:focus,
.og-field select:focus,
.og-field textarea:focus {
  outline: none;
  border-color: var(--og-accent);
}

.og-notice {
  padding: 12px 16px;
  border-radius: var(--og-radius-sm);
  border: 1px solid var(--og-accent);
  background: var(--og-accent-soft);
  color: var(--og-accent);
  font-size: 13px;
  margin-bottom: 16px;
}

/* WooCommerce Alignment */
.og-wc-wrap {
  padding: 40px 0 64px;
}

.woocommerce ul.products {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  list-style: none;
  padding: 0;
  margin: 24px 0;
}

.woocommerce ul.products::before,
.woocommerce ul.products::after {
  display: none;
}

.woocommerce ul.products li.product {
  width: 100% !important;
  margin: 0 !important;
  background: var(--og-surface);
  border: 1px solid var(--og-hairline);
  border-radius: var(--og-radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.woocommerce ul.products li.product img {
  width: 100%;
  border-radius: var(--og-radius-sm);
  margin-bottom: 12px;
}

.woocommerce ul.products li.product .woocommerce-loop-product__title {
  font-family: var(--og-font-display);
  font-size: 16px;
  font-weight: 600;
  color: var(--og-ink);
  padding: 0;
  margin: 0 0 6px;
}

.woocommerce #respond input#submit,
.woocommerce a.button,
.woocommerce button.button,
.woocommerce input.button,
.woocommerce #respond input#submit.alt,
.woocommerce a.button.alt,
.woocommerce button.button.alt,
.woocommerce input.button.alt {
  background: var(--og-accent);
  color: #ffffff;
  border-radius: var(--og-radius-sm);
  font-family: var(--og-font-sans);
  font-size: 13px;
  font-weight: 600;
  padding: 10px 16px;
  border: 0;
}

.woocommerce span.onsale {
  background: var(--og-accent);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  min-height: auto;
  min-width: auto;
  line-height: 1;
  padding: 6px 10px;
  border-radius: 6px;
}

.woocommerce-cart-count {
  font-family: var(--og-font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--og-accent);
}

.og-footer {
  background: #0f172a;
  color: rgba(255, 255, 255, 0.8);
  padding: 40px 0;
  font-size: 13px;
}

.og-footer-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
}

.og-footer-brand {
  font-family: var(--og-font-display);
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
  margin: 0 0 6px;
}

@media (max-width: 900px) {
  .og-hero-grid,
  .og-strip-grid,
  .og-about-grid,
  .og-gallery-grid,
  .og-shop-fallback-grid,
  .woocommerce ul.products {
    grid-template-columns: 1fr;
  }

  .og-nav {
    display: none;
    position: absolute;
    left: 0;
    right: 0;
    top: 70px;
    background: var(--og-surface);
    border-bottom: 1px solid var(--og-hairline);
    padding: 16px 24px;
  }

  .og-nav.is-open {
    display: block;
  }

  .og-nav ul {
    flex-direction: column;
    gap: 12px;
  }

  .og-menu-toggle {
    display: inline-flex;
  }

  .og-form-grid {
    grid-template-columns: 1fr;
  }
}
`;

  const themeJson = JSON.stringify(
    {
      $schema: 'https://schemas.wp.org/trunk/theme.json',
      version: 2,
      settings: {
        appearanceTools: true,
        color: {
          palette: [
            { slug: 'accent', color: theme.accentHex, name: 'Brand Accent' },
            { slug: 'canvas', color: '#F7F8FA', name: 'Portal Canvas' },
            { slug: 'surface', color: '#FFFFFF', name: 'Surface White' },
            { slug: 'surface-tint', color: theme.surfaceHex, name: 'Theme Tint' },
            { slug: 'ink', color: theme.textHex, name: 'Ink Slate' },
            { slug: 'muted', color: '#64748B', name: 'Muted Text' },
            { slug: 'hairline', color: '#E4E7EC', name: 'Hairline Border' },
          ],
        },
        typography: {
          fontFamilies: [
            {
              fontFamily: fontPair.displayCss,
              slug: 'display',
              name: `${fontPair.label.split('+')[0].trim()} (Display)`,
            },
            {
              fontFamily: fontPair.bodyCss,
              slug: 'body',
              name: `${fontPair.label.split('+')[1]?.trim() || 'DM Sans'} (Body)`,
            },
            {
              fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
              slug: 'mono',
              name: 'IBM Plex Mono (Numbers)',
            },
          ],
        },
        layout: {
          contentSize: '760px',
          wideSize: '1180px',
        },
      },
      styles: {
        color: {
          background: '#F7F8FA',
          text: theme.textHex,
        },
        typography: {
          fontFamily: 'var(--wp--preset--font-family--body)',
          fontSize: '15px',
          lineHeight: '1.55',
        },
        elements: {
          button: {
            color: {
              background: buttonStyle === 'outline' ? 'transparent' : theme.accentHex,
              text: buttonStyle === 'outline' ? theme.accentHex : '#FFFFFF',
            },
            border: {
              radius: `${radiusDef.btnPx}px`,
            },
          },
          heading: {
            typography: {
              fontFamily: 'var(--wp--preset--font-family--display)',
              fontWeight: '700',
            },
          },
        },
      },
    },
    null,
    2
  );

  const isStayForm = /bnb|guesthouse|lodg/i.test(copy.sectorLabel);
  const rateOptions = data.services
    .map((s) => `<option value=\"${htmlEscape(s.name)}\">${htmlEscape(s.name)} (${htmlEscape(formatMoney(s.price, settings.country))})</option>`)
    .join('');
  const stayFieldsHtml = isStayForm
    ? `
		<div class=\"og-field\"><label for=\"og_check_in\">Check-in date *</label><input id=\"og_check_in\" name=\"og_check_in\" type=\"date\" required min=\"<?php echo esc_attr( current_time( 'Y-m-d' ) ); ?>\" /></div>
		<div class=\"og-field\"><label for=\"og_check_out\">Check-out date *</label><input id=\"og_check_out\" name=\"og_check_out\" type=\"date\" required min=\"<?php echo esc_attr( current_time( 'Y-m-d' ) ); ?>\" /></div>
		<div class=\"og-field\"><label for=\"og_guests\">Number of guests *</label><input id=\"og_guests\" name=\"og_guests\" type=\"number\" min=\"1\" max=\"30\" value=\"2\" required /></div>
		<div class=\"og-field\"><label for=\"og_arrival\">Arrival time</label><input id=\"og_arrival\" name=\"og_arrival\" type=\"time\" value=\"14:00\" /></div>
		<div class=\"og-field\"><label for=\"og_rate\">Room rate / add-on *</label><select id=\"og_rate\" name=\"og_rate\" required>${rateOptions}</select></div>`
    : '';

  const functionsPhp = `<?php
/**
 * OmniGrow Portal Theme (${phpEscape(copy.sectorLabel)}) functions and WooCommerce integration.
 *
 * @package OmniGrowPortal
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'OMNIGROW_THEME_VERSION', '1.1.0' );
define( 'OMNIGROW_THEME_SECTOR', '${phpEscape(resolvedCategory)}' );

function omnigrow_portal_setup() {
	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'automatic-feed-links' );
	add_theme_support( 'custom-logo', array( 'height' => 72, 'width' => 240, 'flex-width' => true ) );
	add_theme_support( 'html5', array( 'search-form', 'comment-form', 'gallery', 'caption', 'style', 'script' ) );
	add_theme_support( 'align-wide' );
	add_theme_support( 'editor-styles' );

	add_theme_support( 'woocommerce', array(
		'thumbnail_image_width' => 420,
		'single_image_width'    => 720,
		'product_grid'          => array(
			'default_rows'    => 3,
			'min_rows'        => 1,
			'default_columns' => 3,
			'min_columns'     => 1,
			'max_columns'     => 4,
		),
	) );
	add_theme_support( 'wc-product-gallery-zoom' );
	add_theme_support( 'wc-product-gallery-lightbox' );
	add_theme_support( 'wc-product-gallery-slider' );

	register_nav_menus( array(
		'primary' => __( 'Primary Header Menu', 'omnigrow-portal' ),
		'footer'  => __( 'Footer Menu', 'omnigrow-portal' ),
	) );
}
add_action( 'after_setup_theme', 'omnigrow_portal_setup' );

function omnigrow_portal_assets() {
	wp_enqueue_style(
		'omnigrow-google-fonts',
		'https://fonts.googleapis.com/css2?${fontPair.googleFontsQuery}&family=IBM+Plex+Mono:wght@400;500;600&display=swap',
		array(),
		null
	);
	wp_enqueue_style( 'omnigrow-portal-style', get_stylesheet_uri(), array( 'omnigrow-google-fonts' ), OMNIGROW_THEME_VERSION );
	wp_enqueue_script( 'omnigrow-portal-js', get_template_directory_uri() . '/assets/js/theme.js', array(), OMNIGROW_THEME_VERSION, true );
}
add_action( 'wp_enqueue_scripts', 'omnigrow_portal_assets' );

function omnigrow_portal_customize( $wp_customize ) {
	$wp_customize->add_section( 'omnigrow_portal_section', array(
		'title'    => __( 'OmniGrow Portal Settings', 'omnigrow-portal' ),
		'priority' => 30,
	) );

	$fields = array(
		'omnigrow_whatsapp' => array(
			'label'   => __( 'WhatsApp Number', 'omnigrow-portal' ),
			'default' => '${phpEscape(settings.whatsappNumber)}',
		),
		'omnigrow_portal_url' => array(
			'label'   => __( 'OmniGrow Portal URL', 'omnigrow-portal' ),
			'default' => '${phpEscape(typeof window !== 'undefined' ? `${window.location.origin}/#/portal/${resolvedCategory === 'education' ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}` : `https://portal.${siteCfg.selectedDomain}`)}',
		),
		'omnigrow_webhook_url' => array(
			'label'   => __( 'Server-Side Intake Webhook URL (POST)', 'omnigrow-portal' ),
			'default' => '',
		),
		'omnigrow_accent_hex' => array(
			'label'   => __( 'Brand Accent Hex', 'omnigrow-portal' ),
			'default' => '${phpEscape(theme.accentHex)}',
		),
		'omnigrow_hero_heading' => array(
			'label'   => __( 'Hero Headline', 'omnigrow-portal' ),
			'default' => '${phpEscape(theme.heroHeading)}',
		),
		'omnigrow_hero_subheading' => array(
			'label'   => __( 'Hero Subheading', 'omnigrow-portal' ),
			'default' => '${phpEscape(theme.heroSubheading)}',
		),
	);

	foreach ( $fields as $key => $cfg ) {
		$wp_customize->add_setting( $key, array(
			'default'           => $cfg['default'],
			'sanitize_callback' => 'sanitize_text_field',
		) );
		$wp_customize->add_control( $key, array(
			'label'   => $cfg['label'],
			'section' => 'omnigrow_portal_section',
			'type'    => 'text',
		) );
	}
}
add_action( 'customize_register', 'omnigrow_portal_customize' );

function omnigrow_accent_inline_css() {
	$accent = sanitize_hex_color( get_theme_mod( 'omnigrow_accent_hex', '${phpEscape(theme.accentHex)}' ) );
	if ( $accent ) {
		wp_add_inline_style( 'omnigrow-portal-style', ':root{--og-accent:' . $accent . ';}' );
	}
}
add_action( 'wp_enqueue_scripts', 'omnigrow_accent_inline_css', 20 );

remove_action( 'woocommerce_before_main_content', 'woocommerce_output_content_wrapper', 10 );
remove_action( 'woocommerce_after_main_content', 'woocommerce_output_content_wrapper_end', 10 );

function omnigrow_wc_wrapper_start() {
	echo '<main class="og-wc-wrap"><div class="og-container">';
}
function omnigrow_wc_wrapper_end() {
	echo '</div></main>';
}
add_action( 'woocommerce_before_main_content', 'omnigrow_wc_wrapper_start', 10 );
add_action( 'woocommerce_after_main_content', 'omnigrow_wc_wrapper_end', 10 );

function omnigrow_wc_cart_count_fragment( $fragments ) {
	if ( function_exists( 'WC' ) && WC()->cart ) {
		$count = WC()->cart->get_cart_contents_count();
		$fragments['span.og-cart-count'] = '<span class="og-cart-count woocommerce-cart-count">' . intval( $count ) . '</span>';
	}
	return $fragments;
}
add_filter( 'woocommerce_add_to_cart_fragments', 'omnigrow_wc_cart_count_fragment' );

function omnigrow_fetch_public_site_data() {
	$cached = get_transient( 'omnigrow_public_site_cache' );
	if ( is_array( $cached ) ) {
		return $cached;
	}
	$base = untrailingslashit( (string) get_option( 'omnigrow_sync_url', '' ) );
	if ( 0 !== strpos( $base, 'https://' ) ) {
		return null;
	}
	$url = $base . '/api/public/site/' . rawurlencode( '${phpEscape(settings.slug)}' );
	$res = wp_safe_remote_get( $url, array( 'timeout' => 6, 'headers' => array( 'Accept' => 'application/json' ) ) );
	if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
		return null;
	}
	$data = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( ! is_array( $data ) ) {
		return null;
	}
	set_transient( 'omnigrow_public_site_cache', $data, 300 );
	return $data;
}

function omnigrow_format_public_money( $amount, $country ) {
	$symbol = 'UG' === $country ? 'UGX ' : 'R ';
	return $symbol . number_format( (float) $amount, 'UG' === $country ? 0 : 2 );
}

function omnigrow_render_live_offerings( $fallback_html = '' ) {
	$live = omnigrow_fetch_public_site_data();
	if ( ! is_array( $live ) ) {
		return $fallback_html;
	}
	$country = isset( $live['settings']['country'] ) ? $live['settings']['country'] : '${phpEscape(settings.country)}';
	$is_school = 'education' === OMNIGROW_THEME_SECTOR || 'school' === OMNIGROW_THEME_SECTOR;
	$rows = $is_school
		? ( isset( $live['feePlans'] ) && is_array( $live['feePlans'] ) ? $live['feePlans'] : array() )
		: ( isset( $live['services'] ) && is_array( $live['services'] ) ? $live['services'] : array() );
	if ( empty( $rows ) ) {
		return $fallback_html;
	}
	$out = '';
	foreach ( array_slice( $rows, 0, 6 ) as $item ) {
		$name = isset( $item['name'] ) ? (string) $item['name'] : '';
		$meta = $is_school
			? ( 'Billed per ' . ( isset( $item['cadence'] ) ? $item['cadence'] : 'term' ) )
			: ( isset( $item['durationMinutes'] ) && (int) $item['durationMinutes'] > 0 ? ( (int) $item['durationMinutes'] . ' min' ) : '' );
		$price = omnigrow_format_public_money( isset( $item['amount'] ) ? $item['amount'] : ( isset( $item['price'] ) ? $item['price'] : 0 ), $country );
		$out .= '<div class="og-glance-row"><div><p class="og-glance-title">' . esc_html( $name ) . '</p><p class="og-glance-meta">' . esc_html( $meta ) . '</p></div><span class="og-price">' . esc_html( $price ) . '</span></div>';
	}
	return $out ? $out : $fallback_html;
}
add_shortcode( 'omnigrow_live_offerings', function () {
	return '<div class="og-card">' . omnigrow_render_live_offerings( '' ) . '</div>';
} );

function omnigrow_get_portal_url() {
	$tenant = '${phpEscape(settings.slug)}';
	$kind = ( 'education' === OMNIGROW_THEME_SECTOR || 'school' === OMNIGROW_THEME_SECTOR ) ? 'parent' : 'customer';
	$portal = trim( (string) get_theme_mod( 'omnigrow_portal_url', '' ) );
	if ( ! $portal ) {
		$portal = trim( (string) get_option( 'omnigrow_portal_url', '' ) );
	}
	$home_base = untrailingslashit( (string) home_url() );
	$is_self = ( $portal && untrailingslashit( $portal ) === $home_base );
	if ( ! $portal || $is_self || ( 0 !== strpos( $portal, 'https://' ) && 0 !== strpos( $portal, 'http://' ) ) ) {
		$sync_base = untrailingslashit( (string) get_option( 'omnigrow_sync_url', '' ) );
		if ( 0 === strpos( $sync_base, 'https://' ) ) {
			$portal = $sync_base . '/#/portal/' . $kind . '?tenant=' . rawurlencode( $tenant );
		} else {
			$portal = '${phpEscape(typeof window !== 'undefined' ? `${window.location.origin}/#/portal/${resolvedCategory === 'education' ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}` : `https://portal.${siteCfg.selectedDomain}`)}';
		}
	} elseif ( false !== strpos( $portal, '/#/portal/' ) && false === strpos( $portal, 'tenant=' ) ) {
		$portal = rtrim( $portal, '.' );
		$portal .= ( false === strpos( $portal, '?' ) ? '?' : '&' ) . 'tenant=' . rawurlencode( $tenant );
	}
	return esc_url_raw( $portal );
}

function omnigrow_enquiry_shortcode() {
	$notice = '';
	$live_site = omnigrow_fetch_public_site_data();
	$live_wa = ( is_array( $live_site ) && ! empty( $live_site['settings']['whatsappNumber'] ) ) ? $live_site['settings']['whatsappNumber'] : '${phpEscape(settings.whatsappNumber)}';
	$wa_num = preg_replace( '/\\D+/', '', get_theme_mod( 'omnigrow_whatsapp', $live_wa ) );
	$webhook = esc_url_raw( get_theme_mod( 'omnigrow_webhook_url', '' ) );
	if ( 0 !== strpos( $webhook, 'https://' ) ) {
		$webhook = esc_url_raw( get_option( 'omnigrow_webhook_url', '' ) );
	}
	if ( 0 !== strpos( $webhook, 'https://' ) ) {
		$sync_base = untrailingslashit( (string) get_option( 'omnigrow_sync_url', '' ) );
		if ( 0 === strpos( $sync_base, 'https://' ) ) {
			$webhook = esc_url_raw( $sync_base . '/api/intake' );
		} else {
			$webhook = '';
		}
	}

	if ( isset( $_POST['omnigrow_enquiry_nonce'] ) && wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['omnigrow_enquiry_nonce'] ) ), 'omnigrow_enquiry_submit' ) ) {
		if ( ! empty( $_POST['og_company_hp'] ) ) {
			return '<div class="og-notice">' . esc_html__( 'Submission ignored.', 'omnigrow-portal' ) . '</div>';
		}

		$payload = array(
			'sector'      => OMNIGROW_THEME_SECTOR,
			'tenant'      => '${phpEscape(settings.slug)}',
			'full_name'   => isset( $_POST['og_full_name'] ) ? sanitize_text_field( wp_unslash( $_POST['og_full_name'] ) ) : '',
			'phone'       => isset( $_POST['og_phone'] ) ? sanitize_text_field( wp_unslash( $_POST['og_phone'] ) ) : '',
			'email'       => isset( $_POST['og_email'] ) ? sanitize_email( wp_unslash( $_POST['og_email'] ) ) : '',
			'check_in'    => isset( $_POST['og_check_in'] ) ? sanitize_text_field( wp_unslash( $_POST['og_check_in'] ) ) : '',
			'check_out'   => isset( $_POST['og_check_out'] ) ? sanitize_text_field( wp_unslash( $_POST['og_check_out'] ) ) : '',
			'guests'      => isset( $_POST['og_guests'] ) ? absint( $_POST['og_guests'] ) : 0,
			'arrival'     => isset( $_POST['og_arrival'] ) ? sanitize_text_field( wp_unslash( $_POST['og_arrival'] ) ) : '',
			'rate_name'   => isset( $_POST['og_rate'] ) ? sanitize_text_field( wp_unslash( $_POST['og_rate'] ) ) : '',
			'reference'   => isset( $_POST['og_reference'] ) ? sanitize_text_field( wp_unslash( $_POST['og_reference'] ) ) : '',
			'notes'       => isset( $_POST['og_notes'] ) ? sanitize_textarea_field( wp_unslash( $_POST['og_notes'] ) ) : '',
			'consent'     => ! empty( $_POST['og_consent'] ),
			'source_url'  => home_url( add_query_arg( array() ) ),
			'submitted_at'=> gmdate( 'c' ),
		);

		$delivered = false;
		if ( $webhook ) {
			$secret = defined( 'OMNIGROW_WEBHOOK_SECRET' ) ? OMNIGROW_WEBHOOK_SECRET : '';
			$body   = wp_json_encode( $payload );
			$sig    = $secret ? hash_hmac( 'sha256', $body, $secret ) : '';
			$response = wp_safe_remote_post( $webhook, array(
				'timeout' => 10,
				'headers' => array(
					'Accept'               => 'application/json',
					'Content-Type'         => 'application/json',
					'X-OmniGrow-Signature' => $sig,
				),
				'body'    => $body,
			) );
			if ( ! is_wp_error( $response ) ) {
				$code      = (int) wp_remote_retrieve_response_code( $response );
				$delivered = $code >= 200 && $code < 300;
			}
		}

		$wa_msg = rawurlencode( sprintf( 'Hello! I submitted an enquiry for %s (%s).', $payload['full_name'], $payload['rate_name'] ? $payload['rate_name'] : $payload['reference'] ) );
		$wa_cta = $wa_num ? ' <a href="https://wa.me/' . esc_attr( $wa_num ) . '?text=' . $wa_msg . '" target="_blank" rel="noopener">Open WhatsApp &rarr;</a>' : '';
		$notice = '<div class="og-notice">' . esc_html__( 'Thank you — your enquiry has been received.', 'omnigrow-portal' ) . $wa_cta . '</div>';
		if ( ! $delivered ) {
			$notice = '<div class="og-notice">' . esc_html__( 'Sorry, we could not send your request. Please contact us on WhatsApp.', 'omnigrow-portal' ) . $wa_cta . '</div>';
		}
	}

	ob_start();
	echo $notice;
	?>
	<form method="post" class="og-form-grid">
		<?php wp_nonce_field( 'omnigrow_enquiry_submit', 'omnigrow_enquiry_nonce' ); ?>
		<input type="text" name="og_company_hp" style="display:none" tabindex="-1" autocomplete="off" />
		<div class="og-field">
			<label for="og_full_name"><?php echo esc_html( '${phpEscape(copy.nameFieldLabel)}' ); ?> *</label>
			<input id="og_full_name" name="og_full_name" type="text" required />
		</div>
		<div class="og-field">
			<label for="og_phone"><?php esc_html_e( 'WhatsApp number *', 'omnigrow-portal' ); ?></label>
			<input id="og_phone" name="og_phone" type="tel" required placeholder="${phpEscape(profile.phonePlaceholder)}" />
		</div>
		<div class="og-field">
			<label for="og_email"><?php esc_html_e( 'Email (optional)', 'omnigrow-portal' ); ?></label>
			<input id="og_email" name="og_email" type="email" />
		</div>
		${stayFieldsHtml}
		<div class="og-field">
			<label for="og_reference"><?php echo esc_html( '${phpEscape(copy.referenceFieldLabel)}' ); ?></label>
			<input id="og_reference" name="og_reference" type="text" />
		</div>
		<div class="og-field og-field-full">
			<label for="og_notes"><?php esc_html_e( 'Additional notes', 'omnigrow-portal' ); ?></label>
			<textarea id="og_notes" name="og_notes" rows="3"></textarea>
		</div>
		<div class="og-field og-field-full">
			<label style="display:flex;align-items:flex-start;gap:8px;font-weight:400;">
				<input type="checkbox" name="og_consent" value="1" required style="width:auto;margin-top:3px;" />
				<span><?php echo esc_html( 'I consent to my details being stored securely under ${phpEscape(profile.privacyLaw)} for this enquiry.' ); ?></span>
			</label>
		</div>
		<div class="og-field og-field-full">
			<button type="submit" class="og-btn og-btn-primary"><?php echo esc_html( '${phpEscape(theme.ctaLabel)}' ); ?></button>
		</div>
	</form>
	<?php
	return ob_get_clean();
}
add_shortcode( 'omnigrow_enquiry', 'omnigrow_enquiry_shortcode' );
`;

  const headerLogoHtml = logoPhpExpr
    ? `<img src="${logoPhpExpr}" alt="<?php echo esc_attr( get_bloginfo( 'name' ) ); ?>" class="og-brand-logo" />
				<span><?php bloginfo( 'name' ); ?></span>`
    : `<span class="og-brand-mark"><?php echo esc_html( strtoupper( substr( get_bloginfo( 'name' ), 0, 1 ) ) ); ?></span>
				<span><?php bloginfo( 'name' ); ?></span>`;

  const headerPhp = `<!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="og-header">
	<div class="og-container og-header-inner">
		<a href="<?php echo esc_url( home_url( '/' ) ); ?>" class="og-brand">
			<?php if ( has_custom_logo() ) : ?>
				<?php the_custom_logo(); ?>
			<?php else : ?>
				${headerLogoHtml}
			<?php endif; ?>
		</a>

		<nav id="og-primary-nav" class="og-nav" aria-label="<?php esc_attr_e( 'Primary menu', 'omnigrow-portal' ); ?>">
			<?php
			if ( has_nav_menu( 'primary' ) ) {
				wp_nav_menu( array(
					'theme_location' => 'primary',
					'container'      => false,
					'depth'          => 1,
				) );
			} else {
				echo '<ul>';
				echo '<li><a href="' . esc_url( home_url( '/' ) ) . '">' . esc_html( '${phpEscape(navLabels.home)}' ) . '</a></li>';
				echo '<li><a href="' . esc_url( home_url( '/#offerings' ) ) . '">' . esc_html( '${phpEscape(navLabels.offerings)}' ) . '</a></li>';
				echo '<li><a href="' . esc_url( home_url( '/#shop' ) ) . '">' . esc_html( '${phpEscape(navLabels.shop)}' ) . '</a></li>';
				echo '<li><a href="' . esc_url( home_url( '/#enquiry' ) ) . '">' . esc_html( '${phpEscape(navLabels.contact)}' ) . '</a></li>';
				echo '</ul>';
			}
			?>
		</nav>

		<div class="og-header-actions">
			<?php
			$og_portal_url = function_exists( 'omnigrow_get_portal_url' ) ? omnigrow_get_portal_url() : '';
			if ( $og_portal_url ) :
			?>
				<a href="<?php echo esc_url( $og_portal_url ); ?>" class="og-btn og-btn-secondary">
					<?php esc_html_e( 'Portal', 'omnigrow-portal' ); ?>
				</a>
			<?php endif; ?>
			<?php if ( class_exists( 'WooCommerce' ) && WC()->cart ) : ?>
				<a href="<?php echo esc_url( wc_get_cart_url() ); ?>" class="og-btn og-btn-secondary">
					<?php esc_html_e( 'Cart', 'omnigrow-portal' ); ?>
					<span class="og-cart-count woocommerce-cart-count"><?php echo intval( WC()->cart->get_cart_contents_count() ); ?></span>
				</a>
			<?php endif; ?>
			<a href="<?php echo esc_url( home_url( '/#enquiry' ) ); ?>" class="og-btn og-btn-primary">
				<?php echo esc_html( '${phpEscape(theme.ctaLabel)}' ); ?>
			</a>
			<button type="button" class="og-menu-toggle" aria-expanded="false" aria-controls="og-primary-nav" id="og-menu-btn">
				<?php esc_html_e( 'Menu', 'omnigrow-portal' ); ?>
			</button>
		</div>
	</div>
</header>
`;

  const footerPhp = `<footer class="og-footer">
	<div class="og-container og-footer-inner">
		<div>
			<p class="og-footer-brand"><?php bloginfo( 'name' ); ?></p>
			<p style="margin:0;color:rgba(255,255,255,0.7);">
				${htmlEscape(footerTagline)}
			</p>
			${contactAddress ? `<p style="margin:6px 0 0;color:rgba(255,255,255,0.58);">${htmlEscape(contactAddress)}</p>` : ''}
		</div>
		<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;">
			${contactEmail ? `<a href="mailto:${htmlEscape(contactEmail)}" style="color:#fff;">${htmlEscape(contactEmail)}</a>` : ''}
			<?php
			$og_footer_portal = function_exists( 'omnigrow_get_portal_url' ) ? omnigrow_get_portal_url() : '';
			if ( $og_footer_portal ) {
				echo '<a href="' . esc_url( $og_footer_portal ) . '" style="color:#fff;">Portal</a>';
			}
			$wa = preg_replace( '/\\D+/', '', get_theme_mod( 'omnigrow_whatsapp', '${phpEscape(settings.whatsappNumber)}' ) );
			if ( $wa ) {
				echo '<a href="https://wa.me/' . esc_attr( $wa ) . '" target="_blank" rel="noopener" style="color:#fff;">WhatsApp</a>';
			}
			?>
			<span class="og-mono" style="color:rgba(255,255,255,0.62);">
				&copy; <?php echo esc_html( gmdate( 'Y' ) ); ?> <?php bloginfo( 'name' ); ?>
			</span>
		</div>
	</div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
`;

  const heroRightBlock = heroImgPhpExpr
    ? `			<div class="og-hero-media">
				<img src="${heroImgPhpExpr}" alt="${htmlEscape(theme.heroHeading)}" />
			</div>`
    : showGlanceCard
      ? `			<aside class="og-card" id="offerings" style="width:100%;">
				<div class="og-card-header">
					<span>${htmlEscape(glanceTitle)}</span>
					<span class="og-mono" style="color:var(--og-accent);">${htmlEscape(profile.currencyCode)}</span>
				</div>
				<?php echo omnigrow_render_live_offerings( '${phpEscape(glanceHtml)}' ); ?>
			</aside>`
      : '';

  const extraGlanceBelowHero =
    heroImgPhpExpr && showGlanceCard
      ? `	<section id="offerings" class="og-section">
		<div class="og-container">
			<div class="og-card">
				<div class="og-card-header">
					<span>${htmlEscape(glanceTitle)}</span>
					<span class="og-mono" style="color:var(--og-accent);">${htmlEscape(profile.currencyCode)}</span>
				</div>
				<?php echo omnigrow_render_live_offerings( '${phpEscape(glanceHtml)}' ); ?>
			</div>
		</div>
	</section>`
      : '';

  const shopFallbackCardsHtml = shopCardsRendered
    .map(
      (card) => `				<div class="og-product-card">
					${card.imgExpr ? `<img src="${card.imgExpr}" alt="${htmlEscape(card.name)}" class="og-product-thumb" />` : `<div class="og-product-thumb"></div>`}
					<span style="font-size:11px;color:var(--og-ink-muted);text-transform:uppercase;letter-spacing:0.04em;">${htmlEscape(card.category)}</span>
					<h3 style="font-size:16px;">${htmlEscape(card.name)}</h3>
					<p class="og-price" style="margin:0;">${htmlEscape(formatMoney(card.price, settings.country))}</p>
				</div>`
    )
    .join('\n');

  const aboutSectionHtml = showAboutSection
    ? `	<section class="og-section">
		<div class="og-container ${aboutImgPhpExpr ? 'og-about-grid' : ''}">
			${aboutImgPhpExpr ? `<img src="${aboutImgPhpExpr}" alt="${htmlEscape(aboutHeading)}" />` : ''}
			<div>
				<p class="og-kicker" style="margin-bottom:8px;">${htmlEscape(copy.sectorLabel)}</p>
				<h2 style="font-size:28px;margin-bottom:12px;">${htmlEscape(aboutHeading)}</h2>
				<p style="margin:0;color:var(--og-ink-secondary);font-size:15px;line-height:1.65;max-width:62ch;">${htmlEscape(aboutBody)}</p>
			</div>
		</div>
	</section>`
    : '';

  const gallerySectionHtml =
    showGallerySection && galleryRendered.length > 0
      ? `	<section class="og-section og-section-tint">
		<div class="og-container">
			<h2 style="font-size:26px;">${htmlEscape(galleryHeading)}</h2>
			<div class="og-gallery-grid">
${galleryRendered
  .map(
    (g) => `				<figure class="og-gallery-card">
					<img src="${g.expr}" alt="${htmlEscape(g.caption)}" />
					<figcaption>${htmlEscape(g.caption)}</figcaption>
				</figure>`
  )
  .join('\n')}
			</div>
		</div>
	</section>`
      : '';

  const trustSectionHtml = showTrustStrip
    ? `	<section class="og-strip">
		<div class="og-container og-strip-grid">
${trustHtml}
		</div>
	</section>`
    : '';

  const shopSectionHtml = showShopSection
    ? `	<section id="shop" class="og-section og-section-tint">
		<div class="og-container">
			<div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:20px;">
				<div>
					<p class="og-kicker" style="margin-bottom:4px;">WooCommerce store</p>
					<h2 style="font-size:26px;">${htmlEscape(shopHeading)}</h2>
					<p style="margin:6px 0 0;color:var(--og-ink-secondary);font-size:14px;">${htmlEscape(shopSubheading)}</p>
				</div>
				<?php if ( class_exists( 'WooCommerce' ) ) : ?>
					<a href="<?php echo esc_url( wc_get_page_permalink( 'shop' ) ); ?>" class="og-btn og-btn-secondary">View all</a>
				<?php endif; ?>
			</div>
			<?php if ( class_exists( 'WooCommerce' ) ) : ?>
				<?php echo do_shortcode( '[products limit="3" columns="3"]' ); ?>
			<?php else : ?>
				<div class="og-shop-fallback-grid">
${shopFallbackCardsHtml}
				</div>
			<?php endif; ?>
		</div>
	</section>`
    : '';

  const enquirySectionHtml = showEnquirySection
    ? `	<section id="enquiry" class="og-section">
		<div class="og-container">
			<div class="og-enquiry-card">
				<p class="og-kicker" style="margin-bottom:6px;">${htmlEscape(copy.sectorLabel)} · Direct enquiry</p>
				<h2 style="font-size:26px;margin-bottom:8px;">${htmlEscape(enquiryHeading)}</h2>
				<p style="margin:0;color:var(--og-ink-secondary);font-size:14px;">
					${htmlEscape(enquirySubheading)}
				</p>
				<?php echo do_shortcode( '[omnigrow_enquiry]' ); ?>
			</div>
		</div>
	</section>`
    : '';

  const whatsappBarHtml = showWhatsappBar
    ? `	<section class="og-wa-strip">
		<div class="og-container og-wa-strip-inner">
			<div>
				<strong style="font-size:14px;">Questions? Chat with ${htmlEscape(settings.businessName)} on WhatsApp</strong>
				<span style="display:block;font-size:12px;color:rgba(255,255,255,0.72);">${htmlEscape(settings.whatsappNumber)}</span>
			</div>
			<?php if ( $og_wa ) : ?>
				<a href="https://wa.me/<?php echo esc_attr( $og_wa ); ?>" target="_blank" rel="noopener" class="og-btn og-btn-primary">Chat on WhatsApp</a>
			<?php endif; ?>
		</div>
	</section>`
    : '';

  const frontPagePhp = `<?php
/**
 * Sector-specific Front Page Template (${phpEscape(copy.sectorLabel)}).
 */
get_header();
$og_wa = preg_replace( '/\\D+/', '', get_theme_mod( 'omnigrow_whatsapp', '${phpEscape(settings.whatsappNumber)}' ) );
$og_hero_heading = get_theme_mod( 'omnigrow_hero_heading', '${phpEscape(theme.heroHeading)}' );
$og_hero_sub = get_theme_mod( 'omnigrow_hero_subheading', '${phpEscape(theme.heroSubheading)}' );
?>
<main>
	<section class="og-hero">
		<div class="og-container ${heroLayoutClass}">
			<div>
				<p class="og-kicker">${htmlEscape(theme.heroKicker)}</p>
				<h1><?php echo esc_html( $og_hero_heading ); ?></h1>
				<p class="og-hero-copy"><?php echo esc_html( $og_hero_sub ); ?></p>
				<div class="og-actions-row">
					<a href="#enquiry" class="og-btn og-btn-primary">${htmlEscape(theme.ctaLabel)}</a>
					<a href="#offerings" class="og-btn og-btn-secondary">${htmlEscape(theme.secondaryCtaLabel)}</a>
				</div>
			</div>
${heroRightBlock}
		</div>
	</section>

${trustSectionHtml}
${extraGlanceBelowHero}
${aboutSectionHtml}
${gallerySectionHtml}
${shopSectionHtml}
${enquirySectionHtml}
${whatsappBarHtml}
</main>
<?php get_footer(); ?>
`;

  const pagePhp = `<?php get_header(); ?>
<main class="og-section">
	<div class="og-container">
		<?php while ( have_posts() ) : the_post(); ?>
			<article class="og-card">
				<h1 style="font-size:32px;margin-bottom:16px;"><?php the_title(); ?></h1>
				<div class="entry-content"><?php the_content(); ?></div>
			</article>
		<?php endwhile; ?>
	</div>
</main>
<?php get_footer(); ?>
`;

  const indexPhp = `<?php get_header(); ?>
<main class="og-section">
	<div class="og-container" style="display:grid;gap:20px;">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<article class="og-card">
				<h2 style="font-size:24px;margin-bottom:8px;">
					<a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
				</h2>
				<p class="og-glance-meta" style="margin-bottom:12px;"><?php echo esc_html( get_the_date() ); ?></p>
				<div><?php the_excerpt(); ?></div>
			</article>
		<?php endwhile; else : ?>
			<div class="og-card"><p>No posts published yet.</p></div>
		<?php endif; ?>
	</div>
</main>
<?php get_footer(); ?>
`;

  const woocommercePhp = `<?php
/**
 * Main WooCommerce template wrapper aligned with OmniGrow Portal layout.
 */
get_header();
?>
<main class="og-wc-wrap">
	<div class="og-container">
		<?php woocommerce_content(); ?>
	</div>
</main>
<?php get_footer(); ?>
`;

  const wcArchiveProductPhp = `<?php
/**
 * WooCommerce Shop Archive aligned with OmniGrow Portal cards.
 */
defined( 'ABSPATH' ) || exit;
get_header( 'shop' );
do_action( 'woocommerce_before_main_content' );
?>
<header class="woocommerce-products-header" style="margin-bottom:24px;">
	<?php if ( apply_filters( 'woocommerce_show_page_title', true ) ) : ?>
		<h1 class="woocommerce-products-header__title page-title" style="font-size:32px;"><?php woocommerce_page_title(); ?></h1>
	<?php endif; ?>
	<?php do_action( 'woocommerce_archive_description' ); ?>
</header>
<?php
if ( woocommerce_product_loop() ) {
	do_action( 'woocommerce_before_shop_loop' );
	woocommerce_product_loop_start();
	if ( wc_get_loop_prop( 'total' ) ) {
		while ( have_posts() ) {
			the_post();
			do_action( 'woocommerce_shop_loop' );
			wc_get_template_part( 'content', 'product' );
		}
	}
	woocommerce_product_loop_end();
	do_action( 'woocommerce_after_shop_loop' );
} else {
	do_action( 'woocommerce_no_products_found' );
}
do_action( 'woocommerce_after_main_content' );
get_footer( 'shop' );
`;

  const wcSingleProductPhp = `<?php
/**
 * WooCommerce Single Product wrapped inside OmniGrow Portal surface card.
 */
defined( 'ABSPATH' ) || exit;
get_header( 'shop' );
do_action( 'woocommerce_before_main_content' );
while ( have_posts() ) :
	the_post();
	echo '<div class="og-card">';
	wc_get_template_part( 'content', 'single-product' );
	echo '</div>';
endwhile;
do_action( 'woocommerce_after_main_content' );
get_footer( 'shop' );
`;

  const themeJs = `(function () {
  var btn = document.getElementById('og-menu-btn');
  var nav = document.getElementById('og-primary-nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var isOpen = nav.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  }
})();
`;

  const readmeMd = `# OmniGrow Portal WordPress + WooCommerce Theme

Theme: **${theme.name}** (\`${themeSlug}\`)
Sector: **${copy.sectorLabel}**
Business: **${settings.businessName}** (${profile.label})
Fonts: **${fontPair.label}** · Accent: \`${theme.accentHex}\` · Layout: \`${heroLayout}\`

## Install via WordPress Admin
1. Download \`${themeSlug}.zip\` from OmniGrow.
2. Open **WordPress Admin → Appearance → Themes → Add New → Upload Theme**.
3. Upload the ZIP and click **Activate**.

## Install via WP-CLI (Enhance / SSH)
\`\`\`bash
wp theme install ${themeSlug}.zip --activate
wp plugin install woocommerce --activate
\`\`\`

## Bundled Media & Customization
- Uploaded logo, hero banner, about photo, gallery photos, and featured product cards are bundled under \`assets/images/\` inside the ZIP export.
- External \`https://\` image URLs are escaped with \`esc_url()\` and can be edited anytime in the OmniGrow Visual Designer or WordPress Customizer.
- Note: When pushing directly via Enhance text snapshot (without ZIP), use public \`https://\` image URLs or upload images into WordPress Media Library.

## Shortcodes & WooCommerce
- Use \`[omnigrow_enquiry]\` on any page to embed the ${copy.sectorLabel} enquiry form.
- Shop, Cart, Checkout, and Single Product pages inherit your custom typography, radii, and accent colors automatically.
`;

  const files: GeneratedThemeFile[] = [
    { path: 'style.css', label: 'style.css', role: 'Theme header, custom tokens, layouts & WooCommerce CSS', content: styleCss },
    { path: 'theme.json', label: 'theme.json', role: 'WP 6.5+ block editor palette & chosen font pairing', content: themeJson },
    { path: 'functions.php', label: 'functions.php', role: 'WooCommerce, Google Fonts, Customizer & [omnigrow_enquiry]', content: functionsPhp },
    { path: 'header.php', label: 'header.php', role: 'Logo/brand bar, editable nav labels, cart & CTA', content: headerPhp },
    { path: 'footer.php', label: 'footer.php', role: 'Footer tagline, contact email, address & WhatsApp', content: footerPhp },
    { path: 'front-page.php', label: 'front-page.php', role: `${copy.sectorLabel} hero, glance card, about, gallery, shop & enquiry`, content: frontPagePhp },
    { path: 'page.php', label: 'page.php', role: 'Clean page template for Gutenberg & shortcodes', content: pagePhp },
    { path: 'index.php', label: 'index.php', role: 'Fallback blog/news template', content: indexPhp },
    { path: 'woocommerce.php', label: 'woocommerce.php', role: 'Main WooCommerce content wrapper', content: woocommercePhp },
    { path: 'woocommerce/archive-product.php', label: 'woocommerce/archive-product.php', role: 'Shop archive matching portal grid & borders', content: wcArchiveProductPhp },
    { path: 'woocommerce/single-product.php', label: 'woocommerce/single-product.php', role: 'Single product card template', content: wcSingleProductPhp },
    { path: 'assets/js/theme.js', label: 'assets/js/theme.js', role: 'Accessible mobile menu toggle', content: themeJs },
    { path: 'README.md', label: 'README.md', role: 'Install, media bundling, webhook & WP-CLI guide', content: readmeMd },
  ];

  return { themeSlug, theme, resolvedCategory, files, binaryAssets };
}

export function generateWordPressThemeFiles(
  data: OmniGrowData,
  vibe?: WpThemeVibeConfig
): {
  themeSlug: string;
  theme: StarterTheme;
  files: GeneratedThemeFile[];
} {
  const { themeSlug, theme, files } = buildThemeBundleInternal(data, vibe, 'text');
  return { themeSlug, theme, files };
}

// Same files as the ZIP export, with uploaded images as base64, for push and sync.
export function generateWordPressThemeSyncPackage(data: OmniGrowData, vibe?: WpThemeVibeConfig) {
  const { themeSlug, theme, files, binaryAssets } = buildThemeBundleInternal(
    data,
    vibe ?? loadSavedWpVibe(data),
    'zip'
  );
  const assets = binaryAssets.map((a) => {
    let binary = '';
    for (const byte of a.bytes as Uint8Array) binary += String.fromCharCode(byte);
    return { path: a.path, base64: btoa(binary) };
  });
  return { themeSlug, theme, files, assets };
}

export async function downloadWordPressThemeZip(
  data: OmniGrowData,
  vibe?: WpThemeVibeConfig
): Promise<string> {
  const effectiveVibe = vibe ?? loadSavedWpVibe(data);
  const { themeSlug, theme, resolvedCategory, files, binaryAssets } = buildThemeBundleInternal(
    data,
    effectiveVibe,
    'zip'
  );
  const copy = getSectorCopyPack(
    data.settings.sector,
    resolvedCategory,
    data.settings.sectorTemplateTerminology
  );
  const siteDomain =
    data.siteLaunch?.selectedDomain ??
    `${data.settings.slug}.${data.settings.country === 'UG' ? 'co.ug' : 'co.za'}`;

  const entries: ZipEntry[] = [
    ...files.map((f) => ({
      path: `${themeSlug}/${f.path}`,
      content: f.content,
    })),
    ...binaryAssets.map((asset) => ({
      path: `${themeSlug}/${asset.path}`,
      content: asset.bytes,
    })),
  ];

  const screenshotBytes = await buildThemeScreenshotPng(
    data.settings.businessName,
    theme,
    effectiveVibe.navLabels?.offerings || copy.navOfferingsLabel,
    effectiveVibe.glanceTitle || copy.glanceTitle,
    copy.sectorLabel,
    siteDomain,
    effectiveVibe.heroImageUrl
  );
  if (screenshotBytes) {
    entries.push({
      path: `${themeSlug}/screenshot.png`,
      content: screenshotBytes,
    });
  }

  const blob = buildZipBlob(entries);
  const filename = `${themeSlug}.zip`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export function generateOmniGrowConnectorPluginFiles(
  data: OmniGrowData,
  overrideCategory?: SectorTemplateCategory
): {
  pluginSlug: string;
  version: string;
  files: GeneratedThemeFile[];
} {
  const { settings } = data;
  const resolvedCategory =
    overrideCategory ?? resolveSectorCategory(settings.sector, settings.sectorTemplateCategory);
  const copy = getSectorCopyPack(settings.sector, resolvedCategory, settings.sectorTemplateTerminology);
  const profile = COUNTRY_PROFILES[settings.country];
  const siteCfg =
    data.siteLaunch ??
    createDefaultSiteLaunch(settings.slug, settings.sector, settings.country, resolvedCategory);
  const pluginSlug = 'omnigrow-connector';
  const version = '1.2.0';

  const mainPhp = `<?php
/**
 * Plugin Name: OmniGrow Connector
 * Plugin URI: https://${siteCfg.selectedDomain}
 * Description: Connects ${phpEscape(settings.businessName)} (${phpEscape(copy.sectorLabel)}) WordPress & WooCommerce site to OmniGrow CRM. Provides [omnigrow_enquiry], [omnigrow_status_banner], safe webhook signing, and health checks.
 * Version: ${version}
 * Requires at least: 6.2
 * Requires PHP: 8.1
 * Author: OmniGrow
 * License: GPL-2.0-or-later
 * Text Domain: omnigrow-connector
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'OMNIGROW_CONNECTOR_VERSION', '${version}' );
define( 'OMNIGROW_CONNECTOR_FILE', __FILE__ );
require_once __DIR__ . '/includes/sync.php';
define( 'OMNIGROW_CONNECTOR_TENANT', '${phpEscape(settings.slug)}' );
define( 'OMNIGROW_CONNECTOR_SECTOR', '${phpEscape(resolvedCategory)}' );

function omnigrow_connector_register_settings() {
	register_setting( 'omnigrow_connector', 'omnigrow_portal_url', array(
		'type'              => 'string',
		'sanitize_callback' => 'esc_url_raw',
		'default'           => '${phpEscape(typeof window !== 'undefined' ? `${window.location.origin}/#/portal/${resolvedCategory === 'education' ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}` : `https://portal.${siteCfg.selectedDomain}`)}',
	) );
	register_setting( 'omnigrow_connector', 'omnigrow_webhook_url', array(
		'type'              => 'string',
		'sanitize_callback' => 'esc_url_raw',
		'default'           => '',
	) );
	register_setting( 'omnigrow_connector', 'omnigrow_whatsapp', array(
		'type'              => 'string',
		'sanitize_callback' => 'sanitize_text_field',
		'default'           => '${phpEscape(settings.whatsappNumber)}',
	) );
}
add_action( 'admin_init', 'omnigrow_connector_register_settings' );

function omnigrow_connector_health_endpoint() {
	register_rest_route( 'omnigrow/v1', '/health', array(
		'methods'             => 'GET',
		'permission_callback' => '__return_true',
		'callback'            => function () {
			return new WP_REST_Response( array(
				'ok'      => true,
				'plugin'  => 'omnigrow-connector',
				'version' => OMNIGROW_CONNECTOR_VERSION,
				'tenant'  => OMNIGROW_CONNECTOR_TENANT,
				'sector'  => OMNIGROW_CONNECTOR_SECTOR,
				'wp'      => get_bloginfo( 'version' ),
				'php'     => PHP_VERSION,
				'theme'   => wp_get_theme()->get( 'Name' ),
			), 200 );
		},
	) );
}
add_action( 'rest_api_init', 'omnigrow_connector_health_endpoint' );

function omnigrow_connector_status_shortcode() {
	$wa = preg_replace( '/\\D+/', '', get_option( 'omnigrow_whatsapp', '${phpEscape(settings.whatsappNumber)}' ) );
	$portal = trim( (string) get_option( 'omnigrow_portal_url', '' ) );
	$sync_base = untrailingslashit( (string) get_option( 'omnigrow_sync_url', '' ) );
	$home_base = untrailingslashit( (string) home_url() );
	if ( ( ! $portal || untrailingslashit( $portal ) === $home_base ) && 0 === strpos( $sync_base, 'https://' ) ) {
		$portal = $sync_base . '/#/portal/${resolvedCategory === 'education' ? 'parent' : 'customer'}?tenant=' . rawurlencode( OMNIGROW_CONNECTOR_TENANT );
	}
	if ( ! $portal ) {
		$portal = '${phpEscape(typeof window !== 'undefined' ? `${window.location.origin}/#/portal/${resolvedCategory === 'education' ? 'parent' : 'customer'}?tenant=${encodeURIComponent(settings.slug)}` : `https://portal.${siteCfg.selectedDomain}`)}';
	} elseif ( false !== strpos( $portal, '/#/portal/' ) && false === strpos( $portal, 'tenant=' ) ) {
		$portal = rtrim( $portal, '.' );
		$portal .= ( false === strpos( $portal, '?' ) ? '?' : '&' ) . 'tenant=' . rawurlencode( OMNIGROW_CONNECTOR_TENANT );
	}
	$portal = esc_url( $portal );
	$msg = esc_html( '${phpEscape(copy.pluginStatusText)} — ${phpEscape(profile.privacyLaw)} compliant.' );
	$cta = $wa
		? ' <a href="https://wa.me/' . esc_attr( $wa ) . '" target="_blank" rel="noopener">WhatsApp</a>'
		: '';
	return '<div class="og-notice">' . $msg . $cta . ' · <a href="' . $portal . '">Open portal</a></div>';
}
add_shortcode( 'omnigrow_status_banner', 'omnigrow_connector_status_shortcode' );
`;

  const readmeTxt = `=== OmniGrow Connector ===
Requires at least: 6.2
Tested up to: 6.7
Requires PHP: 8.1
Stable tag: ${version}
License: GPL-2.0-or-later

Safe server-side WordPress connector for ${settings.businessName} (${copy.sectorLabel}).

== Features ==
* Registers [omnigrow_status_banner] shortcode aligned with OmniGrow Portal styles.
* Adds read-only health probe at /wp-json/omnigrow/v1/health for post-deploy verification.
* Keeps API keys and webhook signing secrets strictly server-side (define OMNIGROW_WEBHOOK_SECRET in wp-config.php).
`;

  const files: GeneratedThemeFile[] = [
    {
      path: `${pluginSlug}.php`,
      label: `${pluginSlug}.php`,
      role: 'Main plugin bootstrap, settings & /omnigrow/v1/health endpoint',
      content: mainPhp,
    },
    {
      path: 'includes/sync.php',
      label: 'includes/sync.php',
      role: 'Pulls releases from the OmniGrow app and reports site state',
      content: WP_SYNC_AGENT_PHP,
    },
    {
      path: 'readme.txt',
      label: 'readme.txt',
      role: 'WordPress plugin header metadata & compatibility',
      content: readmeTxt,
    },
  ];

  return { pluginSlug, version, files };
}

export function downloadConnectorPluginZip(data: OmniGrowData): void {
  const { pluginSlug, files } = generateOmniGrowConnectorPluginFiles(data);
  const entries: ZipEntry[] = files.map((f) => ({ path: `${pluginSlug}/${f.path}`, content: f.content }));
  triggerBlobDownload(buildZipBlob(entries), `${pluginSlug}.zip`);
}

export function buildSelectedWpPlugins(data: OmniGrowData) {
  const resolvedCategory = resolveSectorCategory(
    data.settings.sector,
    data.settings.sectorTemplateCategory
  );
  const siteCfg =
    data.siteLaunch ??
    createDefaultSiteLaunch(
      data.settings.slug,
      data.settings.sector,
      data.settings.country,
      resolvedCategory
    );
  const out: Array<{
    slug: string;
    name: string;
    version?: string;
    source: 'omnigrow' | 'wordpress_org';
    activate: boolean;
  }> = [];

  if (siteCfg.plugins.omnigrowConnector) {
    out.push({
      slug: 'omnigrow-connector',
      name: 'OmniGrow Connector',
      version: '1.2.0',
      source: 'omnigrow',
      activate: true,
    });
  }
  if (siteCfg.plugins.woocommerce) {
    out.push({
      slug: 'woocommerce',
      name: 'WooCommerce',
      source: 'wordpress_org',
      activate: true,
    });
  }
  if (siteCfg.plugins.seo) {
    out.push({
      slug: 'wordpress-seo',
      name: 'Yoast SEO',
      source: 'wordpress_org',
      activate: true,
    });
  }
  if (siteCfg.plugins.cache) {
    out.push({
      slug: 'litespeed-cache',
      name: 'LiteSpeed Cache',
      source: 'wordpress_org',
      activate: true,
    });
  }
  return out;
}
