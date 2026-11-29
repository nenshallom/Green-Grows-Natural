import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Prevent accidental admin self-lockout through customer self-service endpoint
    if (user.app_metadata?.role === 'admin') {
      return NextResponse.json(
        { error: 'Administrator accounts cannot be deactivated from the customer portal.' },
        { status: 403 }
      );
    }

    // Mark deactivated in server-managed app_metadata AND ban auth login
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      ban_duration: '876000h',
      app_metadata: {
        ...user.app_metadata,
        is_deleted: true,
        deleted_at: new Date().toISOString(),
      },
      user_metadata: {
        ...user.user_metadata,
        is_deleted: true,
      },
    });

    if (error) {
      console.error('Account deactivation error:', error);
      return NextResponse.json({ error: 'Unable to deactivate account right now.' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Account deactivation unexpected error:', err);
    return NextResponse.json({ error: 'Unable to deactivate account right now.' }, { status: 500 });
  }
}
