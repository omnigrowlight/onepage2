export const SELLING_SALON_IMAGES = {
  hero: '/src/assets/images/selling_salon_hero_1798737839104.jpg',
  braids: '/src/assets/images/selling_salon_braids_1798737837629.jpg',
  silkPress: '/src/assets/images/selling_salon_silkpress_1798737839042.jpg',
  treatment: '/src/assets/images/selling_salon_treatment_1798737840999.jpg',
} as const;

export const SELLING_TAGLINES = [
  {
    id: 'one-link',
    text: 'Your business in one link.',
    note: 'Clear value proposition for Facebook & TikTok bios',
  },
  {
    id: 'dm-to-paid',
    text: 'From DM to paid.',
    note: 'Speaks directly to WhatsApp & DM sellers',
  },
  {
    id: 'post-share-paid',
    text: 'Post it, share it, get paid.',
    note: 'Action-first hook for social posts and reels',
  },
] as const;

export interface SellingNicheItem {
  id: string;
  name: string;
  status: string;
  summary: string;
  mainButton: string;
  exampleOffer: string;
  featured?: boolean;
}

export const SELLING_NICHES: SellingNicheItem[] = [
  {
    id: 'salons',
    name: 'Salons & independent stylists',
    status: 'Ready-made template',
    summary: 'Show treatments with clear starting prices, collect booking deposits upfront, and reduce no-shows.',
    mainButton: 'Book & pay deposit',
    exampleOffer: 'Knotless braids from R950 · 30% deposit',
    featured: true,
  },
  {
    id: 'caterers',
    name: 'Caterers & bakers',
    status: 'Coming soon',
    summary: 'Planned extras: serving size, flavour or dietary options, notice period, orders per day, and delivery zone fees.',
    mainButton: 'Order platters',
    exampleOffer: 'Breakfast platter (serves 8) from R680',
  },
  {
    id: 'tradespeople',
    name: 'Tradespeople & mobile pros',
    status: 'Coming soon',
    summary: 'Planned extras: call-out fee, customer job photos, quote approval, and deducting the call-out fee from the final bill.',
    mainButton: 'Book a call-out',
    exampleOffer: 'Diagnostic call-out from R450',
  },
  {
    id: 'coaches',
    name: 'Coaches & consultants',
    status: 'Coming soon',
    summary: 'Planned extras: session length, online or in person, meeting link, package sessions remaining, and expiry.',
    mainButton: 'Book session',
    exampleOffer: '1-on-1 coaching session from R650',
  },
  {
    id: 'events',
    name: 'Event organisers',
    status: 'Coming soon',
    summary: 'QR tickets are issued only after payment is confirmed — uploaded proof of payment does not release a ticket until staff verify funds arrived, and pending tickets expire so they do not block capacity.',
    mainButton: 'Reserve tickets',
    exampleOffer: 'Early bird pass from R180',
  },
  {
    id: 'sellers',
    name: 'Small sellers & makers',
    status: 'Coming soon',
    summary: 'Planned extras: variants, stock, drop date, order cut-off, pickup point, and landmark delivery.',
    mainButton: 'Order now',
    exampleOffer: 'Care bundle from R320 · Pickup or delivery',
  },
  {
    id: 'farmers',
    name: 'Farmers & producers',
    status: 'Coming soon',
    summary: 'Planned extras: weight or crate units, harvest dates, bulk minimums, and bus parcel delivery.',
    mainButton: 'Request bulk quote',
    exampleOffer: 'Oranges per bag or crate · Wholesale minimum',
  },
];

export const AFTER_CLICK_STEPS = [
  {
    index: '01',
    title: 'Order lands in OmniGrow',
    detail: 'Every booking, order, or ticket request arrives directly inside your workspace with items, date, delivery choice, and customer notes.',
  },
  {
    index: '02',
    title: 'Customer is saved in CRM',
    detail: 'OmniGrow matches returning buyers by phone number or creates a new profile with privacy consent and a customer portal code.',
  },
  {
    index: '03',
    title: 'Payment & deposit tracked',
    detail: 'Full payments, deposits, and lay-by balances are calculated server-side with EFT, Mobile Money, or card-link references ready to verify.',
  },
  {
    index: '04',
    title: 'Follow-up is prompted',
    detail: 'Buyers get a one-tap WhatsApp proof link after checkout, and staff can follow up and send reminders from inside OmniGrow.',
  },
] as const;

export const PAGE_BLUEPRINT_ORDER = [
  { step: '1', label: 'What you sell, where you serve & "from" price' },
  { step: '2', label: 'One main button: Order, Book or Pay deposit' },
  { step: '3', label: 'A few products or services with photos' },
  { step: '4', label: 'Proof: real work gallery & buyer assurance' },
  { step: '5', label: 'Delivery areas, payment options & WhatsApp contact' },
] as const;

export function pickSalonServiceImage(name: string, index: number): string {
  const lower = name.toLowerCase();
  if (lower.includes('braid') || lower.includes('loc') || lower.includes('twist') || lower.includes('cornrow')) {
    return SELLING_SALON_IMAGES.braids;
  }
  if (lower.includes('silk') || lower.includes('press') || lower.includes('blow') || lower.includes('trim') || lower.includes('cut') || lower.includes('install') || lower.includes('wig')) {
    return SELLING_SALON_IMAGES.silkPress;
  }
  if (lower.includes('treat') || lower.includes('mask') || lower.includes('wash') || lower.includes('serum') || lower.includes('oil') || lower.includes('care') || lower.includes('shampoo') || lower.includes('voucher') || lower.includes('product')) {
    return SELLING_SALON_IMAGES.treatment;
  }
  const cycle = [
    SELLING_SALON_IMAGES.braids,
    SELLING_SALON_IMAGES.silkPress,
    SELLING_SALON_IMAGES.treatment,
  ];
  return cycle[index % cycle.length];
}
