import { buildWhatsAppUrl } from '../data/countryConfig';

/**
 * Generates a readable 6-digit portal access code (no passwords needed for guests/parents).
 */
export function generatePortalAccessCode(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return String(100000 + (buf[0] % 900000));
    }
  } catch {
    // Fallback below if crypto unavailable
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function buildPortalLoginUrl(
  portalKind: 'parent' | 'customer',
  tenantSlug: string,
  opts?: { clientId?: string; learnerId?: string; accessCode?: string }
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://app.omnigrow365.com';
  const qs = new URLSearchParams();
  if (tenantSlug) qs.set('tenant', tenantSlug);
  if (portalKind === 'parent' && opts?.learnerId) qs.set('learner', opts.learnerId);
  if (portalKind === 'customer' && opts?.clientId) qs.set('client', opts.clientId);
  if (opts?.accessCode) qs.set('code', opts.accessCode);
  const query = qs.toString();
  return `${origin}/#/portal/${portalKind}${query ? `?${query}` : ''}`;
}

export interface PortalWelcomePayload {
  businessName: string;
  portalName: string;
  recipientName: string;
  loginId: string;
  accessCode: string;
  portalUrl: string;
  summaryLine?: string;
}

export function buildPortalWelcomeMessage(payload: PortalWelcomePayload): string {
  const lines = [
    `Hi ${payload.recipientName}, welcome to ${payload.businessName}!`,
    payload.summaryLine ? payload.summaryLine : '',
    '',
    `Your ${payload.portalName} login details:`,
    `• Portal link: ${payload.portalUrl}`,
    `• Login (phone/email): ${payload.loginId}`,
    `• Access code: ${payload.accessCode}`,
    '',
    `Use this link anytime to view your schedule, invoices, receipts, and documents.`,
  ];
  return lines.filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');
}

export function buildPortalWelcomeWhatsAppUrl(
  phone: string,
  phoneCountryCode: string,
  payload: PortalWelcomePayload
): string {
  return buildWhatsAppUrl(phone, buildPortalWelcomeMessage(payload), phoneCountryCode);
}

export function buildPortalWelcomeMailtoUrl(
  email: string,
  payload: PortalWelcomePayload
): string {
  const subject = encodeURIComponent(
    `Your ${payload.businessName} ${payload.portalName} login details`
  );
  const body = encodeURIComponent(buildPortalWelcomeMessage(payload));
  return `mailto:${encodeURIComponent(email.trim())}?subject=${subject}&body=${body}`;
}

/**
 * Formats durations cleanly for dropdowns so 360 min reads "6 hrs" instead of truncating "(360 m".
 */
export function formatDurationLabel(minutes: number): string {
  const m = Math.round(Number(minutes) || 0);
  if (m <= 0) return '';
  if (m >= 1440) {
    const days = Math.round((m / 1440) * 10) / 10;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (m >= 60) {
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    if (rem === 0) return `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
    return `${hrs}h ${rem}m`;
  }
  return `${m} min`;
}
