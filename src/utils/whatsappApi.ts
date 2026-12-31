import { getAuthToken } from './saasApi';

export type WhatsAppMode = 'number' | 'cloud_api';

export interface WhatsAppTenantConfigView {
  mode: WhatsAppMode;
  displayPhone: string;
  phoneNumberId: string;
  wabaId: string;
  verifyToken: string;
  webhookUrl: string;
  hasAccessToken: boolean;
  accessTokenPreview: string;
  hasAppSecret: boolean;
  updatedAt?: string;
}

export interface WhatsAppConfigInput {
  mode: WhatsAppMode;
  displayPhone?: string;
  phoneNumberId?: string;
  wabaId?: string;
  accessToken?: string;
  clearAccessToken?: boolean;
  appSecret?: string;
  clearAppSecret?: boolean;
  verifyToken?: string;
}

export interface WhatsAppThreadMessage {
  id: string;
  tenantId: string;
  waMessageId?: string;
  phone: string; // normalized digits only
  direction: 'inbound' | 'outbound';
  body: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'received';
  errorMessage?: string;
  contactName?: string;
  timestamp: string;
}

async function waFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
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

export const whatsappApi = {
  getConfig: () =>
    waFetch<{ config: WhatsAppTenantConfigView }>('/api/whatsapp/config'),

  updateConfig: (payload: WhatsAppConfigInput) =>
    waFetch<{ config: WhatsAppTenantConfigView }>('/api/whatsapp/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testConnection: () =>
    waFetch<{ ok: boolean; displayPhoneNumber?: string; verifiedName?: string; error?: string }>(
      '/api/whatsapp/test',
      { method: 'POST' }
    ),

  sendMessage: (payload: { to: string; body: string; contactName?: string }) =>
    waFetch<{
      sent: boolean;
      mode: WhatsAppMode;
      message?: WhatsAppThreadMessage;
      error?: string;
    }>('/api/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMessages: (phone?: string) => {
    const qs = phone ? `?phone=${encodeURIComponent(phone)}` : '';
    return waFetch<{ messages: WhatsAppThreadMessage[]; unreadPhones: string[] }>(
      `/api/whatsapp/messages${qs}`
    );
  },

  markThreadRead: (phone: string) =>
    waFetch<{ ok: boolean }>('/api/whatsapp/messages/read', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
};
