import type { DocTool, WorkspaceTab } from './omnigrow';

export type AiWorkspaceActionKind =
  | 'briefing'
  | 'follow_up_drafts'
  | 'doc_triage'
  | 'bill_audit'
  | 'custom';

export interface AiFinding {
  severity: 'info' | 'attention' | 'urgent';
  category: 'documents' | 'learners' | 'clients' | 'invoices' | 'bills' | 'bookings';
  title: string;
  detail: string;
  targetTab: WorkspaceTab;
}

export interface AiSuggestedTask {
  text: string;
  reason: string;
}

export interface AiMessageDraft {
  recipientName: string;
  phone: string;
  subject: string;
  message: string;
  relatedRef: string;
}

export interface AiDocSuggestion {
  title: string;
  category: string;
  linkedName: string;
  recommendedTool: Extract<DocTool, 'Papermerge' | 'DocuSeal' | 'BookStack'>;
  reason: string;
}

export interface AiBillFlag {
  billNumber: string;
  supplierName: string;
  issueType: 'duplicate' | 'high_amount' | 'missing_scan' | 'overdue' | 'approval_needed';
  detail: string;
}

export interface AiWorkspaceResult {
  action: AiWorkspaceActionKind;
  headline: string;
  findings: AiFinding[];
  suggestedTasks: AiSuggestedTask[];
  messageDrafts: AiMessageDraft[];
  docSuggestions: AiDocSuggestion[];
  billFlags: AiBillFlag[];
  generatedAt: string;
}

export interface AiRecordBrief {
  summary: string;
  priority: 'low' | 'medium' | 'high';
  nextAction: string;
  whatsappDraft: string;
  missingDocs: string[];
}
