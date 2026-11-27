import { StoreCoupon } from '@/types';

// Default initial coupons (used as graceful fallback and seed templates)
export const DEFAULT_COUPONS: StoreCoupon[] = [
  {
    id: 'coupon-xmas20',
    code: 'XMAS20',
    description: 'Holiday Special: 20% off all produce orders above ₦20,000',
    discount_type: 'percentage',
    discount_value: 20,
    min_order_amount: 20000,
    max_discount_amount: 15000,
    usage_limit: 250,
    used_count: 18,
    is_active: true,
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date().toISOString(),
  },
  {
    id: 'coupon-welcome1000',
    code: 'WELCOME1000',
    description: '₦1,000 off your first farm order above ₦10,000',
    discount_type: 'fixed',
    discount_value: 1000,
    min_order_amount: 10000,
    max_discount_amount: null,
    usage_limit: 500,
    used_count: 94,
    is_active: true,
    expires_at: null, // Evergreen
    created_at: new Date().toISOString(),
  },
  {
    id: 'coupon-harvest10',
    code: 'HARVEST10',
    description: '10% off farm tubers and grains orders above ₦15,000',
    discount_type: 'percentage',
    discount_value: 10,
    min_order_amount: 15000,
    max_discount_amount: 5000,
    usage_limit: 150,
    used_count: 53,
    is_active: true,
    expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date().toISOString(),
  },
];
