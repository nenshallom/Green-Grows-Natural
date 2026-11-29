import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { FEATURES } from '@/config/features';
import { DEFAULT_COUPONS } from '@/config/defaultCoupons';
import { Product, PurchaseType, StoreCoupon } from '@/types';
import { formatNaira } from '@/utils/format';

export interface IncomingCartItem {
  productId: string;
  quantity: number;
  purchaseType: PurchaseType;
}

export interface CheckoutFormPayload {
  firstName: string;
  lastName: string;
  phone: string;
  additionalPhone?: string;
  address: string;
  landmark?: string;
  state: string;
  lga: string;
}

export interface AuthoritativeCartItem {
  product_id: string;
  product_name: string;
  quantity: number;
  purchase_type: PurchaseType;
  unit_price: number;
}

export interface SignedCheckoutPayload {
  reference: string;
  userId: string;
  email: string;
  expectedAmountKobo: number;
  subtotalNaira: number;
  discountAmount: number;
  couponId: string | null;
  couponCode: string | null;
  checkoutData: CheckoutFormPayload;
  cartItems: Array<{
    product_id: string;
    quantity: number;
    purchase_type: PurchaseType;
  }>;
  issuedAt: number;
}

const VALID_PURCHASE_TYPES = new Set<PurchaseType>(['standard', 'bulk', 'group']);

function getPaystackSecret(): string {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    throw new Error('Missing server configuration: PAYSTACK_SECRET_KEY is required.');
  }
  return secret;
}

/**
 * Timing-safe string comparison helper for hex/HMAC signatures.
 */
export function timingSafeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs an authoritative server-computed checkout payload so Paystack metadata
 * cannot be forged or altered by a client between prepare and verify/webhook.
 */
export function signCheckoutPayload(payload: SignedCheckoutPayload): {
  encodedPayload: string;
  signature: string;
} {
  const secret = getPaystackSecret();
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('hex');
  return { encodedPayload, signature };
}

/**
 * Verifies and decodes an HMAC-signed checkout payload from Paystack metadata.
 */
export function verifySignedCheckoutPayload(
  encodedPayload: string | undefined,
  signature: string | undefined
): SignedCheckoutPayload | null {
  if (!encodedPayload || !signature) return null;
  const secret = getPaystackSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('hex');

  if (!timingSafeEqualHex(expectedSig, signature)) {
    return null;
  }

  try {
    const decoded = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as SignedCheckoutPayload;
    if (!parsed.reference || !parsed.userId || !Array.isArray(parsed.cartItems)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Sanitizes and validates incoming cart items against authoritative DB product rows.
 * Ignores any client-supplied prices and enforces stock + bulk thresholds.
 */
export async function computeAuthoritativeCart(rawItems: unknown): Promise<{
  items: AuthoritativeCartItem[];
  subtotalNaira: number;
}> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('Your cart is empty.');
  }
  if (rawItems.length > 50) {
    throw new Error('Too many distinct items in cart.');
  }

  const normalized: IncomingCartItem[] = [];
  const seenKeys = new Set<string>();

  for (const raw of rawItems) {
    if (typeof raw !== 'object' || raw === null) {
      throw new Error('Invalid cart item payload.');
    }
    const item = raw as Record<string, unknown>;
    const productId = typeof item.productId === 'string' ? item.productId.trim() : '';
    const purchaseType = item.purchaseType as PurchaseType;
    const rawQty = Number(item.quantity);
    const quantity = Number.isFinite(rawQty) ? Math.floor(rawQty) : 0;

    if (!productId || !VALID_PURCHASE_TYPES.has(purchaseType) || quantity < 1 || quantity > 500) {
      throw new Error('Invalid product or quantity in cart.');
    }

    const key = `${productId}:${purchaseType}`;
    if (seenKeys.has(key)) {
      throw new Error('Duplicate product entry in cart.');
    }
    seenKeys.add(key);

    if (purchaseType === 'group' && quantity !== 1) {
      throw new Error('Group buy purchases are strictly limited to 1 slot per product.');
    }

    normalized.push({ productId, quantity, purchaseType });
  }

  const productIds = Array.from(new Set(normalized.map((i) => i.productId)));
  const { data: products, error } = await supabaseAdmin
    .from('products')
    .select('*')
    .in('id', productIds);

  if (error) {
    throw new Error('Unable to verify product catalog pricing.');
  }

  const productMap = new Map<string, Product>();
  (products || []).forEach((p) => productMap.set(p.id, p as Product));

  const authoritativeItems: AuthoritativeCartItem[] = [];
  let subtotalNaira = 0;

  for (const item of normalized) {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new Error('One or more products in your cart are no longer available.');
    }

    if ((product.stock_quantity ?? 0) < item.quantity) {
      throw new Error(
        `Insufficient stock for "${product.name}". Only ${product.stock_quantity ?? 0} available.`
      );
    }

    let unitPrice = Number(product.price_per_unit);
    let effectiveType: PurchaseType = item.purchaseType;

    if (item.purchaseType === 'group') {
      if (!FEATURES.ENABLE_GROUP_BUY || !product.is_group_buy_enabled) {
        throw new Error(`Group buying is currently unavailable for "${product.name}".`);
      }
      unitPrice = Number(product.group_buy_price ?? product.price_per_unit);
    } else if (item.purchaseType === 'bulk') {
      const bulkMin = product.bulk_threshold || 0;
      if (
        product.is_bulk_buy_enabled &&
        bulkMin > 0 &&
        item.quantity >= bulkMin &&
        product.bulk_buy_price != null
      ) {
        unitPrice = Number(product.bulk_buy_price);
      } else {
        // Fallback to standard pricing if bulk criteria aren't met
        effectiveType = 'standard';
        unitPrice = Number(product.price_per_unit);
      }
    }

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid pricing configuration for "${product.name}".`);
    }

    subtotalNaira += unitPrice * item.quantity;
    authoritativeItems.push({
      product_id: product.id,
      product_name: product.name,
      quantity: item.quantity,
      purchase_type: effectiveType,
      unit_price: unitPrice,
    });
  }

  return {
    items: authoritativeItems,
    subtotalNaira: Math.round(subtotalNaira),
  };
}

interface JoinedOrder {
  user_id?: string;
  created_at?: string;
}

interface GroupOrderItemRow {
  order_id: string;
  orders: JoinedOrder | JoinedOrder[] | null;
}

function extractJoinedOrderDate(orders: JoinedOrder | JoinedOrder[] | null): number {
  if (!orders) return 0;
  if (Array.isArray(orders)) {
    return orders[0]?.created_at ? new Date(orders[0].created_at).getTime() : 0;
  }
  return orders.created_at ? new Date(orders.created_at).getTime() : 0;
}

function extractJoinedUserId(orders: JoinedOrder | JoinedOrder[] | null): string | null {
  if (!orders) return null;
  if (Array.isArray(orders)) {
    return orders[0]?.user_id ?? null;
  }
  return orders.user_id ?? null;
}

/**
 * Authoritative server-side Group Buy validation using supabaseAdmin
 * so customer browsers never need cross-user read access on orders.
 */
export async function validateGroupBuyServer(
  items: IncomingCartItem[],
  userId: string | null
): Promise<{ valid: boolean; error?: string }> {
  const groupItems = items.filter((i) => i.purchaseType === 'group');
  if (groupItems.length === 0) {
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

  const groupProductIds = groupItems.map((i) => i.productId);
  const { data: productsData, error: productsError } = await supabaseAdmin
    .from('products')
    .select('id, name, current_group_buyers, group_threshold, is_group_buy_enabled')
    .in('id', groupProductIds);

  if (productsError) {
    throw productsError;
  }

  for (const product of productsData || []) {
    if (!product.is_group_buy_enabled) {
      return {
        valid: false,
        error: `Group buying is not active for "${product.name}".`,
      };
    }

    const threshold = product.group_threshold || 1;
    const currentBuyers = product.current_group_buyers || 0;

    if (currentBuyers >= threshold) {
      return {
        valid: false,
        error: `The campaign for "${product.name}" is already full (${threshold}/${threshold}). Please remove it from your cart to continue.`,
      };
    }

    if (currentBuyers > 0) {
      const { data: allGroupItems, error: itemsError } = await supabaseAdmin
        .from('order_items')
        .select('order_id, orders(user_id, created_at)')
        .eq('product_id', product.id)
        .eq('purchase_type', 'group');

      if (itemsError) throw itemsError;

      if (allGroupItems && allGroupItems.length > 0) {
        const typedItems = allGroupItems as unknown as GroupOrderItemRow[];
        const sortedItems = [...typedItems].sort(
          (a, b) => extractJoinedOrderDate(b.orders) - extractJoinedOrderDate(a.orders)
        );
        const currentBatch = sortedItems.slice(0, currentBuyers);
        const alreadyJoined = currentBatch.some(
          (row) => extractJoinedUserId(row.orders) === userId
        );

        if (alreadyJoined) {
          return {
            valid: false,
            error: `You are already a participant in the current active campaign for "${product.name}". The limit is 1 slot per customer until the campaign completes and restarts.`,
          };
        }
      }
    }
  }

  return { valid: true };
}

/**
 * Authoritative server-side coupon lookup and calculation.
 * Never reads client localStorage. Falls back to DEFAULT_COUPONS only if
 * store_coupons table is empty or not yet created.
 */
export async function validateCouponServer(
  rawCode: string,
  orderSubtotal: number
): Promise<{
  isValid: boolean;
  discountAmount: number;
  coupon?: StoreCoupon;
  error?: string;
  successMessage?: string;
}> {
  const code = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  if (!code) {
    return { isValid: false, discountAmount: 0, error: 'Please enter a coupon code.' };
  }

  let matchedCoupon: StoreCoupon | null = null;
  let tableHasRows = false;

  try {
    const { count, error: countErr } = await supabaseAdmin
      .from('store_coupons')
      .select('id', { count: 'exact', head: true });

    if (!countErr && typeof count === 'number' && count > 0) {
      tableHasRows = true;
    }

    const { data, error } = await supabaseAdmin
      .from('store_coupons')
      .select('*')
      .eq('code', code)
      .maybeSingle();

    if (!error && data) {
      matchedCoupon = data as StoreCoupon;
    }
  } catch {
    // Table not migrated yet
  }

  // Only fall back to DEFAULT_COUPONS if the DB table has no seeded rows yet
  if (!matchedCoupon && !tableHasRows) {
    const defaultFound = DEFAULT_COUPONS.find((c) => c.code.toUpperCase() === code);
    if (defaultFound) {
      matchedCoupon = defaultFound;
    }
  }

  if (!matchedCoupon || !matchedCoupon.is_active) {
    return {
      isValid: false,
      discountAmount: 0,
      error: `Coupon "${code}" is invalid or no longer active.`,
    };
  }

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

  if (matchedCoupon.min_order_amount && orderSubtotal < matchedCoupon.min_order_amount) {
    const diff = matchedCoupon.min_order_amount - orderSubtotal;
    return {
      isValid: false,
      discountAmount: 0,
      error: `Minimum order of ${formatNaira(matchedCoupon.min_order_amount)} required for "${code}". Add ${formatNaira(diff)} more produce to qualify!`,
    };
  }

  let discount = 0;
  if (matchedCoupon.discount_type === 'percentage') {
    discount = (orderSubtotal * matchedCoupon.discount_value) / 100;
    if (matchedCoupon.max_discount_amount && discount > matchedCoupon.max_discount_amount) {
      discount = matchedCoupon.max_discount_amount;
    }
  } else {
    discount = Math.min(matchedCoupon.discount_value, orderSubtotal);
  }

  discount = Math.max(0, Math.round(discount));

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
 * Verifies a Paystack transaction directly with Paystack's REST API.
 */
export async function verifyPaystackTransaction(reference: string): Promise<{
  status: string;
  amount: number;
  currency: string;
  reference: string;
  customer?: { email?: string };
  metadata?: Record<string, unknown>;
}> {
  const secret = getPaystackSecret();
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secret}`,
      },
      cache: 'no-store',
    }
  );

  const json = (await res.json()) as {
    status?: boolean;
    message?: string;
    data?: {
      status: string;
      amount: number;
      currency: string;
      reference: string;
      customer?: { email?: string };
      metadata?: Record<string, unknown>;
    };
  };

  if (!res.ok || !json.status || !json.data) {
    throw new Error(json.message || 'Unable to verify Paystack transaction.');
  }

  return json.data;
}

/**
 * Extracts key/value pairs from Paystack metadata whether stored at top-level
 * or nested inside metadata.custom_fields.
 */
export function extractPaystackMetadataField(
  metadata: Record<string, unknown> | undefined,
  key: string
): unknown {
  if (!metadata) return undefined;
  if (metadata[key] !== undefined) return metadata[key];

  const customFields = metadata.custom_fields;
  if (Array.isArray(customFields)) {
    const match = customFields.find(
      (f) => typeof f === 'object' && f !== null && (f as { variable_name?: string }).variable_name === key
    ) as { value?: unknown } | undefined;
    return match?.value;
  }

  return undefined;
}

/**
 * Atomically records a verified paid order (idempotent by tracking_number)
 * and increments coupon usage server-side.
 */
export async function finalizeVerifiedPaystackOrder(params: {
  reference: string;
  userId: string;
  email: string;
  checkoutData: CheckoutFormPayload;
  cartItems: Array<{
    product_id: string;
    quantity: number;
    purchase_type: PurchaseType;
  }>;
  couponId?: string | null;
}): Promise<{ alreadyProcessed: boolean }> {
  const { reference, userId, email, checkoutData, cartItems, couponId } = params;

  const { data: existingOrder } = await supabaseAdmin
    .from('orders')
    .select('id, payment_status')
    .eq('tracking_number', reference)
    .maybeSingle();

  if (existingOrder) {
    if (existingOrder.payment_status !== 'paid') {
      await supabaseAdmin
        .from('orders')
        .update({ payment_status: 'paid' })
        .eq('id', existingOrder.id);
    }
    return { alreadyProcessed: true };
  }

  const { error: rpcError } = await supabaseAdmin.rpc('process_checkout', {
    p_user_id: userId,
    p_email: email,
    p_first_name: checkoutData.firstName,
    p_last_name: checkoutData.lastName,
    p_phone: checkoutData.phone,
    p_additional_phone: checkoutData.additionalPhone || '',
    p_address: checkoutData.address,
    p_landmark: checkoutData.landmark || '',
    p_state: checkoutData.state,
    p_lga: checkoutData.lga,
    p_payment_method: 'paystack',
    p_payment_status: 'paid',
    p_tracking_number: reference,
    p_cart_items: cartItems,
  });

  if (rpcError && !rpcError.message.includes('unique constraint')) {
    throw new Error(rpcError.message || 'Failed to persist order.');
  }

  // Increment coupon usage server-side if backed by store_coupons table
  if (couponId && !couponId.startsWith('coupon-')) {
    try {
      const { data: couponRow } = await supabaseAdmin
        .from('store_coupons')
        .select('id, used_count, usage_limit')
        .eq('id', couponId)
        .maybeSingle();

      if (couponRow) {
        const nextCount = (couponRow.used_count || 0) + 1;
        let query = supabaseAdmin
          .from('store_coupons')
          .update({
            used_count: nextCount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', couponId)
          .eq('used_count', couponRow.used_count || 0);

        if (couponRow.usage_limit !== null && couponRow.usage_limit !== undefined) {
          query = query.lt('used_count', couponRow.usage_limit);
        }
        await query;
      }
    } catch {
      // Non-fatal if store_coupons table is not migrated yet
    }
  }

  return { alreadyProcessed: false };
}
