'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { FiExternalLink, FiLogOut } from 'react-icons/fi';

const ADMIN_NAV_LINKS = [
  { href: '/admin', label: 'Overview & Analytics', icon: '📊', exact: true },
  { href: '/admin/products', label: 'Manage Products', icon: '📦', exact: false },
  { href: '/admin/orders', label: 'Orders & Fulfillment', icon: '🛒', exact: false },
  { href: '/admin/customers', label: 'Customer CRM', icon: '👥', exact: false },
  { href: '/admin/coupons', label: 'Discount Coupons', icon: '🎟️', exact: false },
  { href: '/admin/marketing', label: 'Marketing & Banners', icon: '📢', exact: false },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    const checkAdminAccess = async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      // Rule 1: No valid authenticated user? Send to Admin Login.
      if (error || !user) {
        router.push('/admin-login');
        return;
      }

      const isDeleted = Boolean(user.app_metadata?.is_deleted || user.user_metadata?.is_deleted);
      // Rule 2: Logged in, but NOT an admin (strictly server-managed app_metadata) or deactivated?
      if (isDeleted || user.app_metadata?.role !== 'admin') {
        if (isDeleted) {
          await supabase.auth.signOut();
        }
        router.push('/');
        return;
      }

      // Rule 3: Authorized admin.
      setIsAuthorized(true);
    };

    checkAdminAccess();
  }, [router]);

  // Handle Logout natively from the Admin Dashboard
  const handleAdminLogout = async () => {
    if (typeof window !== 'undefined') {
      Object.keys(localStorage).forEach((key) => {
        if (
          key.startsWith('ggn_admin_') ||
          key.startsWith('ggn_dispatch_') ||
          key.startsWith('ggn_inventory_meta_')
        ) {
          localStorage.removeItem(key);
        }
      });
    }
    await supabase.auth.signOut();
    router.push('/admin-login');
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 text-green-500">
        <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="font-bold tracking-widest uppercase text-sm">Verifying Credentials...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col md:flex-row">
      {/* =========================================================
          DESKTOP SIDEBAR NAVIGATION
      ========================================================= */}
      <aside className="w-64 bg-gray-900 text-white flex-col shadow-xl z-20 hidden md:flex shrink-0">
        {/* BRAND TITLE */}
        <div className="p-6 border-b border-gray-800">
          <Link href="/admin" className="block">
            <h2 className="text-2xl font-black text-green-500 tracking-tighter">
              GGN<span className="text-white">Admin</span>
            </h2>
            <p className="text-[11px] text-gray-500 uppercase tracking-widest mt-1 font-semibold">
              Agro Command Center
            </p>
          </Link>
        </div>

        {/* NAVIGATION LINKS */}
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {ADMIN_NAV_LINKS.map((link) => {
            const isActive = link.exact
              ? pathname === link.href
              : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-green-600 text-white shadow-md shadow-green-900/40 translate-x-1'
                    : 'text-gray-300 hover:bg-gray-800/80 hover:text-white'
                }`}
              >
                <span className="text-base">{link.icon}</span>
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* BOTTOM UTILITY LINKS */}
        <div className="p-4 border-t border-gray-800 space-y-2">
          {/* VIEW STOREFRONT LINK */}
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-bold text-gray-400 hover:text-green-400 hover:bg-gray-800/70 transition-colors"
          >
            <span className="flex items-center gap-2">
              <span>🌿</span>
              <span>View Storefront</span>
            </span>
            <FiExternalLink className="w-3.5 h-3.5" />
          </Link>

          {/* SECURE LOGOUT */}
          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-red-900/30 text-red-400 rounded-lg hover:bg-red-900/50 hover:text-red-300 transition-colors font-bold text-xs cursor-pointer"
          >
            <FiLogOut className="w-3.5 h-3.5" />
            <span>Log Out Securely</span>
          </button>
        </div>
      </aside>

      {/* =========================================================
          MAIN CONTENT AREA
      ========================================================= */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* MOBILE TOP BAR & NAVIGATION */}
        <header className="md:hidden bg-gray-900 text-white flex flex-col shadow-md shrink-0 sticky top-0 z-30">
          <div className="p-3.5 px-4 flex justify-between items-center border-b border-gray-800">
            <Link href="/admin" className="flex items-center gap-2">
              <span className="font-black text-lg text-green-500 tracking-tighter">
                GGN<span className="text-white">Admin</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-400 hover:text-green-400 p-1"
                title="View Storefront"
              >
                <FiExternalLink className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="text-xs font-bold text-red-400 bg-red-950/60 px-2.5 py-1 rounded border border-red-900/50"
              >
                Logout
              </button>
            </div>
          </div>

          {/* MOBILE HORIZONTAL NAVIGATION TABS */}
          <nav className="flex items-center gap-1.5 px-3 py-2 overflow-x-auto no-scrollbar scrollbar-none whitespace-nowrap bg-gray-950 text-xs">
            {ADMIN_NAV_LINKS.map((link) => {
              const isActive = link.exact
                ? pathname === link.href
                : pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-colors shrink-0 ${
                    isActive
                      ? 'bg-green-600 text-white'
                      : 'text-gray-400 hover:text-white bg-gray-900/80'
                  }`}
                >
                  <span>{link.icon}</span>
                  <span>{link.label.split(' ')[0]}</span>
                </Link>
              );
            })}
          </nav>
        </header>

        {/* PAGE CONTENT CONTAINER */}
        <main className="flex-1 p-4 md:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
