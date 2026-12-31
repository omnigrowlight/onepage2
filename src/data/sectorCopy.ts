import type { WorkspaceSettings } from '../types/omnigrow';

export interface SectorCopy {
  categoryKey: string;
  isSchool: boolean;
  isMultiDayDefault: boolean;
  supportsRoomsOrResources: boolean;
  // Core nouns
  customerLabel: string; // e.g. Guest, Traveller, Client, Patient, Guardian, Attendee
  customerLabelPlural: string;
  recordLabel: string; // e.g. Stay, Booking, Appointment, Departure, Enrolment
  offeringLabel: string; // e.g. Room / Package, Tour / Transfer, Service, Ticket Tier
  resourceLabel: string; // e.g. Room / Suite, Vehicle / Guide, Staff / Chair, Venue
  resourcePlural: string;
  // Date & multi-day terminology
  startDateLabel: string; // Check-in date, Departure date, Start date, Date
  endDateLabel: string; // Check-out date, Return date, End date
  durationUnitSingular: string; // night, day, session
  durationUnitPlural: string; // nights, days, sessions
  // Forms & AI upload box (dynamic per sector!)
  formHeaderEyebrow: string;
  formTitle: string;
  formSubtitle: string;
  publicFormSubtitle: string;
  aiUploadTitle: string;
  aiUploadDescription: string;
  aiUploadDocLabel: string;
  aiUploadDocCategory: string;
  aiUploadHint: 'auto' | 'report_card' | 'id_document' | 'salon_consent';
  customerNamePlaceholder: string;
  notesPlaceholder: string;
  submitLabel: string;
  newBookingButtonLabel: string;
  confirmHeadingPrefix: string; // "Stay reserved for", "Slot reserved for", etc.
  anotherBookingLabel: string;
  depositNoticeLabel: string;
  receiptOfferingResourceLabel: string;
  whatsAppBookingWord: string;
  // Portal labels
  portalName: string; // "Guest & customer portal", "Parent & guardian portal", etc.
  staffPortalName: string; // "Host & team portal", "Stylist & chair-renter portal", etc.
  topBarPreviewFormLabel: string;
  setupMenuLabel: string;
  emptySlotHint: string;
  scheduleHeading: string;
  scheduleSubheading: string;
  // Form designer presets
  docCategories: string[];
  formDesignerSubtitlePlaceholder: string;
  formDesignerAiDesc: string;
  formDesignerNotesLabel: string;
  formDesignerNotesDesc: string;
  formDesignerCustomLabelPlaceholder: string;
  // Sidebar & submission summary
  submissionSummaryItems: [string, string, string];
  // Dynamic booking modes & portal phrasing
  recordLabelPlural?: string;
  bookingModeLabels?: { single: string; multi_day: string; group: string };
  preferSlotGrid?: boolean;
  timeFieldLabel?: string;
  portalActionSummary?: string;
  portalFeatureScheduleDesc?: string;
}

export function getBookingModeLabels(copy: SectorCopy): {
  single: string;
  multi_day: string;
  group: string;
} {
  return (
    copy.bookingModeLabels ?? {
      single: 'Single booking',
      multi_day: `Multi-${copy.durationUnitSingular}`,
      group: 'Group booking',
    }
  );
}

export function getRecordLabelPlural(copy: SectorCopy): string {
  if (copy.recordLabelPlural) return copy.recordLabelPlural;
  return copy.scheduleHeading.toLowerCase();
}

export function getPipelineStageLabels(copy: SectorCopy): Record<'booked' | 'confirmed' | 'visited' | 'rebook', string> {
  switch (copy.categoryKey) {
    case 'events_ticketing':
      return {
        booked: 'Registered',
        confirmed: 'Confirmed',
        visited: 'Checked in',
        rebook: 'Follow-up',
      };
    case 'bnb':
      return {
        booked: 'Reserved',
        confirmed: 'Confirmed',
        visited: 'Checked in',
        rebook: 'Checked out',
      };
    case 'travel':
      return {
        booked: 'Booked',
        confirmed: 'Confirmed',
        visited: 'Departed',
        rebook: 'Completed',
      };
    case 'clinic':
      return {
        booked: 'Booked',
        confirmed: 'Confirmed',
        visited: 'Seen',
        rebook: 'Follow-up',
      };
    case 'ngo':
      return {
        booked: 'Registered',
        confirmed: 'Confirmed',
        visited: 'Attended',
        rebook: 'Follow-up',
      };
    default:
      return {
        booked: 'Booked',
        confirmed: 'Confirmed',
        visited: 'Visited',
        rebook: 'Rebook',
      };
  }
}

function pluralizeSingle(word: string): string {
  const w = word.trim();
  if (!w) return 'Items';
  if (w.endsWith('s')) return w;
  if (w.endsWith('y') && !/[aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

function pluralize(word: string): string {
  const w = word.trim();
  if (!w) return 'Items';
  if (w.includes(' / ')) {
    return w
      .split(' / ')
      .map((part) => pluralizeSingle(part))
      .join(' / ');
  }
  return pluralizeSingle(w);
}

export function getSectorCopy(settings: WorkspaceSettings): SectorCopy {
  const rawCat = (settings.sectorTemplateCategory ?? '').toLowerCase().trim();
  const tplName = (settings.sectorTemplateName ?? '').trim();
  const term = settings.sectorTemplateTerminology;
  const isSchool = settings.sector === 'school';
  const bizLower = (settings.businessName ?? '').toLowerCase();

  // Detect hospitality/lodge even if a tenant name clearly indicates it without a template category set
  const inferredBnb =
    rawCat === 'bnb' ||
    rawCat === 'hospitality' ||
    rawCat === 'hotel' ||
    rawCat === 'lodge' ||
    /lodge|hotel|guesthouse|guest house|bnb|b&b|villa|chalet|resort|inn\b|cottage/i.test(tplName) ||
    (!isSchool && /lodge|hotel|guesthouse|bnb|villa|chalet|resort|inn\b|cottage/i.test(bizLower));

  if (inferredBnb) {
    const customer = term?.customerLabel || 'Guest';
    const resource = term?.resourceLabel || 'Room / Suite';
    const offering = term?.offeringLabel || 'Room Rate / Package';
    const booking = term?.bookingLabel || 'Stay';
    return {
      categoryKey: 'bnb',
      isSchool: false,
      isMultiDayDefault: true,
      supportsRoomsOrResources: true,
      customerLabel: customer,
      customerLabelPlural: pluralize(customer),
      recordLabel: booking,
      offeringLabel: offering,
      resourceLabel: resource,
      resourcePlural: pluralize(resource),
      startDateLabel: 'Check-in date',
      endDateLabel: 'Check-out date',
      durationUnitSingular: 'night',
      durationUnitPlural: 'nights',
      formHeaderEyebrow: `Online reservations · ${tplName || 'Hospitality & Lodge'}`,
      formTitle: `${customer} booking form`,
      formSubtitle:
        'Book single or multi-night stays, group rooms, and upload guest IDs or confirmations linked directly into your CRM and folios.',
      publicFormSubtitle: 'Online stay & group booking form',
      aiUploadTitle: 'Upload ID / passport or booking confirmation with AI (optional)',
      aiUploadDescription:
        'Scans guest ID, passport, or confirmation vouchers to auto-fill check-in details and archives files securely in Docs & signing.',
      aiUploadDocLabel: 'Guest ID / booking doc',
      aiUploadDocCategory: 'Guest Registration',
      aiUploadHint: 'id_document',
      customerNamePlaceholder: 'e.g. David Moyo',
      notesPlaceholder: 'e.g. dietary needs, extra bed, breakfast add-on',
      submitLabel: 'Request stay reservation',
      newBookingButtonLabel: 'New reservation',
      confirmHeadingPrefix: 'Reservation received for',
      anotherBookingLabel: 'Make another reservation',
      depositNoticeLabel: 'A reservation deposit secures your room / group booking.',
      receiptOfferingResourceLabel: `${offering} & ${resource}`,
      whatsAppBookingWord: 'stay',
      portalName: 'Guest & customer portal',
      staffPortalName: 'Host & team portal',
      topBarPreviewFormLabel: 'Preview guest form',
      setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'Property setup',
      emptySlotHint: 'Pick another check-in date or room/host.',
      scheduleHeading: 'Stays & bookings',
      scheduleSubheading: `${resource} schedule`,
      docCategories: ['Guest Registration', 'ID / Passport', 'Booking Voucher', 'Indemnity / Rules', 'Other'],
      formDesignerSubtitlePlaceholder: 'Select check-in/out dates, room type, guests, or upload ID for fast check-in.',
      formDesignerAiDesc: 'Scan guest IDs, passports, or booking vouchers to auto-fill check-in details.',
      formDesignerNotesLabel: 'Stay & guest notes',
      formDesignerNotesDesc: 'ETA, dietary preferences, cot/extra bed, or special requests.',
      formDesignerCustomLabelPlaceholder: 'e.g. Airport pickup needed?',
      submissionSummaryItems: [
        `${customer} profile (phone-matched, no silent merge)`,
        `Linked ${booking.toLowerCase()} record with dates & group size`,
        'Uploaded IDs, vouchers & waivers filed into Docs & signing',
      ],
      recordLabelPlural: 'stays',
      bookingModeLabels: {
        single: 'Single night',
        multi_day: 'Multi-night stay',
        group: 'Group / rooms',
      },
      preferSlotGrid: false,
      timeFieldLabel: 'Check-in time',
      portalActionSummary: 'book new stays, update check-in dates, download receipts, upload IDs, or e-sign agreements anytime.',
      portalFeatureScheduleDesc: 'Reserve single nights, multi-night stays, or group rooms and request date changes without waiting.',
    };
  }

  if (rawCat === 'travel' || /travel|tour|safari|agency|charter/i.test(tplName)) {
    const customer = term?.customerLabel || 'Traveller';
    const resource = term?.resourceLabel || 'Vehicle / Guide';
    const offering = term?.offeringLabel || 'Tour / Transfer';
    const booking = term?.bookingLabel || 'Departure';
    return {
      categoryKey: 'travel',
      isSchool: false,
      isMultiDayDefault: true,
      supportsRoomsOrResources: true,
      customerLabel: customer,
      customerLabelPlural: pluralize(customer),
      recordLabel: booking,
      offeringLabel: offering,
      resourceLabel: resource,
      resourcePlural: pluralize(resource),
      startDateLabel: 'Departure date',
      endDateLabel: 'Return date',
      durationUnitSingular: 'day',
      durationUnitPlural: 'days',
      formHeaderEyebrow: `Online booking · ${tplName || 'Travel & Tours'}`,
      formTitle: `${customer} booking form`,
      formSubtitle:
        'Book single-day excursions, multi-day itineraries, or group departures with automatic voucher & passport archiving.',
      publicFormSubtitle: 'Online tour & group booking form',
      aiUploadTitle: 'Upload passport / ID or itinerary with AI (optional)',
      aiUploadDescription:
        'Scans passport, visa, or travel vouchers to auto-fill traveller details and archives files in Docs & signing.',
      aiUploadDocLabel: 'Passport / travel doc',
      aiUploadDocCategory: 'Travel Document',
      aiUploadHint: 'id_document',
      customerNamePlaceholder: 'e.g. Sarah Okello',
      notesPlaceholder: 'e.g. pickup point, flight number, dietary or mobility needs',
      submitLabel: 'Reserve departure',
      newBookingButtonLabel: 'New departure',
      confirmHeadingPrefix: 'Booking reserved for',
      anotherBookingLabel: 'Book another trip',
      depositNoticeLabel: 'A deposit secures seats for this departure or group itinerary.',
      receiptOfferingResourceLabel: `${offering} & ${resource}`,
      whatsAppBookingWord: 'trip',
      portalName: 'Traveller portal',
      staffPortalName: 'Guide & fleet portal',
      topBarPreviewFormLabel: 'Preview traveller form',
      setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'Agency setup',
      emptySlotHint: 'Pick another date or vehicle/guide.',
      scheduleHeading: 'Departures & itineraries',
      scheduleSubheading: `${resource} schedule`,
      docCategories: ['Travel Document', 'ID / Passport', 'Indemnity Waiver', 'Itinerary / Voucher', 'Other'],
      formDesignerSubtitlePlaceholder: 'Pick your tour, dates, group size, and pickup preferences.',
      formDesignerAiDesc: 'Scan passports, IDs, or travel vouchers to auto-fill traveller details.',
      formDesignerNotesLabel: 'Trip & pickup notes',
      formDesignerNotesDesc: 'Hotel pickup, flight time, allergies, or accessibility needs.',
      formDesignerCustomLabelPlaceholder: 'e.g. Flight number / pickup hotel',
      submissionSummaryItems: [
        `${customer} profile (phone-matched, no silent merge)`,
        `${booking} reservation with travel dates & group count`,
        'Uploaded passports, visas & indemnities filed in Docs & signing',
      ],
      recordLabelPlural: 'departures',
      bookingModeLabels: {
        single: 'Day tour',
        multi_day: 'Multi-day trip',
        group: 'Group departure',
      },
      preferSlotGrid: false,
      timeFieldLabel: 'Departure / pickup time',
      portalActionSummary: 'book new tours, check itineraries, download vouchers, upload passports, or e-sign waivers anytime.',
      portalFeatureScheduleDesc: 'Reserve day tours, multi-day itineraries, or group departures and request date updates online.',
    };
  }

  if (rawCat === 'events_ticketing' || /event|ticket|conference|venue|festival/i.test(tplName)) {
    const customer = term?.customerLabel || 'Attendee';
    const resource = term?.resourceLabel || 'Venue / Stage';
    const offering = term?.offeringLabel || 'Ticket / Package';
    const booking = term?.bookingLabel || 'Pass / Booking';
    return {
      categoryKey: 'events_ticketing',
      isSchool: false,
      isMultiDayDefault: false,
      supportsRoomsOrResources: true,
      customerLabel: customer,
      customerLabelPlural: pluralize(customer),
      recordLabel: booking,
      offeringLabel: offering,
      resourceLabel: resource,
      resourcePlural: pluralize(resource),
      startDateLabel: 'Event start date',
      endDateLabel: 'Event end date',
      durationUnitSingular: 'day',
      durationUnitPlural: 'days',
      formHeaderEyebrow: `Registration · ${tplName || 'Events & Ticketing'}`,
      formTitle: 'Event registration & group booking',
      formSubtitle:
        'Register individual passes, multi-day event bookings, or group tables linked directly to CRM, invoicing, and QR passes.',
      publicFormSubtitle: 'Online registration & ticket request',
      aiUploadTitle: 'Upload ticket voucher, ID, or brief with AI (optional)',
      aiUploadDescription:
        'Scans sponsor briefs, ID cards, or confirmation slips to auto-fill attendee details and archives files in Docs & signing.',
      aiUploadDocLabel: 'Event document',
      aiUploadDocCategory: 'Event Registration',
      aiUploadHint: 'auto',
      customerNamePlaceholder: 'e.g. Sipho Khumalo',
      notesPlaceholder: 'e.g. seating preference, dietary requirements, AV/booth setup',
      submitLabel: 'Confirm registration',
      newBookingButtonLabel: 'New registration',
      confirmHeadingPrefix: 'Registration received for',
      anotherBookingLabel: 'Register another guest/group',
      depositNoticeLabel: 'A deposit or full payment secures your tickets or venue slot.',
      receiptOfferingResourceLabel: `${offering} & ${resource}`,
      whatsAppBookingWord: 'registration',
      portalName: 'Attendee & customer portal',
      staffPortalName: 'Crew & vendor portal',
      topBarPreviewFormLabel: 'Preview registration form',
      setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'Event setup',
      emptySlotHint: 'Pick another date or venue.',
      scheduleHeading: 'Event schedule',
      scheduleSubheading: `${resource} schedule`,
      docCategories: ['Event Registration', 'Sponsor Brief', 'ID / Pass', 'Safety Waiver', 'Other'],
      formDesignerSubtitlePlaceholder: 'Select ticket tier, dates, and group size.',
      formDesignerAiDesc: 'Scan vouchers, IDs, or sponsor briefs to pre-fill attendee details.',
      formDesignerNotesLabel: 'Event / dietary notes',
      formDesignerNotesDesc: 'Seating, catering, accessibility, or sponsor branding notes.',
      formDesignerCustomLabelPlaceholder: 'e.g. Company name / dietary notes',
      submissionSummaryItems: [
        `${customer} record (phone-matched, no silent merge)`,
        `${booking} reservation with dates & attendee count`,
        'Uploaded briefs, IDs & waivers filed in Docs & signing',
      ],
      recordLabelPlural: 'registrations',
      bookingModeLabels: {
        single: 'Individual pass',
        multi_day: 'Multi-day event',
        group: 'Group / table',
      },
      preferSlotGrid: false,
      timeFieldLabel: 'Doors open / start time',
      portalActionSummary: 'register new passes, update attendee details, download tickets & receipts, upload briefs, or e-sign waivers anytime.',
      portalFeatureScheduleDesc: 'Reserve individual passes, multi-day events, or group tables and manage registrations without waiting.',
    };
  }

  if (rawCat === 'clinic' || rawCat === 'healthcare' || /clinic|health|medical|dental|therapy|spa|wellness/i.test(tplName)) {
    const customer = term?.customerLabel || 'Patient';
    const resource = term?.resourceLabel || 'Practitioner / Room';
    const offering = term?.offeringLabel || 'Consultation / Treatment';
    const booking = term?.bookingLabel || 'Appointment';
    return {
      categoryKey: 'clinic',
      isSchool: false,
      isMultiDayDefault: false,
      supportsRoomsOrResources: true,
      customerLabel: customer,
      customerLabelPlural: pluralize(customer),
      recordLabel: booking,
      offeringLabel: offering,
      resourceLabel: resource,
      resourcePlural: pluralize(resource),
      startDateLabel: 'Appointment date',
      endDateLabel: 'End date',
      durationUnitSingular: 'day',
      durationUnitPlural: 'days',
      formHeaderEyebrow: `Intake & booking · ${tplName || 'Clinic & Wellness'}`,
      formTitle: `${customer} booking form`,
      formSubtitle:
        'Book consultations, multi-day treatment plans, or family visits and upload referral letters or medical aid cards securely.',
      publicFormSubtitle: 'Online appointment & intake form',
      aiUploadTitle: 'Upload medical aid card, ID, or referral with AI (optional)',
      aiUploadDescription:
        'Scans referral letters, IDs, or medical aid cards to auto-fill intake details and archives files securely in Docs & signing.',
      aiUploadDocLabel: 'Medical / ID upload',
      aiUploadDocCategory: 'Intake / Referral',
      aiUploadHint: 'id_document',
      customerNamePlaceholder: 'e.g. Lerato Molefe',
      notesPlaceholder: 'e.g. reason for visit, allergies, preferred practitioner',
      submitLabel: 'Request appointment',
      newBookingButtonLabel: 'New appointment',
      confirmHeadingPrefix: 'Appointment reserved for',
      anotherBookingLabel: 'Book another visit',
      depositNoticeLabel: 'A booking deposit confirms your appointment slot.',
      receiptOfferingResourceLabel: `${offering} & ${resource}`,
      whatsAppBookingWord: 'appointment',
      portalName: 'Patient & customer portal',
      staffPortalName: 'Practitioner portal',
      topBarPreviewFormLabel: 'Preview patient form',
      setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'Clinic setup',
      emptySlotHint: 'Pick another date or practitioner.',
      scheduleHeading: 'Appointments',
      scheduleSubheading: `${resource} schedule`,
      docCategories: ['Intake / Referral', 'ID / Medical Aid', 'Consent Form', 'Lab / Report', 'Other'],
      formDesignerSubtitlePlaceholder: 'Select your consultation, practitioner, and preferred date.',
      formDesignerAiDesc: 'Scan IDs, referrals, or consent forms to pre-fill patient details.',
      formDesignerNotesLabel: 'Visit notes',
      formDesignerNotesDesc: 'Symptoms, allergies, or accessibility requests.',
      formDesignerCustomLabelPlaceholder: 'e.g. Medical aid scheme / number',
      submissionSummaryItems: [
        `${customer} record (phone-matched, no silent merge)`,
        `${booking} linked to ${resource.toLowerCase()}`,
        'Uploaded referrals & IDs filed in Docs & signing',
      ],
      recordLabelPlural: 'appointments',
      bookingModeLabels: {
        single: 'Single visit',
        multi_day: 'Multi-day plan',
        group: 'Family / group',
      },
      preferSlotGrid: true,
      timeFieldLabel: 'Appointment time',
      portalActionSummary: 'book new appointments, reschedule visits, download receipts, upload referrals, or e-sign consent forms anytime.',
      portalFeatureScheduleDesc: 'Book single visits, multi-day treatment plans, or family appointments and manage date changes online.',
    };
  }

  if (rawCat === 'ngo' || /ngo|non-profit|nonprofit|charity|foundation/i.test(tplName)) {
    const customer = term?.customerLabel || 'Donor / Partner';
    const resource = term?.resourceLabel || 'Field Team / Venue';
    const offering = term?.offeringLabel || 'Program / Tier';
    const booking = term?.bookingLabel || 'Session / Pledge';
    return {
      categoryKey: 'ngo',
      isSchool,
      isMultiDayDefault: false,
      supportsRoomsOrResources: true,
      customerLabel: customer,
      customerLabelPlural: pluralize(customer),
      recordLabel: booking,
      offeringLabel: offering,
      resourceLabel: resource,
      resourcePlural: pluralize(resource),
      startDateLabel: 'Start date',
      endDateLabel: 'End date',
      durationUnitSingular: 'day',
      durationUnitPlural: 'days',
      formHeaderEyebrow: `Intake · ${tplName || 'NGO & Non-Profit'}`,
      formTitle: `${customer} intake form`,
      formSubtitle:
        'Capture donor pledges, workshop registrations, or beneficiary intake with linked consent records and document archiving.',
      publicFormSubtitle: 'Online intake & registration form',
      aiUploadTitle: 'Upload ID, referral letter, or consent form with AI (optional)',
      aiUploadDescription:
        'Scans signed consent, referral, or grant letters to auto-fill details and archives files securely in Docs & signing.',
      aiUploadDocLabel: 'Consent / referral doc',
      aiUploadDocCategory: 'Consent / Compliance',
      aiUploadHint: 'auto',
      customerNamePlaceholder: 'e.g. Grace Nalwoga',
      notesPlaceholder: 'e.g. program interest, dietary needs, accessibility, group notes',
      submitLabel: 'Submit registration',
      newBookingButtonLabel: 'New registration',
      confirmHeadingPrefix: 'Registration received for',
      anotherBookingLabel: 'Submit another record',
      depositNoticeLabel: 'Contribution or pledge details are recorded directly to your account.',
      receiptOfferingResourceLabel: `${offering} & ${resource}`,
      whatsAppBookingWord: 'registration',
      portalName: 'Supporter & customer portal',
      staffPortalName: 'Field team portal',
      topBarPreviewFormLabel: 'Preview intake form',
      setupMenuLabel: 'Organisation setup',
      emptySlotHint: 'Pick another date or venue/team.',
      scheduleHeading: 'Sessions & visits',
      scheduleSubheading: `${resource} schedule`,
      docCategories: ['Consent / Compliance', 'ID / Registration', 'Grant / MOU', 'Receipt', 'Other'],
      formDesignerSubtitlePlaceholder: 'Complete this form or upload a signed consent/referral document.',
      formDesignerAiDesc: 'Scan IDs, consent packs, or grant letters to pre-fill details.',
      formDesignerNotesLabel: 'Notes',
      formDesignerNotesDesc: 'Program notes, group details, or accessibility requests.',
      formDesignerCustomLabelPlaceholder: 'e.g. Organisation / region',
      submissionSummaryItems: [
        `${customer} record (phone-matched, no silent merge)`,
        `Linked ${booking.toLowerCase()} & invoice / receipt draft`,
        'Uploaded consent & referral files archived in Docs & signing',
      ],
      recordLabelPlural: 'registrations',
      bookingModeLabels: {
        single: 'Individual',
        multi_day: 'Multi-day program',
        group: 'Group / team',
      },
      preferSlotGrid: false,
      timeFieldLabel: 'Session start time',
      portalActionSummary: 'register for new sessions, view receipts, upload supporting docs, or e-sign consent forms anytime.',
      portalFeatureScheduleDesc: 'Register individuals, multi-day programs, or team visits and request updates without waiting.',
    };
  }

  if (isSchool) {
    return {
      categoryKey: 'school',
      isSchool: true,
      isMultiDayDefault: false,
      supportsRoomsOrResources: false,
      customerLabel: term?.customerLabel || 'Guardian',
      customerLabelPlural: pluralize(term?.customerLabel || 'Guardian'),
      recordLabel: term?.entityLabel || 'Learner',
      offeringLabel: term?.offeringLabel || 'Fee Plan',
      resourceLabel: term?.resourceLabel || 'Grade / Class',
      resourcePlural: 'Classes',
      startDateLabel: 'Start date',
      endDateLabel: 'End date',
      durationUnitSingular: 'term',
      durationUnitPlural: 'terms',
      formHeaderEyebrow: 'Front-door intake · Enrolment form',
      formTitle: 'Learner enrolment form',
      formSubtitle:
        'Upload a document for AI auto-fill or fill in details — linked directly into CRM, invoices, and Docs.',
      publicFormSubtitle: 'Enrolment form',
      aiUploadTitle: 'Upload document & auto-fill with AI (optional)',
      aiUploadDescription:
        'Snap or upload a birth certificate, ID, or report card (JPG, PNG, WebP, PDF) — also filed automatically in Docs & signing.',
      aiUploadDocLabel: 'Admissions upload',
      aiUploadDocCategory: 'ID / Birth Cert',
      aiUploadHint: 'report_card',
      customerNamePlaceholder: 'e.g. Amahle Ndlovu',
      notesPlaceholder: 'e.g. sibling joining next term, preferred call time',
      submitLabel: 'Submit enrolment & draft invoice',
      newBookingButtonLabel: 'Enrol learner',
      confirmHeadingPrefix: 'Enrolment captured for',
      anotherBookingLabel: 'Enrol another learner',
      depositNoticeLabel: '',
      receiptOfferingResourceLabel: 'Grade & fee plan',
      whatsAppBookingWord: 'enrolment',
      portalName: 'Parent & guardian portal',
      staffPortalName: 'Staff portal',
      topBarPreviewFormLabel: 'Preview parent form',
      setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'School setup',
      emptySlotHint: 'Pick another date.',
      scheduleHeading: 'Schedule',
      scheduleSubheading: 'School calendar',
      docCategories: ['ID / Birth Cert', 'Report Card', 'Enrolment / Consent', 'Expense Receipt', 'Other'],
      formDesignerSubtitlePlaceholder: 'Complete this form or upload a document to pre-fill details automatically.',
      formDesignerAiDesc: 'Lets families/staff scan IDs or report cards to auto-fill.',
      formDesignerNotesLabel: 'Notes',
      formDesignerNotesDesc: 'General admissions notes.',
      formDesignerCustomLabelPlaceholder: 'e.g. Medical aid / allergies',
      submissionSummaryItems: [
        'Guardian contact (phone-matched, never silently merged)',
        'Learner record linked to the guardian',
        'Uploaded documents archived in Docs & signing',
      ],
    };
  }

  // Explicitly detect beauty / hair / salon templates; otherwise generate neutral dynamic copy!
  const isBeautySalon =
    !rawCat ||
    rawCat === 'beauty' ||
    rawCat === 'salon' ||
    /salon|hair|beauty|barber|nail|braid/i.test(tplName);

  if (isBeautySalon) {
    return {
      categoryKey: 'salon',
      isSchool: false,
      isMultiDayDefault: false,
      supportsRoomsOrResources: true,
      customerLabel: term?.customerLabel || 'Client',
      customerLabelPlural: pluralize(term?.customerLabel || 'Client'),
      recordLabel: term?.bookingLabel || 'Booking',
      offeringLabel: term?.offeringLabel || 'Service',
      resourceLabel: term?.resourceLabel || 'Stylist',
      resourcePlural: 'Stylists',
      startDateLabel: 'Date',
      endDateLabel: 'End date',
      durationUnitSingular: 'day',
      durationUnitPlural: 'days',
      formHeaderEyebrow: 'Front-door intake · Booking form',
      formTitle: 'Client booking form',
      formSubtitle:
        'Reserve a single slot, multi-day package, or group booking — or upload a consent slip / inspiration photo linked straight to the client profile.',
      publicFormSubtitle: 'Online booking form',
      aiUploadTitle: 'Upload consent slip or style photo with AI (optional)',
      aiUploadDescription:
        'Scans handwritten waiver/patch-test slips to auto-fill client details and archives files in Docs & signing.',
      aiUploadDocLabel: 'Client upload / slip',
      aiUploadDocCategory: 'Booking Waiver',
      aiUploadHint: 'salon_consent',
      customerNamePlaceholder: 'e.g. Naledi Maseko',
      notesPlaceholder: 'e.g. hair length, nail shade preference, group notes',
      submitLabel: 'Reserve slot',
      newBookingButtonLabel: 'New booking',
      confirmHeadingPrefix: 'Booking reserved for',
      anotherBookingLabel: 'Take another booking',
      depositNoticeLabel: 'A deposit is requested to secure this booking.',
      receiptOfferingResourceLabel: 'Service & team member',
      whatsAppBookingWord: 'booking',
      portalName: 'Customer portal',
      staffPortalName: 'Stylist & chair-renter portal',
      topBarPreviewFormLabel: 'Preview client form',
      setupMenuLabel: 'Salon setup',
      emptySlotHint: 'Pick another date or team member.',
      scheduleHeading: 'Appointments',
      scheduleSubheading: 'Staff schedule',
      docCategories: ['Booking Waiver', 'Inspiration Photo', 'Staff Contract', 'Other'],
      formDesignerSubtitlePlaceholder: 'Choose your service, team member, and date — or attach a reference photo/slip.',
      formDesignerAiDesc: 'Scan handwritten consent slips or attach reference photos.',
      formDesignerNotesLabel: 'Treatment notes',
      formDesignerNotesDesc: 'Length, shade, allergies, or preferences.',
      formDesignerCustomLabelPlaceholder: 'e.g. Hair length / allergy notes',
      submissionSummaryItems: [
        'Client record (matched by phone, no silent merge)',
        'Reserved single, multi-day, or group booking',
        'Uploaded waivers/photos filed straight into Docs & signing',
      ],
      recordLabelPlural: 'bookings',
      bookingModeLabels: {
        single: 'Single slot',
        multi_day: 'Multi-day',
        group: 'Group booking',
      },
      preferSlotGrid: true,
      timeFieldLabel: 'Appointment time',
      portalActionSummary: 'book new appointments, reschedule slots, download receipts, upload reference photos, or e-sign consent slips anytime.',
      portalFeatureScheduleDesc: 'Book single appointments, multi-day packages, or group bookings and request date changes online.',
    };
  }

  // Generic custom sector template fallback — zero salon/school leaks!
  const customer = term?.customerLabel || 'Customer';
  const offering = term?.offeringLabel || 'Service / Package';
  const resource = term?.resourceLabel || 'Team / Resource';
  const booking = term?.bookingLabel || 'Booking';
  return {
    categoryKey: rawCat || 'custom',
    isSchool: false,
    isMultiDayDefault: false,
    supportsRoomsOrResources: true,
    customerLabel: customer,
    customerLabelPlural: pluralize(customer),
    recordLabel: booking,
    offeringLabel: offering,
    resourceLabel: resource,
    resourcePlural: pluralize(resource),
    startDateLabel: 'Start date',
    endDateLabel: 'End date',
    durationUnitSingular: 'day',
    durationUnitPlural: 'days',
    formHeaderEyebrow: `Front-door intake · ${tplName || 'Online booking'}`,
    formTitle: `${customer} ${booking.toLowerCase()} form`,
    formSubtitle: `Reserve a single slot, multi-day ${booking.toLowerCase()}, or group request linked directly to CRM, invoicing, and Docs.`,
    publicFormSubtitle: `Online ${booking.toLowerCase()} form`,
    aiUploadTitle: 'Upload supporting document or ID with AI (optional)',
    aiUploadDescription:
      `Scans IDs, vouchers, or signed forms to auto-fill ${customer.toLowerCase()} details and archives files in Docs & signing.`,
    aiUploadDocLabel: `${customer} document`,
    aiUploadDocCategory: 'Supporting Document',
    aiUploadHint: 'auto',
    customerNamePlaceholder: 'Full name',
    notesPlaceholder: `Special instructions, ${offering.toLowerCase()} preferences, or group requirements`,
    submitLabel: `Submit ${booking.toLowerCase()}`,
    newBookingButtonLabel: `New ${booking.toLowerCase()}`,
    confirmHeadingPrefix: `${booking} received for`,
    anotherBookingLabel: `Create another ${booking.toLowerCase()}`,
    depositNoticeLabel: `A deposit secures this ${booking.toLowerCase()}.`,
    receiptOfferingResourceLabel: `${offering} & ${resource}`,
    whatsAppBookingWord: booking.toLowerCase(),
    portalName: `${customer} portal`,
    staffPortalName: 'Team portal',
    topBarPreviewFormLabel: `Preview ${customer.toLowerCase()} form`,
    setupMenuLabel: tplName ? `${tplName.split('&')[0].trim()} setup` : 'Workspace setup',
    emptySlotHint: `Pick another date or ${resource.toLowerCase()}.`,
    scheduleHeading: pluralize(booking),
    scheduleSubheading: `${resource} schedule`,
    docCategories: ['Supporting Document', 'ID / Registration', 'Signed Waiver', 'Voucher / Receipt', 'Other'],
    formDesignerSubtitlePlaceholder: `Choose your ${offering.toLowerCase()}, dates, and ${resource.toLowerCase()}.`,
    formDesignerAiDesc: `Scan IDs, vouchers, or forms to auto-fill ${customer.toLowerCase()} details.`,
    formDesignerNotesLabel: `${booking} notes`,
    formDesignerNotesDesc: 'Preferences, special instructions, or group details.',
    formDesignerCustomLabelPlaceholder: `e.g. Additional ${booking.toLowerCase()} requirement`,
    submissionSummaryItems: [
      `${customer} record (phone-matched, no silent merge)`,
      `Linked ${booking.toLowerCase()} with dates & group size`,
      'Uploaded files archived straight into Docs & signing',
    ],
    recordLabelPlural: pluralize(booking).toLowerCase(),
    bookingModeLabels: {
      single: 'Single booking',
      multi_day: 'Multi-day',
      group: 'Group booking',
    },
    preferSlotGrid: false,
    timeFieldLabel: 'Preferred start time',
    portalActionSummary: `make new ${pluralize(booking).toLowerCase()}, reschedule dates, download receipts, upload documents, or e-sign agreements anytime.`,
    portalFeatureScheduleDesc: `Reserve single bookings, multi-day sessions, or group requests and manage date changes online.`,
  };
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
}

export function dateRangesOverlap(
  aStart: string,
  aEnd: string | undefined,
  bStart: string,
  bEnd: string | undefined
): boolean {
  const aS = aStart;
  const aE = aEnd && aEnd >= aStart ? aEnd : aStart;
  const bS = bStart;
  const bE = bEnd && bEnd >= bStart ? bEnd : bStart;
  return aS <= bE && bS <= aE;
}
