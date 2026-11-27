/**
 * Dispatch Rider & Logistics Manifest Utility
 * Designed for Nigerian agro-produce distribution, multi-stop run sheets, and rider coordination.
 */

import { Order, OrderItem } from '@/types';
import { formatNaira } from './format';
import { normalizeWhatsAppPhone } from './whatsapp';

export interface DispatchRider {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
}

export interface OrderDispatchMeta {
  rider_name?: string;
  rider_phone?: string;
  rider_vehicle?: string;
  dispatch_notes?: string;
  dispatched_at?: string;
}

export const DEFAULT_RIDERS: DispatchRider[] = [
  { id: 'r1', name: 'Tunde Balogun', phone: '08023456789', vehicle: 'Box Bike 01 (LND-420-XY)' },
  { id: 'r2', name: 'Emeka Okonkwo', phone: '08039876543', vehicle: 'Box Bike 02 (KJA-711-AB)' },
  { id: 'r3', name: 'Ibrahim Musa', phone: '08145551234', vehicle: 'Chilled Van 01 (EPE-303-ZZ)' },
  { id: 'r4', name: 'Kwik / On-Demand Partner', phone: '07000000000', vehicle: 'Third-Party Courier' },
];

export function getSavedRiders(): DispatchRider[] {
  if (typeof window === 'undefined') return DEFAULT_RIDERS;
  try {
    const raw = localStorage.getItem('ggn_dispatch_riders');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_RIDERS;
}

export function saveRidersList(riders: DispatchRider[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('ggn_dispatch_riders', JSON.stringify(riders));
  } catch (e) {
    console.error('Failed to save riders list:', e);
  }
}

export function getOrderDispatchMeta(orderId: string): OrderDispatchMeta {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`ggn_dispatch_${orderId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveOrderDispatchMeta(orderId: string, meta: OrderDispatchMeta): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`ggn_dispatch_${orderId}`, JSON.stringify(meta));
  } catch (e) {
    console.error('Failed to save order dispatch meta:', e);
  }
}

/**
 * Builds a WhatsApp message to send a delivery assignment directly to a rider's phone.
 */
export function buildRiderWhatsAppJob(
  order: Order,
  items: OrderItem[] = [],
  meta: OrderDispatchMeta = {}
): string {
  const recipientName = `${order.first_name || ''} ${order.last_name || ''}`.trim() || 'Customer';
  const recipientPhone = order.contact_phone || 'No phone provided';
  const altPhone = order.additional_phone ? ` (Alt: ${order.additional_phone})` : '';
  const address = `${order.shipping_address || 'No address'}${
    order.landmark ? ` [Landmark: ${order.landmark}]` : ''
  }, ${order.lga || ''}, ${order.state || ''}`;

  const itemsList = items.length > 0
    ? items.map((i) => `• ${i.quantity}x ${i.product_name}`).join('\n')
    : 'Produce crate(s) packed according to invoice.';

  const paymentNotice = order.payment_status === 'paid'
    ? '✅ PAID ONLINE (DO NOT COLLECT PAYMENT)'
    : `⚠️ PENDING PAYMENT (COLLECT ${formatNaira(order.total_amount)} ON DELIVERY)`;

  const notes = meta.dispatch_notes ? `\n📌 *Special Note:* ${meta.dispatch_notes}` : '';

  return `📦 *GREEN GROWN NATURAL — DISPATCH ASSIGNMENT*

*Order:* #${order.tracking_number}
*Assigned Rider:* ${meta.rider_name || 'Fleet'} (${meta.rider_vehicle || 'Standard Dispatch'})

👤 *Recipient:* ${recipientName}
📞 *Phone:* ${recipientPhone}${altPhone}
📍 *Delivery Address:* ${address}

💳 *Finance:* ${paymentNotice}

🧺 *Cargo to Deliver:*
${itemsList}
${notes}

_Please call recipient 15 minutes before arrival. Confirm freshness before handover._`;
}

/**
 * Generates WhatsApp URL for rider dispatch.
 */
export function getRiderWhatsAppUrl(riderPhone: string, message: string): string | null {
  const normalized = normalizeWhatsAppPhone(riderPhone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
