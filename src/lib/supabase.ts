import { createBrowserClient } from '@supabase/auth-helpers-nextjs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Cookie-backed Supabase browser client so sessions are shared with
 * Next.js middleware, Server Components, and API Route Handlers.
 */
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
