'use client';
import React, { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { Order, OrderItem } from '@/types';
import { formatNaira, getErrorMessage } from '@/utils/format';
import { exportToCsv, CsvColumn } from '@/utils/exportToCsv';
import { buildWhatsAppMessage, getWhatsAppUrl } from '@/utils/whatsapp';
import PrintablePackingManifest from '@/components/admin/PrintablePackingManifest';
import {
  DispatchRider,
  OrderDispatchMeta,
  DEFAULT_RIDERS,
  getSavedRiders,
  saveRidersList,
  getOrderDispatchMeta,
  saveOrderDispatchMeta,
  buildRiderWhatsAppJob,
  getRiderWhatsAppUrl,
} from '@/utils/dispatch';
import {
  FiPrinter,
  FiTruck,
  FiSend,
  FiPlus,
  FiCheck,
  FiCopy,
  FiExternalLink,
  FiCode,
  FiUserCheck,
} from 'react-icons/fi';

export default function AdminOrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [updating, setUpdating] = useState(false);

  // --- FEATURE 5: DISPATCH RIDER & MANIFEST STATE ---
  const [riders, setRiders] = useState<DispatchRider[]>(DEFAULT_RIDERS);
  const [orderDispatchMap, setOrderDispatchMap] = useState<Record<string, OrderDispatchMeta>>({});
  const [selectedRiderId, setSelectedRiderId] = useState<string>('r1');
  const [dispatchNotes, setDispatchNotes] = useState('');

  // Printable Manifest State
  const [ordersToPrint, setOrdersToPrint] = useState<Order[] | null>(null);
  const [printOrderItems, setPrintOrderItems] = useState<Record<string, OrderItem[]>>({});

  // Bulk Rider Assignment Modal State
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [bulkRiderId, setBulkRiderId] = useState<string>('r1');
  const [bulkNotes, setBulkNotes] = useState('');

  // Manage Fleet Modal State
  const [isFleetModalOpen, setIsFleetModalOpen] = useState(false);
  const [newRiderName, setNewRiderName] = useState('');
  const [newRiderPhone, setNewRiderPhone] = useState('');
  const [newRiderVehicle, setNewRiderVehicle] = useState('');

  // SQL Schema Helper Modal
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // --- UI CONTROLS STATE ---
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paystack' | 'offline'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | '6-months' | 'year'>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<
    'all' | 'Pending Delivery' | 'Processing' | 'In Transit' | 'Delayed' | 'Delivered' | 'Cancelled'
  >('all');

  // PURCHASE TYPE FILTER & BULK SELECTION STATE
  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'standard' | 'bulk' | 'group'>('all');
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Load saved fleet list from localStorage
  useEffect(() => {
    setRiders(getSavedRiders());
  }, []);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/orders');
      const payload = (await res.json()) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to load orders');
      const data = payload.orders || [];

      // Enrich orders with local dispatch metadata
      const metaMap: Record<string, OrderDispatchMeta> = {};
      const orderList: Order[] = (data || []).map((o: Order) => {
        const localMeta = getOrderDispatchMeta(o.id);
        const merged: OrderDispatchMeta = {
          rider_name: o.rider_name || localMeta.rider_name || undefined,
          rider_phone: o.rider_phone || localMeta.rider_phone || undefined,
          rider_vehicle: o.rider_vehicle || localMeta.rider_vehicle || undefined,
          dispatch_notes: o.dispatch_notes || localMeta.dispatch_notes || undefined,
          dispatched_at: o.dispatched_at || localMeta.dispatched_at || undefined,
        };
        metaMap[o.id] = merged;

        return {
          ...o,
          ...merged,
        };
      });

      setOrderDispatchMap(metaMap);
      setOrders(orderList);
    } catch (error) {
      console.error('Error fetching orders:', getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Clear selections when filters change
  useEffect(() => {
    setSelectedOrders([]);
    setCurrentPage(1);
  }, [searchTerm, sortConfig, paymentFilter, deliveryFilter, dateFilter, purchaseFilter]);

  // --- DATA PIPELINE ---
  const processedOrders = useMemo(() => {
    const result = orders.filter((order) => {
      const searchLower = searchTerm.toLowerCase();
      const meta = orderDispatchMap[order.id];
      const riderName = meta?.rider_name || order.rider_name || '';

      const matchesSearch =
        order.tracking_number.toLowerCase().includes(searchLower) ||
        (order.first_name?.toLowerCase().includes(searchLower) ?? false) ||
        (order.last_name?.toLowerCase().includes(searchLower) ?? false) ||
        (order.contact_phone?.includes(searchTerm) ?? false) ||
        (order.email?.toLowerCase().includes(searchLower) ?? false) ||
        riderName.toLowerCase().includes(searchLower) ||
        (order.order_items?.some((item) => item.product_name.toLowerCase().includes(searchLower)) ?? false);

      const matchesPayment = paymentFilter === 'all' || order.payment_method === paymentFilter;
      const matchesDelivery = deliveryFilter === 'all' || order.delivery_status === deliveryFilter;
      const matchesPurchase =
        purchaseFilter === 'all' || order.order_items?.some((item) => item.purchase_type === purchaseFilter);

      let matchesDate = true;
      if (dateFilter !== 'all') {
        const orderDate = new Date(order.created_at).getTime();
        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;

        if (dateFilter === 'today') matchesDate = now - orderDate <= oneDay;
        if (dateFilter === 'week') matchesDate = now - orderDate <= 7 * oneDay;
        if (dateFilter === 'month') matchesDate = now - orderDate <= 30 * oneDay;
        if (dateFilter === '6-months') matchesDate = now - orderDate <= 180 * oneDay;
        if (dateFilter === 'year') matchesDate = now - orderDate <= 365 * oneDay;
      }

      return matchesSearch && matchesPayment && matchesDelivery && matchesPurchase && matchesDate;
    });

    result.sort((a, b) => {
      if (sortConfig === 'date-desc') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortConfig === 'date-asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortConfig === 'amount-desc') return b.total_amount - a.total_amount;
      if (sortConfig === 'amount-asc') return a.total_amount - b.total_amount;
      return 0;
    });

    return result;
  }, [orders, searchTerm, sortConfig, paymentFilter, deliveryFilter, dateFilter, purchaseFilter, orderDispatchMap]);

  const totalPages = Math.ceil(processedOrders.length / itemsPerPage);
  const currentOrders = processedOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // --- UPGRADED CSV EXPORT (Includes Assigned Rider & Dispatch Details) ---
  const exportToCSV = () => {
    if (processedOrders.length === 0) {
      toast.warning('No orders to export!');
      return;
    }

    const columns: CsvColumn<Order>[] = [
      { header: 'Tracking Number', accessor: (o) => o.tracking_number },
      { header: 'Date Placed', accessor: (o) => new Date(o.created_at).toLocaleString() },
      { header: 'Customer First Name', accessor: (o) => o.first_name || '' },
      { header: 'Customer Last Name', accessor: (o) => o.last_name || '' },
      { header: 'Email', accessor: (o) => o.email || '' },
      { header: 'Primary Phone', accessor: (o) => o.contact_phone || '' },
      { header: 'State', accessor: (o) => o.state || '' },
      { header: 'LGA', accessor: (o) => o.lga || '' },
      { header: 'Full Address', accessor: (o) => o.shipping_address || '' },
      { header: 'Landmark', accessor: (o) => o.landmark || '' },
      { header: 'Payment Method', accessor: (o) => (o.payment_method || '').toUpperCase() },
      { header: 'Payment Status', accessor: (o) => (o.payment_status || '').toUpperCase() },
      { header: 'Delivery Status', accessor: (o) => (o.delivery_status || '').toUpperCase() },
      {
        header: 'Assigned Rider',
        accessor: (o) => orderDispatchMap[o.id]?.rider_name || o.rider_name || 'Unassigned',
      },
      {
        header: 'Rider Phone',
        accessor: (o) => orderDispatchMap[o.id]?.rider_phone || o.rider_phone || '',
      },
      {
        header: 'Rider Vehicle',
        accessor: (o) => orderDispatchMap[o.id]?.rider_vehicle || o.rider_vehicle || '',
      },
      {
        header: 'Dispatch Notes',
        accessor: (o) => orderDispatchMap[o.id]?.dispatch_notes || o.dispatch_notes || '',
      },
      { header: 'Total Amount (NGN)', accessor: (o) => o.total_amount },
      {
        header: 'Products Ordered',
        accessor: (o) => o.order_items?.map((i) => i.product_name).join(' | ') || 'N/A',
      },
    ];

    const timestamp = new Date().toISOString().split('T')[0];
    exportToCsv(`ggn_orders_${timestamp}`, processedOrders, columns);
    toast.success(`Exported ${processedOrders.length} orders successfully!`);
  };

  // --- DATABASE INTERACTIONS ---
  const handleViewDetails = async (order: Order) => {
    setSelectedOrder(order);
    const existingMeta = orderDispatchMap[order.id] || {};
    setDispatchNotes(existingMeta.dispatch_notes || order.dispatch_notes || '');

    // Match rider or default to first
    const matchedRider = riders.find((r) => r.name === (existingMeta.rider_name || order.rider_name));
    if (matchedRider) setSelectedRiderId(matchedRider.id);

    setLoadingItems(true);
    try {
      const res = await fetch(`/api/admin/orders?orderId=${encodeURIComponent(order.id)}`);
      const payload = (await res.json()) as { items?: OrderItem[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to load items');
      setOrderItems(payload.items || []);
    } catch (error) {
      console.error('Error fetching items:', getErrorMessage(error));
    } finally {
      setLoadingItems(false);
    }
  };

  const handleUpdatePaymentStatus = async (orderId: string, newStatus: string) => {
    if (!window.confirm(`Mark payment as ${newStatus.toUpperCase()}?`)) return;
    setUpdating(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, payment_status: newStatus }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to update payment status');
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, payment_status: newStatus } : o)));
      if (selectedOrder?.id === orderId) setSelectedOrder({ ...selectedOrder, payment_status: newStatus });
      toast.success(`Payment status updated to ${newStatus.toUpperCase()}`);
    } catch (error) {
      toast.error(`Error updating payment: ${getErrorMessage(error)}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleUpdateDeliveryStatus = async (orderId: string, newStatus: string) => {
    setUpdating(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, delivery_status: newStatus }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to update delivery status');
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, delivery_status: newStatus } : o)));
      if (selectedOrder?.id === orderId) setSelectedOrder({ ...selectedOrder, delivery_status: newStatus });
      toast.success(`Delivery status updated to ${newStatus}`);
    } catch (error) {
      toast.error(`Error updating delivery status: ${getErrorMessage(error)}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleBulkUpdateDelivery = async (newStatus: string) => {
    if (!window.confirm(`Update delivery status to "${newStatus}" for ${selectedOrders.length} order(s)?`)) return;
    setUpdating(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: selectedOrders, delivery_status: newStatus }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed bulk update');
      setOrders((prev) =>
        prev.map((o) => (selectedOrders.includes(o.id) ? { ...o, delivery_status: newStatus } : o))
      );
      toast.success(`Bulk updated ${selectedOrders.length} order(s) to ${newStatus}!`);
      setSelectedOrders([]);
    } catch (error) {
      toast.error(`Error in bulk update: ${getErrorMessage(error)}`);
    } finally {
      setUpdating(false);
    }
  };

  // --- FEATURE 5: SINGLE ORDER RIDER ASSIGNMENT ---
  const handleAssignRiderToOrder = async () => {
    if (!selectedOrder) return;
    const rider = riders.find((r) => r.id === selectedRiderId);
    if (!rider) return;

    setUpdating(true);
    const now = new Date().toISOString();
    const meta: OrderDispatchMeta = {
      rider_name: rider.name,
      rider_phone: rider.phone,
      rider_vehicle: rider.vehicle,
      dispatch_notes: dispatchNotes,
      dispatched_at: now,
    };

    saveOrderDispatchMeta(selectedOrder.id, meta);
    setOrderDispatchMap((prev) => ({ ...prev, [selectedOrder.id]: meta }));

    try {
      await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          rider_name: rider.name,
          rider_phone: rider.phone,
          rider_vehicle: rider.vehicle,
          dispatch_notes: dispatchNotes,
          dispatched_at: now,
          delivery_status:
            selectedOrder.delivery_status === 'Pending Delivery'
              ? 'In Transit'
              : selectedOrder.delivery_status,
        }),
      });
    } catch {
      // Graceful fallback: local storage holds data
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === selectedOrder.id
          ? {
              ...o,
              ...meta,
              delivery_status: o.delivery_status === 'Pending Delivery' ? 'In Transit' : o.delivery_status,
            }
          : o
      )
    );

    setSelectedOrder((prev) =>
      prev
        ? {
            ...prev,
            ...meta,
            delivery_status: prev.delivery_status === 'Pending Delivery' ? 'In Transit' : prev.delivery_status,
          }
        : null
    );

    setUpdating(false);
    toast.success(`Assigned ${rider.name} (${rider.vehicle}) to order #${selectedOrder.tracking_number}!`);
  };

  // --- FEATURE 5: BULK RIDER ASSIGNMENT ---
  const handleBulkAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedOrders.length === 0) return;
    const rider = riders.find((r) => r.id === bulkRiderId);
    if (!rider) return;

    setUpdating(true);
    const now = new Date().toISOString();
    const meta: OrderDispatchMeta = {
      rider_name: rider.name,
      rider_phone: rider.phone,
      rider_vehicle: rider.vehicle,
      dispatch_notes: bulkNotes,
      dispatched_at: now,
    };

    const newMap = { ...orderDispatchMap };
    selectedOrders.forEach((id) => {
      saveOrderDispatchMeta(id, meta);
      newMap[id] = meta;
    });
    setOrderDispatchMap(newMap);

    try {
      await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderIds: selectedOrders,
          rider_name: rider.name,
          rider_phone: rider.phone,
          rider_vehicle: rider.vehicle,
          dispatch_notes: bulkNotes,
          dispatched_at: now,
          delivery_status: 'In Transit',
        }),
      });
    } catch {
      // Graceful fallback
    }

    setOrders((prev) =>
      prev.map((o) =>
        selectedOrders.includes(o.id)
          ? {
              ...o,
              ...meta,
              delivery_status: 'In Transit',
            }
          : o
      )
    );

    setUpdating(false);
    setIsBulkAssignOpen(false);
    toast.success(`Assigned ${rider.name} to ${selectedOrders.length} order(s)! Marked as In Transit.`);
  };

  // --- FEATURE 5: PRINTABLE MANIFEST LAUNCHERS ---
  const handlePrintRunSheet = async () => {
    const targetOrders = orders.filter((o) => selectedOrders.includes(o.id));
    if (targetOrders.length === 0) {
      toast.warning('Please select at least one order to print manifest');
      return;
    }

    try {
      const res = await fetch(
        `/api/admin/orders?orderIds=${encodeURIComponent(selectedOrders.join(','))}`
      );
      const payload = (await res.json()) as { items?: OrderItem[] };
      const data = payload.items || [];
      const itemMap: Record<string, OrderItem[]> = {};
      data.forEach((item: OrderItem) => {
        if (item.order_id) {
          if (!itemMap[item.order_id]) itemMap[item.order_id] = [];
          itemMap[item.order_id].push(item);
        }
      });
      setPrintOrderItems(itemMap);
    } catch {
      // Fallback
    }

    setOrdersToPrint(targetOrders);
  };

  const handlePrintSingleOrder = () => {
    if (!selectedOrder) return;
    const itemMap: Record<string, OrderItem[]> = { [selectedOrder.id]: orderItems };
    setPrintOrderItems(itemMap);
    setOrdersToPrint([selectedOrder]);
  };

  // --- FEATURE 5: ADD NEW RIDER TO FLEET ---
  const handleAddNewRider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRiderName || !newRiderPhone) {
      toast.warning('Rider name and phone are required');
      return;
    }

    const newRider: DispatchRider = {
      id: `rider-${Date.now()}`,
      name: newRiderName.trim(),
      phone: newRiderPhone.trim(),
      vehicle: newRiderVehicle.trim() || 'Dispatch Bike',
    };

    const updated = [...riders, newRider];
    setRiders(updated);
    saveRidersList(updated);
    setNewRiderName('');
    setNewRiderPhone('');
    setNewRiderVehicle('');
    toast.success(`Added ${newRider.name} to your fleet!`);
  };

  // Selection Checkbox Handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedOrders(currentOrders.map((o) => o.id));
    } else {
      setSelectedOrders([]);
    }
  };

  const handleSelectOne = (orderId: string, checked: boolean) => {
    if (checked) {
      setSelectedOrders((prev) => [...prev, orderId]);
    } else {
      setSelectedOrders((prev) => prev.filter((id) => id !== orderId));
    }
  };

  const copySqlToClipboard = async () => {
    const sql = `-- GGN Orders Dispatch Rider Schema Expansion
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS rider_name TEXT,
ADD COLUMN IF NOT EXISTS rider_phone TEXT,
ADD COLUMN IF NOT EXISTS rider_vehicle TEXT,
ADD COLUMN IF NOT EXISTS dispatch_notes TEXT,
ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ;`;

    try {
      await navigator.clipboard.writeText(sql);
      setCopiedSql(true);
      toast.success('SQL migration script copied to clipboard!');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      toast.error('Failed to copy SQL');
    }
  };

  const getDeliveryBadgeStyle = (status: string) => {
    switch (status) {
      case 'Delivered':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'In Transit':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'Processing':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Delayed':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'Cancelled':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    }
  };

  return (
    <div>
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
              Dispatch & Manifest Engine
            </span>
            <span className="text-xs text-gray-500 font-medium">Fulfillment Operations</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#0F3024] tracking-tight">Orders & Dispatch Logistics</h1>
          <p className="text-gray-600 mt-1 text-sm">
            Coordinate farm sorting, assign fleet dispatch riders, and print packing run-sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Manage Fleet Button */}
          <button
            onClick={() => setIsFleetModalOpen(true)}
            className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-3.5 rounded-xl transition-all shadow-2xs text-xs flex items-center gap-1.5"
            title="Manage Dispatch Fleet"
          >
            <span>🚴</span>
            <span>Manage Fleet ({riders.length})</span>
          </button>

          {/* SQL Setup Modal */}
          <button
            onClick={() => setIsSqlModalOpen(true)}
            className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-3.5 rounded-xl transition-all shadow-2xs text-xs flex items-center gap-1.5"
            title="Database Schema Setup"
          >
            <FiCode className="w-4 h-4 text-gray-500" />
            <span>Schema Helper</span>
          </button>

          {/* CSV Export Button */}
          <button
            onClick={exportToCSV}
            disabled={loading || processedOrders.length === 0}
            className="bg-[#0F3024] hover:bg-[#164332] text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-sm text-xs flex items-center gap-1.5 disabled:opacity-40"
          >
            <span>📊</span> Export Orders CSV
          </button>
        </div>
      </div>

      {/* FILTER CONTROLS BAR */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 mb-6 flex flex-col gap-4">
        <div className="w-full relative">
          <input
            type="text"
            placeholder="Search by Tracking Number, Customer, Phone, Produce item, or Assigned Rider..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-sm bg-gray-50/50 focus:bg-white transition-all text-gray-900"
          />
          <span className="absolute left-3.5 top-3.5 text-gray-400">🔍</span>
        </div>

        <div className="flex flex-wrap gap-4 justify-between border-t border-gray-100 pt-4">
          <div className="flex flex-wrap gap-3 items-center">
            {/* DELIVERY STATUS FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Delivery:</label>
              <select
                value={deliveryFilter}
                onChange={(e) => setDeliveryFilter(e.target.value as typeof deliveryFilter)}
                className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#0F3024] outline-none bg-white font-medium text-gray-800"
              >
                <option value="all">All Delivery States</option>
                <option value="Pending Delivery">Pending Delivery</option>
                <option value="Processing">Processing</option>
                <option value="In Transit">🚚 In Transit</option>
                <option value="Delivered">Delivered ✓</option>
                <option value="Delayed">⚠️ Delayed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {/* PAYMENT METHOD FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Payment:</label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as typeof paymentFilter)}
                className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#0F3024] outline-none bg-white text-gray-700"
              >
                <option value="all">All Payments</option>
                <option value="paystack">Paystack Online</option>
                <option value="offline">Offline Transfer</option>
              </select>
            </div>

            {/* DATE FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Date:</label>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
                className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#0F3024] outline-none bg-white text-gray-700"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Past Week</option>
                <option value="month">Past Month</option>
                <option value="6-months">Past 6 Months</option>
                <option value="year">Past Year</option>
              </select>
            </div>
          </div>

          {/* SORT STRATEGY */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Sort:</label>
            <select
              value={sortConfig}
              onChange={(e) => setSortConfig(e.target.value as typeof sortConfig)}
              className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#0F3024] outline-none bg-white font-medium text-gray-800"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="amount-desc">Highest Value</option>
              <option value="amount-asc">Lowest Value</option>
            </select>
          </div>
        </div>
      </div>

      {/* --- FEATURE 5: UPGRADED BULK ACTIONS BAR --- */}
      {selectedOrders.length > 0 && (
        <div className="bg-[#0F3024] text-white p-4 rounded-2xl mb-6 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center font-black text-sm">
              {selectedOrders.length}
            </span>
            <span className="font-bold text-sm">Orders Selected for Dispatch</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* PRINT MULTI-ORDER RUN-SHEET MANIFEST */}
            <button
              onClick={handlePrintRunSheet}
              className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold px-3 py-2 rounded-xl transition-all shadow-2xs flex items-center gap-1.5"
            >
              <FiPrinter className="w-3.5 h-3.5" />
              <span>Print Run-Sheet ({selectedOrders.length})</span>
            </button>

            {/* BULK ASSIGN RIDER */}
            <button
              onClick={() => setIsBulkAssignOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition-all shadow-2xs flex items-center gap-1.5"
            >
              <span>🚴</span>
              <span>Assign Rider ({selectedOrders.length})</span>
            </button>

            {/* QUICK STATUS TRANSITIONS */}
            <button
              onClick={() => handleBulkUpdateDelivery('Processing')}
              disabled={updating}
              className="bg-blue-600 hover:bg-blue-700 text-xs font-bold px-2.5 py-2 rounded-xl transition-colors disabled:opacity-50"
            >
              Processing
            </button>
            <button
              onClick={() => handleBulkUpdateDelivery('In Transit')}
              disabled={updating}
              className="bg-indigo-800 hover:bg-indigo-900 text-xs font-bold px-2.5 py-2 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-1"
            >
              <span>🚚</span> In Transit
            </button>
            <button
              onClick={() => handleBulkUpdateDelivery('Delivered')}
              disabled={updating}
              className="bg-teal-600 hover:bg-teal-700 text-xs font-bold px-2.5 py-2 rounded-xl transition-colors disabled:opacity-50"
            >
              Mark Delivered
            </button>
          </div>
        </div>
      )}

      {/* --- ORDERS LISTING TABLE --- */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden mb-6">
        {loading ? (
          <div className="p-16 text-center text-gray-500 animate-pulse font-medium">Loading orders...</div>
        ) : currentOrders.length === 0 ? (
          <div className="p-16 text-center text-gray-500 border border-dashed border-gray-200 m-4 rounded-xl bg-gray-50/50">
            No orders match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs font-bold uppercase tracking-wider text-gray-500">
                  <th className="p-4 w-12 text-center">
                    <input
                      type="checkbox"
                      onChange={handleSelectAll}
                      checked={currentOrders.length > 0 && selectedOrders.length === currentOrders.length}
                      className="w-4 h-4 text-[#0F3024] rounded cursor-pointer"
                    />
                  </th>
                  <th className="p-4 font-bold">Tracking & Date</th>
                  <th className="p-4 font-bold">Customer</th>
                  <th className="p-4 font-bold">Total Value</th>
                  <th className="p-4 font-bold">Logistics & Rider</th>
                  <th className="p-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {currentOrders.map((order) => {
                  const meta = orderDispatchMap[order.id];
                  const riderName = meta?.rider_name || order.rider_name;

                  return (
                    <tr
                      key={order.id}
                      className={`transition-colors ${
                        selectedOrders.includes(order.id) ? 'bg-emerald-50/40' : 'hover:bg-gray-50/80'
                      }`}
                    >
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedOrders.includes(order.id)}
                          onChange={(e) => handleSelectOne(order.id, e.target.checked)}
                          className="w-4 h-4 text-[#0F3024] rounded cursor-pointer"
                        />
                      </td>

                      {/* Tracking Number & Date */}
                      <td className="p-4">
                        <p className="font-bold text-gray-900 text-sm">{order.tracking_number}</p>
                        <p className="text-xs text-gray-500">{new Date(order.created_at).toLocaleDateString()}</p>
                      </td>

                      {/* Customer Info & WhatsApp Link */}
                      <td className="p-4">
                        <p className="font-bold text-gray-900 text-sm">
                          {order.first_name} {order.last_name}
                        </p>
                        <p className="text-xs text-blue-600">{order.email || 'No email'}</p>
                        {order.contact_phone && (
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-xs text-gray-500 font-mono">{order.contact_phone}</span>
                            {(() => {
                              const waUrl = getWhatsAppUrl(
                                order.contact_phone,
                                buildWhatsAppMessage('direct_chat', {
                                  customerName: `${order.first_name || ''} ${order.last_name || ''}`.trim(),
                                  trackingNumber: order.tracking_number,
                                })
                              );
                              return waUrl ? (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white px-1.5 py-0.5 rounded border border-emerald-200 transition-colors shadow-2xs"
                                  title="Direct WhatsApp chat"
                                >
                                  💬 WA
                                </a>
                              ) : null;
                            })()}
                          </div>
                        )}
                      </td>

                      {/* Total Amount & Payment Badge */}
                      <td className="p-4">
                        <p className="font-black text-gray-900 text-sm mb-1">{formatNaira(order.total_amount)}</p>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            order.payment_status === 'paid'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {order.payment_status}
                        </span>
                      </td>

                      {/* Delivery Status & Assigned Rider Pill */}
                      <td className="p-4">
                        <div className="flex flex-col gap-1.5 items-start">
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full border shadow-2xs ${getDeliveryBadgeStyle(
                              order.delivery_status || 'Pending Delivery'
                            )}`}
                          >
                            {order.delivery_status || 'Pending Delivery'}
                          </span>

                          {/* Rider Badge */}
                          {riderName ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                              <span>🚴</span>
                              <span className="truncate max-w-[120px]">{riderName}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                              <span>🚴</span> Unassigned
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleViewDetails(order)}
                          className="bg-gray-900 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-black transition-colors shadow-2xs"
                        >
                          Manage & Dispatch
                        </button>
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
            Showing <span className="font-bold">{processedOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}</span> to{' '}
            <span className="font-bold">{Math.min(currentPage * itemsPerPage, processedOrders.length)}</span> of{' '}
            <span className="font-bold">{processedOrders.length}</span> orders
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
      {/* --- ORDER DETAILS & LOGISTICS DISPATCH MODAL --- */}
      {/* ========================================================================= */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[95vh] overflow-y-auto border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            {/* MODAL HEADER */}
            <div className="p-6 border-b border-gray-200 flex justify-between items-start bg-gray-50 rounded-t-3xl">
              <div>
                <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-1">
                  Logistics & Fulfillment Hub
                </p>
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-black text-gray-900 tracking-tight">
                    {selectedOrder.tracking_number}
                  </h2>
                  <button
                    onClick={handlePrintSingleOrder}
                    className="inline-flex items-center gap-1.5 bg-[#0F3024] hover:bg-[#164332] text-white text-xs font-bold px-3 py-1.5 rounded-xl transition-all shadow-2xs"
                  >
                    <FiPrinter className="w-3.5 h-3.5" />
                    <span>Print Packing Slip</span>
                  </button>
                </div>
                <p className="text-gray-500 text-xs mt-1">
                  Placed on {new Date(selectedOrder.created_at).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-gray-400 hover:text-gray-700 bg-white p-2 rounded-full shadow-2xs border border-gray-200"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-6">
                
                {/* ============================================================== */}
                {/* FEATURE 5: DISPATCH RIDER ASSIGNMENT CARD */}
                {/* ============================================================== */}
                <div className="bg-indigo-50/60 p-5 rounded-2xl border border-indigo-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-indigo-200 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="p-1 rounded bg-indigo-600 text-white text-xs font-black">F5</span>
                      <h3 className="text-sm font-black text-indigo-950 uppercase tracking-wider">
                        Dispatch Rider Assignment
                      </h3>
                    </div>
                    {orderDispatchMap[selectedOrder.id]?.rider_name && (
                      <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                        Assigned ✓
                      </span>
                    )}
                  </div>

                  {/* RIDER SELECTOR */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-indigo-900 mb-1">
                      Select Fleet Rider:
                    </label>
                    <select
                      value={selectedRiderId}
                      onChange={(e) => setSelectedRiderId(e.target.value)}
                      className="w-full border border-indigo-200 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-gray-900"
                    >
                      {riders.map((r) => (
                        <option key={r.id} value={r.id}>
                          🚴 {r.name} — {r.vehicle} ({r.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* SPECIAL DISPATCH NOTES */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-indigo-900 mb-1">
                      Handling Notes for Rider:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Fragile produce crates on top. Call before entering gate."
                      value={dispatchNotes}
                      onChange={(e) => setDispatchNotes(e.target.value)}
                      className="w-full border border-indigo-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-gray-900"
                    />
                  </div>

                  {/* DISPATCH ACTION BUTTONS */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleAssignRiderToOrder}
                      disabled={updating}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold transition-all shadow-2xs disabled:opacity-50"
                    >
                      <FiUserCheck className="w-4 h-4" />
                      <span>{updating ? 'Assigning...' : 'Assign & Set In Transit'}</span>
                    </button>

                    {/* 1-Click WhatsApp to Rider */}
                    {(() => {
                      const matchedRider = riders.find((r) => r.id === selectedRiderId);
                      if (!matchedRider) return null;
                      const msg = buildRiderWhatsAppJob(selectedOrder, orderItems, {
                        rider_name: matchedRider.name,
                        rider_phone: matchedRider.phone,
                        rider_vehicle: matchedRider.vehicle,
                        dispatch_notes: dispatchNotes,
                      });
                      const waUrl = getRiderWhatsAppUrl(matchedRider.phone, msg);

                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs"
                          title="Send complete delivery job details to rider's WhatsApp"
                        >
                          <FiSend className="w-3.5 h-3.5" />
                          <span>WhatsApp Job to Rider</span>
                          <FiExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                      ) : null;
                    })()}
                  </div>
                </div>

                {/* LOGISTICS STATUS CONTROLS */}
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Fulfillment Pipeline</h3>
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
                    <p className="text-xs text-gray-600 mb-3">
                      Current Status:{' '}
                      <span
                        className={`font-bold px-2 py-0.5 rounded-full text-xs ${getDeliveryBadgeStyle(
                          selectedOrder.delivery_status || 'Pending Delivery'
                        )}`}
                      >
                        {selectedOrder.delivery_status || 'Pending Delivery'}
                      </span>
                    </p>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => handleUpdateDeliveryStatus(selectedOrder.id, 'Processing')}
                        disabled={updating || selectedOrder.delivery_status === 'Processing'}
                        className="px-2 py-2 text-xs font-bold rounded-xl border border-blue-200 text-blue-700 hover:bg-blue-50 disabled:opacity-40 transition-colors"
                      >
                        Processing
                      </button>
                      <button
                        onClick={() => handleUpdateDeliveryStatus(selectedOrder.id, 'In Transit')}
                        disabled={updating || selectedOrder.delivery_status === 'In Transit'}
                        className="px-2 py-2 text-xs font-bold rounded-xl border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 transition-colors flex items-center justify-center gap-1"
                      >
                        <span>🚚</span> In Transit
                      </button>
                      <button
                        onClick={() => handleUpdateDeliveryStatus(selectedOrder.id, 'Delivered')}
                        disabled={updating || selectedOrder.delivery_status === 'Delivered'}
                        className="px-2 py-2 text-xs font-bold rounded-xl border border-green-200 text-green-700 hover:bg-green-50 disabled:opacity-40 transition-colors"
                      >
                        Delivered ✓
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-gray-100">
                      <button
                        onClick={() => handleUpdateDeliveryStatus(selectedOrder.id, 'Delayed')}
                        disabled={updating || selectedOrder.delivery_status === 'Delayed'}
                        className="px-2 py-2 text-xs font-bold rounded-xl border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40 transition-colors"
                      >
                        ⚠️ Mark Delayed
                      </button>
                      <button
                        onClick={() => handleUpdateDeliveryStatus(selectedOrder.id, 'Cancelled')}
                        disabled={updating || selectedOrder.delivery_status === 'Cancelled'}
                        className="px-2 py-2 text-xs font-bold rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors"
                      >
                        ✕ Cancel Order
                      </button>
                    </div>
                  </div>
                </div>

                {/* DELIVERY MANIFEST & ADDRESS */}
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Delivery Manifest</h3>
                  <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 text-xs">
                    <p className="font-bold text-gray-900 text-sm">
                      {selectedOrder.first_name} {selectedOrder.last_name}
                    </p>
                    <p className="text-blue-600 font-medium mt-1">✉️ {selectedOrder.email || 'No email'}</p>
                    <p className="text-gray-700 mt-1 font-mono">
                      📞 {selectedOrder.contact_phone}{' '}
                      {selectedOrder.additional_phone && `| Alt: ${selectedOrder.additional_phone}`}
                    </p>

                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-gray-900 font-medium">{selectedOrder.shipping_address}</p>
                      {selectedOrder.landmark && (
                        <p className="text-gray-600 text-[11px] mt-0.5 italic">Landmark: {selectedOrder.landmark}</p>
                      )}
                      <p className="text-gray-900 font-bold mt-1">
                        {selectedOrder.lga}, {selectedOrder.state}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 1-CLICK CUSTOMER WHATSAPP ALERTS */}
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    1-Click Customer WhatsApp Alerts
                  </h3>
                  <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">Direct Customer Notifications</span>
                      <span className="text-[11px] font-mono text-emerald-800">{selectedOrder.contact_phone}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {(() => {
                        const url = getWhatsAppUrl(
                          selectedOrder.contact_phone,
                          buildWhatsAppMessage('order_transit', {
                            customerName: `${selectedOrder.first_name || ''} ${selectedOrder.last_name || ''}`.trim(),
                            trackingNumber: selectedOrder.tracking_number,
                            deliveryAddress: `${selectedOrder.shipping_address}, ${selectedOrder.lga}, ${selectedOrder.state}`,
                          })
                        );
                        return (
                          <a
                            href={url || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all text-center ${
                              url
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs border-indigo-700'
                                : 'bg-gray-100 text-gray-400 border-gray-200 pointer-events-none'
                            }`}
                          >
                            <span>🚚</span> Alert: In Transit
                          </a>
                        );
                      })()}

                      {(() => {
                        const url = getWhatsAppUrl(
                          selectedOrder.contact_phone,
                          buildWhatsAppMessage('order_delivered', {
                            customerName: `${selectedOrder.first_name || ''} ${selectedOrder.last_name || ''}`.trim(),
                            trackingNumber: selectedOrder.tracking_number,
                            deliveryAddress: `${selectedOrder.shipping_address}, ${selectedOrder.lga}, ${selectedOrder.state}`,
                          })
                        );
                        return (
                          <a
                            href={url || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all text-center ${
                              url
                                ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-2xs border-teal-700'
                                : 'bg-gray-100 text-gray-400 border-gray-200 pointer-events-none'
                            }`}
                          >
                            <span>🧺</span> Alert: Delivered
                          </a>
                        );
                      })()}
                    </div>
                  </div>
                </div>

              </div>

              {/* RIGHT COLUMN: CONTENTS & FINANCE */}
              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Finance Status</h3>
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 flex items-center justify-between shadow-2xs">
                    <div>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded uppercase inline-block ${
                          selectedOrder.payment_status === 'paid'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {selectedOrder.payment_status}
                      </span>
                      <p className="text-xs text-gray-500 mt-1 uppercase font-bold">{selectedOrder.payment_method}</p>
                    </div>
                    {selectedOrder.payment_status === 'pending' ? (
                      <button
                        onClick={() => handleUpdatePaymentStatus(selectedOrder.id, 'paid')}
                        disabled={updating}
                        className="bg-green-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-green-700 shadow-2xs disabled:opacity-50"
                      >
                        Mark PAID
                      </button>
                    ) : (
                      <button
                        onClick={() => handleUpdatePaymentStatus(selectedOrder.id, 'pending')}
                        disabled={updating}
                        className="bg-gray-100 text-gray-600 px-4 py-2 rounded-xl text-xs font-bold hover:bg-gray-200 border border-gray-300 disabled:opacity-50"
                      >
                        Revert to Pending
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Order Contents</h3>
                  <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-2xs">
                    {loadingItems ? (
                      <div className="p-8 text-center text-gray-400 text-xs animate-pulse">Loading cargo...</div>
                    ) : (
                      <div className="divide-y divide-gray-100 max-h-[400px] overflow-y-auto">
                        {orderItems.map((item) => (
                          <div key={item.id} className="p-4 flex justify-between items-center hover:bg-gray-50">
                            <div>
                              <p className="font-bold text-gray-900 text-xs">{item.product_name}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-gray-500">
                                  {item.quantity}x @ {formatNaira(item.price_at_purchase)}
                                </span>
                                <span className="text-[9px] font-bold uppercase bg-gray-100 px-1.5 py-0.2 rounded text-gray-600 border border-gray-200">
                                  {item.purchase_type}
                                </span>
                              </div>
                            </div>
                            <p className="font-black text-gray-900 text-xs">
                              {formatNaira(item.quantity * item.price_at_purchase)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="bg-gray-900 p-4 flex justify-between items-center text-white border-t border-gray-800">
                      <span className="font-medium text-gray-300 text-xs">Total Value</span>
                      <span className="text-xl font-black text-emerald-400">{formatNaira(selectedOrder.total_amount)}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- FEATURE 5: BULK RIDER ASSIGNMENT MODAL --- */}
      {/* ========================================================================= */}
      {isBulkAssignOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-indigo-50 text-indigo-800 text-lg">🚴</span>
                <div>
                  <h3 className="text-base font-black text-gray-900">Bulk Rider Assignment</h3>
                  <p className="text-xs text-gray-500">{selectedOrders.length} orders selected</p>
                </div>
              </div>
              <button
                onClick={() => setIsBulkAssignOpen(false)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleBulkAssignSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Select Dispatch Rider:
                </label>
                <select
                  value={bulkRiderId}
                  onChange={(e) => setBulkRiderId(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-gray-900"
                >
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      🚴 {r.name} — {r.vehicle} ({r.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Batch Dispatch Notes (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. Afternoon dispatch route (Ikeja & Gbagada cluster)"
                  value={bulkNotes}
                  onChange={(e) => setBulkNotes(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none text-gray-900"
                />
              </div>

              <div className="p-3 rounded-xl bg-indigo-50 text-[11px] text-indigo-800 leading-relaxed border border-indigo-100">
                💡 Assigning a rider will automatically update all {selectedOrders.length} orders to{' '}
                <strong>In Transit</strong> and link them for run-sheet manifest printing.
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBulkAssignOpen(false)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50"
                >
                  {updating ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- FEATURE 5: MANAGE FLEET RIDERS MODAL --- */}
      {/* ========================================================================= */}
      {isFleetModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl p-6 border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-emerald-50 text-emerald-800 text-lg">🚴</span>
                <div>
                  <h3 className="text-base font-black text-gray-900">Dispatch Fleet Management</h3>
                  <p className="text-xs text-gray-500">Configure your active delivery riders and partner couriers</p>
                </div>
              </div>
              <button
                onClick={() => setIsFleetModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* CURRENT RIDERS LIST */}
            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Active Fleet ({riders.length}):
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {riders.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-gray-900">{r.name}</p>
                      <p className="text-gray-500">
                        {r.vehicle} • <span className="font-mono text-gray-700">{r.phone}</span>
                      </p>
                    </div>
                    {r.phone && (
                      <a
                        href={`https://wa.me/${r.phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white px-2 py-1 rounded-lg border border-emerald-200 transition-colors"
                      >
                        💬 Chat
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ADD NEW RIDER FORM */}
            <form onSubmit={handleAddNewRider} className="mt-6 pt-4 border-t border-gray-100 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-800">+ Add Dispatch Rider</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Rider Full Name *"
                  value={newRiderName}
                  onChange={(e) => setNewRiderName(e.target.value)}
                  className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#0F3024]"
                />
                <input
                  type="text"
                  required
                  placeholder="Phone (e.g. 080...)"
                  value={newRiderPhone}
                  onChange={(e) => setNewRiderPhone(e.target.value)}
                  className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#0F3024]"
                />
                <input
                  type="text"
                  placeholder="Vehicle / Plate Number"
                  value={newRiderVehicle}
                  onChange={(e) => setNewRiderVehicle(e.target.value)}
                  className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#0F3024]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  className="bg-[#0F3024] hover:bg-[#164332] text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs"
                >
                  Save Rider to Fleet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- FEATURE 5: PRINTABLE MANIFEST MODAL (RUN-SHEET / PACKING SLIP) --- */}
      {/* ========================================================================= */}
      {ordersToPrint && (
        <PrintablePackingManifest
          orders={ordersToPrint}
          itemsByOrderId={printOrderItems}
          dispatchMetaByOrderId={orderDispatchMap}
          onClose={() => setOrdersToPrint(null)}
        />
      )}

      {/* --- SQL SCHEMA SETUP MODAL --- */}
      {isSqlModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-blue-50 text-blue-800 text-lg">⚙️</span>
                <div>
                  <h3 className="text-base font-black text-gray-900">PostgreSQL Schema Expansion</h3>
                  <p className="text-xs text-gray-500">Add dispatch rider and manifest columns to your orders table</p>
                </div>
              </div>
              <button
                onClick={() => setIsSqlModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-xs text-gray-600 leading-relaxed">
                The platform seamlessly uses browser persistence as an automatic fallback, but running this snippet in your{' '}
                <strong>Supabase SQL Editor</strong> ensures rider assignments sync across all admin devices:
              </p>

              <pre className="p-4 bg-gray-900 text-emerald-400 font-mono text-xs rounded-xl overflow-x-auto leading-relaxed border border-gray-800">
{`ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS rider_name TEXT,
ADD COLUMN IF NOT EXISTS rider_phone TEXT,
ADD COLUMN IF NOT EXISTS rider_vehicle TEXT,
ADD COLUMN IF NOT EXISTS dispatch_notes TEXT,
ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ;`}
              </pre>

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={copySqlToClipboard}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F3024] hover:bg-[#164332] text-white rounded-xl text-xs font-bold transition-all shadow-2xs"
                >
                  {copiedSql ? <FiCheck className="w-4 h-4 text-emerald-400" /> : <FiCopy className="w-4 h-4" />}
                  <span>{copiedSql ? 'Copied SQL!' : 'Copy SQL Script'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSqlModalOpen(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
