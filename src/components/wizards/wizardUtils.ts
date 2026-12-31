import {
  createDefaultBillingEngine,
  createDefaultReservationEngine,
} from '../../data/enginesConfig';
import type { BillingEngineState, ReservationEngineState } from '../../types/engines';
import type { OmniGrowData, Sector, StaffRoleKey } from '../../types/omnigrow';

export type ConfigWizardKey =
  | 'events'
  | 'tickets'
  | 'memberships_packages'
  | 'payments'
  | 'fee_engine'
  | 'bookings_engine'
  | 'catalog'
  | 'schedule';

export interface ConfigWizardMeta {
  key: ConfigWizardKey;
  title: string;
  section: 'sell' | 'ops';
  groupLabel: string;
  summary: string;
  durationLabel: string;
  stepsCount: number;
  allowedRoles: StaffRoleKey[];
  targetRolesLabel: string;
}

export function getBillingEngine(data: OmniGrowData): BillingEngineState {
  return (
    data.billingEngine ??
    createDefaultBillingEngine(data.settings.businessName, data.settings.sector, data.settings.country)
  );
}

export function getReservationEngine(data: OmniGrowData): ReservationEngineState {
  return (
    data.reservationEngine ??
    createDefaultReservationEngine(data.settings.sector, data.settings.country)
  );
}

export function getWizardDefinitions(sector: Sector): ConfigWizardMeta[] {
  const isSchool = sector === 'school';
  return [
    {
      key: 'events',
      title: 'Events & packages',
      section: 'sell',
      groupLabel: 'Sell & engage',
      summary:
        'Create event pages with venues, dates, promo codes, approval rules, and one-click share links.',
      durationLabel: '2 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager', 'clerk'],
      targetRolesLabel: isSchool ? 'Owner, Bursar, Front desk' : 'Owner, Manager, Front desk',
    },
    {
      key: 'tickets',
      title: 'Tickets & QR check-in',
      section: 'sell',
      groupLabel: 'Sell & engage',
      summary:
        'Set up General, VIP, or Early Bird tickets, deposits, seating zones, and QR door verification.',
      durationLabel: '2 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager', 'clerk'],
      targetRolesLabel: isSchool ? 'Owner, Bursar, Front desk' : 'Owner, Manager, Front desk',
    },
    {
      key: 'memberships_packages',
      title: 'Memberships & directory',
      section: 'sell',
      groupLabel: 'Sell & engage',
      summary:
        'Configure monthly, annual, or lifetime tiers, certificates, promo codes, and your public Member Directory.',
      durationLabel: '3 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager', 'clerk'],
      targetRolesLabel: isSchool ? 'Owner, Bursar, Front desk' : 'Owner, Manager, Front desk',
    },
    {
      key: 'payments',
      title: 'Payment setup',
      section: 'sell',
      groupLabel: 'Sell & engage',
      summary:
        'Connect bank or Mobile Money details, optional gateways, deposit rules, and launch your One-Page Checkout.',
      durationLabel: '2 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager'],
      targetRolesLabel: isSchool ? 'Owner, Bursar / Admin' : 'Owner, Manager',
    },
    {
      key: 'bookings_engine',
      title: isSchool ? 'Campus bookings & tours' : 'Bookings & reservations',
      section: 'ops',
      groupLabel: 'Operations',
      summary: isSchool
        ? 'Set rooms or tour slots, session durations, capacities, and cancellation notice.'
        : 'Set rooms, chairs, or venues, session durations, deposits, and conflict checks.',
      durationLabel: '3 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager', 'clerk'],
      targetRolesLabel: isSchool ? 'Owner, Bursar, Front desk' : 'Owner, Manager, Front desk',
    },
    {
      key: 'catalog',
      title: isSchool ? 'Classes, fees & items' : 'Services, products & pricing',
      section: 'ops',
      groupLabel: 'Operations',
      summary: isSchool
        ? 'Maintain grades & classes, billable school items (uniforms, transport, levies), and pricing checks.'
        : 'Maintain your offerings, retail products, add-ons, prices, and deposit defaults.',
      durationLabel: '2 min',
      stepsCount: 4,
      allowedRoles: isSchool ? ['owner', 'manager'] : ['owner', 'manager', 'clerk'],
      targetRolesLabel: isSchool ? 'Owner, Bursar / Admin' : 'Owner, Manager, Front desk',
    },
    {
      key: 'schedule',
      title: isSchool ? 'Term, rooms & staff hours' : 'Hours, spaces & team schedule',
      section: 'ops',
      groupLabel: 'Operations',
      summary: isSchool
        ? 'Set the active term, working days and opening hours per room, and slot intervals for bookings.'
        : 'Set opening hours per space, team working days, payout notes, and booking intervals.',
      durationLabel: '2 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager', 'clerk', 'staff'],
      targetRolesLabel: 'All staff groups',
    },
    {
      key: 'fee_engine',
      title: isSchool ? 'Fee engine & billing rules' : 'Billing & tax rules',
      section: 'ops',
      groupLabel: 'Operations',
      summary: isSchool
        ? 'Configure currency, tax rules, termly or monthly fee schedules, discounts, and legal entity.'
        : 'Configure currency, VAT/tax rates, invoice numbering, discount rules, and legal entity.',
      durationLabel: '3 min',
      stepsCount: 4,
      allowedRoles: ['owner', 'manager'],
      targetRolesLabel: isSchool ? 'Owner, Bursar / Admin' : 'Owner, Manager',
    },
  ];
}

export function getWizardReadiness(
  key: ConfigWizardKey,
  data: OmniGrowData
): { done: number; total: number; statusLabel: string } {
  const isSchool = data.settings.sector === 'school';
  const billing = getBillingEngine(data);
  const res = getReservationEngine(data);
  const hasPaymentAccount = Boolean(
    data.settings.payments.bankName ||
      data.settings.payments.accountNumber ||
      data.settings.payments.mobileMoneyNumber ||
      data.settings.payments.gatewayStatus.yoco ||
      data.settings.payments.gatewayStatus.payfast ||
      data.settings.payments.gatewayStatus.onegate ||
      data.settings.payments.gatewayStatus.pawapay
  );

  if (key === 'events') {
    const activePkgs = (res.packages ?? []).filter((p) => p.active).length;
    const eventSvcs = (data.services ?? []).filter((s) => s.fulfillmentKind === 'event').length;
    const checks = [activePkgs > 0, eventSvcs > 0, true, activePkgs > 0 || eventSvcs > 0];
    return {
      done: checks.filter(Boolean).length,
      total: 4,
      statusLabel: `${activePkgs} event${activePkgs === 1 ? '' : 's'} live`,
    };
  }

  if (key === 'tickets') {
    const tiers = (data.services ?? []).filter((s) => s.fulfillmentKind === 'event').length;
    const checks = [tiers > 0, tiers > 0, true, tiers > 0];
    return {
      done: checks.filter(Boolean).length,
      total: 4,
      statusLabel: tiers > 0 ? `${tiers} ticket tier${tiers === 1 ? '' : 's'}` : 'Not set up',
    };
  }

  if (key === 'payments') {
    const hasBank = Boolean(
      data.settings.payments.bankName ||
        data.settings.payments.accountNumber ||
        data.settings.payments.mobileMoneyNumber
    );
    const hasGateway = Object.values(data.settings.payments.gatewayStatus ?? {}).some(Boolean);
    const checks = [hasBank, hasGateway, Boolean(billing.config.invoicePrefix), hasPaymentAccount];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: 4,
      statusLabel: hasPaymentAccount ? `${done}/4 configured` : 'Needs bank info',
    };
  }

  if (key === 'memberships_packages') {
    const activeTiers = (data.membershipTiers ?? []).filter((t) => t.active).length;
    const activePkgs = (res.packages ?? []).filter((p) => p.active).length;
    const checks = [activeTiers > 0, activePkgs > 0, true, activeTiers > 0 || activePkgs > 0];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: checks.length,
      statusLabel: `${activeTiers} tier${activeTiers === 1 ? '' : 's'} · ${activePkgs} package${activePkgs === 1 ? '' : 's'}`,
    };
  }

  if (key === 'fee_engine') {
    const checks = [
      Boolean(billing.config.defaultCurrency && billing.config.invoicePrefix),
      isSchool ? data.feePlans.length > 0 : billing.config.catalog.length > 0,
      hasPaymentAccount || billing.config.discountRules.length > 0,
      Boolean(billing.config.legalEntityName),
    ];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: checks.length,
      statusLabel: done === checks.length ? 'Ready' : `${done}/${checks.length} configured`,
    };
  }

  if (key === 'bookings_engine') {
    const activeResources = res.config.resources.filter((r) => r.active);
    const activeOfferings = res.config.offerings.filter((o) => o.active);
    const checks = [
      Boolean(res.config.slotStepMinutes >= 15),
      activeResources.length > 0,
      activeOfferings.length > 0,
      res.config.cancellationHours >= 0,
    ];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: checks.length,
      statusLabel:
        done === checks.length
          ? `${activeResources.length} resources · ${activeOfferings.length} offerings`
          : `${done}/${checks.length} configured`,
    };
  }

  if (key === 'catalog') {
    const activeItems = (data.services ?? []).filter((s) => !s.archived);
    const serviceCount = activeItems.filter((s) => (s.fulfillmentKind ?? 'service') !== 'product').length;
    const productCount = activeItems.filter((s) => s.fulfillmentKind === 'product').length;
    const checks = [
      isSchool ? data.grades.length > 0 : serviceCount > 0,
      isSchool ? billing.config.catalog.length > 0 : productCount > 0,
      isSchool ? data.feePlans.length > 0 : data.settings.defaultDepositPercent >= 0,
      isSchool ? data.grades.length > 0 : activeItems.some((s) => !s.isDraft),
    ];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: checks.length,
      statusLabel: isSchool
        ? `${data.grades.length} classes · ${billing.config.catalog.length} items`
        : `${serviceCount} service${serviceCount === 1 ? '' : 's'} · ${productCount} product${productCount === 1 ? '' : 's'}`,
    };
  }

  const resourcesWithHours = res.config.resources.filter(
    (r) => r.active && r.workingDays.length > 0 && r.startHour && r.endHour
  );
  const staffWithDays = data.staff.filter((s) => (s.workingDays?.length ?? 0) > 0);
  const checks = [
    resourcesWithHours.length > 0,
    isSchool ? Boolean(data.settings.currentTerm) : staffWithDays.length > 0,
    res.config.slotStepMinutes >= 15,
    resourcesWithHours.length === res.config.resources.filter((r) => r.active).length &&
      resourcesWithHours.length > 0,
  ];
  const done = checks.filter(Boolean).length;
  return {
    done,
    total: checks.length,
    statusLabel: `${resourcesWithHours.length} active schedules`,
  };
}

export const INPUT_CLS =
  'w-full h-10 px-3 text-sm text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]';

export const SELECT_CLS =
  'w-full h-10 px-3 text-sm text-[#0F172A] bg-white border border-[#D0D5DD] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/20 focus:border-[#0F5C4D]';

export const LABEL_CLS = 'block text-xs font-medium text-[#334155] mb-1.5';
