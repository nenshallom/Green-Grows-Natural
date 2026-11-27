/**
 * WhatsApp CRM & Logistics Messaging Utility
 * Tailored for Nigerian phone normalization and agro-produce customer communication.
 */

export type WhatsAppTemplateKey =
  | 'direct_chat'
  | 'order_transit'
  | 'order_confirmed'
  | 'order_delivered'
  | 'harvest_drop'
  | 'inactivity_checkin'
  | 'vip_appreciation'
  | 'welcome_lead';

export interface WhatsAppMessageParams {
  customerName?: string;
  trackingNumber?: string;
  amount?: string | number;
  deliveryAddress?: string;
  couponCode?: string;
  customNote?: string;
}

/**
 * Normalizes any phone number format (especially Nigerian) to international E.164 without leading +
 * Examples:
 *  - "08031234567" -> "2348031234567"
 *  - "+234 803 123 4567" -> "2348031234567"
 *  - "2348031234567" -> "2348031234567"
 *  - "09012345678" -> "2349012345678"
 */
export function normalizeWhatsAppPhone(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;

  // Strip all non-digit characters
  const digits = rawPhone.replace(/\D/g, '');

  if (!digits || digits.length < 8) return null;

  // Nigerian numbers starting with 0 (e.g., 080..., 090..., 070..., 081...)
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }

  // Already starts with 234
  if (digits.startsWith('234') && digits.length >= 13) {
    return digits;
  }

  // 10-digit number without leading 0 (e.g. 8031234567)
  if (digits.length === 10 && (digits.startsWith('7') || digits.startsWith('8') || digits.startsWith('9'))) {
    return `234${digits}`;
  }

  // Return cleaned digits as fallback
  return digits;
}

/**
 * Generates pre-written WhatsApp templates for agro customer service and logistics
 */
export function buildWhatsAppMessage(
  template: WhatsAppTemplateKey,
  params: WhatsAppMessageParams = {}
): string {
  const name = params.customerName ? params.customerName.trim() : 'Valued Customer';
  const tracking = params.trackingNumber || 'your order';
  const address = params.deliveryAddress || 'your designated address';
  const coupon = params.couponCode || 'HARVEST10';

  switch (template) {
    case 'order_transit':
      return `Hello *${name}*! 🌿 

Great news from *Green Grown Natural*! Your farm-fresh harvest order (*#${tracking}*) is packed and currently *IN TRANSIT* to:
📍 *${address}*

Our dispatch rider is on the way. Please keep your phone accessible. Contact us here if you have any questions!`;

    case 'order_confirmed':
      return `Hello *${name}*! ✅

We have received and confirmed your payment of *${params.amount || 'your order total'}* for order *#${tracking}*.

Our farm sorting team is currently picking the freshest produce for your basket. We will notify you as soon as it is handed over to our dispatch rider!`;

    case 'order_delivered':
      return `Hello *${name}*! 🧺

Your farm-fresh order (*#${tracking}*) has been successfully *DELIVERED* to *${address}*.

Thank you for choosing Green Grown Natural! We hope you love the harvest. If you have any feedback or special requests for next time, let us know right here!`;

    case 'harvest_drop':
      return `Hello *${name}*! 🌱

We have fresh new harvests just brought in from the farm at *Green Grown Natural* (crisp greens, naturally grown vegetables & agro staples)!

Since it's been a little while, treat your kitchen to fresh organic goodness and use exclusive coupon code *${coupon}* for *10% OFF* your next order! 

🛒 Order fresh now: https://greengrownnatural.com`;

    case 'inactivity_checkin':
      return `Hello *${name}*! 👋

Warm greetings from the *Green Grown Natural* team. We noticed it's been a little while since your last farm delivery and wanted to check in. 

Did you enjoy your previous harvest? Is there anything specific (special leafy greens, tuber crops, or pantry staples) you'd like us to harvest or reserve for you this week?`;

    case 'vip_appreciation':
      return `Hello *${name}*! 🌟

As one of our most valued *Green Grown Natural VIP Champions*, we wanted to personally reach out and express our sincere appreciation for your trust in our farm.

If you ever need custom basket sizing, specific harvesting requests, or expedited delivery slots, feel free to reply directly to this chat anytime!`;

    case 'welcome_lead':
      return `Hello *${name}*! 🌿 Welcome to *Green Grown Natural*!

We noticed you created an account to explore our farm-fresh produce and healthy agro products. 

To help you get started on your first harvest basket, use promo code *WELCOME1000* at checkout for *₦1,000 OFF* your first purchase! 

🛒 Explore today's harvest: https://greengrownnatural.com`;

    case 'direct_chat':
    default:
      return `Hello *${name}*! 🌿 

This is Green Grown Natural farm customer support regarding your account. How can we assist you today?`;
  }
}

/**
 * Builds a direct `https://wa.me/...` URL for instant 1-click dispatch.
 */
export function getWhatsAppUrl(
  rawPhone: string | null | undefined,
  message: string
): string | null {
  const normalized = normalizeWhatsAppPhone(rawPhone);
  if (!normalized) return null;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
