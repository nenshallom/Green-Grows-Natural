export type DiscountType = 'percentage' | 'fixed';

export interface StoreCoupon {
  id: string;
  code: string;
  description?: string | null;
  discount_type: DiscountType;
  discount_value: number; // percentage (e.g. 15 for 15%) or fixed amount (e.g. 2000 for ₦2,000)
  min_order_amount: number; // minimum order threshold in NGN (0 for none)
  max_discount_amount?: number | null; // maximum discount cap for percentage (optional)
  usage_limit?: number | null; // maximum total redemption count across all customers (optional)
  used_count: number; // current redemption counter
  is_active: boolean;
  expires_at?: string | null; // ISO timestamp (null for evergreen)
  created_at?: string;
  updated_at?: string;
}
