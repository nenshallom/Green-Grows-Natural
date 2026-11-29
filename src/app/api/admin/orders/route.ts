import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getErrorMessage } from '@/utils/format';

const ALLOWED_PAYMENT_STATUSES = new Set(['paid', 'pending', 'failed', 'refunded']);
const ALLOWED_DELIVERY_STATUSES = new Set([
  'Pending Delivery',
  'Processing',
  'In Transit',
  'Delayed',
  'Delivered',
  'Cancelled',
]);

export async function GET(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get('orderId');
    const orderIdsParam = searchParams.get('orderIds');

    if (orderId) {
      const { data, error } = await supabaseAdmin
        .from('order_items')
        .select('*')
        .eq('order_id', orderId);
      if (error) throw error;
      return NextResponse.json({ items: data || [] });
    }

    if (orderIdsParam) {
      const ids = orderIdsParam
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (ids.length === 0) {
        return NextResponse.json({ items: [] });
      }
      const { data, error } = await supabaseAdmin
        .from('order_items')
        .select('*')
        .in('order_id', ids);
      if (error) throw error;
      return NextResponse.json({ items: data || [] });
    }

    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*, order_items(product_name, purchase_type)');
    if (error) throw error;

    return NextResponse.json({ orders: data || [] });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      orderId?: string;
      orderIds?: string[];
      payment_status?: string;
      delivery_status?: string;
      rider_name?: string;
      rider_phone?: string;
      rider_vehicle?: string;
      dispatch_notes?: string;
      dispatched_at?: string;
    };

    const updatePayload: Record<string, unknown> = {};

    if (body.payment_status !== undefined) {
      if (!ALLOWED_PAYMENT_STATUSES.has(body.payment_status)) {
        return NextResponse.json({ error: 'Invalid payment status.' }, { status: 400 });
      }
      updatePayload.payment_status = body.payment_status;
    }

    if (body.delivery_status !== undefined) {
      if (!ALLOWED_DELIVERY_STATUSES.has(body.delivery_status)) {
        return NextResponse.json({ error: 'Invalid delivery status.' }, { status: 400 });
      }
      updatePayload.delivery_status = body.delivery_status;
    }

    if (body.rider_name !== undefined) updatePayload.rider_name = String(body.rider_name).slice(0, 120);
    if (body.rider_phone !== undefined) updatePayload.rider_phone = String(body.rider_phone).slice(0, 40);
    if (body.rider_vehicle !== undefined) updatePayload.rider_vehicle = String(body.rider_vehicle).slice(0, 120);
    if (body.dispatch_notes !== undefined) updatePayload.dispatch_notes = String(body.dispatch_notes).slice(0, 500);
    if (body.dispatched_at !== undefined) updatePayload.dispatched_at = String(body.dispatched_at);

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
    }

    if (Array.isArray(body.orderIds) && body.orderIds.length > 0) {
      const { error } = await supabaseAdmin
        .from('orders')
        .update(updatePayload)
        .in('id', body.orderIds);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (body.orderId) {
      const { error } = await supabaseAdmin
        .from('orders')
        .update(updatePayload)
        .eq('id', body.orderId);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Missing orderId or orderIds.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

