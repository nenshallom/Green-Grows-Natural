import { CartItem, StoreCoupon } from '@/types';

export interface CouponValidationResult {
  isValid: boolean;
  discountAmount: number;
  coupon?: StoreCoupon;
  error?: string;
  successMessage?: string;
}

/**
 * Validates a promo coupon code via the server API against authoritative DB pricing and limits.
 */
export async function validateCoupon(
  rawCode: string,
  subtotalOrItems: number | CartItem[]
): Promise<CouponValidationResult> {
  const code = rawCode.trim().toUpperCase();

  if (!code) {
    return {
      isValid: false,
      discountAmount: 0,
      error: 'Please enter a coupon code.',
    };
  }

  try {
    const payload = Array.isArray(subtotalOrItems)
      ? {
          code,
          cartItems: subtotalOrItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            purchaseType: i.purchaseType,
          })),
        }
      : { code, subtotal: subtotalOrItems };

    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as CouponValidationResult;
    return data;
  } catch {
    return {
      isValid: false,
      discountAmount: 0,
      error: 'Unable to validate coupon right now. Please try again.',
    };
  }
}
