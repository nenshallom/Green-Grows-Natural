/**
 * Agro Produce Shelf-Life, Perishability & Spoilage Logic
 * Calibrated specifically for Nigerian agriculture, ambient storage, and cold-chain conditions.
 */

export type FreshnessStatus = 'optimal' | 'warning' | 'expiring_soon' | 'spoiled';
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface FreshnessInfo {
  status: FreshnessStatus;
  label: string;
  badgeClass: string;
  icon: string;
  daysRemaining: number;
  totalShelfLife: number;
  percentRemaining: number;
  expiryDateStr: string;
  harvestDateStr: string;
  storageTip: string;
  recommendation: string;
}

export interface InventoryMeta {
  low_stock_threshold?: number;
  shelf_life_days?: number;
  harvest_date?: string;
  expiry_date?: string;
  storage_tip?: string;
  cost_price?: number;
}

/**
 * Default shelf life (in days) under standard farm-to-table storage conditions
 */
export const CATEGORY_SHELF_LIFE_DEFAULTS: Record<string, { days: number; tip: string }> = {
  Vegetables: {
    days: 5,
    tip: 'Store in cold room or perforated crates at 4°C-8°C. Keep dry to prevent leaf wilt and mold.',
  },
  Fruits: {
    days: 7,
    tip: 'Store in ventilated crates away from direct sunlight. Separate ethylene producers like ripe bananas.',
  },
  Livestock: {
    days: 4,
    tip: 'Keep chilled at 0°C-2°C or deep-frozen at -18°C. Maintain strict cold chain during transit.',
  },
  Tubers: {
    days: 30,
    tip: 'Store in a cool, dry, dark shed off the bare concrete floor with ample ventilation.',
  },
  Grains: {
    days: 180,
    tip: 'Store in airtight hermetic bags or food-grade drums. Keep elevated on wooden pallets.',
  },
};

export function getDefaultShelfLife(category: string): number {
  return CATEGORY_SHELF_LIFE_DEFAULTS[category]?.days || 14;
}

export function getDefaultStorageTip(category: string): string {
  return (
    CATEGORY_SHELF_LIFE_DEFAULTS[category]?.tip ||
    'Store in a cool, clean, and dry environment away from pests and direct moisture.'
  );
}

/**
 * Calculates freshness, remaining days, and spoilage risk for a product
 */
export function calculateFreshness(
  category: string,
  harvestDate?: string | null,
  customShelfLifeDays?: number | null,
  explicitExpiryDate?: string | null,
  fallbackCreatedAt?: string | null
): FreshnessInfo {
  const shelfLife = customShelfLifeDays && customShelfLifeDays > 0
    ? customShelfLifeDays
    : getDefaultShelfLife(category);

  // Determine starting harvest or restock date
  const harvest = harvestDate || fallbackCreatedAt || new Date().toISOString().split('T')[0];
  const harvestMs = new Date(harvest).getTime();

  let expiryMs: number;
  if (explicitExpiryDate) {
    expiryMs = new Date(explicitExpiryDate).getTime();
  } else {
    expiryMs = harvestMs + shelfLife * 24 * 60 * 60 * 1000;
  }

  const nowMs = Date.now();
  const msRemaining = expiryMs - nowMs;
  const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));

  const totalShelfLifeMs = Math.max(1, expiryMs - harvestMs);
  const percentRemaining = Math.max(0, Math.min(100, Math.round((msRemaining / totalShelfLifeMs) * 100)));

  const expiryDateStr = new Date(expiryMs).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const harvestDateStr = new Date(harvestMs).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const storageTip = getDefaultStorageTip(category);

  if (daysRemaining <= 0) {
    return {
      status: 'spoiled',
      label: 'Spoilage Alert',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
      icon: '🥀',
      daysRemaining,
      totalShelfLife: shelfLife,
      percentRemaining: 0,
      expiryDateStr,
      harvestDateStr,
      storageTip,
      recommendation: 'Produce has surpassed freshness window. Inspect quality, sort, or write off.',
    };
  }

  if (daysRemaining <= 3) {
    return {
      status: 'expiring_soon',
      label: `${daysRemaining}d Left (Expiring Soon)`,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 animate-pulse',
      icon: '⏰',
      daysRemaining,
      totalShelfLife: shelfLife,
      percentRemaining,
      expiryDateStr,
      harvestDateStr,
      storageTip,
      recommendation: 'Urgent: Apply a 20% Flash Markdown or bundle with fast-moving staples to liquidate today!',
    };
  }

  if (daysRemaining <= 7) {
    return {
      status: 'warning',
      label: `${daysRemaining}d Left (Monitor)`,
      badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200',
      icon: '⚠️',
      daysRemaining,
      totalShelfLife: shelfLife,
      percentRemaining,
      expiryDateStr,
      harvestDateStr,
      storageTip,
      recommendation: 'Monitor inventory turnover. Highlight in weekly harvest drops.',
    };
  }

  return {
    status: 'optimal',
    label: `${daysRemaining}d Left (Fresh)`,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: '🟢',
    daysRemaining,
    totalShelfLife: shelfLife,
    percentRemaining,
    expiryDateStr,
    harvestDateStr,
    storageTip,
    recommendation: 'Fresh stock in prime selling window.',
  };
}

/**
 * Calculates stock level status
 */
export function calculateStockStatus(
  stockQuantity: number,
  customLowThreshold?: number | null
): { status: StockStatus; label: string; badgeClass: string; icon: string } {
  const threshold = customLowThreshold !== undefined && customLowThreshold !== null ? customLowThreshold : 10;

  if (stockQuantity <= 0) {
    return {
      status: 'out_of_stock',
      label: 'Out of Stock',
      badgeClass: 'bg-red-100 text-red-800 border-red-200',
      icon: '🚨',
    };
  }

  if (stockQuantity <= threshold) {
    return {
      status: 'low_stock',
      label: `Low Stock (${stockQuantity} left)`,
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
      icon: '⚠️',
    };
  }

  return {
    status: 'in_stock',
    label: `${stockQuantity} in stock`,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: '✅',
  };
}

/**
 * Local storage manager for inventory metadata (shelf-life, harvest date, low stock threshold)
 */
export function getProductInventoryMeta(productId: string): InventoryMeta {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`ggn_inventory_meta_${productId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveProductInventoryMeta(productId: string, meta: InventoryMeta): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`ggn_inventory_meta_${productId}`, JSON.stringify(meta));
  } catch (e) {
    console.error('Failed to save inventory meta:', e);
  }
}
