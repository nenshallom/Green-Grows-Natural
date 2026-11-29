import { CartItem } from '@/types/cart';
import { FEATURES } from '@/config/features';

export interface CampaignValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Pre-flight validation for group buy items in the user's cart via server API:
 * 1. Checks if the campaign has already reached its threshold.
 * 2. Checks if the current user already occupies a slot in the current active campaign cycle.
 */
export async function validateGroupBuyCart(
  cartItems: CartItem[],
  userId: string | null
): Promise<CampaignValidationResult> {
  const groupBuyItems = cartItems.filter((item) => item.purchaseType === 'group');

  if (groupBuyItems.length === 0) {
    return { valid: true };
  }

  if (!FEATURES.ENABLE_GROUP_BUY) {
    return {
      valid: false,
      error: 'Group buying is temporarily on hold. Please remove group items from your cart to continue.',
    };
  }

  if (!userId) {
    return {
      valid: false,
      error: 'Please log in to proceed with a Group Buy purchase.',
    };
  }

  const res = await fetch('/api/group-buy/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cartItems: groupBuyItems.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        purchaseType: i.purchaseType,
      })),
    }),
  });

  const data = (await res.json()) as CampaignValidationResult;
  return data;
}
