export type CredentialFormat = 'id_card' | 'certificate' | 'ticket' | 'lanyard';

export type CredentialSide = 'front' | 'back';

export type CardSectorPresetId =
  | 'education'
  | 'membership'
  | 'events'
  | 'salon'
  | 'hospitality'
  | 'corporate';

export type BorderPatternStyle = 'geometric' | 'classic' | 'minimal';

export interface CredentialTierDef {
  id: string;
  label: string;
  colorName: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  textHex: string;
  discountPercent: number;
  bonusPoints: number;
}

export interface CardStudioTemplate {
  presetId: CardSectorPresetId;
  organizationTagline: string;
  idCardHeading: string;
  benefitsHeading: string;
  benefitsList: string[];
  verifyUrlLabel: string;
  certificateHeading: string;
  certificateIntro: string;
  certificateCitation: string;
  signatoryName: string;
  signatoryTitle: string;
  eventTitle: string;
  eventDateRange: string;
  eventVenue: string;
  idPrefix: string;
  borderPattern: BorderPatternStyle;
  logoDataUrl?: string;
}

export interface CardAutomationConfig {
  autoIssueOnPayment: boolean;
  autoGenerateCert: boolean;
  awardLoyaltyPoints: boolean;
  applyTierDiscount: boolean;
  sendWelcomeNotice: boolean;
  defaultValidityDays: number;
}

export interface IssuedCredential {
  id: string;
  format: CredentialFormat;
  code: string;
  holderName: string;
  holderRoleOrChapter: string;
  holderPhone?: string;
  linkedRecordType?: 'learner' | 'client' | 'staff' | 'booking' | 'custom';
  linkedRecordId?: string;
  tierId: string;
  tierLabel: string;
  issuedAt: string; // YYYY-MM-DD
  expiresAt?: string; // YYYY-MM-DD
  bookingRef?: string;
  eventTitle?: string;
  eventDateRange?: string;
  eventVenue?: string;
  photoDataUrl?: string;
  status: 'active' | 'revoked';
  loyaltyPointsAwarded?: number;
  createdAt: string;
}

export interface CardStudioState {
  template: CardStudioTemplate;
  tiers: CredentialTierDef[];
  automation: CardAutomationConfig;
  issued: IssuedCredential[];
  sequenceCounter: number;
}
