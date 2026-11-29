import { NextResponse } from 'next/server';
import { computeAuthoritativeCart, validateCouponServer } from '@/lib/checkout-server';
import { getErrorMessage } from '@/utils/format';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      code?: unknown;
      cartItems?: unknown;
      subtotal?: unknown;
    };

    const rawCode = typeof body.code === 'string' ? body.code : '';
    let orderSubtotal = 0;

    if (Array.isArray(body.cartItems) && body.cartItems.length > 0) {
      const { subtotalNaira } = await computeAuthoritativeCart(body.cartItems);
      orderSubtotal = subtotalNaira;
    } else if (typeof body.subtotal === 'number' && Number.isFinite(body.subtotal) && body.subtotal >= 0) {
      orderSubtotal = body.subtotal;
    }

    const result = await validateCouponServer(rawCode, orderSubtotal);

    if (!result.isValid || !result.coupon) {
      return NextResponse.json(
        {
          isValid: false,
          discountAmount: 0,
          error: result.error || 'Invalid coupon code.',
        },
        { status: 200 }
      );
    }

    // Return sanitized coupon metadata for UI display
    return NextResponse.json({
      isValid: true,
      discountAmount: result.discountAmount,
      successMessage: result.successMessage,
      coupon: {
        id: result.coupon.id,
        code: result.coupon.code,
        description: result.coupon.description,
        discount_type: result.coupon.discount_type,
        discount_value: result.coupon.discount_value,
        min_order_amount: result.coupon.min_order_amount,
        max_discount_amount: result.coupon.max_discount_amount,
        used_count: result.coupon.used_count,
        is_active: result.coupon.is_active,
        expires_at: result.coupon.expires_at,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        isValid: false,
        discountAmount: 0,
        error: getErrorMessage(error, 'Unable to validate coupon.'),
      },
      { status: 400 }
    );
  }
}

