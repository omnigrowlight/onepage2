export type OcrDocumentKind =
  | 'auto'
  | 'supplier_bill'
  | 'expense_receipt'
  | 'report_card'
  | 'id_document'
  | 'salon_consent';

export interface OcrSubjectMark {
  subject: string;
  mark: string;
  comment: string;
}

export interface OcrLineItem {
  description: string;
  quantity: string;
  amount: string;
}

export interface OcrExtractionResult {
  detectedDocumentType:
    | 'supplier_bill'
    | 'expense_receipt'
    | 'report_card'
    | 'id_document'
    | 'salon_consent'
    | 'other';
  confidence: 'high' | 'medium' | 'low';
  summary: string;
  personName: string;
  guardianOrEmergencyName: string;
  phone: string;
  dateOfBirth: string;
  idOrRefNumber: string;
  documentDate: string;
  // School report card
  gradeOrClass: string;
  academicTerm: string;
  subjects: OcrSubjectMark[];
  // Salon consent
  serviceOrTreatment: string;
  allergiesOrNotes: string;
  consentSigned: boolean;
  // Suppliers, bills & expense receipts
  supplierName: string;
  invoiceNumber: string;
  dueDate: string;
  currencyCode: string;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  expenseCategory: string;
  lineItems: OcrLineItem[];
  alreadyPaidHint: boolean;
  // Verification
  warnings: string[];
  rawText: string;
}
