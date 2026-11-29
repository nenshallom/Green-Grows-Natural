-- ============================================================================
-- GGN AGRO PLATFORM — PHASE 2 SUPABASE SECURITY HARDENING
-- Run this in Supabase Dashboard -> SQL Editor once Phase 1 code is deployed.
-- ============================================================================

-- 1. PROMOTE REAL ADMIN ACCOUNT(S) TO SERVER-MANAGED app_metadata
--    Replace the email below with your real administrator email(s).
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
WHERE email = 'YOUR_ADMIN_EMAIL@example.com';

-- Optional: Remove legacy user-editable role from raw_user_meta_data
-- UPDATE auth.users
-- SET raw_user_meta_data = raw_user_meta_data - 'role'
-- WHERE email = 'YOUR_ADMIN_EMAIL@example.com';

-- ============================================================================
-- 2. LOCK DOWN PRIVILEGED RPC FUNCTIONS TO service_role ONLY
-- ============================================================================
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT oid::regprocedure AS sig
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('process_checkout', 'get_all_users_for_admin')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated;', fn.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role;', fn.sig);
  END LOOP;
END $$;

-- ============================================================================
-- 3. ENABLE & TIGHTEN ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- ============================================================================

-- A. PRODUCTS: Public read for storefront; writes restricted to admins / service_role
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read products" ON public.products;
DROP POLICY IF EXISTS "Admins manage products" ON public.products;
CREATE POLICY "Public read products"
  ON public.products FOR SELECT
  USING (true);
CREATE POLICY "Admins manage products"
  ON public.products FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- B. ORDERS: Customers can ONLY read their own orders; no direct client writes
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
DROP POLICY IF EXISTS "Admins manage orders" ON public.orders;
CREATE POLICY "Users can view own orders"
  ON public.orders FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Admins manage orders"
  ON public.orders FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- C. ORDER_ITEMS: Customers can ONLY read items belonging to their own orders
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own order items" ON public.order_items;
DROP POLICY IF EXISTS "Admins manage order items" ON public.order_items;
CREATE POLICY "Users can view own order items"
  ON public.order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = auth.uid()
    )
  );
CREATE POLICY "Admins manage order items"
  ON public.order_items FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- D. ADMIN_NOTIFICATIONS: Admin / service_role ONLY (no public or customer reads)
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read notifications" ON public.admin_notifications;
CREATE POLICY "Admins read notifications"
  ON public.admin_notifications FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- E. STORE_COUPONS: Server-side validation & admin APIs only (blocks code enumeration)
CREATE TABLE IF NOT EXISTS public.store_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  discount_type TEXT NOT NULL DEFAULT 'percentage',
  discount_value NUMERIC NOT NULL,
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_discount_amount NUMERIC,
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to coupons" ON public.store_coupons;
DROP POLICY IF EXISTS "Allow authenticated users full access to coupons" ON public.store_coupons;
DROP POLICY IF EXISTS "Allow admins full access to coupons" ON public.store_coupons;
CREATE POLICY "Allow admins full access to coupons"
  ON public.store_coupons FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- F. STORE_ANNOUNCEMENTS: Public read for active banners; writes strictly admin-only
CREATE TABLE IF NOT EXISTS public.store_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  badge_text TEXT NOT NULL DEFAULT 'FLASH SALE',
  headline TEXT NOT NULL,
  subtext TEXT,
  cta_label TEXT NOT NULL DEFAULT 'Shop Deal',
  cta_url TEXT NOT NULL DEFAULT '/products',
  theme_color TEXT NOT NULL DEFAULT 'emerald',
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.store_announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to announcements" ON public.store_announcements;
DROP POLICY IF EXISTS "Allow authenticated users full access to announcements" ON public.store_announcements;
DROP POLICY IF EXISTS "Allow admins full access to announcements" ON public.store_announcements;
CREATE POLICY "Allow public read access to active announcements"
  ON public.store_announcements FOR SELECT
  USING (is_active = true);
CREATE POLICY "Allow admins full access to announcements"
  ON public.store_announcements FOR ALL
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ============================================================================
-- 4. LOCK DOWN SUPABASE STORAGE (product-images bucket)
-- ============================================================================
DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
DROP POLICY IF EXISTS "Admins manage product images" ON storage.objects;
CREATE POLICY "Public read product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');
CREATE POLICY "Admins manage product images"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'product-images'
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
