import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getErrorMessage } from '@/utils/format';

export async function GET(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const participantsProductId = searchParams.get('participantsProductId');
    const limitParam = Number(searchParams.get('limit') || 0);

    if (participantsProductId) {
      const { data: orderItems, error: itemsError } = await supabaseAdmin
        .from('order_items')
        .select('order_id, quantity')
        .eq('product_id', participantsProductId)
        .eq('purchase_type', 'group');

      if (itemsError) throw itemsError;
      if (!orderItems || orderItems.length === 0) {
        return NextResponse.json({ participants: [] });
      }

      const orderIds = orderItems.map((i) => i.order_id);
      const { data: orders, error: ordersError } = await supabaseAdmin
        .from('orders')
        .select('id, first_name, last_name, email, contact_phone, payment_status, created_at')
        .in('id', orderIds);

      if (ordersError) throw ordersError;

      const merged = orderItems.map((item) => {
        const orderInfo = orders?.find((o) => o.id === item.order_id);
        return {
          order_id: item.order_id,
          first_name: orderInfo?.first_name || 'Unknown',
          last_name: orderInfo?.last_name || '',
          email: orderInfo?.email || 'N/A',
          phone: orderInfo?.contact_phone || 'N/A',
          quantity: item.quantity,
          payment_status: orderInfo?.payment_status || 'pending',
          date_joined: orderInfo?.created_at || new Date().toISOString(),
        };
      });

      merged.sort(
        (a, b) => new Date(b.date_joined).getTime() - new Date(a.date_joined).getTime()
      );

      const sliced = limitParam > 0 ? merged.slice(0, limitParam) : merged;
      return NextResponse.json({ participants: sliced });
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ products: data || [] });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      productData?: Record<string, unknown>;
      inventoryMeta?: Record<string, unknown>;
    };

    if (!body.productData) {
      return NextResponse.json({ error: 'Missing product data.' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .insert([body.productData])
      .select('id')
      .single();

    if (error) throw error;

    const targetId = data?.id;
    if (targetId && body.inventoryMeta) {
      try {
        await supabaseAdmin
          .from('products')
          .update(body.inventoryMeta)
          .eq('id', targetId);
      } catch {
        // Optional extended columns may not be migrated yet
      }
    }

    return NextResponse.json({ id: targetId });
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
      id?: string;
      productData?: Record<string, unknown>;
      inventoryMeta?: Record<string, unknown>;
    };

    if (!body.id || !body.productData) {
      return NextResponse.json({ error: 'Missing product id or update payload.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('products')
      .update(body.productData)
      .eq('id', body.id);

    if (error) throw error;

    if (body.inventoryMeta) {
      try {
        await supabaseAdmin
          .from('products')
          .update(body.inventoryMeta)
          .eq('id', body.id);
      } catch {
        // Optional extended columns may not be migrated yet
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { id?: string; imageFiles?: string[] };
    if (!body.id) {
      return NextResponse.json({ error: 'Missing product id.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin.from('products').delete().eq('id', body.id);
    if (error) throw error;

    if (Array.isArray(body.imageFiles) && body.imageFiles.length > 0) {
      const safeNames = body.imageFiles.filter(
        (f): f is string => typeof f === 'string' && !f.includes('..') && !f.includes('/')
      );
      if (safeNames.length > 0) {
        await supabaseAdmin.storage.from('product-images').remove(safeNames);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

