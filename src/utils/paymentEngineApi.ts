import type {
  InitiatePaymentEngineInput,
  PaymentEngineProviderInput,
  PaymentEngineProviderPublic,
  PaymentEngineTransaction,
  PaymentEngineTxStatus,
} from '../types/paymentEngine';
import { getAuthToken } from './saasApi';

async function payFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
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

export const paymentEngineApi = {
  listProviders: () =>
    payFetch<{ providers: PaymentEngineProviderPublic[]; scopeId: string }>(
      '/api/pay-engine/providers'
    ),

  createProvider: (payload: PaymentEngineProviderInput) =>
    payFetch<{ provider: PaymentEngineProviderPublic }>('/api/pay-engine/providers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProvider: (id: string, patch: Partial<PaymentEngineProviderInput>) =>
    payFetch<{ provider: PaymentEngineProviderPublic }>(
      `/api/pay-engine/providers/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  deleteProvider: (id: string) =>
    payFetch<{ ok: boolean }>(`/api/pay-engine/providers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  testProvider: (id: string) =>
    payFetch<{ ok: boolean; message: string; provider: PaymentEngineProviderPublic }>(
      `/api/pay-engine/providers/${encodeURIComponent(id)}/test`,
      { method: 'POST' }
    ),

  listTransactions: (params?: { status?: PaymentEngineTxStatus | 'all'; providerId?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.providerId) sp.set('providerId', params.providerId);
    const qs = sp.toString();
    return payFetch<{ transactions: PaymentEngineTransaction[]; scopeId: string }>(
      `/api/pay-engine/transactions${qs ? `?${qs}` : ''}`
    );
  },

  initiateTransaction: (payload: InitiatePaymentEngineInput) =>
    payFetch<{ transaction: PaymentEngineTransaction; idempotentReplay?: boolean }>(
      '/api/pay-engine/transactions/initiate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  queryTransaction: (id: string) =>
    payFetch<{ transaction: PaymentEngineTransaction }>(
      `/api/pay-engine/transactions/${encodeURIComponent(id)}/query`,
      { method: 'POST' }
    ),

  cancelTransaction: (id: string, reason?: string) =>
    payFetch<{ transaction: PaymentEngineTransaction }>(
      `/api/pay-engine/transactions/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  refundTransaction: (id: string, amount?: number, reason?: string) =>
    payFetch<{ transaction: PaymentEngineTransaction }>(
      `/api/pay-engine/transactions/${encodeURIComponent(id)}/refund`,
      {
        method: 'POST',
        body: JSON.stringify({ amount, reason }),
      }
    ),

  simulateTransaction: (id: string, outcome: 'paid' | 'failed' | 'expired') =>
    payFetch<{ transaction: PaymentEngineTransaction }>(
      `/api/pay-engine/transactions/${encodeURIComponent(id)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      }
    ),
};
