import { supabase } from '@/lib/supabase';
import { StoreCoupon } from '@/types';
import { DEFAULT_COUPONS } from '@/config/defaultCoupons';
import { formatNaira } from '@/utils/format';

export interface CouponValidationResult {
  isValid: boolean;
  discountAmount: number;
  coupon?: StoreCoupon;
  error?: string;
  successMessage?: string;
}

/**
 * Validates a promo coupon code against active rules, thresholds, and limits.
 */
export async function validateCoupon(
  rawCode: string,
  orderSubtotal: number
): Promise<CouponValidationResult> {
  const code = rawCode.trim().toUpperCase();

  if (!code) {
    return {
      isValid: false,
      discountAmount: 0,
      error: 'Please enter a coupon code.',
    };
  }

  let matchedCoupon: StoreCoupon | null = null;

  try {
    // 1. Try querying Supabase store_coupons table
    const { data, error } = await supabase
      .from('store_coupons')
      .select('*')
      .eq('code', code)
      .eq('is_active', true)
      .maybeSingle();

    if (!error && data) {
      matchedCoupon = data as StoreCoupon;
    }
  } catch {
    // Supabase query failed, fall through to fallback
  }

  // 2. Fallback to localStorage or default seed coupons
  if (!matchedCoupon && typeof window !== 'undefined') {
    const saved = localStorage.getItem('ggn_admin_coupons');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const found = parsed.find(
            (c: StoreCoupon) => c.code.toUpperCase() === code && c.is_active
          );
          if (found) matchedCoupon = found;
        }
      } catch {
        // ignore JSON parse error
      }
    }
  }

  // 3. Check default templates if still not found
  if (!matchedCoupon) {
    const defaultFound = DEFAULT_COUPONS.find(
      (c) => c.code.toUpperCase() === code && c.is_active
    );
    if (defaultFound) {
      matchedCoupon = defaultFound;
    }
  }

  // 4. If no matching active coupon found
  if (!matchedCoupon) {
    return {
      isValid: false,
      discountAmount: 0,
      error: `Coupon "${code}" is invalid or does not exist.`,
    };
  }

  // 5. Expiration check
  if (matchedCoupon.expires_at) {
    const expiryTime = new Date(matchedCoupon.expires_at).getTime();
    if (expiryTime <= Date.now()) {
      return {
        isValid: false,
        discountAmount: 0,
        error: `Coupon "${code}" expired on ${new Date(matchedCoupon.expires_at).toLocaleDateString()}.`,
      };
    }
  }

  // 6. Usage cap check
  if (
    matchedCoupon.usage_limit !== null &&
    matchedCoupon.usage_limit !== undefined &&
    matchedCoupon.used_count >= matchedCoupon.usage_limit
  ) {
    return {
      isValid: false,
      discountAmount: 0,
      error: `Coupon "${code}" has reached its maximum redemption limit.`,
    };
  }

  // 7. Minimum spend requirement check
  if (
    matchedCoupon.min_order_amount &&
    orderSubtotal < matchedCoupon.min_order_amount
  ) {
    const diff = matchedCoupon.min_order_amount - orderSubtotal;
    return {
      isValid: false,
      discountAmount: 0,
      error: `Minimum order of ${formatNaira(matchedCoupon.min_order_amount)} required for "${code}". Add ${formatNaira(diff)} more produce to qualify!`,
    };
  }

  // 8. Calculate Discount Value
  let discount = 0;
  if (matchedCoupon.discount_type === 'percentage') {
    discount = (orderSubtotal * matchedCoupon.discount_value) / 100;
    if (
      matchedCoupon.max_discount_amount &&
      discount > matchedCoupon.max_discount_amount
    ) {
      discount = matchedCoupon.max_discount_amount;
    }
  } else {
    // Fixed amount off
    discount = Math.min(matchedCoupon.discount_value, orderSubtotal);
  }

  // Round discount to whole integer
  discount = Math.round(discount);

  const discountSummary =
    matchedCoupon.discount_type === 'percentage'
      ? `${matchedCoupon.discount_value}% off (-${formatNaira(discount)})`
      : `-${formatNaira(discount)} off`;

  return {
    isValid: true,
    discountAmount: discount,
    coupon: matchedCoupon,
    successMessage: `Coupon "${code}" applied! You save ${discountSummary}.`,
  };
}

/**
 * Increment the coupon usage count after successful order placement
 */
export async function recordCouponUsage(couponId: string, currentCount: number) {
  try {
    // Try updating Supabase
    await supabase
      .from('store_coupons')
      .update({
        used_count: currentCount + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', couponId);
  } catch {
    // Fallback to updating localStorage
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ggn_admin_coupons');
      if (saved) {
        try {
          const list: StoreCoupon[] = JSON.parse(saved);
          const updated = list.map((c) =>
            c.id === couponId ? { ...c, used_count: c.used_count + 1 } : c
          );
          localStorage.setItem('ggn_admin_coupons', JSON.stringify(updated));
        } catch {
          // ignore
        }
      }
    }
  }
}
