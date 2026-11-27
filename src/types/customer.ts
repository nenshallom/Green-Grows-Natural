import { Order } from './order';

export type CustomerSegmentKey =
  | 'vip'
  | 'regular'
  | 'first_timer'
  | 'at_risk'
  | 'dormant'
  | 'lead';

export interface CustomerSegmentConfig {
  key: CustomerSegmentKey;
  label: string;
  shortLabel: string;
  badgeClass: string;
  icon: string;
  description: string;
  recommendedAction: string;
}

export const CUSTOMER_SEGMENTS: Record<CustomerSegmentKey, CustomerSegmentConfig> = {
  vip: {
    key: 'vip',
    label: 'VIP Champion',
    shortLabel: 'VIP',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    icon: '🏆',
    description: 'High LTV (≥ ₦100k) or 6+ orders. Top advocates of the farm.',
    recommendedAction: 'Send VIP Appreciation or exclusive preview drops.',
  },
  regular: {
    key: 'regular',
    label: 'Loyal Regular',
    shortLabel: 'Loyal',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: '🔄',
    description: '2–5 orders, active within the last 30 days.',
    recommendedAction: 'Nurture with weekly fresh produce drops.',
  },
  first_timer: {
    key: 'first_timer',
    label: 'First Timer',
    shortLabel: '1st Order',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: '🌱',
    description: 'Placed 1 order within the last 30 days.',
    recommendedAction: 'Follow up on order satisfaction and provide 2nd order discount.',
  },
  at_risk: {
    key: 'at_risk',
    label: 'At Risk',
    shortLabel: 'At Risk',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: '⚠️',
    description: 'Inactive for 30–60 days. Risk of shopping at open markets.',
    recommendedAction: 'Send Re-engagement WhatsApp with HARVEST10 coupon!',
  },
  dormant: {
    key: 'dormant',
    label: 'Dormant',
    shortLabel: 'Dormant',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: '💤',
    description: 'No orders for > 60 days. Lapsed customer.',
    recommendedAction: 'Send win-back check-in message or high-value offer.',
  },
  lead: {
    key: 'lead',
    label: 'Lead / Prospect',
    shortLabel: 'Lead',
    badgeClass: 'bg-gray-100 text-gray-700 border-gray-200',
    icon: '👤',
    description: 'Registered account with 0 purchases.',
    recommendedAction: 'Send welcome intro with WELCOME1000 discount voucher.',
  },
};

/**
 * Computes RFM segment tailored to Nigerian fresh produce & agro repurchase rhythms
 */
export function computeCustomerSegment(cust: {
  total_orders: number;
  lifetime_value: number;
  last_active_date?: string;
  account_created_at?: string;
}): CustomerSegmentKey {
  if (cust.total_orders === 0) {
    return 'lead';
  }

  if (cust.total_orders >= 6 || cust.lifetime_value >= 100000) {
    return 'vip';
  }

  const activeDateStr = cust.last_active_date || cust.account_created_at || new Date().toISOString();
  const lastActiveMs = new Date(activeDateStr).getTime();
  const nowMs = Date.now();
  const daysSinceActive = Math.max(0, (nowMs - lastActiveMs) / (1000 * 60 * 60 * 24));

  if (daysSinceActive > 60) {
    return 'dormant';
  }

  if (daysSinceActive > 30) {
    return 'at_risk';
  }

  if (cust.total_orders === 1) {
    return 'first_timer';
  }

  return 'regular';
}

export interface CustomerProfile {
  is_registered: boolean;
  account_created_at: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  shipping_address: string;
  state: string;
  lga: string;
  total_orders: number;
  lifetime_value: number;
  last_active_date: string;
  order_history: Order[];
  segment?: CustomerSegmentKey;
  admin_notes?: string;
}
