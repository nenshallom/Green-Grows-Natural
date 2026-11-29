import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase-server';
import {
  extractPaystackMetadataField,
  finalizeVerifiedPaystackOrder,
  verifyPaystackTransaction,
  verifySignedCheckoutPayload,
} from '@/lib/checkout-server';
import { getErrorMessage } from '@/utils/format';

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as { reference?: unknown };
    const reference = typeof body.reference === 'string' ? body.reference.trim() : '';

    if (!reference || !/^GGN-[A-Z0-9-]+$/i.test(reference)) {
      return NextResponse.json({ error: 'Invalid payment reference.' }, { status: 400 });
    }

    // 1. Independently verify the transaction with Paystack API
    const tx = await verifyPaystackTransaction(reference);
    if (tx.status !== 'success' || tx.currency !== 'NGN') {
      return NextResponse.json(
        { error: 'Payment has not been confirmed by Paystack.' },
        { status: 402 }
      );
    }

    // 2. Verify HMAC-signed server payload from Paystack metadata
    const encodedPayload = extractPaystackMetadataField(tx.metadata, 'integrity_payload');
    const signature = extractPaystackMetadataField(tx.metadata, 'integrity_sig');

    const verifiedPayload = verifySignedCheckoutPayload(
      typeof encodedPayload === 'string' ? encodedPayload : undefined,
      typeof signature === 'string' ? signature : undefined
    );

    if (!verifiedPayload) {
      return NextResponse.json(
        { error: 'Order integrity verification failed.' },
        { status: 403 }
      );
    }

    // 3. Ensure transaction belongs to the authenticated user & matches reference and amount
    if (verifiedPayload.userId !== user.id || verifiedPayload.reference !== tx.reference) {
      return NextResponse.json(
        { error: 'Transaction reference does not match your checkout session.' },
        { status: 403 }
      );
    }

    if (tx.amount < verifiedPayload.expectedAmountKobo) {
      return NextResponse.json(
        { error: 'Paid amount is less than the verified order total.' },
        { status: 402 }
      );
    }

    // 4. Persist order idempotently via service-role RPC
    const result = await finalizeVerifiedPaystackOrder({
      reference: tx.reference,
      userId: verifiedPayload.userId,
      email: verifiedPayload.email || tx.customer?.email || user.email || '',
      checkoutData: verifiedPayload.checkoutData,
      cartItems: verifiedPayload.cartItems,
      couponId: verifiedPayload.couponId,
    });

    return NextResponse.json({
      success: true,
      reference: tx.reference,
      alreadyProcessed: result.alreadyProcessed,
    });
  } catch (error) {
    console.error('Checkout verify error:', error);
    return NextResponse.json(
      { error: getErrorMessage(error, 'Failed to verify payment.') },
      { status: 500 }
    );
  }
}

