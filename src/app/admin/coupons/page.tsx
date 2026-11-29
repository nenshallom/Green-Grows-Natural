'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { StoreCoupon, DiscountType } from '@/types';
import { DEFAULT_COUPONS } from '@/config/defaultCoupons';
import { exportToCsv, CsvColumn } from '@/utils/exportToCsv';
import { formatNaira, getErrorMessage } from '@/utils/format';
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiClock,
  FiCheck,
  FiX,
  FiCopy,
  FiEye,
  FiHelpCircle,
  FiPercent,
  FiTag,
  FiCheckCircle,
  FiDownload,
  FiSearch,
} from 'react-icons/fi';

const SQL_COUPONS_SETUP_SCRIPT = `-- 1. Create the store_coupons table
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

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;

-- 3. Allow public read access to active coupons for storefront validation
CREATE POLICY "Allow public read access to coupons"
ON public.store_coupons FOR SELECT
USING (true);

-- 4. Allow ONLY server-verified administrators full access to coupons
CREATE POLICY "Allow admins full access to coupons"
ON public.store_coupons FOR ALL
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');`;

export default function AdminCouponsPage() {
  const { toast } = useToast();

  const [coupons, setCoupons] = useState<StoreCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'percentage' | 'fixed'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive' | 'expired'>('all');

  // Form Fields
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('percentage');
  const [discountValue, setDiscountValue] = useState<string>('15');
  const [minOrderAmount, setMinOrderAmount] = useState<string>('10000');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<string>('');
  const [hasUsageLimit, setHasUsageLimit] = useState(false);
  const [usageLimit, setUsageLimit] = useState<string>('');
  const [hasExpiry, setHasExpiry] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Fetch Coupons
  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/coupons');
      const payload = (await res.json()) as { coupons?: StoreCoupon[]; tableMissing?: boolean };

      if (res.ok && payload.coupons && payload.coupons.length > 0) {
        setCoupons(payload.coupons);
      } else {
        const saved = localStorage.getItem('ggn_admin_coupons');
        if (saved) {
          try {
            setCoupons(JSON.parse(saved));
          } catch {
            setCoupons(DEFAULT_COUPONS);
          }
        } else {
          setCoupons(DEFAULT_COUPONS);
        }
      }
    } catch {
      const saved = localStorage.getItem('ggn_admin_coupons');
      if (saved) {
        try {
          setCoupons(JSON.parse(saved));
        } catch {
          setCoupons(DEFAULT_COUPONS);
        }
      } else {
        setCoupons(DEFAULT_COUPONS);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  // Filtered coupons
  const filteredCoupons = useMemo(() => {
    return coupons.filter((item) => {
      // 1. Search code & description
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        item.code.toLowerCase().includes(term) ||
        (item.description && item.description.toLowerCase().includes(term));

      if (!matchesSearch) return false;

      // 2. Type filter
      if (filterType !== 'all' && item.discount_type !== filterType) return false;

      // 3. Status filter
      if (filterStatus === 'active') {
        const isExpired = item.expires_at && new Date(item.expires_at).getTime() <= Date.now();
        if (!item.is_active || isExpired) return false;
      } else if (filterStatus === 'inactive') {
        if (item.is_active) return false;
      } else if (filterStatus === 'expired') {
        const isExpired = item.expires_at && new Date(item.expires_at).getTime() <= Date.now();
        if (!isExpired) return false;
      }

      return true;
    });
  }, [coupons, searchTerm, filterType, filterStatus]);

  // Overall KPI Metrics
  const totalCouponsCount = coupons.length;
  const activeCouponsCount = coupons.filter(
    (c) => c.is_active && (!c.expires_at || new Date(c.expires_at).getTime() > Date.now())
  ).length;
  const totalRedemptions = coupons.reduce((sum, c) => sum + (c.used_count || 0), 0);

  // Open Create Form
  const handleOpenNew = () => {
    setEditingId(null);
    setCode('');
    setDescription('');
    setDiscountType('percentage');
    setDiscountValue('15');
    setMinOrderAmount('10000');
    setMaxDiscountAmount('');
    setHasUsageLimit(false);
    setUsageLimit('');
    setHasExpiry(true);
    // Default preset 30 days ahead
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    setExpiresAt(d.toISOString().slice(0, 16));
    setIsActive(true);
    setIsFormOpen(true);
  };

  // Open Edit Form
  const handleEdit = (item: StoreCoupon) => {
    setEditingId(item.id);
    setCode(item.code);
    setDescription(item.description || '');
    setDiscountType(item.discount_type);
    setDiscountValue(String(item.discount_value));
    setMinOrderAmount(String(item.min_order_amount || 0));
    setMaxDiscountAmount(item.max_discount_amount ? String(item.max_discount_amount) : '');
    setHasUsageLimit(Boolean(item.usage_limit));
    setUsageLimit(item.usage_limit ? String(item.usage_limit) : '');
    setHasExpiry(Boolean(item.expires_at));
    setExpiresAt(item.expires_at ? new Date(item.expires_at).toISOString().slice(0, 16) : '');
    setIsActive(item.is_active);
    setIsFormOpen(true);
  };

  // Toggle Active directly from table
  const handleToggleActive = async (item: StoreCoupon) => {
    const updated = !item.is_active;
    const updatedList = coupons.map((c) => (c.id === item.id ? { ...c, is_active: updated } : c));
    setCoupons(updatedList);
    localStorage.setItem('ggn_admin_coupons', JSON.stringify(updatedList));

    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, payload: { is_active: updated } }),
      });
      if (!res.ok) throw new Error('Update failed');
      toast.success(`Coupon "${item.code}" is now ${updated ? 'Active' : 'Deactivated'}.`);
    } catch {
      toast.info(`Updated "${item.code}" status locally.`);
    }
  };

  // Delete Coupon
  const handleDelete = async (id: string, itemCode: string) => {
    if (!confirm(`Are you sure you want to permanently delete coupon "${itemCode}"?`)) return;

    const filtered = coupons.filter((c) => c.id !== id);
    setCoupons(filtered);
    localStorage.setItem('ggn_admin_coupons', JSON.stringify(filtered));

    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error('Delete failed');
      toast.success(`Coupon "${itemCode}" removed.`);
    } catch {
      toast.info('Removed from local list.');
    }
  };

  // Save / Update Form
  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');

    if (!cleanCode) {
      toast.error('Please enter a coupon code.');
      return;
    }

    const numValue = Number(discountValue);
    if (isNaN(numValue) || numValue <= 0) {
      toast.error('Please enter a valid discount value greater than 0.');
      return;
    }

    if (discountType === 'percentage' && numValue > 90) {
      toast.error('Percentage discount cannot exceed 90%.');
      return;
    }

    setSaving(true);
    const finalExpiresAt = hasExpiry && expiresAt ? new Date(expiresAt).toISOString() : null;
    const finalMaxCap = discountType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : null;
    const finalUsageLimit = hasUsageLimit && usageLimit ? Number(usageLimit) : null;

    const payload: Partial<StoreCoupon> = {
      code: cleanCode,
      description: description.trim() || null,
      discount_type: discountType,
      discount_value: numValue,
      min_order_amount: Number(minOrderAmount) || 0,
      max_discount_amount: finalMaxCap,
      usage_limit: finalUsageLimit,
      is_active: isActive,
      expires_at: finalExpiresAt,
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingId && !editingId.startsWith('coupon-')) {
        const res = await fetch('/api/admin/coupons', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editingId, payload }),
        });
        if (!res.ok) throw new Error('Failed to update coupon');
        toast.success(`Coupon "${cleanCode}" updated in database!`);
      } else {
        const res = await fetch('/api/admin/coupons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload }),
        });
        if (!res.ok) throw new Error('Failed to publish coupon');
        toast.success(`Coupon "${cleanCode}" published to database!`);
      }
      await fetchCoupons();
      setIsFormOpen(false);
    } catch (err) {
      console.warn('Supabase store_coupons write failed, saving locally:', err);
      // Local fallback
      if (editingId) {
        const updated = coupons.map((c) =>
          c.id === editingId ? ({ ...c, ...payload } as StoreCoupon) : c
        );
        setCoupons(updated);
        localStorage.setItem('ggn_admin_coupons', JSON.stringify(updated));
      } else {
        const newItem: StoreCoupon = {
          id: `coupon-${Date.now()}`,
          code: cleanCode,
          description: description.trim() || null,
          discount_type: discountType,
          discount_value: numValue,
          min_order_amount: Number(minOrderAmount) || 0,
          max_discount_amount: finalMaxCap,
          usage_limit: finalUsageLimit,
          used_count: 0,
          is_active: isActive,
          expires_at: finalExpiresAt,
          created_at: new Date().toISOString(),
        };
        const updated = [newItem, ...coupons];
        setCoupons(updated);
        localStorage.setItem('ggn_admin_coupons', JSON.stringify(updated));
      }
      setIsFormOpen(false);
      toast.success(`Saved "${cleanCode}" to local storefront!`);
    } finally {
      setSaving(false);
    }
  };

  // Copy Code to Clipboard
  const handleCopyCode = (coupon: StoreCoupon) => {
    navigator.clipboard.writeText(coupon.code);
    setCopiedCodeId(coupon.id);
    toast.success(`Copied code "${coupon.code}"!`);
    setTimeout(() => setCopiedCodeId(null), 2500);
  };

  // Copy SQL script to clipboard
  const handleCopySql = () => {
    navigator.clipboard.writeText(SQL_COUPONS_SETUP_SCRIPT);
    setCopiedSql(true);
    toast.success('SQL migration script copied to clipboard!');
    setTimeout(() => setCopiedSql(false), 3000);
  };

  // Preset Expiry Days
  const setExpiryPreset = (days: number) => {
    const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    setExpiresAt(d.toISOString().slice(0, 16));
    setHasExpiry(true);
  };

  // Export Coupons to CSV
  const handleExportCoupons = () => {
    if (coupons.length === 0) {
      toast.warning('No coupons available to export.');
      return;
    }

    const columns: CsvColumn<StoreCoupon>[] = [
      { header: 'Coupon Code', accessor: (c) => c.code },
      { header: 'Discount Type', accessor: (c) => c.discount_type.toUpperCase() },
      {
        header: 'Discount Value',
        accessor: (c) =>
          c.discount_type === 'percentage' ? `${c.discount_value}%` : `NGN ${c.discount_value}`,
      },
      { header: 'Minimum Order (NGN)', accessor: (c) => c.min_order_amount },
      { header: 'Max Cap (NGN)', accessor: (c) => c.max_discount_amount || 'None' },
      { header: 'Times Redeemed', accessor: (c) => c.used_count },
      { header: 'Total Usage Limit', accessor: (c) => c.usage_limit || 'Unlimited' },
      { header: 'Active Status', accessor: (c) => (c.is_active ? 'Active' : 'Disabled') },
      {
        header: 'Expiration Date',
        accessor: (c) => (c.expires_at ? new Date(c.expires_at).toLocaleString() : 'Evergreen'),
      },
      { header: 'Campaign Description', accessor: (c) => c.description || '' },
    ];

    const timestamp = new Date().toISOString().slice(0, 10);
    exportToCsv(`ggn_coupons_report_${timestamp}`, coupons, columns);
    toast.success(`Exported ${coupons.length} coupons to CSV!`);
  };

  return (
    <div className="space-y-6">
      {/* =========================================================
          1. HEADER & TOP ACTIONS
      ========================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2">
            <span>🎟️ Discount Coupons & Promo Engine</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Create discount codes, configure minimum spend thresholds, manage usage caps, and boost seasonal conversions.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setIsSqlModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-colors cursor-pointer"
          >
            <FiHelpCircle className="w-3.5 h-3.5" />
            <span>Database Setup (SQL)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCoupons}
            disabled={coupons.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 font-bold text-xs transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <FiDownload className="w-3.5 h-3.5 text-gray-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-xs transition-colors shadow-sm cursor-pointer"
          >
            <FiPlus className="w-4 h-4" />
            <span>New Coupon</span>
          </button>
        </div>
      </div>

      {/* =========================================================
          2. SUMMARY KPI METRIC CARDS
      ========================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Total Coupons</p>
          <p className="text-2xl font-black text-gray-900 mt-1">{totalCouponsCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Active Promo Codes</p>
          <p className="text-2xl font-black text-green-600 mt-1">{activeCouponsCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Total Redemptions</p>
          <p className="text-2xl font-black text-blue-600 mt-1">{totalRedemptions} times</p>
        </div>
      </div>

      {/* =========================================================
          3. SEARCH & FILTERS BAR
      ========================================================= */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full sm:w-72">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search code or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none focus:border-green-600 focus:bg-white transition-all font-medium"
          />
        </div>

        {/* Filter dropdowns */}
        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as typeof filterType)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 outline-none focus:border-green-600 cursor-pointer"
          >
            <option value="all">All Discount Types</option>
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount (₦)</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 outline-none focus:border-green-600 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Disabled Only</option>
            <option value="expired">Expired Only</option>
          </select>
        </div>
      </div>

      {/* =========================================================
          4. COUPONS TABLE
      ========================================================= */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-500 font-bold text-sm">
            <div className="w-8 h-8 border-3 border-green-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading discount coupons...
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <span className="text-4xl block">🎟️</span>
            <p className="text-sm font-bold text-gray-800">No discount coupons found</p>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Create your first promotional discount code to incentivize customer orders and celebrate farm harvests.
            </p>
            <button
              type="button"
              onClick={handleOpenNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              <FiPlus className="w-4 h-4" />
              <span>Create Coupon</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase font-bold tracking-wider border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Coupon Code</th>
                  <th className="py-3 px-4">Discount Value</th>
                  <th className="py-3 px-4">Min. Spend</th>
                  <th className="py-3 px-4">Redemptions</th>
                  <th className="py-3 px-4">Validity & Expiry</th>
                  <th className="py-3 px-4 text-center">Active</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredCoupons.map((item) => {
                  const isExpired = item.expires_at && new Date(item.expires_at).getTime() <= Date.now();
                  const isExhausted =
                    item.usage_limit !== null &&
                    item.usage_limit !== undefined &&
                    item.used_count >= item.usage_limit;

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/70 transition-colors">
                      {/* CODE & DESCRIPTION */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-sm tracking-wider text-green-800 bg-green-50 border border-green-200 px-2.5 py-1 rounded-lg">
                            {item.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(item)}
                            className="text-gray-400 hover:text-green-700 p-1"
                            title="Copy Coupon Code"
                          >
                            {copiedCodeId === item.id ? (
                              <FiCheck className="w-3.5 h-3.5 text-green-600" />
                            ) : (
                              <FiCopy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-gray-500 mt-1 max-w-xs truncate">
                            {item.description}
                          </p>
                        )}
                      </td>

                      {/* DISCOUNT VALUE */}
                      <td className="py-3.5 px-4 font-bold text-gray-900">
                        {item.discount_type === 'percentage' ? (
                          <div>
                            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-black text-xs">
                              {item.discount_value}% OFF
                            </span>
                            {item.max_discount_amount && (
                              <p className="text-[10px] text-gray-400 mt-0.5">
                                Capped at {formatNaira(item.max_discount_amount)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded font-black text-xs">
                            {formatNaira(item.discount_value)} OFF
                          </span>
                        )}
                      </td>

                      {/* MIN SPEND */}
                      <td className="py-3.5 px-4 text-gray-700 font-medium">
                        {item.min_order_amount > 0 ? (
                          formatNaira(item.min_order_amount)
                        ) : (
                          <span className="text-gray-400">None</span>
                        )}
                      </td>

                      {/* REDEMPTIONS */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-bold text-gray-800">
                          <span>{item.used_count}</span>
                          <span className="text-gray-400">/</span>
                          <span className="text-gray-500">
                            {item.usage_limit ? item.usage_limit : '∞'}
                          </span>
                        </div>
                        {isExhausted && (
                          <span className="text-[10px] font-bold text-red-600 bg-red-50 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                            Limit Reached
                          </span>
                        )}
                      </td>

                      {/* EXPIRY & STATUS */}
                      <td className="py-3.5 px-4">
                        {item.expires_at ? (
                          isExpired ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full font-bold">
                              ⚠️ Expired
                            </span>
                          ) : (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] text-green-800 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full font-bold">
                                <FiClock className="w-3 h-3 text-green-600" />
                                <span>{new Date(item.expires_at).toLocaleDateString()}</span>
                              </span>
                            </div>
                          )
                        ) : (
                          <span className="text-[11px] text-gray-500 font-semibold bg-gray-100 px-2 py-0.5 rounded-full">
                            Evergreen
                          </span>
                        )}
                      </td>

                      {/* ACTIVE TOGGLE */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                            item.is_active ? 'bg-green-600' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.75 transition-transform ${
                              item.is_active ? 'left-4.5' : 'left-1'
                            }`}
                          />
                        </button>
                      </td>

                      {/* ACTIONS */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="p-1.5 text-gray-500 hover:text-green-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Coupon"
                          >
                            <FiEdit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id, item.code)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Coupon"
                          >
                            <FiTrash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =========================================================
          5. FORM MODAL (CREATE / EDIT)
      ========================================================= */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 relative max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* CLOSE BUTTON */}
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>

            <h2 className="text-xl font-black text-gray-900 mb-1">
              {editingId ? 'Edit Discount Coupon' : 'Create New Discount Coupon'}
            </h2>
            <p className="text-xs text-gray-500 mb-5">
              Set promo code, discount rules, minimum order spend, and optional expiration dates.
            </p>

            <form onSubmit={handleSaveForm} className="space-y-4">
              {/* CODE & DESCRIPTION */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Coupon Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                    placeholder="e.g. XMAS2026"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-mono font-black text-green-800 bg-green-50/50 uppercase tracking-wider focus:border-green-600 focus:bg-white outline-none"
                  />
                  <span className="text-[10px] text-gray-400">Auto-uppercased, no spaces</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Discount Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDiscountType('percentage')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        discountType === 'percentage'
                          ? 'border-green-600 bg-green-50 text-green-800 ring-2 ring-green-100'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <FiPercent className="w-3.5 h-3.5" />
                      <span>Percentage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('fixed')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        discountType === 'fixed'
                          ? 'border-green-600 bg-green-50 text-green-800 ring-2 ring-green-100'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <FiTag className="w-3.5 h-3.5" />
                      <span>Fixed ₦</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* DESCRIPTION */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Campaign Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Holiday Special: 20% off all orders above ₦20,000"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-900 focus:border-green-600 outline-none"
                />
              </div>

              {/* VALUE & MIN SPEND */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {discountType === 'percentage' ? 'Percentage Discount (%)' : 'Fixed Amount (₦)'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={discountType === 'percentage' ? '90' : undefined}
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder={discountType === 'percentage' ? 'e.g. 15' : 'e.g. 2000'}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:border-green-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Minimum Order Spend (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(e.target.value)}
                    placeholder="e.g. 15000 (0 for none)"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:border-green-600 outline-none"
                  />
                </div>
              </div>

              {/* PERCENTAGE MAX CAP (Conditional) */}
              {discountType === 'percentage' && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Maximum Discount Cap (₦) <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min="500"
                    step="500"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder="e.g. 10000 (leave empty for uncapped)"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-900 focus:border-green-600 outline-none"
                  />
                  <span className="text-[10px] text-gray-400">
                    Limits the maximum savings regardless of order size.
                  </span>
                </div>
              )}

              {/* USAGE LIMIT SECTION */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input
                    type="checkbox"
                    checked={hasUsageLimit}
                    onChange={(e) => setHasUsageLimit(e.target.checked)}
                    className="rounded text-green-600 focus:ring-green-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-gray-900">
                    Set Maximum Total Redemptions Cap
                  </span>
                </label>
                {hasUsageLimit && (
                  <div className="pt-2 border-t border-gray-200">
                    <input
                      type="number"
                      min="1"
                      required={hasUsageLimit}
                      value={usageLimit}
                      onChange={(e) => setUsageLimit(e.target.value)}
                      placeholder="e.g. 100 uses across all shoppers"
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-800 bg-white focus:border-green-600 outline-none"
                    />
                  </div>
                )}
              </div>

              {/* EXPIRY SECTION */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input
                    type="checkbox"
                    checked={hasExpiry}
                    onChange={(e) => setHasExpiry(e.target.checked)}
                    className="rounded text-green-600 focus:ring-green-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                    <FiClock className="w-3.5 h-3.5 text-orange-600" />
                    <span>Set Expiration Date & Time</span>
                  </span>
                </label>

                {hasExpiry && (
                  <div className="space-y-2 pt-2 border-t border-gray-200">
                    <input
                      type="datetime-local"
                      required={hasExpiry}
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-mono font-bold text-gray-800 bg-white focus:border-green-600 outline-none"
                    />
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <span className="text-[11px] text-gray-500 font-medium">Quick presets:</span>
                      <button
                        type="button"
                        onClick={() => setExpiryPreset(7)}
                        className="text-[10px] font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 px-2 py-0.5 rounded cursor-pointer"
                      >
                        +7 Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpiryPreset(14)}
                        className="text-[10px] font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 px-2 py-0.5 rounded cursor-pointer"
                      >
                        +14 Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpiryPreset(30)}
                        className="text-[10px] font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 px-2 py-0.5 rounded cursor-pointer"
                      >
                        +30 Days
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* ACTIVE STATUS TOGGLE */}
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded text-green-600 focus:ring-green-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-900">
                  Activate coupon immediately for customer checkout
                </span>
              </label>

              {/* LIVE CUSTOMER CHECKOUT PREVIEW BOX */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                    <FiEye className="w-3.5 h-3.5 text-green-700" />
                    <span>Customer Checkout Preview</span>
                  </span>
                  <span className="text-[10px] text-gray-400">Live preview</span>
                </div>

                <div className="p-3.5 rounded-xl border border-green-200 bg-green-50/50 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                      🏷️
                    </div>
                    <div>
                      <p className="font-mono font-black text-sm text-green-900">
                        {code.trim().toUpperCase() || 'PROMOCODE'}
                      </p>
                      <p className="text-[11px] text-green-700 font-medium">
                        {discountType === 'percentage'
                          ? `${discountValue || 0}% off your farm basket`
                          : `${formatNaira(Number(discountValue) || 0)} off total`}
                        {Number(minOrderAmount) > 0 && ` on orders above ${formatNaira(Number(minOrderAmount))}`}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase text-green-800 bg-green-200/60 px-2.5 py-1 rounded-full shrink-0">
                    Applied
                  </span>
                </div>
              </div>

              {/* FORM SUBMISSION BUTTONS */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-green-600 hover:bg-green-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Coupon' : 'Publish Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          6. SQL SETUP HELPER MODAL
      ========================================================= */}
      {isSqlModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsSqlModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>

            <h2 className="text-lg font-black text-gray-900 mb-1">
              Supabase SQL Table Setup (Coupons)
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              To persist coupons in your remote PostgreSQL database, run this script in the Supabase SQL Editor.
            </p>

            <div className="bg-gray-900 rounded-xl p-4 relative overflow-x-auto text-[11px] font-mono text-green-400 mb-4">
              <pre>{SQL_COUPONS_SETUP_SCRIPT}</pre>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-gray-100">
              <span className="text-[11px] text-gray-400">
                Works seamlessly in offline/local storage mode without SQL execution.
              </span>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                {copiedSql ? (
                  <>
                    <FiCheckCircle className="w-3.5 h-3.5 text-white" />
                    <span>Copied Script!</span>
                  </>
                ) : (
                  <>
                    <FiCopy className="w-3.5 h-3.5" />
                    <span>Copy SQL Script</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
