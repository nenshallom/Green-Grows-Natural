'use client';
import React, { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import {
  CustomerProfile,
  Order,
  OrderItem,
  CustomerSegmentKey,
  CUSTOMER_SEGMENTS,
  computeCustomerSegment,
} from '@/types';
import { formatNaira, getErrorMessage } from '@/utils/format';
import { exportToCsv, CsvColumn } from '@/utils/exportToCsv';
import {
  buildWhatsAppMessage,
  getWhatsAppUrl,
  WhatsAppTemplateKey,
  normalizeWhatsAppPhone,
} from '@/utils/whatsapp';
import {
  FiMessageSquare,
  FiSend,
  FiCopy,
  FiCheck,
  FiTag,
  FiSave,
  FiExternalLink,
  FiFilter,
  FiSearch,
  FiUser,
  FiClock,
  FiShoppingBag,
  FiDollarSign,
  FiAlertTriangle,
} from 'react-icons/fi';

const QUICK_TAGS = [
  'Prefers Morning Delivery (8am-12pm)',
  'Prefers Afternoon Delivery (1pm-5pm)',
  'Calls Before Gate Entry',
  'Prefers Firm Fresh Produce',
  'VIP Priority Packing',
  'Prefers Bank Transfer',
  'Office Address (Weekdays Only)',
  'Handle Leafy Greens with Care',
];

export default function AdminCustomersPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // UI Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<'newest-account' | 'ltv-desc' | 'orders-desc' | 'recent-active'>('newest-account');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('all');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegmentKey>('all');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Modal State
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'paystack' | 'offline'>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [expandedOrderItems, setExpandedOrderItems] = useState<OrderItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // WhatsApp CRM State inside Modal
  const [activeTemplate, setActiveTemplate] = useState<WhatsAppTemplateKey>('harvest_drop');
  const [customMessage, setCustomMessage] = useState('');
  const [copied, setCopied] = useState(false);

  // Customer Notes State inside Modal
  const [customerNotes, setCustomerNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Load customer notes and pre-fill WhatsApp message when a customer is selected
  useEffect(() => {
    if (!selectedCustomer) return;

    setHistoryFilter('all');
    setExpandedOrderId(null);
    setExpandedOrderItems([]);
    setCopied(false);

    // Load admin notes from localStorage
    const savedNotes = typeof window !== 'undefined'
      ? localStorage.getItem(`ggn_admin_notes_${selectedCustomer.email}`) || selectedCustomer.admin_notes || ''
      : selectedCustomer.admin_notes || '';
    setCustomerNotes(savedNotes);

    // Choose smart default template based on customer RFM segment
    let initialTemplate: WhatsAppTemplateKey = 'harvest_drop';
    if (selectedCustomer.segment === 'lead') {
      initialTemplate = 'welcome_lead';
    } else if (selectedCustomer.segment === 'vip') {
      initialTemplate = 'vip_appreciation';
    } else if (selectedCustomer.segment === 'at_risk') {
      initialTemplate = 'harvest_drop';
    } else if (selectedCustomer.segment === 'dormant') {
      initialTemplate = 'inactivity_checkin';
    } else if (selectedCustomer.segment === 'first_timer') {
      initialTemplate = 'direct_chat';
    }

    setActiveTemplate(initialTemplate);
    const msg = buildWhatsAppMessage(initialTemplate, {
      customerName: `${selectedCustomer.first_name} ${selectedCustomer.last_name}`.trim(),
      trackingNumber: selectedCustomer.order_history[0]?.tracking_number,
      deliveryAddress: selectedCustomer.shipping_address,
      couponCode: 'HARVEST10',
    });
    setCustomMessage(msg);
  }, [selectedCustomer]);

  const handleTemplateChange = (template: WhatsAppTemplateKey) => {
    if (!selectedCustomer) return;
    setActiveTemplate(template);
    const msg = buildWhatsAppMessage(template, {
      customerName: `${selectedCustomer.first_name} ${selectedCustomer.last_name}`.trim(),
      trackingNumber: selectedCustomer.order_history[0]?.tracking_number,
      deliveryAddress: selectedCustomer.shipping_address,
      couponCode: template === 'welcome_lead' ? 'WELCOME1000' : 'HARVEST10',
    });
    setCustomMessage(msg);
  };

  const handleSaveNotes = () => {
    if (!selectedCustomer) return;
    setSavingNotes(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`ggn_admin_notes_${selectedCustomer.email}`, customerNotes);
      }
      // Update local state copy
      setCustomers(prev =>
        prev.map(c => (c.email === selectedCustomer.email ? { ...c, admin_notes: customerNotes } : c))
      );
      setSelectedCustomer(prev => (prev ? { ...prev, admin_notes: customerNotes } : null));
      toast.success('Customer notes & preferences saved!');
    } catch {
      toast.error('Could not save notes to local storage');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleAddTagToNotes = (tag: string) => {
    setCustomerNotes(prev => {
      if (prev.includes(tag)) return prev;
      const separator = prev.trim() ? '\n• ' : '• ';
      return `${prev.trim()}${separator}${tag}`;
    });
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopied(true);
      toast.success('WhatsApp message copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const fetchAndProcessCustomers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/customers');
      const payload = (await res.json()) as {
        authUsers?: Array<{ email: string; created_at: string; raw_meta?: Record<string, unknown> }>;
        orders?: Order[];
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error || 'Failed to load customer CRM');

      const authUsers = payload.authUsers || [];
      const allOrders = payload.orders || [];

      const profileMap = new Map<string, CustomerProfile>();

      interface AuthUserMeta {
        first_name?: string;
        last_name?: string;
        full_name?: string;
        phone_number?: string;
      }
      interface AuthUserRecord {
        email: string;
        created_at: string;
        raw_meta?: AuthUserMeta;
      }

      ((authUsers as AuthUserRecord[]) || []).forEach((u) => {
        const meta = u.raw_meta || {};
        profileMap.set(u.email, {
          is_registered: true,
          account_created_at: u.created_at,
          email: u.email,
          first_name: meta.first_name || meta.full_name?.split(' ')[0] || 'Guest',
          last_name: meta.last_name || meta.full_name?.split(' ')[1] || 'User',
          phone: meta.phone_number || 'No Phone',
          shipping_address: 'No Default Address',
          state: 'N/A',
          lga: 'N/A',
          total_orders: 0,
          lifetime_value: 0,
          last_active_date: u.created_at,
          order_history: [],
        });
      });

      ((allOrders as Order[]) || []).forEach((order) => {
        const email = order.email || `guest-${order.id}`;

        if (profileMap.has(email)) {
          const cust = profileMap.get(email)!;
          cust.total_orders += 1;
          if (order.payment_status === 'paid') cust.lifetime_value += order.total_amount;
          cust.order_history.push(order);
          if (new Date(order.created_at) >= new Date(cust.last_active_date)) {
            cust.last_active_date = order.created_at;
            cust.shipping_address = order.shipping_address || cust.shipping_address;
            cust.state = order.state || cust.state;
            cust.lga = order.lga || cust.lga;
            if (order.contact_phone && (!cust.phone || cust.phone === 'No Phone')) {
              cust.phone = order.contact_phone;
            }
          }
        } else {
          profileMap.set(email, {
            is_registered: false,
            account_created_at: order.created_at,
            email: order.email || 'No Email',
            first_name: order.first_name || 'Guest',
            last_name: order.last_name || 'User',
            phone: order.contact_phone || 'No Phone',
            shipping_address: order.shipping_address || 'No Address',
            state: order.state || 'N/A',
            lga: order.lga || 'N/A',
            total_orders: 1,
            lifetime_value: order.payment_status === 'paid' ? order.total_amount : 0,
            last_active_date: order.created_at,
            order_history: [order],
          });
        }
      });

      profileMap.forEach((cust) => {
        cust.order_history.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        // Compute RFM Segment
        cust.segment = computeCustomerSegment({
          total_orders: cust.total_orders,
          lifetime_value: cust.lifetime_value,
          last_active_date: cust.last_active_date,
          account_created_at: cust.account_created_at,
        });
        // Check saved notes from localStorage
        if (typeof window !== 'undefined') {
          const saved = localStorage.getItem(`ggn_admin_notes_${cust.email}`);
          if (saved) cust.admin_notes = saved;
        }
      });

      setCustomers(Array.from(profileMap.values()));
    } catch (error) {
      console.error('Error processing CRM:', getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAndProcessCustomers();
  }, []);

  // --- RFM SEGMENT COUNTS (For Quick Metric Cards) ---
  const segmentCounts = useMemo(() => {
    const counts: Record<CustomerSegmentKey | 'all', number> = {
      all: customers.length,
      vip: 0,
      regular: 0,
      first_timer: 0,
      at_risk: 0,
      dormant: 0,
      lead: 0,
    };
    customers.forEach((c) => {
      if (c.segment && counts[c.segment] !== undefined) {
        counts[c.segment]++;
      }
    });
    return counts;
  }, [customers]);

  // --- DATA PIPELINE ---
  const processedCustomers = useMemo(() => {
    const result = customers.filter((cust) => {
      // 1. Search
      const searchLower = searchTerm.toLowerCase();
      const fName = String(cust.first_name || '').toLowerCase();
      const lName = String(cust.last_name || '').toLowerCase();
      const cEmail = String(cust.email || '').toLowerCase();
      const cPhone = String(cust.phone || '');
      const matchesSearch =
        fName.includes(searchLower) ||
        lName.includes(searchLower) ||
        cEmail.includes(searchLower) ||
        cPhone.includes(searchTerm);

      // 2. Date Filter
      let matchesDate = true;
      if (dateFilter !== 'all') {
        const createdDate = new Date(cust.account_created_at).getTime();
        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;

        if (dateFilter === 'today') matchesDate = now - createdDate <= oneDay;
        if (dateFilter === 'week') matchesDate = now - createdDate <= 7 * oneDay;
        if (dateFilter === 'month') matchesDate = now - createdDate <= 30 * oneDay;
        if (dateFilter === 'year') matchesDate = now - createdDate <= 365 * oneDay;
      }

      // 3. Segment Filter
      let matchesSegment = true;
      if (segmentFilter !== 'all') {
        matchesSegment = cust.segment === segmentFilter;
      }

      return matchesSearch && matchesDate && matchesSegment;
    });

    result.sort((a, b) => {
      if (sortConfig === 'ltv-desc') return b.lifetime_value - a.lifetime_value;
      if (sortConfig === 'orders-desc') return b.total_orders - a.total_orders;
      if (sortConfig === 'recent-active')
        return new Date(b.last_active_date).getTime() - new Date(a.last_active_date).getTime();
      if (sortConfig === 'newest-account')
        return new Date(b.account_created_at).getTime() - new Date(a.account_created_at).getTime();
      return 0;
    });

    return result;
  }, [customers, searchTerm, dateFilter, sortConfig, segmentFilter]);

  const totalPages = Math.ceil(processedCustomers.length / itemsPerPage);
  const currentCustomers = processedCustomers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, dateFilter, sortConfig, segmentFilter]);

  const handleToggleOrderDetails = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    setLoadingItems(true);
    try {
      const res = await fetch(`/api/admin/customers?orderId=${encodeURIComponent(orderId)}`);
      const payload = (await res.json()) as { items?: OrderItem[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to load order items');
      setExpandedOrderItems(payload.items || []);
    } catch (error) {
      console.error('Error fetching items:', getErrorMessage(error));
    } finally {
      setLoadingItems(false);
    }
  };

  const filteredOrderHistory =
    selectedCustomer?.order_history.filter(
      (order) => historyFilter === 'all' || order.payment_method === historyFilter
    ) || [];

  // --- UPGRADED CSV EXPORT (Includes RFM Segment & Admin Notes) ---
  const exportToCSV = () => {
    if (processedCustomers.length === 0) {
      toast.warning('No customer data to export!');
      return;
    }

    const columns: CsvColumn<CustomerProfile>[] = [
      { header: 'First Name', accessor: (c) => c.first_name || '' },
      { header: 'Last Name', accessor: (c) => c.last_name || '' },
      { header: 'Email', accessor: (c) => c.email || '' },
      { header: 'Phone', accessor: (c) => c.phone || '' },
      { header: 'Segment', accessor: (c) => (c.segment ? CUSTOMER_SEGMENTS[c.segment].label : 'General') },
      { header: 'Account Status', accessor: (c) => (c.is_registered ? 'Registered' : 'Guest') },
      { header: 'Total Orders', accessor: (c) => c.total_orders },
      { header: 'Lifetime Value (NGN)', accessor: (c) => c.lifetime_value },
      { header: 'Account Created', accessor: (c) => new Date(c.account_created_at).toLocaleDateString() },
      { header: 'Last Active', accessor: (c) => new Date(c.last_active_date).toLocaleDateString() },
      {
        header: 'Days Since Active',
        accessor: (c) => {
          const diff = Date.now() - new Date(c.last_active_date).getTime();
          return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
        },
      },
      { header: 'State', accessor: (c) => c.state || '' },
      { header: 'LGA', accessor: (c) => c.lga || '' },
      { header: 'Default Shipping Address', accessor: (c) => c.shipping_address || '' },
      { header: 'Admin Notes', accessor: (c) => c.admin_notes || '' },
    ];

    const timestamp = new Date().toISOString().split('T')[0];
    exportToCsv(`ggn_customers_rfm_${segmentFilter}_${timestamp}`, processedCustomers, columns);
    toast.success(`Exported ${processedCustomers.length} customer records successfully!`);
  };

  return (
    <div>
      {/* HEADER SECTION */}
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
              RFM Matrix & Messaging Hub
            </span>
            <span className="text-xs text-gray-500 font-medium">1-Click WhatsApp CRM</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#0F3024] tracking-tight">Customer CRM & Audience Hub</h1>
          <p className="text-gray-600 mt-1 text-sm">
            Target high-value agro buyers, re-engage at-risk shoppers, and dispatch 1-click WhatsApp messages.
          </p>
        </div>

        {/* CSV EXPORT BUTTON */}
        <button
          onClick={exportToCSV}
          disabled={loading || processedCustomers.length === 0}
          className="bg-[#0F3024] hover:bg-[#164332] text-white font-bold py-2.5 px-5 rounded-xl transition-all shadow-sm disabled:bg-gray-400 flex items-center gap-2 w-full md:w-auto justify-center text-sm"
        >
          <span>📊</span> Export Customer CSV
        </button>
      </div>

      {/* --- RFM SEGMENT METRIC CARDS (INTERACTIVE FILTER TABS) --- */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {/* All Customers */}
        <button
          onClick={() => setSegmentFilter('all')}
          className={`p-3.5 rounded-xl border text-left transition-all ${
            segmentFilter === 'all'
              ? 'bg-[#0F3024] text-white border-[#0F3024] shadow-md ring-2 ring-[#0F3024]/20'
              : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-80">All Accounts</span>
            <span className="text-base">👥</span>
          </div>
          <p className="text-xl font-black mt-1">{segmentCounts.all}</p>
          <p className={`text-[11px] font-medium mt-0.5 ${segmentFilter === 'all' ? 'text-gray-300' : 'text-gray-500'}`}>
            Full database
          </p>
        </button>

        {/* VIP Champions */}
        <button
          onClick={() => setSegmentFilter('vip')}
          className={`p-3.5 rounded-xl border text-left transition-all ${
            segmentFilter === 'vip'
              ? 'bg-purple-700 text-white border-purple-700 shadow-md ring-2 ring-purple-500/20'
              : 'bg-white hover:bg-purple-50/50 border-purple-100 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700">VIP Champions</span>
            <span className="text-base">🏆</span>
          </div>
          <p className="text-xl font-black text-purple-900 mt-1">{segmentCounts.vip}</p>
          <p className="text-[11px] font-medium text-purple-600 mt-0.5">≥ ₦100k or 6+ orders</p>
        </button>

        {/* Loyal Regulars */}
        <button
          onClick={() => setSegmentFilter('regular')}
          className={`p-3.5 rounded-xl border text-left transition-all ${
            segmentFilter === 'regular'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-md ring-2 ring-emerald-500/20'
              : 'bg-white hover:bg-emerald-50/50 border-emerald-100 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Loyal Regulars</span>
            <span className="text-base">🔄</span>
          </div>
          <p className="text-xl font-black text-emerald-900 mt-1">{segmentCounts.regular}</p>
          <p className="text-[11px] font-medium text-emerald-600 mt-0.5">2-5 orders &lt;30d</p>
        </button>

        {/* First Timers */}
        <button
          onClick={() => setSegmentFilter('first_timer')}
          className={`p-3.5 rounded-xl border text-left transition-all ${
            segmentFilter === 'first_timer'
              ? 'bg-blue-700 text-white border-blue-700 shadow-md ring-2 ring-blue-500/20'
              : 'bg-white hover:bg-blue-50/50 border-blue-100 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">First Timers</span>
            <span className="text-base">🌱</span>
          </div>
          <p className="text-xl font-black text-blue-900 mt-1">{segmentCounts.first_timer}</p>
          <p className="text-[11px] font-medium text-blue-600 mt-0.5">1 order placed</p>
        </button>

        {/* At Risk */}
        <button
          onClick={() => setSegmentFilter('at_risk')}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden ${
            segmentFilter === 'at_risk'
              ? 'bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-500/20'
              : 'bg-amber-50/60 hover:bg-amber-100/60 border-amber-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">At Risk</span>
            <span className="text-base">⚠️</span>
          </div>
          <p className="text-xl font-black text-amber-900 mt-1">{segmentCounts.at_risk}</p>
          <p className="text-[11px] font-medium text-amber-700 mt-0.5">30-60d inactive</p>
        </button>

        {/* Dormant / Leads */}
        <button
          onClick={() => setSegmentFilter('dormant')}
          className={`p-3.5 rounded-xl border text-left transition-all ${
            segmentFilter === 'dormant'
              ? 'bg-rose-700 text-white border-rose-700 shadow-md ring-2 ring-rose-500/20'
              : 'bg-white hover:bg-rose-50/50 border-rose-100 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-700">Dormant</span>
            <span className="text-base">💤</span>
          </div>
          <p className="text-xl font-black text-rose-900 mt-1">{segmentCounts.dormant}</p>
          <p className="text-[11px] font-medium text-rose-600 mt-0.5">&gt; 60d inactive</p>
        </button>
      </div>

      {/* FILTER CONTROLS BAR */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 mb-6 flex flex-col gap-4">
        <div className="w-full relative">
          <input
            type="text"
            placeholder="Search by customer name, email, or Nigerian phone number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-sm bg-gray-50/50 focus:bg-white transition-all text-gray-900"
          />
          <FiSearch className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
        </div>

        <div className="flex flex-wrap gap-4 justify-between border-t border-gray-100 pt-4">
          <div className="flex flex-wrap gap-3 items-center">
            {/* AUDIENCE SEGMENT DROPDOWN */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                <FiFilter className="w-3.5 h-3.5" /> Segment:
              </label>
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value as typeof segmentFilter)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0F3024] outline-none bg-white font-medium text-gray-800"
              >
                <option value="all">👥 All Audiences ({customers.length})</option>
                <option value="vip">🏆 VIP Champions ({segmentCounts.vip})</option>
                <option value="regular">🔄 Loyal Regulars ({segmentCounts.regular})</option>
                <option value="first_timer">🌱 First Timers ({segmentCounts.first_timer})</option>
                <option value="at_risk">⚠️ At Risk (30-60d) ({segmentCounts.at_risk})</option>
                <option value="dormant">💤 Dormant (&gt;60d) ({segmentCounts.dormant})</option>
                <option value="lead">👤 Registered Leads ({segmentCounts.lead})</option>
              </select>
            </div>

            {/* DATE JOINED FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                <FiClock className="w-3.5 h-3.5" /> Joined:
              </label>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0F3024] outline-none bg-white text-gray-700"
              >
                <option value="all">All Time</option>
                <option value="today">Last 24 Hours</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
                <option value="year">This Year</option>
              </select>
            </div>
          </div>

          {/* SORT STRATEGY */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Sort:</label>
            <select
              value={sortConfig}
              onChange={(e) => setSortConfig(e.target.value as typeof sortConfig)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0F3024] outline-none bg-white font-medium text-gray-800"
            >
              <option value="newest-account">Newest Accounts First</option>
              <option value="recent-active">Most Recently Active</option>
              <option value="ltv-desc">Highest Lifetime Value</option>
              <option value="orders-desc">Most Orders Placed</option>
            </select>
          </div>
        </div>
      </div>

      {/* --- CUSTOMERS DATA TABLE --- */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden mb-6">
        {loading ? (
          <div className="p-16 text-center text-gray-500 animate-pulse font-medium">
            Syncing comprehensive CRM & RFM Matrix...
          </div>
        ) : currentCustomers.length === 0 ? (
          <div className="p-16 text-center text-gray-500 border border-dashed border-gray-200 m-4 rounded-xl bg-gray-50/50">
            <p className="text-base font-bold text-gray-700">No customers found</p>
            <p className="text-xs text-gray-500 mt-1">Try adjusting your search terms or segment filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs font-bold uppercase tracking-wider text-gray-500">
                  <th className="p-4">Customer</th>
                  <th className="p-4">RFM Segment</th>
                  <th className="p-4">Joined On</th>
                  <th className="p-4">Orders</th>
                  <th className="p-4">Lifetime Value</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {currentCustomers.map((cust, idx) => {
                  const segKey = cust.segment || 'lead';
                  const segMeta = CUSTOMER_SEGMENTS[segKey];
                  const directWaUrl = getWhatsAppUrl(
                    cust.phone,
                    buildWhatsAppMessage('direct_chat', {
                      customerName: `${cust.first_name} ${cust.last_name}`.trim(),
                    })
                  );

                  return (
                    <tr key={idx} className="hover:bg-gray-50/80 transition-colors">
                      {/* Customer Info */}
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-[#0F3024]/10 text-[#0F3024] font-black text-sm flex items-center justify-center shrink-0 border border-[#0F3024]/20 uppercase">
                            {cust.first_name[0] || 'U'}{cust.last_name[0] || ''}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-gray-900 text-sm">
                                {cust.first_name} {cust.last_name}
                              </p>
                              {cust.is_registered ? (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded uppercase bg-green-50 text-green-700 border border-green-200">
                                  User
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded uppercase bg-gray-100 text-gray-600 border border-gray-200">
                                  Guest
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-blue-600 font-medium">{cust.email}</p>
                            <p className="text-xs text-gray-500 mt-0.5">{cust.phone}</p>
                          </div>
                        </div>
                      </td>

                      {/* RFM Segment Badge */}
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border shadow-2xs ${segMeta.badgeClass}`}
                          title={segMeta.description}
                        >
                          <span>{segMeta.icon}</span>
                          <span>{segMeta.label}</span>
                        </span>
                      </td>

                      {/* Joined Date */}
                      <td className="p-4 text-xs text-gray-600 font-medium">
                        {new Date(cust.account_created_at).toLocaleDateString()}
                      </td>

                      {/* Orders Count */}
                      <td className="p-4">
                        {cust.total_orders === 0 ? (
                          <span className="text-gray-500 font-bold text-xs bg-gray-100 px-2 py-1 rounded">0 orders</span>
                        ) : (
                          <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm">
                            <FiShoppingBag className="w-3.5 h-3.5 text-gray-400" />
                            <span>{cust.total_orders}</span>
                          </div>
                        )}
                      </td>

                      {/* Lifetime Value */}
                      <td className="p-4 font-black text-[#0F3024] text-sm">
                        {formatNaira(cust.lifetime_value)}
                      </td>

                      {/* Action Buttons */}
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {/* 1-Click WhatsApp Direct Chat */}
                          {directWaUrl && (
                            <a
                              href={directWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold transition-all border border-emerald-200 shadow-2xs"
                              title={`Direct WhatsApp chat with ${cust.first_name}`}
                            >
                              <FiMessageSquare className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">WhatsApp</span>
                            </a>
                          )}

                          {/* View Profile Deep Dive */}
                          <button
                            onClick={() => setSelectedCustomer(cust)}
                            className="bg-gray-900 hover:bg-black text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-2xs"
                          >
                            CRM Profile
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

      {/* PAGINATION */}
      {!loading && totalPages > 1 && (
        <div className="flex justify-between items-center bg-white p-4 rounded-2xl shadow-xs border border-gray-200">
          <p className="text-xs text-gray-500">
            Showing <span className="font-bold">{processedCustomers.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}</span> to{' '}
            <span className="font-bold">{Math.min(currentPage * itemsPerPage, processedCustomers.length)}</span> of{' '}
            <span className="font-bold">{processedCustomers.length}</span> accounts
          </p>
          <div className="flex gap-2">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="px-3.5 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-all"
            >
              Previous
            </button>
            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="px-3.5 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-all"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- CUSTOMER PROFILE & 1-CLICK WHATSAPP CRM MODAL --- */}
      {/* ========================================================================= */}
      {selectedCustomer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[94vh] overflow-hidden flex flex-col border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            
            {/* MODAL HEADER */}
            <div className="p-6 border-b border-gray-200 bg-gray-50 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-[#0F3024] text-white rounded-2xl flex items-center justify-center text-xl font-black uppercase shadow-xs">
                  {selectedCustomer.first_name[0] || 'U'}{selectedCustomer.last_name[0] || ''}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-black text-gray-900 tracking-tight">
                      {selectedCustomer.first_name} {selectedCustomer.last_name}
                    </h2>
                    {selectedCustomer.segment && (
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${CUSTOMER_SEGMENTS[selectedCustomer.segment].badgeClass}`}
                      >
                        {CUSTOMER_SEGMENTS[selectedCustomer.segment].icon} {CUSTOMER_SEGMENTS[selectedCustomer.segment].label}
                      </span>
                    )}
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">
                    Account registered: {new Date(selectedCustomer.account_created_at).toLocaleDateString()} • Last active:{' '}
                    {new Date(selectedCustomer.last_active_date).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedCustomer(null)}
                className="self-end sm:self-center text-gray-400 hover:text-gray-700 bg-white p-2.5 rounded-full shadow-2xs border border-gray-200 hover:bg-gray-100 transition-colors"
                title="Close modal"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* MODAL CONTENT */}
            <div className="p-6 overflow-y-auto space-y-6 bg-gray-50/40">
              
              {/* RECOMMENDED ACTION ALERT BAR */}
              {selectedCustomer.segment && (
                <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-2xs flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-emerald-50 text-emerald-800 text-lg">
                    {CUSTOMER_SEGMENTS[selectedCustomer.segment].icon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-gray-400">
                        RFM Retention Strategy
                      </span>
                      <span className="text-xs font-bold text-gray-700">
                        ({CUSTOMER_SEGMENTS[selectedCustomer.segment].description})
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 mt-0.5">
                      💡 {CUSTOMER_SEGMENTS[selectedCustomer.segment].recommendedAction}
                    </p>
                  </div>
                </div>
              )}

              {/* CORE METRICS TILES */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <FiDollarSign className="w-3.5 h-3.5" /> Lifetime Value
                  </p>
                  <p className="text-2xl font-black text-[#0F3024] mt-1">
                    {formatNaira(selectedCustomer.lifetime_value)}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <FiShoppingBag className="w-3.5 h-3.5" /> Total Orders
                  </p>
                  <p className="text-2xl font-black text-gray-900 mt-1">{selectedCustomer.total_orders}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs md:col-span-2">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <FiUser className="w-3.5 h-3.5" /> Verified Contact & Address
                  </p>
                  <div className="mt-1 flex flex-col text-xs font-medium text-gray-800 gap-1">
                    <div className="flex items-center gap-3">
                      <a href={`mailto:${selectedCustomer.email}`} className="text-blue-600 hover:underline">
                        ✉️ {selectedCustomer.email}
                      </a>
                      <span className="font-bold text-gray-900">📞 {selectedCustomer.phone}</span>
                    </div>
                    <p className="text-gray-500 truncate">
                      📍 {selectedCustomer.shipping_address} ({selectedCustomer.lga}, {selectedCustomer.state})
                    </p>
                  </div>
                </div>
              </div>

              {/* ================================================================ */}
              {/* 1-CLICK WHATSAPP CRM MESSAGING HUB */}
              {/* ================================================================ */}
              <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-xs relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-sm font-black">
                      WA
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                        1-Click WhatsApp CRM Messaging Console
                      </h3>
                      <p className="text-xs text-gray-500">
                        Targeting: {selectedCustomer.phone} • Normalized:{' '}
                        {normalizeWhatsAppPhone(selectedCustomer.phone) || 'Needs valid phone'}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 self-start sm:self-auto">
                    Direct Launch Ready
                  </span>
                </div>

                {/* TEMPLATE PICKER BUTTONS */}
                <div className="mt-4">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">
                    Choose Pre-Filled Message Template:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('harvest_drop')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        activeTemplate === 'harvest_drop'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                      }`}
                    >
                      🌱 Fresh Harvest Drop (-10%)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('inactivity_checkin')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        activeTemplate === 'inactivity_checkin'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                      }`}
                    >
                      ⚠️ Inactivity Check-in
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('vip_appreciation')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        activeTemplate === 'vip_appreciation'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200'
                      }`}
                    >
                      🏆 VIP Appreciation
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('welcome_lead')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        activeTemplate === 'welcome_lead'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200'
                      }`}
                    >
                      🎁 Welcome Lead (₦1,000 Off)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('direct_chat')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        activeTemplate === 'direct_chat'
                          ? 'bg-gray-800 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200'
                      }`}
                    >
                      💬 Direct Chat
                    </button>
                  </div>
                </div>

                {/* EDITABLE MESSAGE PREVIEW */}
                <div className="mt-3">
                  <textarea
                    rows={4}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    className="w-full p-3.5 border border-gray-200 rounded-xl text-xs font-mono text-gray-800 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none leading-relaxed"
                    placeholder="Type or customize your WhatsApp message..."
                  />
                </div>

                {/* ACTION LAUNCH BUTTONS */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold transition-colors border border-gray-200"
                    >
                      {copied ? <FiCheck className="w-4 h-4 text-emerald-600" /> : <FiCopy className="w-4 h-4" />}
                      <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                    </button>
                  </div>

                  {(() => {
                    const waLink = getWhatsAppUrl(selectedCustomer.phone, customMessage);
                    return waLink ? (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow"
                      >
                        <FiSend className="w-4 h-4" />
                        <span>Launch WhatsApp Chat</span>
                        <FiExternalLink className="w-3.5 h-3.5 opacity-80" />
                      </a>
                    ) : (
                      <button
                        disabled
                        className="px-4 py-2.5 bg-gray-200 text-gray-400 rounded-xl text-xs font-bold cursor-not-allowed"
                      >
                        Valid Nigerian Phone Required
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* ================================================================ */}
              {/* INTERNAL ADMIN NOTES & PREFERENCES */}
              {/* ================================================================ */}
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-amber-50 text-amber-700 rounded-lg">
                      <FiTag className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                        Internal Admin Notes & Special Delivery Preferences
                      </h3>
                      <p className="text-xs text-gray-500">
                        Record gate instructions, produce ripeness preferences, or delivery timing.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0F3024] hover:bg-[#164332] text-white rounded-lg text-xs font-bold transition-all shadow-2xs disabled:opacity-50"
                  >
                    <FiSave className="w-3.5 h-3.5" />
                    <span>{savingNotes ? 'Saving...' : 'Save Notes'}</span>
                  </button>
                </div>

                {/* QUICK TAG CHIPS */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider py-1 mr-1">
                    Quick Tags:
                  </span>
                  {QUICK_TAGS.map((tag, tIdx) => (
                    <button
                      key={tIdx}
                      type="button"
                      onClick={() => handleAddTagToNotes(tag)}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-gray-100 hover:bg-emerald-50 hover:text-emerald-800 text-gray-600 transition-colors border border-gray-200"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>

                <div className="mt-3">
                  <textarea
                    rows={3}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    className="w-full p-3 border border-gray-200 rounded-xl text-xs text-gray-800 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-[#0F3024] outline-none leading-relaxed"
                    placeholder="Enter internal admin notes, delivery instructions, or special produce preferences..."
                  />
                </div>
              </div>

              {/* ================================================================ */}
              {/* ORDER HISTORY TABLE */}
              {/* ================================================================ */}
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="p-4 border-b border-gray-200 bg-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">
                    Full Order History ({selectedCustomer.order_history.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-gray-500 font-bold uppercase tracking-wider">Filter:</label>
                    <select
                      value={historyFilter}
                      onChange={(e) => setHistoryFilter(e.target.value as typeof historyFilter)}
                      className="border border-gray-200 rounded-lg px-2.5 py-1 text-xs focus:ring-2 focus:ring-[#0F3024] outline-none bg-gray-50 text-gray-700 font-medium"
                    >
                      <option value="all">All Methods</option>
                      <option value="paystack">Paystack Online</option>
                      <option value="offline">Offline Transfer</option>
                    </select>
                  </div>
                </div>

                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/80 border-b border-gray-200">
                    <tr>
                      <th className="p-3.5 font-bold text-gray-500 uppercase tracking-wider">Tracking & Date</th>
                      <th className="p-3.5 font-bold text-gray-500 uppercase tracking-wider">Payment</th>
                      <th className="p-3.5 font-bold text-gray-500 uppercase tracking-wider text-right">Amount</th>
                      <th className="p-3.5 font-bold text-gray-500 uppercase tracking-wider text-right">Cargo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredOrderHistory.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-gray-400 italic">
                          No orders match this payment filter.
                        </td>
                      </tr>
                    ) : (
                      filteredOrderHistory.map((order) => (
                        <React.Fragment key={order.id}>
                          <tr
                            className={`hover:bg-gray-50 transition-colors ${
                              expandedOrderId === order.id ? 'bg-emerald-50/20' : ''
                            }`}
                          >
                            <td className="p-3.5">
                              <p className="font-bold text-gray-900">{order.tracking_number}</p>
                              <p className="text-[11px] text-gray-500">
                                {new Date(order.created_at).toLocaleDateString()}
                              </p>
                            </td>
                            <td className="p-3.5">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                    order.payment_method === 'paystack'
                                      ? 'bg-blue-50 text-blue-700'
                                      : 'bg-purple-50 text-purple-700'
                                  }`}
                                >
                                  {order.payment_method}
                                </span>
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                    order.payment_status === 'paid'
                                      ? 'bg-green-100 text-green-800'
                                      : 'bg-yellow-100 text-yellow-800'
                                  }`}
                                >
                                  {order.payment_status}
                                </span>
                              </div>
                            </td>
                            <td className="p-3.5 font-black text-gray-900 text-right">
                              {formatNaira(order.total_amount)}
                            </td>
                            <td className="p-3.5 text-right">
                              <button
                                onClick={() => handleToggleOrderDetails(order.id)}
                                className="text-emerald-700 font-bold text-xs hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg transition-colors border border-emerald-200"
                              >
                                {expandedOrderId === order.id ? 'Hide Cargo ↑' : 'View Items ↓'}
                              </button>
                            </td>
                          </tr>
                          {expandedOrderId === order.id && (
                            <tr className="bg-gray-50 border-b border-emerald-200 shadow-inner">
                              <td colSpan={4} className="p-0">
                                <div className="p-4 sm:p-5">
                                  <h4 className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2.5">
                                    Items in Order {order.tracking_number}
                                  </h4>
                                  {loadingItems ? (
                                    <div className="text-gray-400 text-xs animate-pulse">Loading items...</div>
                                  ) : expandedOrderItems.length === 0 ? (
                                    <div className="text-gray-400 text-xs">No items found for this order.</div>
                                  ) : (
                                    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                                      <ul className="divide-y divide-gray-100">
                                        {expandedOrderItems.map((item) => (
                                          <li key={item.id} className="p-3 flex justify-between items-center text-xs">
                                            <div>
                                              <p className="font-bold text-gray-900">{item.product_name}</p>
                                              <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-gray-500">
                                                  {item.quantity} units @ {formatNaira(item.price_at_purchase)}/ea
                                                </span>
                                                <span className="text-[9px] font-bold uppercase bg-gray-100 px-1 py-0.2 rounded text-gray-600">
                                                  {item.purchase_type}
                                                </span>
                                              </div>
                                            </div>
                                            <p className="font-black text-gray-900">
                                              {formatNaira(item.quantity * item.price_at_purchase)}
                                            </p>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
