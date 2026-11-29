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
    const orderId = searchParams.get('orderId');

    if (orderId) {
      const { data, error } = await supabaseAdmin
        .from('order_items')
        .select('*')
        .eq('order_id', orderId);
      if (error) throw error;
      return NextResponse.json({ items: data || [] });
    }

    // List registered auth users safely via Admin Auth API
    const allUsers: Array<{
      email: string;
      created_at: string;
      raw_meta: Record<string, unknown>;
    }> = [];

    let page = 1;
    const perPage = 200;
    while (true) {
      const { data: usersPage, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage,
      });
      if (listErr) throw listErr;
      const batch = usersPage?.users || [];
      for (const u of batch) {
        if (u.email) {
          allUsers.push({
            email: u.email,
            created_at: u.created_at,
            raw_meta: (u.user_metadata || {}) as Record<string, unknown>,
          });
        }
      }
      if (batch.length < perPage) break;
      page += 1;
    }

    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select('*');
    if (ordersError) throw ordersError;

    return NextResponse.json({
      authUsers: allUsers,
      orders: orders || [],
    });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

