import type { ContractRecord, PortalKind } from '../types/omnigrow';

export function buildContractSigningUrl(params: {
  portalKind: PortalKind;
  contractId: string;
  learnerId?: string;
  clientId?: string;
  tenantSlug?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.tenantSlug) qs.set('tenant', params.tenantSlug);
  qs.set('contract', params.contractId);
  if (params.learnerId) qs.set('learner', params.learnerId);
  if (params.clientId) qs.set('client', params.clientId);
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  return `${base}#/portal/${params.portalKind}?${qs.toString()}`;
}

export function parsePortalQuery(hash: string): {
  portalKind: PortalKind | null;
  contractId: string | null;
  learnerId: string | null;
  clientId: string | null;
  tenantSlug: string | null;
} {
  const trimmed = (hash || '').trim();
  const pathPart = trimmed.split('?')[0].replace(/\.+$/, '');
  let portalKind: PortalKind | null = null;
  if (pathPart === '#/portal/parent' || pathPart.startsWith('#/portal/parent/')) portalKind = 'parent';
  else if (pathPart === '#/portal/customer' || pathPart.startsWith('#/portal/customer/')) portalKind = 'customer';
  else if (pathPart === '#/portal/client' || pathPart.startsWith('#/portal/client/')) portalKind = 'client';
  else if (pathPart === '#/portal/stylist' || pathPart.startsWith('#/portal/stylist/')) portalKind = 'stylist';

  const qIdx = trimmed.indexOf('?');
  if (qIdx === -1) {
    return { portalKind, contractId: null, learnerId: null, clientId: null, tenantSlug: null };
  }
  const rawQuery = trimmed.slice(qIdx + 1).replace(/\.+$/, '');
  const params = new URLSearchParams(rawQuery);
  return {
    portalKind,
    contractId: params.get('contract'),
    learnerId: params.get('learner'),
    clientId: params.get('client'),
    tenantSlug: params.get('tenant'),
  };
}

export function parseKycEmbedToken(hash: string): string | null {
  const m = /^#\/kyc\/([a-fA-F0-9]{16,96})/.exec((hash || '').trim());
  return m ? m[1] : null;
}

function normPhone(raw?: string): string {
  return (raw ?? '').replace(/\D/g, '').slice(-8);
}

export function matchContractsForRecord(
  contracts: ContractRecord[],
  primaryName: string,
  secondaryName?: string,
  phone?: string
): ContractRecord[] {
  const pName = primaryName.trim().toLowerCase();
  const sName = (secondaryName ?? '').trim().toLowerCase();
  const tail = normPhone(phone);

  return contracts.filter((c) => {
    const cp = c.counterpartyName.trim().toLowerCase();
    const title = c.title.toLowerCase();
    const body = c.bodyText.toLowerCase();
    const cTail = normPhone(c.counterpartyPhone);

    if (pName && (cp.includes(pName) || title.includes(pName) || body.includes(pName))) {
      return true;
    }
    if (sName && (cp.includes(sName) || title.includes(sName))) {
      return true;
    }
    if (tail && tail.length >= 7 && cTail === tail) {
      return true;
    }
    return false;
  });
}

export function getContractSummaryStatus(
  contracts: ContractRecord[]
): { label: string; tone: 'signed' | 'awaiting' | 'draft' | 'none' } {
  if (contracts.length === 0) return { label: 'No contract', tone: 'none' };
  if (contracts.some((c) => c.status === 'active' || Boolean(c.signedAt))) {
    const awaitingCount = contracts.filter((c) => c.status === 'awaiting_signature').length;
    if (awaitingCount > 0) {
      return { label: `${awaitingCount} awaiting sign`, tone: 'awaiting' };
    }
    return { label: 'Contract signed', tone: 'signed' };
  }
  if (contracts.some((c) => c.status === 'awaiting_signature')) {
    return { label: 'Awaiting signature', tone: 'awaiting' };
  }
  return { label: 'Contract draft', tone: 'draft' };
}
