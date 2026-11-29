import { createServerClient } from '@supabase/auth-helpers-nextjs';
import { createClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

/**
 * Creates a cookie-aware Supabase client for Server Components and Route Handlers.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Safe to ignore in read-only Server Components; middleware handles refresh.
        }
      },
    },
  });
}

/**
 * Checks whether an account has been deactivated/soft-deleted.
 * Rejects both server-managed app_metadata and legacy user_metadata flags.
 */
export function isAccountDeleted(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.app_metadata?.is_deleted || user.user_metadata?.is_deleted);
}

/**
 * Authoritative admin check using server-managed app_metadata ONLY.
 * Never trusts user-editable user_metadata.
 */
export function isAdminUser(user: User | null | undefined): boolean {
  if (!user || isAccountDeleted(user)) return false;
  return user.app_metadata?.role === 'admin';
}

/**
 * Verifies the current authenticated user against Supabase Auth servers.
 * Supports cookie sessions as well as Authorization: Bearer <token> headers.
 */
export async function getAuthenticatedUser(req?: Request): Promise<User | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return null;

  // 1. Check Bearer token if explicitly supplied
  const authHeader = req?.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const tokenClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await tokenClient.auth.getUser(token);
      if (!error && data.user && !isAccountDeleted(data.user)) {
        return data.user;
      }
    }
  }

  // 2. Otherwise verify the SSR cookie session
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || isAccountDeleted(data.user)) {
      return null;
    }
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Requires an authenticated administrator (app_metadata.role === 'admin').
 * Returns null if unauthenticated, deleted, or not an admin.
 */
export async function requireAdminUser(req?: Request): Promise<User | null> {
  const user = await getAuthenticatedUser(req);
  if (!isAdminUser(user)) {
    return null;
  }
  return user;
}
