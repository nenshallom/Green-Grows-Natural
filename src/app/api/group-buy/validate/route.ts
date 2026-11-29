import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase-server';
import { IncomingCartItem, validateGroupBuyServer } from '@/lib/checkout-server';
import { PurchaseType } from '@/types';
import { getErrorMessage } from '@/utils/format';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { cartItems?: unknown };
    if (!Array.isArray(body.cartItems)) {
      return NextResponse.json(
        { valid: false, error: 'Invalid cart payload.' },
        { status: 400 }
      );
    }

    const items: IncomingCartItem[] = body.cartItems
      .filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null)
      .map((i) => ({
        productId: typeof i.productId === 'string' ? i.productId.trim() : '',
        quantity: Number(i.quantity) || 1,
        purchaseType: i.purchaseType as PurchaseType,
      }))
      .filter((i) => i.productId.length > 0);

    const hasGroupBuy = items.some((i) => i.purchaseType === 'group');
    if (!hasGroupBuy) {
      return NextResponse.json({ valid: true });
    }

    const user = await getAuthenticatedUser(req);
    const result = await validateGroupBuyServer(items, user?.id ?? null);

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { valid: false, error: getErrorMessage(error, 'Failed to validate group buy items.') },
      { status: 500 }
    );
  }
}

