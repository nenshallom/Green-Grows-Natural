import { StoreAnnouncement } from '@/types';

// Default initial promotions (used as graceful fallback and seed templates)
export const DEFAULT_ANNOUNCEMENTS: StoreAnnouncement[] = [
  {
    id: 'default-xmas-1',
    badge_text: '🎄 CHRISTMAS SPECIAL',
    headline: 'Christmas Farm Hampers: 20% off Holiday Tuber & Fresh Poultry Bundles!',
    subtext: 'Direct farm harvest delivered fresh to your doorstep before Christmas Eve',
    cta_label: 'Shop Christmas Deals',
    cta_url: '/products',
    theme_color: 'christmas_pine',
    is_active: true,
    display_order: 1,
    // Default expiry 72 hours in future for live countdown demonstration
    expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'default-xmas-2',
    badge_text: '❄️ HOLIDAY RESTOCK',
    headline: 'Fresh Farm Restock: Holiday discounts on Jos peppers, tomatoes & onions!',
    subtext: 'Picked this morning from high-altitude farms for long holiday shelf life',
    cta_label: 'Shop Vegetables',
    cta_url: '/products?category=Vegetables',
    theme_color: 'christmas_cranberry',
    is_active: true,
    display_order: 2,
    expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'default-harvest',
    badge_text: '🌾 FRESH HARVEST',
    headline: 'Benue Giant Yam & Cassava Tubers just arrived at our wholesale hub!',
    subtext: 'Freshly harvested large tubers at direct farm wholesale prices',
    cta_label: 'Shop Tubers',
    cta_url: '/products?category=Tubers',
    theme_color: 'harvest_green',
    is_active: true,
    display_order: 3,
    expires_at: null,
  },
  {
    id: 'default-newyear',
    badge_text: '✨ CELEBRATION PERK',
    headline: 'Free temperature-controlled cold packing on all holiday orders above ₦25,000',
    subtext: 'Perishable freshness guarantee with direct courier dispatch',
    cta_label: 'Explore Catalog',
    cta_url: '/products',
    theme_color: 'golden_new_year',
    is_active: true,
    display_order: 4,
    expires_at: null,
  },
];
