export type ReminderChannel = 'email' | 'sms';

export type ReminderEntityKind = 'invoice' | 'subscription' | 'school_fee' | 'tenant_subscription';

export type ReminderDeliveryStatus = 'sent' | 'simulated_sent' | 'failed' | 'skipped';

export interface AutoReminderConfig {
  tenantId: string;
  enabled: boolean;
  channels: {
    email: boolean;
    sms: boolean;
  };
  scheduleDays: number[];
  preDueDays: number;
  includeInvoices: boolean;
  includeSubscriptions: boolean;
  cooldownHours: number;
  sendHourUtc: number;
  emailFromName: string;
  smsSenderId: string;
  emailSubjectTemplate: string;
  emailBodyTemplate: string;
  smsBodyTemplate: string;
  paymentLinkBase: string;
  emailLiveReady: boolean;
  smsLiveReady: boolean;
  emailProviderName: string;
  smsProviderName: string;
  lastRunAt?: string;
  lastRunSummary?: string;
  updatedAt: string;
}

export interface AutoReminderConfigInput {
  enabled: boolean;
  channels: {
    email: boolean;
    sms: boolean;
  };
  scheduleDays: number[];
  preDueDays: number;
  includeInvoices: boolean;
  includeSubscriptions: boolean;
  cooldownHours: number;
  sendHourUtc: number;
  emailFromName: string;
  smsSenderId: string;
  emailSubjectTemplate: string;
  emailBodyTemplate: string;
  smsBodyTemplate: string;
  paymentLinkBase: string;
}

export interface OverdueReminderItem {
  id: string;
  kind: ReminderEntityKind;
  reference: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  currency: string;
  amountDue: number;
  dueDate: string;
  daysOverdue: number;
  billingCycle?: string;
  milestone: string;
  eligibleEmail: boolean;
  eligibleSms: boolean;
  lastRemindedAt?: string;
  lastMilestone?: string;
}

export interface ReminderDeliveryLog {
  id: string;
  tenantId: string;
  entityId: string;
  entityKind: ReminderEntityKind;
  reference: string;
  customerName: string;
  channel: ReminderChannel;
  recipientMasked: string;
  milestone: string;
  status: ReminderDeliveryStatus;
  mode: 'live' | 'sandbox';
  subject?: string;
  messagePreview: string;
  providerResponse?: string;
  error?: string;
  triggeredBy: 'auto_scheduler' | 'manual_sweep' | 'manual_single' | 'admin_subscription_sweep';
  createdAt: string;
}

export interface ReminderRunSummary {
  dryRun: boolean;
  checkedCount: number;
  sentCount: number;
  simulatedCount: number;
  skippedCount: number;
  failedCount: number;
  logs: ReminderDeliveryLog[];
  preview?: Array<{
    entityId: string;
    reference: string;
    customerName: string;
    channel: ReminderChannel;
    recipientMasked: string;
    milestone: string;
    reason?: string;
  }>;
}
