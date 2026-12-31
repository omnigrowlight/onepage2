import type {
  VertoAdminOverview,
  VertoCardStatus,
  VertoCurrency,
  VertoPlatformConfigInput,
  VertoPlatformConfigPublic,
  VertoTenantAccount,
  VertoTransaction,
  VertoVirtualCard,
  VertoWorkspaceResponse,
} from '../types/vertoFinance';
import { getAuthToken } from './saasApi';

async function vertoFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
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

export const vertoFinanceApi = {
  // Tenant workspace
  getWorkspace: () =>
    vertoFetch<VertoWorkspaceResponse>('/api/finance/verto/workspace'),

  applyAccount: (payload: {
    legalBusinessName: string;
    registrationNumber: string;
    country: string;
    businessType: string;
    directorName: string;
    directorEmail: string;
    directorIdNumber?: string;
    requestedCurrencies: VertoCurrency[];
  }) =>
    vertoFetch<{ account: VertoTenantAccount; issues: VertoTenantAccount['submissionIssues'] }>(
      '/api/finance/verto/account/apply',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  acceptDirectorTerms: () =>
    vertoFetch<{ account: VertoTenantAccount }>('/api/finance/verto/account/accept-terms', {
      method: 'POST',
    }),

  simulateAccountApproval: () =>
    vertoFetch<{ account: VertoTenantAccount }>('/api/finance/verto/account/simulate-approve', {
      method: 'POST',
    }),

  topUpViaGateway: (payload: {
    currency: VertoCurrency;
    amount: number;
    providerId?: string;
    targetCardId?: string;
    reference?: string;
  }) =>
    vertoFetch<{
      account: VertoTenantAccount;
      card?: VertoVirtualCard;
      transaction: VertoTransaction;
      pointsEarned: number;
    }>('/api/finance/verto/fund', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createVirtualCard: (payload: {
    cardholderName: string;
    staffEmail?: string;
    department: string;
    label: string;
    currency: VertoCurrency;
    brand: 'Visa' | 'Mastercard';
    monthlyLimit: number;
    singleTxLimit: number;
    initialLoadAmount?: number;
    allowedCategories: string[];
  }) =>
    vertoFetch<{ card: VertoVirtualCard; account: VertoTenantAccount }>(
      '/api/finance/verto/cards',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateCard: (
    cardId: string,
    patch: { status?: VertoCardStatus; monthlyLimit?: number; singleTxLimit?: number; allowedCategories?: string[] }
  ) =>
    vertoFetch<{ card: VertoVirtualCard }>(
      `/api/finance/verto/cards/${encodeURIComponent(cardId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  loadCardFromWallet: (cardId: string, amount: number) =>
    vertoFetch<{ card: VertoVirtualCard; account: VertoTenantAccount; transaction: VertoTransaction }>(
      `/api/finance/verto/cards/${encodeURIComponent(cardId)}/load`,
      { method: 'POST', body: JSON.stringify({ amount }) }
    ),

  simulateCardSpend: (cardId: string, payload: { amount: number; merchant: string; category: string }) =>
    vertoFetch<{
      card: VertoVirtualCard;
      account: VertoTenantAccount;
      transaction: VertoTransaction;
      pointsEarned: number;
    }>(`/api/finance/verto/cards/${encodeURIComponent(cardId)}/simulate-spend`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  redeemRewards: (points: number, currency: VertoCurrency) =>
    vertoFetch<{ account: VertoTenantAccount; creditAmount: number; transaction: VertoTransaction }>(
      '/api/finance/verto/rewards/redeem',
      { method: 'POST', body: JSON.stringify({ points, currency }) }
    ),

  // Super Admin
  getAdminConfig: () =>
    vertoFetch<{ config: VertoPlatformConfigPublic }>('/api/finance/verto/admin/config'),

  updateAdminConfig: (payload: VertoPlatformConfigInput) =>
    vertoFetch<{ config: VertoPlatformConfigPublic }>('/api/finance/verto/admin/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testAdminConfig: () =>
    vertoFetch<{ ok: boolean; message: string; config: VertoPlatformConfigPublic }>(
      '/api/finance/verto/admin/test',
      { method: 'POST' }
    ),

  getAdminOverview: () =>
    vertoFetch<{ overview: VertoAdminOverview }>('/api/finance/verto/admin/overview'),

  adminReviewAccount: (tenantId: string, decision: 'approve_tc' | 'activate' | 'suspend', note?: string) =>
    vertoFetch<{ account: VertoTenantAccount }>(
      `/api/finance/verto/admin/accounts/${encodeURIComponent(tenantId)}/review`,
      { method: 'POST', body: JSON.stringify({ decision, note }) }
    ),

  adminRequestAccount: (
    tenantId: string,
    payload: {
      legalBusinessName?: string;
      registrationNumber?: string;
      country?: string;
      businessType?: string;
      directorName?: string;
      directorEmail?: string;
      directorIdNumber?: string;
      requestedCurrencies?: VertoCurrency[];
    }
  ) =>
    vertoFetch<{ account: VertoTenantAccount; issues: VertoTenantAccount['submissionIssues'] }>(
      `/api/finance/verto/admin/accounts/${encodeURIComponent(tenantId)}/request`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};
