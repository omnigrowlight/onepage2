export type BusinessTypeKey =
  | 'salons'
  | 'caterers'
  | 'tradespeople'
  | 'coaches'
  | 'events'
  | 'sellers'
  | 'farmers';

export interface BusinessTypeProfile {
  id: BusinessTypeKey;
  label: string;
  status: 'Ready-made template' | 'Coming soon';
  extras: string[];
  note?: string;
}

export const SHARED_SETTINGS_LIST = [
  'Name and photos',
  'Price (fixed, "from", or quote)',
  'Deposit (percentage or fixed amount)',
  'Payment method (direct or split)',
  'Delivery or service area',
  'Cancellation and refund terms',
  'WhatsApp follow-up messages',
] as const;

export const BUSINESS_TYPE_PROFILES: Record<BusinessTypeKey, BusinessTypeProfile> = {
  salons: {
    id: 'salons',
    label: 'Salons and stylists',
    status: 'Ready-made template',
    extras: ['Duration', 'Stylist', 'Hair length or size', 'Add-ons', 'Buffer time'],
    note: 'Active template with booking deposits and WhatsApp follow-up.',
  },
  caterers: {
    id: 'caterers',
    label: 'Caterers and bakers',
    status: 'Coming soon',
    extras: ['Serving size', 'Flavour or dietary options', 'Notice period', 'Orders per day', 'Delivery zone and fee'],
  },
  tradespeople: {
    id: 'tradespeople',
    label: 'Tradespeople',
    status: 'Coming soon',
    extras: ['Call-out fee', 'Job photos from the customer', 'Quote approval', 'Deduct call-out fee from final bill'],
  },
  coaches: {
    id: 'coaches',
    label: 'Coaches',
    status: 'Coming soon',
    extras: ['Session length', 'Online or in person', 'Meeting link', 'Package sessions remaining', 'Expiry'],
  },
  events: {
    id: 'events',
    label: 'Event organisers',
    status: 'Coming soon',
    extras: ['Ticket types', 'Capacity', 'Sales dates', 'QR check-in', 'Refund rules'],
    note: 'QR tickets are issued only after payment is confirmed. Pending tickets expire automatically so they do not block capacity.',
  },
  sellers: {
    id: 'sellers',
    label: 'Small sellers',
    status: 'Coming soon',
    extras: ['Variants', 'Stock', 'Drop date', 'Order cut-off', 'Pickup point', 'Landmark delivery'],
  },
  farmers: {
    id: 'farmers',
    label: 'Farmers and producers',
    status: 'Coming soon',
    extras: ['Weight or crate units', 'Harvest dates', 'Bulk minimums', 'Bus parcel delivery'],
  },
};

export const BUSINESS_TYPE_ORDER: BusinessTypeKey[] = [
  'salons',
  'caterers',
  'tradespeople',
  'coaches',
  'events',
  'sellers',
  'farmers',
];

export const DEFAULT_PENDING_TICKET_HOLD_HOURS = 24;
