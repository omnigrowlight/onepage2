import type {
  CardSectorPresetId,
  CardStudioState,
  CardStudioTemplate,
  CredentialTierDef,
} from '../types/cardStudio';
import type { WorkspaceSettings } from '../types/omnigrow';
import { getSectorCopy } from './sectorCopy';

export interface SectorPresetOption {
  id: CardSectorPresetId;
  label: string;
  description: string;
}

export const CARD_SECTOR_PRESETS: SectorPresetOption[] = [
  {
    id: 'education',
    label: 'School & Academy',
    description: 'Student ID cards, enrolment certificates, open-day e-tickets & campus passes.',
  },
  {
    id: 'membership',
    label: 'Association & Membership',
    description: 'Member ID cards, certificates of membership, summit e-tickets & delegate badges.',
  },
  {
    id: 'events',
    label: 'Events & Conferences',
    description: 'Attendee passes, CPD/completion certificates, VIP e-tickets & lanyard badges.',
  },
  {
    id: 'salon',
    label: 'Salon & Beauty',
    description: 'VIP loyalty cards, gift/training certificates, masterclass tickets & stylist badges.',
  },
  {
    id: 'hospitality',
    label: 'Hospitality & Tours',
    description: 'Guest access cards, stay vouchers, booking e-tickets & tour delegate badges.',
  },
  {
    id: 'corporate',
    label: 'Corporate & Staff',
    description: 'Employee ID cards, award certificates, access tickets & visitor lanyard badges.',
  },
];

export const DEFAULT_CREDENTIAL_TIERS: CredentialTierDef[] = [
  {
    id: 'entry',
    label: 'Student / Entry',
    colorName: 'Royal Blue',
    primaryHex: '#1D4ED8',
    secondaryHex: '#1E3A8A',
    accentHex: '#60A5FA',
    textHex: '#FFFFFF',
    discountPercent: 5,
    bonusPoints: 50,
  },
  {
    id: 'associate',
    label: 'Associate / Active',
    colorName: 'Emerald Green',
    primaryHex: '#0F5C4D',
    secondaryHex: '#064E3B',
    accentHex: '#34D399',
    textHex: '#FFFFFF',
    discountPercent: 10,
    bonusPoints: 100,
  },
  {
    id: 'silver',
    label: 'Silver Member',
    colorName: 'Metallic Silver',
    primaryHex: '#64748B',
    secondaryHex: '#334155',
    accentHex: '#CBD5E1',
    textHex: '#FFFFFF',
    discountPercent: 12,
    bonusPoints: 150,
  },
  {
    id: 'gold',
    label: 'Gold Member',
    colorName: 'Metallic Gold',
    primaryHex: '#B45309',
    secondaryHex: '#78350F',
    accentHex: '#F59E0B',
    textHex: '#FFFFFF',
    discountPercent: 15,
    bonusPoints: 250,
  },
  {
    id: 'royal',
    label: 'Royal / Executive',
    colorName: 'Royal Purple',
    primaryHex: '#6D28D9',
    secondaryHex: '#4C1D95',
    accentHex: '#A78BFA',
    textHex: '#FFFFFF',
    discountPercent: 20,
    bonusPoints: 400,
  },
  {
    id: 'lifetime',
    label: 'Lifetime / VIP',
    colorName: 'Black & Gold',
    primaryHex: '#111827',
    secondaryHex: '#030712',
    accentHex: '#D4AF37',
    textHex: '#F8FAFC',
    discountPercent: 25,
    bonusPoints: 600,
  },
];

export function resolveCardPresetFromSettings(settings: WorkspaceSettings): CardSectorPresetId {
  const cat = getSectorCopy(settings).categoryKey;
  if (settings.sector === 'school' || cat === 'education') return 'education';
  if (cat === 'hospitality') return 'hospitality';
  if (cat === 'events') return 'events';
  if (cat === 'salon') return 'salon';
  if (cat === 'membership') return 'membership';
  return 'corporate';
}

export function buildPresetTemplate(
  presetId: CardSectorPresetId,
  settings: WorkspaceSettings
): CardStudioTemplate {
  const business = settings.businessName || 'OmniGrow Organization';
  const slug = settings.slug || 'workspace';
  const prefixBase = business
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase() || 'OMNI';

  const baseVerify = `${slug}.omnigrow365.com/#/verify`;

  switch (presetId) {
    case 'education':
      return {
        presetId,
        organizationTagline: 'Inspiring Excellence · Building Future Leaders',
        idCardHeading: 'STUDENT IDENTIFICATION',
        benefitsHeading: 'CAMPUS PRIVILEGES',
        benefitsList: [
          'Library & resource centre borrowing access',
          'Verified campus gate entry & exam clearance',
          'Subsidised school events, sports & excursions',
          'Digital report card & parent portal access',
          'School transport & tuck-shop wallet linking',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'CERTIFICATE OF ENROLMENT',
        certificateIntro: 'This is to certify that',
        certificateCitation: `is a registered learner in good standing at ${business} for the current academic term and year.`,
        signatoryName: 'Principal / Head of School',
        signatoryTitle: business,
        eventTitle: `${settings.currentYear} Open Day & Prize Giving`,
        eventDateRange: `${settings.currentTerm} ${settings.currentYear}`,
        eventVenue: `${business} Main Hall`,
        idPrefix: `${prefixBase}-STU`,
        borderPattern: 'classic',
      };

    case 'membership':
      return {
        presetId,
        organizationTagline: 'Connected Community · Shared Growth · Lasting Impact',
        idCardHeading: 'MEMBERSHIP IDENTIFICATION',
        benefitsHeading: 'MEMBER BENEFITS',
        benefitsList: [
          'Access to programmes, forums & chapter events',
          'Member discounts on registrations & workshops',
          'Global networking & directory verification',
          'Loyalty points & partner rewards redemption',
          'Digital membership ID & official certificate',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'CERTIFICATE OF MEMBERSHIP',
        certificateIntro: 'This is to certify that',
        certificateCitation: `is an officially registered member of ${business} in recognition of commitment to community leadership and collaboration.`,
        signatoryName: 'Executive Chairperson',
        signatoryTitle: business,
        eventTitle: `${settings.currentYear} Annual Convention & Summit`,
        eventDateRange: '19 – 25 May 2027',
        eventVenue: `${business} Conference Centre`,
        idPrefix: `${prefixBase}-MEM`,
        borderPattern: 'geometric',
      };

    case 'events':
      return {
        presetId,
        organizationTagline: 'Unforgettable Experiences · Curated Connections',
        idCardHeading: 'DELEGATE CREDENTIAL',
        benefitsHeading: 'PASS INCLUDES',
        benefitsList: [
          'Priority check-in across all venue entrances',
          'Full access to keynotes, panels & expo floor',
          'Networking lounge & refreshment access',
          'Digital session slides & attendance certificate',
          'Verified QR scan for workshop attendance',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'CERTIFICATE OF ATTENDANCE',
        certificateIntro: 'This is to certify that',
        certificateCitation: `successfully attended and participated in the official programme hosted by ${business}.`,
        signatoryName: 'Event Director',
        signatoryTitle: business,
        eventTitle: `${business} Annual Summit`,
        eventDateRange: '19 – 21 May 2027',
        eventVenue: 'Main Auditorium',
        idPrefix: `${prefixBase}-EVT`,
        borderPattern: 'geometric',
      };

    case 'salon':
      return {
        presetId,
        organizationTagline: 'Crafted Beauty · Personal Care · Elevated Style',
        idCardHeading: 'VIP LOYALTY CARD',
        benefitsHeading: 'LOYALTY PERKS',
        benefitsList: [
          'Priority booking with your preferred stylist',
          'Exclusive member discount on selected treatments',
          'Earn loyalty points on every visit & retail item',
          'Early access to seasonal packages & masterclasses',
          'Digital booking history & instant e-vouchers',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'CERTIFICATE OF EXCELLENCE',
        certificateIntro: 'This certificate is proudly awarded to',
        certificateCitation: `in recognition of valued membership and loyalty with ${business}. Redeemable for priority perks and rewards.`,
        signatoryName: 'Founder & Lead Stylist',
        signatoryTitle: business,
        eventTitle: 'Seasonal Styling Masterclass',
        eventDateRange: 'Upcoming Saturday · 10:00',
        eventVenue: `${business} Studio`,
        idPrefix: `${prefixBase}-VIP`,
        borderPattern: 'classic',
      };

    case 'hospitality':
      return {
        presetId,
        organizationTagline: 'Warm Hospitality · Memorable Stays · Local Heritage',
        idCardHeading: 'GUEST ACCESS PASS',
        benefitsHeading: 'GUEST PRIVILEGES',
        benefitsList: [
          'Verified check-in & property access pass',
          'Complimentary welcome amenity on arrival',
          'Direct WhatsApp concierge & excursion desk',
          'Preferred rates on extended stays & group bookings',
          'Loyalty credits for return bookings & referrals',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'GIFT & STAY VOUCHER',
        certificateIntro: 'This voucher is warmly presented to',
        certificateCitation: `entitling the holder to a hosted stay or experience at ${business}, subject to booking confirmation and availability.`,
        signatoryName: 'General Manager',
        signatoryTitle: business,
        eventTitle: 'Signature Stay & Experience Pass',
        eventDateRange: 'Check-in 14:00 · Check-out 10:00',
        eventVenue: business,
        idPrefix: `${prefixBase}-GST`,
        borderPattern: 'classic',
      };

    default:
      return {
        presetId: 'corporate',
        organizationTagline: 'People · Purpose · Performance',
        idCardHeading: 'STAFF IDENTIFICATION',
        benefitsHeading: 'ACCESS & CLEARANCE',
        benefitsList: [
          'Verified staff access across authorised areas',
          'Company asset & equipment sign-out clearance',
          'Priority support & internal portal access',
          'Official representation during field operations',
          'Instant QR credential verification anytime',
        ],
        verifyUrlLabel: baseVerify,
        certificateHeading: 'CERTIFICATE OF RECOGNITION',
        certificateIntro: 'This is to certify that',
        certificateCitation: `is formally recognised by ${business} for outstanding professionalism, dedication, and service.`,
        signatoryName: 'Managing Director',
        signatoryTitle: business,
        eventTitle: `${settings.currentYear} Team Summit & Briefing`,
        eventDateRange: `Q1 ${settings.currentYear}`,
        eventVenue: `${business} HQ`,
        idPrefix: `${prefixBase}-ID`,
        borderPattern: 'minimal',
      };
  }
}

export function createDefaultCardStudio(settings: WorkspaceSettings): CardStudioState {
  const presetId = resolveCardPresetFromSettings(settings);
  return {
    template: buildPresetTemplate(presetId, settings),
    tiers: DEFAULT_CREDENTIAL_TIERS.map((t) => ({ ...t })),
    automation: {
      autoIssueOnPayment: true,
      autoGenerateCert: true,
      awardLoyaltyPoints: true,
      applyTierDiscount: true,
      sendWelcomeNotice: true,
      defaultValidityDays: 365,
    },
    issued: [],
    sequenceCounter: 1,
  };
}
