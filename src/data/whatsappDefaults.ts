import type { WhatsAppQuickReply, WorkspaceSettings } from '../types/omnigrow';
import { getSectorCopy } from './sectorCopy';

export function getDefaultQuickReplies(settings: WorkspaceSettings): WhatsAppQuickReply[] {
  const isSchool = settings.sector === 'school';
  const copy = getSectorCopy(settings);

  if (isSchool) {
    return [
      {
        id: 'qr_remind',
        label: 'Fee reminder',
        text: 'Hello {{name}}, friendly reminder from {{business}}: {{balance}} is due for {{subject}}. Thank you!',
      },
      {
        id: 'qr_enrolled',
        label: 'Enrolled',
        text: 'Hello {{name}}, {{subject}} is confirmed and enrolled at {{business}}. Reply here if you need anything.',
      },
      {
        id: 'qr_thanks',
        label: 'Receipt thanks',
        text: 'Thank you {{name}}! We have received your payment for {{subject}} at {{business}}.',
      },
      {
        id: 'qr_followup',
        label: 'Check-in',
        text: 'Hi {{name}}, checking in from {{business}} regarding {{subject}}. Let us know how we can help today.',
      },
    ];
  }

  return [
    {
      id: 'qr_confirm',
      label: 'Confirm',
      text: `Hi {{name}}, your {{subject}} at {{business}} is confirmed for {{when}}. Reply if you need to reschedule.`,
    },
    {
      id: 'qr_remind',
      label: 'Reminder',
      text: `Hi {{name}}, friendly reminder about your {{subject}} (${copy.recordLabel.toLowerCase()}) on {{when}} at {{business}}. Balance: {{balance}}.`,
    },
    {
      id: 'qr_thanks',
      label: 'Thank you',
      text: 'Thank you {{name}} for choosing {{business}}! Reply anytime if you would like to book again.',
    },
    {
      id: 'qr_followup',
      label: 'Follow-up',
      text: 'Hi {{name}}, just checking in from {{business}} — would you like to reserve your next {{subject}}?',
    },
  ];
}

export function applyQuickReplyTemplate(
  template: string,
  vars: {
    name: string;
    business: string;
    subject: string;
    balance: string;
    when?: string;
  }
): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name || 'there')
    .replace(/\{\{\s*business\s*\}\}/gi, vars.business || '')
    .replace(/\{\{\s*subject\s*\}\}/gi, vars.subject || '')
    .replace(/\{\{\s*balance\s*\}\}/gi, vars.balance || '')
    .replace(/\{\{\s*when\s*\}\}/gi, vars.when || '');
}
