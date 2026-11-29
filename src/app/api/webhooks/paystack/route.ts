import { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  extractPaystackMetadataField,
  finalizeVerifiedPaystackOrder,
  timingSafeEqualHex,
  verifySignedCheckoutPayload,
} from '@/lib/checkout-server';

export async function POST(req: Request) {
  try {
    // 1. Verify the request signature from Paystack in constant time
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
      return NextResponse.json({ error: 'Missing Paystack Secret Key' }, { status: 500 });
    }

    const body = await req.text();
    const signature = req.headers.get('x-paystack-signature');
    const hash = crypto.createHmac('sha512', secret).update(body).digest('hex');

    if (!timingSafeEqualHex(hash, signature)) {
      return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
    }

    const event = JSON.parse(body) as {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        currency?: string;
        customer?: { email?: string };
        metadata?: Record<string, unknown>;
      };
    };

    // 2. Process Successful Payments
    if (event.event === 'charge.success' && event.data) {
      const data = event.data;
      const reference = data.reference;
      if (!reference) {
        return NextResponse.json({ error: 'Missing reference' }, { status: 400 });
      }

      // Extract and verify server-signed integrity payload from metadata
      const encodedPayload = extractPaystackMetadataField(data.metadata, 'integrity_payload');
      const integritySig = extractPaystackMetadataField(data.metadata, 'integrity_sig');

      const verifiedPayload = verifySignedCheckoutPayload(
        typeof encodedPayload === 'string' ? encodedPayload : undefined,
        typeof integritySig === 'string' ? integritySig : undefined
      );

      if (!verifiedPayload) {
        console.warn(`Webhook rejected unsigned/tampered metadata for reference ${reference}`);
        return NextResponse.json({ error: 'Invalid transaction integrity payload.' }, { status: 400 });
      }

      if (
        data.currency !== 'NGN' ||
        verifiedPayload.reference !== reference ||
        typeof data.amount !== 'number' ||
        data.amount < verifiedPayload.expectedAmountKobo
      ) {
        console.warn(`Webhook rejected amount/reference mismatch for ${reference}`);
        return NextResponse.json({ error: 'Payment amount mismatch.' }, { status: 400 });
      }

      const result = await finalizeVerifiedPaystackOrder({
        reference,
        userId: verifiedPayload.userId,
        email: verifiedPayload.email || data.customer?.email || '',
        checkoutData: verifiedPayload.checkoutData,
        cartItems: verifiedPayload.cartItems,
        couponId: verifiedPayload.couponId,
      });

      return NextResponse.json(
        {
          received: true,
          alreadyProcessed: result.alreadyProcessed,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error('Webhook Error:', error);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}