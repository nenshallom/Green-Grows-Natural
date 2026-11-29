import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase-server';
import {
  CheckoutFormPayload,
  computeAuthoritativeCart,
  signCheckoutPayload,
  validateCouponServer,
  validateGroupBuyServer,
} from '@/lib/checkout-server';
import { getErrorMessage } from '@/utils/format';

function cleanStr(value: unknown, maxLen = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user || !user.email) {
      return NextResponse.json(
        { error: 'Please log in to proceed with checkout.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      cartItems?: unknown;
      couponCode?: unknown;
      checkoutData?: Record<string, unknown>;
    };

    const rawCheckout = body.checkoutData || {};
    const checkoutData: CheckoutFormPayload = {
      firstName: cleanStr(rawCheckout.firstName, 100),
      lastName: cleanStr(rawCheckout.lastName, 100),
      phone: cleanStr(rawCheckout.phone, 30),
      additionalPhone: cleanStr(rawCheckout.additionalPhone, 30),
      address: cleanStr(rawCheckout.address, 400),
      landmark: cleanStr(rawCheckout.landmark, 200),
      state: cleanStr(rawCheckout.state, 100),
      lga: cleanStr(rawCheckout.lga, 100),
    };

    if (
      !checkoutData.firstName ||
      !checkoutData.lastName ||
      !checkoutData.phone ||
      !checkoutData.address ||
      !checkoutData.state ||
      !checkoutData.lga
    ) {
      return NextResponse.json(
        { error: 'Please complete all required customer and delivery details.' },
        { status: 400 }
      );
    }

    // 1. Compute authoritative prices and verify inventory from DB
    const { items, subtotalNaira } = await computeAuthoritativeCart(body.cartItems);

    // 2. Enforce Group Buy rules server-side
    const groupValidation = await validateGroupBuyServer(
      items.map((i) => ({
        productId: i.product_id,
        quantity: i.quantity,
        purchaseType: i.purchase_type,
      })),
      user.id
    );
    if (!groupValidation.valid) {
      return NextResponse.json(
        { error: groupValidation.error || 'Group buy validation failed.' },
        { status: 400 }
      );
    }

    // 3. Validate promo coupon server-side if provided
    let discountAmount = 0;
    let couponId: string | null = null;
    let couponCode: string | null = null;

    if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
      const couponResult = await validateCouponServer(body.couponCode, subtotalNaira);
      if (!couponResult.isValid || !couponResult.coupon) {
        return NextResponse.json(
          { error: couponResult.error || 'Coupon code is no longer valid.' },
          { status: 400 }
        );
      }
      discountAmount = couponResult.discountAmount;
      couponId = couponResult.coupon.id;
      couponCode = couponResult.coupon.code;
    }

    const finalPayableTotal = Math.max(0, subtotalNaira - discountAmount);
    const expectedAmountKobo = Math.round(finalPayableTotal * 100);

    if (expectedAmountKobo < 10000) {
      return NextResponse.json(
        { error: 'Minimum payable order total is ₦100.' },
        { status: 400 }
      );
    }

    // 4. Generate cryptographically random tracking reference & HMAC-sign payload
    const reference = `GGN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const rpcCartItems = items.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      purchase_type: i.purchase_type,
    }));

    const { encodedPayload, signature } = signCheckoutPayload({
      reference,
      userId: user.id,
      email: user.email,
      expectedAmountKobo,
      subtotalNaira,
      discountAmount,
      couponId,
      couponCode,
      checkoutData,
      cartItems: rpcCartItems,
      issuedAt: Date.now(),
    });

    return NextResponse.json({
      reference,
      amountKobo: expectedAmountKobo,
      email: user.email,
      subtotalNaira,
      discountAmount,
      finalPayableTotal,
      metadata: {
        integrity_payload: encodedPayload,
        integrity_sig: signature,
        custom_fields: [
          { display_name: 'User ID', variable_name: 'user_id', value: user.id },
          { display_name: 'Coupon Code', variable_name: 'coupon_code', value: couponCode || 'None' },
          { display_name: 'Discount Amount', variable_name: 'discount_amount', value: discountAmount },
          { display_name: 'Integrity Payload', variable_name: 'integrity_payload', value: encodedPayload },
          { display_name: 'Integrity Signature', variable_name: 'integrity_sig', value: signature },
        ],
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: getErrorMessage(error, 'Failed to prepare checkout session.') },
      { status: 400 }
    );
  }
}

