import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getErrorMessage } from '@/utils/format';
import { sanitizeCtaUrl } from '@/utils/url';

export async function GET(req: Request) {
  const admin = await requireAdminUser(req);
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('store_announcements')
      .select('*')
      .order('display_order', { ascending: true });

    if (error) {
      return NextResponse.json({ announcements: [], tableMissing: true });
    }

    return NextResponse.json({ announcements: data || [] });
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
    const body = (await req.json()) as { payload?: Record<string, unknown> };
    if (!body.payload) {
      return NextResponse.json({ error: 'Missing announcement payload.' }, { status: 400 });
    }

    const sanitizedPayload = {
      ...body.payload,
      cta_url: sanitizeCtaUrl(body.payload.cta_url as string | undefined),
    };

    const { data, error } = await supabaseAdmin
      .from('store_announcements')
      .insert([sanitizedPayload])
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ announcement: data });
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
      payload?: Record<string, unknown>;
    };

    if (!body.id || !body.payload) {
      return NextResponse.json({ error: 'Missing announcement id or payload.' }, { status: 400 });
    }

    const sanitizedPayload = { ...body.payload };
    if (sanitizedPayload.cta_url !== undefined) {
      sanitizedPayload.cta_url = sanitizeCtaUrl(sanitizedPayload.cta_url as string | undefined);
    }

    const { error } = await supabaseAdmin
      .from('store_announcements')
      .update(sanitizedPayload)
      .eq('id', body.id);

    if (error) throw error;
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
    const body = (await req.json()) as { id?: string };
    if (!body.id) {
      return NextResponse.json({ error: 'Missing announcement id.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('store_announcements')
      .delete()
      .eq('id', body.id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

