import type {
  InitiateKycInput,
  KycAdminOverview,
  KycCheckType,
  KycPlatformConfigInput,
  KycPlatformConfigPublic,
  KycStatus,
  KycTenantConfigInput,
  KycTenantConfigPublic,
  KycVerificationRecord,
  PublicKycSession,
} from '../types/kyc';
import { getAuthToken } from './saasApi';

async function kycFetch<T>(url: string, init: RequestInit = {}, includeAuth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (includeAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }
  if (!res.ok) {
    const msg = typeof json.error === 'string' ? json.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json as T;
}

export const kycApi = {
  // Super Admin
  getAdminConfig: () =>
    kycFetch<{ config: KycPlatformConfigPublic }>('/api/kyc/admin/config'),

  updateAdminConfig: (payload: KycPlatformConfigInput) =>
    kycFetch<{ config: KycPlatformConfigPublic }>('/api/kyc/admin/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testAdminConfig: () =>
    kycFetch<{ ok: boolean; message: string; config: KycPlatformConfigPublic }>(
      '/api/kyc/admin/test',
      { method: 'POST' }
    ),

  getAdminOverview: () =>
    kycFetch<{ overview: KycAdminOverview }>('/api/kyc/admin/overview'),

  // Tenant
  getTenantConfig: () =>
    kycFetch<{ config: KycTenantConfigPublic }>('/api/kyc/config'),

  updateTenantConfig: (payload: KycTenantConfigInput) =>
    kycFetch<{ config: KycTenantConfigPublic }>('/api/kyc/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testTenantConfig: () =>
    kycFetch<{ ok: boolean; message: string; config: KycTenantConfigPublic }>(
      '/api/kyc/config/test',
      { method: 'POST' }
    ),

  listVerifications: (params?: { status?: KycStatus | 'all'; checkType?: KycCheckType | 'all'; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.checkType && params.checkType !== 'all') sp.set('checkType', params.checkType);
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return kycFetch<{ verifications: KycVerificationRecord[] }>(
      `/api/kyc/verifications${qs ? `?${qs}` : ''}`
    );
  },

  initiateVerification: (payload: InitiateKycInput) =>
    kycFetch<{ verification: KycVerificationRecord; embedPath: string }>(
      '/api/kyc/verifications/initiate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  pollVerification: (id: string) =>
    kycFetch<{ verification: KycVerificationRecord }>(
      `/api/kyc/verifications/${encodeURIComponent(id)}/poll`,
      { method: 'POST' }
    ),

  simulateVerification: (id: string, outcome: 'verified' | 'review_required' | 'failed') =>
    kycFetch<{ verification: KycVerificationRecord }>(
      `/api/kyc/verifications/${encodeURIComponent(id)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      }
    ),

  reviewVerification: (id: string, decision: 'verified' | 'failed', note: string) =>
    kycFetch<{ verification: KycVerificationRecord }>(
      `/api/kyc/verifications/${encodeURIComponent(id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      }
    ),

  // Public embedded flow (token-scoped, unauthenticated)
  getPublicSession: (embedToken: string) =>
    kycFetch<{ session: PublicKycSession }>(
      `/api/public/kyc/${encodeURIComponent(embedToken)}`,
      {},
      false
    ),

  submitPublicSession: (
    embedToken: string,
    payload: {
      consentAccepted: boolean;
      idNumber?: string;
      companyRegNumber?: string;
      bankCode?: string;
      accountNumber?: string;
      selfieConfirmed?: boolean;
      documentName?: string;
    }
  ) =>
    kycFetch<{ session: PublicKycSession }>(
      `/api/public/kyc/${encodeURIComponent(embedToken)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      false
    ),
};
