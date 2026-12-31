import type {
  AutoReminderConfig,
  AutoReminderConfigInput,
  OverdueReminderItem,
  ReminderChannel,
  ReminderDeliveryLog,
  ReminderRunSummary,
} from '../types/reminders';
import { getAuthToken } from './saasApi';

async function remFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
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

export const remindersApi = {
  getConfig: () =>
    remFetch<{ config: AutoReminderConfig }>('/api/reminders/config'),

  updateConfig: (payload: AutoReminderConfigInput) =>
    remFetch<{ config: AutoReminderConfig }>('/api/reminders/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listOverdue: () =>
    remFetch<{ items: OverdueReminderItem[]; checkedAt: string }>('/api/reminders/overdue'),

  runSweep: (payload?: { dryRun?: boolean; channels?: ReminderChannel[]; targetIds?: string[] }) =>
    remFetch<ReminderRunSummary>('/api/reminders/run', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  sendOne: (payload: {
    entityId: string;
    channel: ReminderChannel;
    overrideRecipient?: string;
  }) =>
    remFetch<{ log: ReminderDeliveryLog }>('/api/reminders/send-one', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listLogs: (params?: { channel?: ReminderChannel | 'all'; status?: string }) => {
    const sp = new URLSearchParams();
    if (params?.channel && params.channel !== 'all') sp.set('channel', params.channel);
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    const qs = sp.toString();
    return remFetch<{ logs: ReminderDeliveryLog[] }>(`/api/reminders/logs${qs ? `?${qs}` : ''}`);
  },
};
