'use client';
import { useState, useMemo } from 'react';
import Image from 'next/image';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { formatNaira } from '@/utils/format';
import { FEATURES } from '@/config/features';
import { exportToCsv, CsvColumn } from '@/utils/exportToCsv';
import {
  FiTrendingUp,
  FiDollarSign,
  FiPieChart,
  FiShoppingBag,
  FiArrowUpRight,
  FiDownload,
  FiActivity,
  FiLayers,
} from 'react-icons/fi';

// Helper function for the Activity Feed
const timeAgo = (dateString: string) => {
  const now = new Date();
  const past = new Date(dateString);
  const diffMs = now.getTime() - past.getTime();
  const diffMins = Math.round(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  return `${diffDays}d ago`;
};

interface DashboardOrderItem {
  product_id?: string;
  product_name: string;
  quantity: number;
  price_at_purchase: number;
}

interface DashboardOrder {
  id: string;
  created_at: string;
  total_amount: number;
  payment_method: string;
  delivery_status: string | null;
  tracking_number?: string;
  order_items?: DashboardOrderItem[];
}

interface DashboardCampaign {
  id: string;
  name: string;
  current_group_buyers: number;
  group_threshold: number;
  image_url: string | null;
}

interface AdminNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  created_at: string;
}

interface DashboardProduct {
  id: string;
  name: string;
  category: string;
  price_per_unit: number;
  cost_price?: number | null;
}

interface AdminDashboardClientProps {
  initialOrders: DashboardOrder[];
  initialCampaigns: DashboardCampaign[];
  initialNotifications: AdminNotification[];
  initialProducts?: DashboardProduct[];
}

// Benchmark COGS % by category when explicit cost_price is not yet entered
const CATEGORY_COGS_BENCHMARK: Record<string, number> = {
  vegetables: 0.60, // 40% margin
  fruits: 0.60,     // 40% margin
  tubers: 0.70,     // 30% margin
  grains: 0.70,     // 30% margin
  livestock: 0.75,  // 25% margin
};
const DEFAULT_COGS_RATIO = 0.65; // 35% margin fallback

export default function AdminDashboardClient({
  initialOrders,
  initialCampaigns,
  initialNotifications,
  initialProducts = [],
}: AdminDashboardClientProps) {
  // --- FILTER STATES ---
  const [globalTimeframe, setGlobalTimeframe] = useState<'today' | '7d' | '30d' | '90d' | 'year' | 'all'>('30d');
  const [trendTimeframe, setTrendTimeframe] = useState<'7d' | '30d' | 'year'>('30d');
  const [chartView, setChartView] = useState<'both' | 'revenue' | 'profit'>('both');

  // --- FILTER ENGINE: Apply Global Timeframe ---
  const filteredGlobalOrders = useMemo(() => {
    if (globalTimeframe === 'all') return initialOrders;

    const now = new Date().getTime();
    const day = 24 * 60 * 60 * 1000;

    return initialOrders.filter((order) => {
      const orderDate = new Date(order.created_at).getTime();
      const diff = now - orderDate;

      if (globalTimeframe === 'today') return diff <= day;
      if (globalTimeframe === '7d') return diff <= 7 * day;
      if (globalTimeframe === '30d') return diff <= 30 * day;
      if (globalTimeframe === '90d') return diff <= 90 * day;
      if (globalTimeframe === 'year') return diff <= 365 * day;
      return true;
    });
  }, [initialOrders, globalTimeframe]);

  // Helper to compute COGS for an individual order
  const computeOrderCogs = (order: DashboardOrder, productMap: Map<string, DashboardProduct>) => {
    if (!order.order_items || order.order_items.length === 0) {
      return Math.round(order.total_amount * DEFAULT_COGS_RATIO);
    }

    let totalCogs = 0;
    for (const item of order.order_items) {
      const matched =
        productMap.get(item.product_id || '') ||
        productMap.get(item.product_name.toLowerCase());
      let unitCost: number;

      if (matched?.cost_price && matched.cost_price > 0) {
        unitCost = matched.cost_price;
      } else {
        const cat = (matched?.category || '').toLowerCase();
        const cogsRatio = CATEGORY_COGS_BENCHMARK[cat] || DEFAULT_COGS_RATIO;
        unitCost = Math.round(item.price_at_purchase * cogsRatio);
      }

      totalCogs += unitCost * item.quantity;
    }

    return Math.min(order.total_amount, totalCogs);
  };

  // --- FEATURE 6: FINANCIAL & PROFITABILITY ANALYSIS ENGINE ---
  const financialAnalysis = useMemo(() => {
    const prodMap = new Map<string, DashboardProduct>();
    initialProducts.forEach((p) => {
      prodMap.set(p.id, p);
      prodMap.set(p.name.toLowerCase(), p);
    });

    let totalRevenue = 0;
    let totalCogs = 0;

    const categoryMap: Record<string, { revenue: number; cogs: number; profit: number }> = {};
    const productProfitMap: Record<
      string,
      { name: string; category: string; units: number; revenue: number; cogs: number; profit: number }
    > = {};

    filteredGlobalOrders.forEach((order) => {
      totalRevenue += order.total_amount;
      const orderCogs = computeOrderCogs(order, prodMap);
      totalCogs += orderCogs;

      // Track per item
      if (order.order_items && order.order_items.length > 0) {
        order.order_items.forEach((item) => {
          const matched =
            prodMap.get(item.product_id || '') ||
            prodMap.get(item.product_name.toLowerCase());
          const cat = matched?.category || 'General Produce';
          const unitCost =
            matched?.cost_price && matched.cost_price > 0
              ? matched.cost_price
              : Math.round(item.price_at_purchase * (CATEGORY_COGS_BENCHMARK[cat.toLowerCase()] || DEFAULT_COGS_RATIO));

          const itemRev = item.quantity * item.price_at_purchase;
          const itemCogs = unitCost * item.quantity;
          const itemProfit = itemRev - itemCogs;

          if (!categoryMap[cat]) categoryMap[cat] = { revenue: 0, cogs: 0, profit: 0 };
          categoryMap[cat].revenue += itemRev;
          categoryMap[cat].cogs += itemCogs;
          categoryMap[cat].profit += itemProfit;

          const prodKey = item.product_name;
          if (!productProfitMap[prodKey]) {
            productProfitMap[prodKey] = {
              name: item.product_name,
              category: cat,
              units: 0,
              revenue: 0,
              cogs: 0,
              profit: 0,
            };
          }
          productProfitMap[prodKey].units += item.quantity;
          productProfitMap[prodKey].revenue += itemRev;
          productProfitMap[prodKey].cogs += itemCogs;
          productProfitMap[prodKey].profit += itemProfit;
        });
      } else {
        const cat = 'General Produce';
        if (!categoryMap[cat]) categoryMap[cat] = { revenue: 0, cogs: 0, profit: 0 };
        categoryMap[cat].revenue += order.total_amount;
        categoryMap[cat].cogs += orderCogs;
        categoryMap[cat].profit += order.total_amount - orderCogs;
      }
    });

    const grossProfit = Math.max(0, totalRevenue - totalCogs);
    const blendedMargin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    // Category profitability list
    const categoryBreakdown = Object.keys(categoryMap)
      .map((cat) => {
        const data = categoryMap[cat];
        const margin = data.revenue > 0 ? (data.profit / data.revenue) * 100 : 0;
        return {
          category: cat,
          revenue: data.revenue,
          cogs: data.cogs,
          profit: data.profit,
          margin: Math.round(margin * 10) / 10,
        };
      })
      .sort((a, b) => b.profit - a.profit);

    // Top produce items by profit
    const topProfitProducts = Object.values(productProfitMap)
      .map((p) => ({
        ...p,
        margin: p.revenue > 0 ? Math.round((p.profit / p.revenue) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 6);

    return {
      totalRevenue,
      totalCogs,
      grossProfit,
      blendedMargin: Math.round(blendedMargin * 10) / 10,
      categoryBreakdown,
      topProfitProducts,
    };
  }, [filteredGlobalOrders, initialProducts]);

  // --- DUAL-AXIS REVENUE & GROSS PROFIT VELOCITY CHART ---
  const profitTrendData = useMemo(() => {
    const prodMap = new Map<string, DashboardProduct>();
    initialProducts.forEach((p) => {
      prodMap.set(p.id, p);
      prodMap.set(p.name.toLowerCase(), p);
    });

    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const trendOrders = initialOrders.filter((order) => {
      const diff = now - new Date(order.created_at).getTime();
      if (trendTimeframe === '7d') return diff <= 7 * day;
      if (trendTimeframe === '30d') return diff <= 30 * day;
      if (trendTimeframe === 'year') return diff <= 365 * day;
      return true;
    });

    const grouped: Record<string, { revenue: number; cogs: number; profit: number }> = {};

    trendOrders.forEach((order) => {
      const dateObj = new Date(order.created_at);
      const dateKey =
        trendTimeframe === 'year'
          ? dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
          : dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      if (!grouped[dateKey]) grouped[dateKey] = { revenue: 0, cogs: 0, profit: 0 };
      const cogs = computeOrderCogs(order, prodMap);
      grouped[dateKey].revenue += order.total_amount;
      grouped[dateKey].cogs += cogs;
      grouped[dateKey].profit += order.total_amount - cogs;
    });

    return Object.keys(grouped)
      .map((date) => {
        const rev = grouped[date].revenue;
        const prof = Math.max(0, grouped[date].profit);
        const margin = rev > 0 ? Math.round((prof / rev) * 100) : 0;
        return {
          date,
          revenue: rev,
          profit: prof,
          margin,
        };
      })
      .reverse();
  }, [initialOrders, initialProducts, trendTimeframe]);

  // --- PAYMENT METHOD BREAKDOWN ---
  const paymentMethodData = useMemo(() => {
    let paystack = 0;
    let offline = 0;
    filteredGlobalOrders.forEach((order) => {
      const method = String(order.payment_method).toLowerCase();
      if (method === 'paystack') paystack += order.total_amount;
      else if (method === 'offline') offline += order.total_amount;
    });
    return [
      { name: 'Paystack (Online)', value: paystack, color: '#0F3024' },
      { name: 'Offline Transfer', value: offline, color: '#C05E44' },
    ];
  }, [filteredGlobalOrders]);

  // --- LOGISTICS STATUS ---
  const logisticsData = useMemo(() => {
    const grouped: Record<string, number> = {};
    filteredGlobalOrders.forEach((order) => {
      const status = order.delivery_status || 'Pending Delivery';
      grouped[status] = (grouped[status] || 0) + 1;
    });
    return Object.keys(grouped).map((status) => ({
      name: status,
      count: grouped[status],
      color: status === 'Delivered' ? '#10b981' : status === 'Delayed' ? '#ef4444' : '#f59e0b',
    }));
  }, [filteredGlobalOrders]);

  const totalPaidOrders = filteredGlobalOrders.length;
  const averageOrderValue = totalPaidOrders > 0 ? financialAnalysis.totalRevenue / totalPaidOrders : 0;

  // --- CSV EXPORT: EXECUTIVE FINANCIAL & PROFITABILITY SUMMARY ---
  const handleExportFinancialSummary = () => {
    if (filteredGlobalOrders.length === 0) {
      alert('No verified order records available in this timeframe to export.');
      return;
    }

    const prodMap = new Map<string, DashboardProduct>();
    initialProducts.forEach((p) => {
      prodMap.set(p.id, p);
      prodMap.set(p.name.toLowerCase(), p);
    });

    const columns: CsvColumn<DashboardOrder>[] = [
      {
        header: 'Order Date & Time',
        accessor: (order) =>
          new Date(order.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      },
      {
        header: 'Tracking Number',
        accessor: (order) => order.tracking_number || order.id.slice(0, 8),
      },
      {
        header: 'Gross Revenue (NGN)',
        accessor: (order) => order.total_amount,
      },
      {
        header: 'Estimated COGS (NGN)',
        accessor: (order) => computeOrderCogs(order, prodMap),
      },
      {
        header: 'Gross Profit (NGN)',
        accessor: (order) => {
          const cogs = computeOrderCogs(order, prodMap);
          return Math.max(0, order.total_amount - cogs);
        },
      },
      {
        header: 'Gross Margin (%)',
        accessor: (order) => {
          const cogs = computeOrderCogs(order, prodMap);
          const profit = order.total_amount - cogs;
          return order.total_amount > 0 ? `${(((profit) / order.total_amount) * 100).toFixed(1)}%` : '0%';
        },
      },
      {
        header: 'Payment Channel',
        accessor: (order) => (order.payment_method || 'Online').toUpperCase(),
      },
      {
        header: 'Fulfillment Status',
        accessor: (order) => order.delivery_status || 'Pending Delivery',
      },
    ];

    const timestamp = new Date().toISOString().slice(0, 10);
    exportToCsv(`ggn_financial_profitability_${globalTimeframe}_${timestamp}`, filteredGlobalOrders, columns);
  };

  return (
    <div className="space-y-8">
      {/* HEADER & GLOBAL FILTER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
              Financial Intelligence
            </span>
            <span className="text-xs text-gray-500 font-medium">Profit Margins & COGS</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#0F3024] tracking-tight">Executive Financial Overview</h1>
          <p className="text-gray-600 mt-1 text-sm">
            Monitor farm revenue velocity, procurement costs (COGS), and gross profit margins across product lines.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="bg-white p-1.5 rounded-2xl shadow-xs border border-gray-200 flex items-center gap-2">
            <span className="text-xs font-bold text-gray-500 px-2 uppercase tracking-wider">Timeframe:</span>
            <select
              value={globalTimeframe}
              onChange={(e) => setGlobalTimeframe(e.target.value as typeof globalTimeframe)}
              className="bg-gray-50 border border-gray-200 text-gray-800 text-xs rounded-xl focus:ring-[#0F3024] focus:border-[#0F3024] block p-2 outline-none font-bold cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="year">Past Year</option>
              <option value="all">All Time</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportFinancialSummary}
            disabled={filteredGlobalOrders.length === 0}
            className="inline-flex items-center gap-1.5 bg-[#0F3024] hover:bg-[#164332] text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs transition-all disabled:bg-gray-300 disabled:cursor-not-allowed cursor-pointer"
            title="Download CSV report of verified orders with COGS & Gross Profit"
          >
            <FiDownload className="w-3.5 h-3.5" />
            <span>Export Profitability CSV</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FEATURE 6: EXECUTIVE FINANCIAL & PROFITABILITY KPI CARDS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Verified Gross Revenue */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 border-l-4 border-l-[#0F3024] transition-all hover:shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Verified Revenue</p>
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold">100%</span>
          </div>
          <p className="text-2xl font-black text-gray-900">{formatNaira(financialAnalysis.totalRevenue)}</p>
          <p className="text-[11px] text-gray-500 mt-1">
            From <span className="font-bold text-gray-700">{totalPaidOrders} paid orders</span>
          </p>
        </div>

        {/* Estimated COGS */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 border-l-4 border-l-amber-500 transition-all hover:shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Estimated COGS</p>
            <span className="p-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
              {financialAnalysis.totalRevenue > 0
                ? `${Math.round((financialAnalysis.totalCogs / financialAnalysis.totalRevenue) * 100)}%`
                : '0%'}
            </span>
          </div>
          <p className="text-2xl font-black text-amber-900">{formatNaira(financialAnalysis.totalCogs)}</p>
          <p className="text-[11px] text-amber-700 mt-1">Farm procurement & packaging cost</p>
        </div>

        {/* Net Gross Profit */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 border-l-4 border-l-emerald-600 transition-all hover:shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Net Gross Profit</p>
            <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-black">Earnings</span>
          </div>
          <p className="text-2xl font-black text-emerald-700">{formatNaira(financialAnalysis.grossProfit)}</p>
          <p className="text-[11px] text-emerald-800 mt-1 font-medium">Revenue minus COGS</p>
        </div>

        {/* Blended Gross Margin % */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 border-l-4 border-l-indigo-600 transition-all hover:shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Blended Margin</p>
            <span
              className={`text-xs font-black px-2 py-0.5 rounded-full ${
                financialAnalysis.blendedMargin >= 35
                  ? 'bg-emerald-100 text-emerald-800'
                  : financialAnalysis.blendedMargin >= 25
                  ? 'bg-yellow-100 text-yellow-800'
                  : 'bg-red-100 text-red-800'
              }`}
            >
              {financialAnalysis.blendedMargin >= 35 ? 'Healthy' : 'Moderate'}
            </span>
          </div>
          <p className="text-2xl font-black text-indigo-950">{financialAnalysis.blendedMargin}%</p>
          <p className="text-[11px] text-gray-500 mt-1">
            AOV: <span className="font-bold text-gray-700">{formatNaira(Math.round(averageOrderValue))}</span>
          </p>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FEATURE 6: DUAL-AXIS REVENUE & PROFIT VELOCITY CHART */}
      {/* ========================================================================= */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h3 className="text-lg font-black text-gray-900 tracking-tight">Revenue vs. Gross Profit Velocity</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Dual-layer comparison of gross receipts against net profit margins over time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Chart Layer Toggle */}
            <div className="flex bg-gray-100 p-1 rounded-xl">
              <button
                onClick={() => setChartView('both')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  chartView === 'both' ? 'bg-[#0F3024] text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Both Layers
              </button>
              <button
                onClick={() => setChartView('revenue')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  chartView === 'revenue' ? 'bg-[#0F3024] text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Revenue Only
              </button>
              <button
                onClick={() => setChartView('profit')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  chartView === 'profit' ? 'bg-[#0F3024] text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Profit Only
              </button>
            </div>

            {/* Timeframe Toggles */}
            <div className="flex bg-gray-100 p-1 rounded-xl">
              <button
                onClick={() => setTrendTimeframe('7d')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  trendTimeframe === '7d' ? 'bg-white shadow-2xs text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                7 Days
              </button>
              <button
                onClick={() => setTrendTimeframe('30d')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  trendTimeframe === '30d' ? 'bg-white shadow-2xs text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setTrendTimeframe('year')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  trendTimeframe === 'year' ? 'bg-white shadow-2xs text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                This Year
              </button>
            </div>
          </div>
        </div>

        <div className="h-80 w-full">
          {profitTrendData.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center text-gray-400 italic bg-gray-50 rounded-xl border border-dashed border-gray-200 text-sm">
              No financial data in this timeframe.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={profitTrendData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.6} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F3024" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#0F3024" stopOpacity={0.1} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  dy={10}
                  minTickGap={20}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  tickFormatter={(value) => `₦${(value / 1000).toFixed(0)}k`}
                />
                <RechartsTooltip
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(value: any, name: any) => {
                    const label = name === 'revenue' ? 'Gross Revenue' : 'Gross Profit';
                    return [formatNaira(Number(value || 0)), label];
                  }}
                  contentStyle={{
                    borderRadius: '16px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                  }}
                />
                {(chartView === 'both' || chartView === 'revenue') && (
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorRevenue)"
                    activeDot={{ r: 6, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
                  />
                )}
                {(chartView === 'both' || chartView === 'profit') && (
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#0F3024"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#colorProfit)"
                    activeDot={{ r: 6, fill: '#0F3024', stroke: '#fff', strokeWidth: 2 }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FEATURE 6: CATEGORY MARGIN MATRIX & TOP PROFIT PRODUCE ITEMS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CATEGORY MARGIN MATRIX */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">Category Margin Matrix</h3>
              <p className="text-xs text-gray-500">Gross profit contribution by agricultural sector</p>
            </div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              {globalTimeframe.toUpperCase()}
            </span>
          </div>

          <div className="space-y-4">
            {financialAnalysis.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-8 text-center">No category data in this timeframe.</p>
            ) : (
              financialAnalysis.categoryBreakdown.map((item, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-gray-50/60 border border-gray-100">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-bold text-sm text-gray-900">{item.category}</span>
                    <span
                      className={`text-xs font-black px-2 py-0.5 rounded-md ${
                        item.margin >= 35
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.margin >= 25
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {item.margin}% Margin
                    </span>
                  </div>

                  <div className="w-full bg-gray-200 rounded-full h-2 mb-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full transition-all duration-700 ${
                        item.margin >= 35 ? 'bg-emerald-600' : item.margin >= 25 ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(5, item.margin * 1.5))}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Revenue: <strong className="text-gray-800">{formatNaira(item.revenue)}</strong></span>
                    <span>COGS: <strong className="text-gray-600">{formatNaira(item.cogs)}</strong></span>
                    <span>Profit: <strong className="text-emerald-700">{formatNaira(item.profit)}</strong></span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* TOP PROFITABLE PRODUCE LEADERBOARD */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">Top Margin Earners</h3>
              <p className="text-xs text-gray-500">Highest gross profit generating produce</p>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Ranked by Profit
            </span>
          </div>

          <div className="overflow-x-auto">
            {financialAnalysis.topProfitProducts.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-8 text-center">No sales data in this timeframe.</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 uppercase tracking-wider font-bold">
                    <th className="pb-2.5">Produce Item</th>
                    <th className="pb-2.5 text-center">Units Sold</th>
                    <th className="pb-2.5 text-right">Revenue</th>
                    <th className="pb-2.5 text-right">Gross Profit</th>
                    <th className="pb-2.5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {financialAnalysis.topProfitProducts.map((p, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/60">
                      <td className="py-2.5">
                        <p className="font-bold text-gray-900">{p.name}</p>
                        <p className="text-[10px] text-gray-400">{p.category}</p>
                      </td>
                      <td className="py-2.5 text-center font-bold text-gray-700">{p.units}</td>
                      <td className="py-2.5 text-right font-medium text-gray-700">{formatNaira(p.revenue)}</td>
                      <td className="py-2.5 text-right font-black text-emerald-700">{formatNaira(p.profit)}</td>
                      <td className="py-2.5 text-right">
                        <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                          {p.margin}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* --- CHART ROW 3: PAYMENT METHOD & LOGISTICS VELOCITY --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PAYMENT METHOD DOUGHNUT CHART */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200">
          <h3 className="text-base font-black text-gray-900 mb-1">Revenue by Payment Channel</h3>
          <p className="text-xs text-gray-500 mb-6">
            Currently showing data for: <span className="font-bold text-gray-700">{globalTimeframe.toUpperCase()}</span>
          </p>

          <div className="h-64 w-full">
            {paymentMethodData.every((d) => d.value === 0) ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 italic bg-gray-50 rounded-xl border border-dashed border-gray-200 text-xs">
                No payment data in this timeframe.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentMethodData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {paymentMethodData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value: unknown) => formatNaira(Number(value || 0))}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* LOGISTICS BAR CHART */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200">
          <h3 className="text-base font-black text-gray-900 mb-1">Fulfillment Velocity</h3>
          <p className="text-xs text-gray-500 mb-6">
            Currently showing data for: <span className="font-bold text-gray-700">{globalTimeframe.toUpperCase()}</span>
          </p>

          <div className="h-64 w-full">
            {logisticsData.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 italic bg-gray-50 rounded-xl border border-dashed border-gray-200 text-xs">
                No logistics data in this timeframe.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={logisticsData} layout="vertical" margin={{ top: 0, right: 30, left: 30, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#4b5563', fontSize: 11, fontWeight: 'bold' }}
                    width={90}
                  />
                  <RechartsTooltip
                    cursor={{ fill: '#f3f4f6' }}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={24}>
                    {logisticsData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* --- ROW 4: LIVE OPERATIONS FEED & CAMPAIGN RADAR --- */}
      <div className={`grid grid-cols-1 ${FEATURES.ENABLE_GROUP_BUY ? 'lg:grid-cols-3' : 'lg:grid-cols-1'} gap-6`}>
        {/* LEFT COL: LIVE ACTIVITY FEED */}
        <div
          className={`${
            FEATURES.ENABLE_GROUP_BUY ? 'lg:col-span-2' : 'lg:col-span-1'
          } bg-white p-6 rounded-2xl shadow-xs border border-gray-200 flex flex-col h-96`}
        >
          <h3 className="text-base font-black text-gray-900 mb-4 flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            Live Operations Feed
          </h3>

          <div className="flex-1 overflow-y-auto pr-2 space-y-4">
            {initialNotifications.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 italic text-xs">
                No recent activity detected.
              </div>
            ) : (
              initialNotifications.map((notif) => (
                <div key={notif.id} className="flex gap-4 items-start pb-4 border-b border-gray-50 last:border-0 last:pb-0">
                  <div
                    className={`p-2 rounded-xl mt-0.5 ${
                      notif.type === 'group_complete'
                        ? 'bg-green-100 text-green-700'
                        : notif.type === 'group_join'
                        ? 'bg-teal-100 text-teal-700'
                        : notif.type === 'bulk_order'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {notif.type === 'group_complete' ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : notif.type === 'group_join' ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                      </svg>
                    ) : notif.type === 'bulk_order' ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                      </svg>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <p className="text-xs font-bold text-gray-900">{notif.title}</p>
                      <span className="text-[10px] font-medium text-gray-400 whitespace-nowrap">
                        {timeAgo(notif.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">{notif.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT COL: ACTIVE CAMPAIGN RADAR */}
        {FEATURES.ENABLE_GROUP_BUY && (
          <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200 flex flex-col h-96">
            <h3 className="text-base font-black text-gray-900 mb-4">Active Campaign Radar</h3>

            <div className="flex-1 overflow-y-auto pr-2 space-y-4">
              {initialCampaigns.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-center">
                  <span className="text-2xl mb-1">📡</span>
                  <p className="text-gray-400 italic text-xs">No active group buys running right now.</p>
                </div>
              ) : (
                initialCampaigns.map((camp) => {
                  const isComplete = camp.current_group_buyers >= camp.group_threshold;
                  const progress = Math.min(100, (camp.current_group_buyers / camp.group_threshold) * 100);

                  return (
                    <div key={camp.id} className="relative">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="relative w-10 h-10 rounded-xl bg-gray-100 overflow-hidden border border-gray-200 shrink-0">
                          {camp.image_url ? (
                            <Image src={camp.image_url} alt={camp.name} fill sizes="40px" className="object-cover" />
                          ) : null}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1">
                            <p className="text-xs font-bold text-gray-900 truncate">{camp.name}</p>
                            <span
                              className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase ${
                                isComplete ? 'bg-emerald-100 text-emerald-800' : 'text-gray-500'
                              }`}
                            >
                              {isComplete ? 'Target Hit' : `${camp.current_group_buyers}/${camp.group_threshold}`}
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full transition-all duration-1000 ${
                                isComplete ? 'bg-emerald-600' : 'bg-teal-500'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
