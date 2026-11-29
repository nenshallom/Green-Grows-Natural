'use client';
import React, { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { Product, Participant } from '@/types';
import { formatNaira, getErrorMessage } from '@/utils/format';
import { FEATURES } from '@/config/features';
import { exportToCsv, CsvColumn } from '@/utils/exportToCsv';
import {
  calculateFreshness,
  calculateStockStatus,
  getDefaultShelfLife,
  getDefaultStorageTip,
  getProductInventoryMeta,
  saveProductInventoryMeta,
  FreshnessStatus,
  StockStatus,
} from '@/utils/spoilage';
import {
  FiAlertTriangle,
  FiClock,
  FiPackage,
  FiTrendingDown,
  FiCheckCircle,
  FiPlus,
  FiMinus,
  FiZap,
  FiFilter,
  FiSearch,
  FiDownload,
  FiEdit3,
  FiTrash2,
  FiCode,
  FiCopy,
  FiCheck,
} from 'react-icons/fi';

export default function AdminProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Form & Modal State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [selectedCampaign, setSelectedCampaign] = useState<Product | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);

  // SQL Setup Modal State
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Quick Restock Modal State
  const [quickRestockProduct, setQuickRestockProduct] = useState<Product | null>(null);
  const [quickRestockQty, setQuickRestockQty] = useState('10');
  const [updatingStock, setUpdatingStock] = useState(false);

  // --- FILTER & SORT STATE ---
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [alertFilter, setAlertFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'spoiled' | 'optimal'>('all');
  const [sortConfig, setSortConfig] = useState<'expiry-asc' | 'stock-asc' | 'stock-desc' | 'name-asc' | 'price-desc' | 'newest'>('expiry-asc');

  // --- BASIC FORM STATE ---
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [unit, setUnit] = useState('kg');
  const [stock, setStock] = useState('');

  // --- FEATURE 4: INVENTORY & SPOILAGE FORM STATE ---
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [shelfLifeDays, setShelfLifeDays] = useState('7');
  const [harvestDate, setHarvestDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState('');
  const [storageTip, setStorageTip] = useState('');

  const [newMainImageFile, setNewMainImageFile] = useState<File | null>(null);
  const [newAdditionalFiles, setNewAdditionalFiles] = useState<File[]>([]);
  const [tempMainImageUrl, setTempMainImageUrl] = useState<string | null>(null);
  const [tempAdditionalUrls, setTempAdditionalUrls] = useState<string[]>([]);

  // PRICING STATES
  const [isBulk, setIsBulk] = useState(false);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkThreshold, setBulkThreshold] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  const [groupPrice, setGroupPrice] = useState('');
  const [groupThreshold, setGroupThreshold] = useState('');
  const [groupDeadline, setGroupDeadline] = useState('');

  // Auto-calculate expiry date when harvest date or shelf life changes
  const updateCalculatedExpiry = (hDate: string, daysStr: string) => {
    const days = parseInt(daysStr, 10);
    if (!hDate || isNaN(days) || days <= 0) return;
    const dateObj = new Date(hDate);
    dateObj.setDate(dateObj.getDate() + days);
    setExpiryDate(dateObj.toISOString().split('T')[0]);
  };

  const handleCategoryChange = (newCat: string) => {
    setCategory(newCat);
    // Auto-suggest shelf life & storage tip based on category if empty
    const defaultDays = getDefaultShelfLife(newCat);
    const defaultTip = getDefaultStorageTip(newCat);
    setShelfLifeDays(defaultDays.toString());
    setStorageTip(defaultTip);
    updateCalculatedExpiry(harvestDate, defaultDays.toString());
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/products');
      const payload = (await res.json()) as { products?: Product[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to fetch products');
      const data = payload.products || [];

      // Merge each product with saved local inventory metadata
      const enriched: Product[] = (data || []).map((p: Product) => {
        const meta = getProductInventoryMeta(p.id);
        return {
          ...p,
          low_stock_threshold: p.low_stock_threshold ?? meta.low_stock_threshold ?? 10,
          shelf_life_days: p.shelf_life_days ?? meta.shelf_life_days ?? getDefaultShelfLife(p.category),
          harvest_date: p.harvest_date ?? meta.harvest_date ?? (p.created_at ? p.created_at.split('T')[0] : null),
          expiry_date: p.expiry_date ?? meta.expiry_date ?? null,
          storage_tip: p.storage_tip ?? meta.storage_tip ?? getDefaultStorageTip(p.category),
          cost_price: p.cost_price ?? meta.cost_price ?? null,
        };
      });

      setProducts(enriched);
    } catch (error) {
      console.error('Error fetching products:', getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // --- INVENTORY SUMMARY METRICS ---
  const inventoryMetrics = useMemo(() => {
    let totalStock = 0;
    let totalValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let expiringSoonCount = 0;
    let spoiledCount = 0;

    products.forEach((p) => {
      totalStock += p.stock_quantity;
      totalValuation += p.stock_quantity * p.price_per_unit;

      const threshold = p.low_stock_threshold ?? 10;
      if (p.stock_quantity <= 0) {
        outOfStockCount++;
      } else if (p.stock_quantity <= threshold) {
        lowStockCount++;
      }

      const freshness = calculateFreshness(
        p.category,
        p.harvest_date,
        p.shelf_life_days,
        p.expiry_date,
        p.created_at
      );

      if (freshness.status === 'spoiled') {
        spoiledCount++;
      } else if (freshness.status === 'expiring_soon') {
        expiringSoonCount++;
      }
    });

    return {
      totalItems: products.length,
      totalStock,
      totalValuation,
      lowStockCount,
      outOfStockCount,
      expiringSoonCount,
      spoiledCount,
    };
  }, [products]);

  // --- DATA FILTERING PIPELINE ---
  const processedProducts = useMemo(() => {
    const searchLower = searchTerm.toLowerCase();

    const filtered = products.filter((p) => {
      // 1. Search filter
      const matchesSearch =
        p.name.toLowerCase().includes(searchLower) ||
        p.category.toLowerCase().includes(searchLower) ||
        (p.description && p.description.toLowerCase().includes(searchLower)) ||
        (p.storage_tip && p.storage_tip.toLowerCase().includes(searchLower));

      if (!matchesSearch) return false;

      // 2. Category filter
      if (categoryFilter !== 'all' && p.category.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }

      // 3. Alert / Freshness / Stock Filter
      if (alertFilter !== 'all') {
        const threshold = p.low_stock_threshold ?? 10;
        const freshness = calculateFreshness(
          p.category,
          p.harvest_date,
          p.shelf_life_days,
          p.expiry_date,
          p.created_at
        );

        if (alertFilter === 'out_of_stock' && p.stock_quantity > 0) return false;
        if (alertFilter === 'low_stock' && (p.stock_quantity <= 0 || p.stock_quantity > threshold)) return false;
        if (alertFilter === 'expiring_soon' && freshness.status !== 'expiring_soon') return false;
        if (alertFilter === 'spoiled' && freshness.status !== 'spoiled') return false;
        if (alertFilter === 'optimal' && (freshness.status !== 'optimal' || p.stock_quantity <= threshold)) return false;
      }

      return true;
    });

    // Sorting
    filtered.sort((a, b) => {
      if (sortConfig === 'expiry-asc') {
        const fA = calculateFreshness(a.category, a.harvest_date, a.shelf_life_days, a.expiry_date, a.created_at);
        const fB = calculateFreshness(b.category, b.harvest_date, b.shelf_life_days, b.expiry_date, b.created_at);
        return fA.daysRemaining - fB.daysRemaining;
      }
      if (sortConfig === 'stock-asc') return a.stock_quantity - b.stock_quantity;
      if (sortConfig === 'stock-desc') return b.stock_quantity - a.stock_quantity;
      if (sortConfig === 'name-asc') return a.name.localeCompare(b.name);
      if (sortConfig === 'price-desc') return b.price_per_unit - a.price_per_unit;
      return 0;
    });

    return filtered;
  }, [products, searchTerm, categoryFilter, alertFilter, sortConfig]);

  // Unique categories for filter dropdown
  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  // --- INLINE QUICK STOCK ADJUSTMENT (+ / -) ---
  const handleInlineStockAdjust = async (product: Product, delta: number) => {
    const newStock = Math.max(0, product.stock_quantity + delta);
    try {
      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product.id, productData: { stock_quantity: newStock } }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to update stock');

      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, stock_quantity: newStock } : p))
      );
      toast.success(`${product.name} stock updated to ${newStock} units`);
    } catch (err) {
      toast.error(`Error updating stock: ${getErrorMessage(err)}`);
    }
  };

  // --- QUICK RESTOCK SUBMIT ---
  const handleQuickRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRestockProduct) return;
    const addQty = parseInt(quickRestockQty, 10);
    if (isNaN(addQty) || addQty <= 0) {
      toast.warning('Please enter a valid restock quantity');
      return;
    }

    setUpdatingStock(true);
    const newStock = quickRestockProduct.stock_quantity + addQty;
    const today = new Date().toISOString().split('T')[0];

    try {
      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: quickRestockProduct.id, productData: { stock_quantity: newStock } }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to restock product');

      // Update local storage metadata with new harvest date
      const meta = getProductInventoryMeta(quickRestockProduct.id);
      const updatedMeta = { ...meta, harvest_date: today };
      saveProductInventoryMeta(quickRestockProduct.id, updatedMeta);

      setProducts((prev) =>
        prev.map((p) =>
          p.id === quickRestockProduct.id ? { ...p, stock_quantity: newStock, harvest_date: today } : p
        )
      );

      toast.success(
        `Restocked +${addQty} ${quickRestockProduct.unit} for ${quickRestockProduct.name}! (Harvest date reset to today)`
      );
      setQuickRestockProduct(null);
    } catch (err) {
      toast.error(`Restock error: ${getErrorMessage(err)}`);
    } finally {
      setUpdatingStock(false);
    }
  };

  // --- 1-CLICK FLASH MARKDOWN (-20% FOR EXPIRING INVENTORY) ---
  const handleFlashMarkdown = async (product: Product) => {
    if (
      !window.confirm(
        `Apply 20% Flash Markdown to ${product.name} to accelerate liquidation before expiry?\n\nCurrent Price: ${formatNaira(
          product.price_per_unit
        )} -> New Price: ${formatNaira(Math.round(product.price_per_unit * 0.8))}`
      )
    ) {
      return;
    }

    const currentPrice = product.price_per_unit;
    const discountedPrice = Math.round(currentPrice * 0.8);
    const originalPriceToSet = product.original_price || currentPrice;

    try {
      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: product.id,
          productData: {
            price_per_unit: discountedPrice,
            original_price: originalPriceToSet,
          },
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to apply markdown');

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, price_per_unit: discountedPrice, original_price: originalPriceToSet }
            : p
        )
      );
      toast.success(`⚡ 20% Flash Markdown applied to ${product.name}!`);
    } catch (err) {
      toast.error(`Failed to apply markdown: ${getErrorMessage(err)}`);
    }
  };

  // --- CSV EXPORT FOR INVENTORY & SPOILAGE ---
  const exportInventoryCSV = () => {
    if (processedProducts.length === 0) {
      toast.warning('No inventory data to export!');
      return;
    }

    const columns: CsvColumn<Product>[] = [
      { header: 'Product Name', accessor: (p) => p.name },
      { header: 'Category', accessor: (p) => p.category },
      { header: 'Unit', accessor: (p) => p.unit },
      { header: 'Selling Price (NGN)', accessor: (p) => p.price_per_unit },
      { header: 'Cost Price (NGN)', accessor: (p) => p.cost_price || '' },
      {
        header: 'Unit Gross Profit (NGN)',
        accessor: (p) => (p.cost_price ? p.price_per_unit - p.cost_price : ''),
      },
      {
        header: 'Gross Margin (%)',
        accessor: (p) =>
          p.cost_price && p.price_per_unit > 0
            ? `${(((p.price_per_unit - p.cost_price) / p.price_per_unit) * 100).toFixed(1)}%`
            : '',
      },
      { header: 'Original Price (NGN)', accessor: (p) => p.original_price || '' },
      { header: 'Stock Quantity', accessor: (p) => p.stock_quantity },
      { header: 'Low Stock Alert Threshold', accessor: (p) => p.low_stock_threshold ?? 10 },
      {
        header: 'Stock Status',
        accessor: (p) => calculateStockStatus(p.stock_quantity, p.low_stock_threshold).label,
      },
      {
        header: 'Total Asset Value (NGN)',
        accessor: (p) => p.stock_quantity * p.price_per_unit,
      },
      {
        header: 'Harvest Date',
        accessor: (p) => p.harvest_date || p.created_at?.split('T')[0] || 'N/A',
      },
      {
        header: 'Shelf Life (Days)',
        accessor: (p) => p.shelf_life_days || getDefaultShelfLife(p.category),
      },
      {
        header: 'Expiry Date',
        accessor: (p) => {
          const f = calculateFreshness(p.category, p.harvest_date, p.shelf_life_days, p.expiry_date, p.created_at);
          return f.expiryDateStr;
        },
      },
      {
        header: 'Days Remaining',
        accessor: (p) => {
          const f = calculateFreshness(p.category, p.harvest_date, p.shelf_life_days, p.expiry_date, p.created_at);
          return f.daysRemaining;
        },
      },
      {
        header: 'Freshness Status',
        accessor: (p) => {
          const f = calculateFreshness(p.category, p.harvest_date, p.shelf_life_days, p.expiry_date, p.created_at);
          return f.label;
        },
      },
      {
        header: 'Storage Tip',
        accessor: (p) => p.storage_tip || getDefaultStorageTip(p.category),
      },
    ];

    const timestamp = new Date().toISOString().split('T')[0];
    exportToCsv(`ggn_inventory_spoilage_${timestamp}`, processedProducts, columns);
    toast.success(`Exported ${processedProducts.length} inventory records to CSV!`);
  };

  const handleViewParticipants = async (product: Product) => {
    setSelectedCampaign(product);
    setLoadingParticipants(true);

    try {
      if (product.current_group_buyers === 0) {
        setParticipants([]);
        setLoadingParticipants(false);
        return;
      }

      const res = await fetch(
        `/api/admin/products?participantsProductId=${encodeURIComponent(product.id)}&limit=${product.current_group_buyers || 0}`
      );
      const payload = (await res.json()) as { participants?: Participant[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to load participants');

      setParticipants(payload.participants || []);
    } catch (error) {
      console.error('Error fetching participants:', getErrorMessage(error));
      toast.error('Failed to load participants.');
    } finally {
      setLoadingParticipants(false);
    }
  };

  const extractFileName = (url: string | null) => {
    if (!url) return null;
    const parts = url.split('/product-images/');
    return parts.length > 1 ? parts[1] : null;
  };

  const handleImageUpload = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      body: formData,
    });
    const payload = (await res.json()) as { publicUrl?: string; fileName?: string; error?: string };
    if (!res.ok || !payload.publicUrl || !payload.fileName) {
      throw new Error(payload.error || 'Image upload failed');
    }
    return { publicUrl: payload.publicUrl, fileName: payload.fileName };
  };

  const handleEditClick = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description || '');
    setCategory(product.category);
    setPrice(product.price_per_unit.toString());
    setOriginalPrice(product.original_price?.toString() || '');
    setUnit(product.unit || 'kg');
    setStock(product.stock_quantity.toString());
    setTempMainImageUrl(product.image_url);
    setTempAdditionalUrls(product.additional_images || []);
    setNewMainImageFile(null);
    setNewAdditionalFiles([]);
    setIsBulk(product.is_bulk_buy_enabled);
    setBulkPrice(product.bulk_buy_price?.toString() || '');
    setBulkThreshold(product.bulk_threshold?.toString() || '');
    setIsGroup(product.is_group_buy_enabled);
    setGroupPrice(product.group_buy_price?.toString() || '');
    setGroupThreshold(product.group_threshold?.toString() || '');

    // Feature 4 fields
    const meta = getProductInventoryMeta(product.id);
    const lowThresh = product.low_stock_threshold ?? meta.low_stock_threshold ?? 10;
    const sDays = product.shelf_life_days ?? meta.shelf_life_days ?? getDefaultShelfLife(product.category);
    const hDate = product.harvest_date ?? meta.harvest_date ?? (product.created_at ? product.created_at.split('T')[0] : new Date().toISOString().split('T')[0]);
    const expDate = product.expiry_date ?? meta.expiry_date ?? '';
    const tip = product.storage_tip ?? meta.storage_tip ?? getDefaultStorageTip(product.category);
    const cost = product.cost_price ?? meta.cost_price ?? '';

    setLowStockThreshold(lowThresh.toString());
    setShelfLifeDays(sDays.toString());
    setHarvestDate(hDate);
    setStorageTip(tip);
    setCostPrice(cost ? cost.toString() : '');

    if (expDate) {
      setExpiryDate(expDate);
    } else {
      updateCalculatedExpiry(hDate, sDays.toString());
    }

    if (product.group_buy_deadline) {
      const dateObj = new Date(product.group_buy_deadline);
      const tzOffset = dateObj.getTimezoneOffset() * 60000;
      const localISOTime = new Date(dateObj.getTime() - tzOffset).toISOString().slice(0, 16);
      setGroupDeadline(localISOTime);
    } else {
      setGroupDeadline('');
    }

    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeExistingGalleryImage = (urlToRemove: string) => {
    setTempAdditionalUrls((prev) => prev.filter((url) => url !== urlToRemove));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    const newlyUploadedFiles: string[] = [];

    try {
      let finalMainImageUrl = tempMainImageUrl;
      let finalAdditionalUrls = [...tempAdditionalUrls];

      if (newMainImageFile) {
        const upload = await handleImageUpload(newMainImageFile);
        finalMainImageUrl = upload.publicUrl;
        newlyUploadedFiles.push(upload.fileName);
      }

      if (newAdditionalFiles.length > 0) {
        const uploads = await Promise.all(newAdditionalFiles.map((file) => handleImageUpload(file)));
        finalAdditionalUrls = [...finalAdditionalUrls, ...uploads.map((u) => u.publicUrl)];
        newlyUploadedFiles.push(...uploads.map((u) => u.fileName));
      }

      const productData = {
        name,
        description,
        category,
        unit,
        price_per_unit: Number(price),
        original_price: originalPrice ? Number(originalPrice) : null,
        cost_price: costPrice ? Number(costPrice) : null,
        stock_quantity: Number(stock),
        image_url: finalMainImageUrl,
        additional_images: finalAdditionalUrls,
        is_bulk_buy_enabled: isBulk,
        bulk_buy_price: isBulk && bulkPrice ? Number(bulkPrice) : null,
        bulk_threshold: isBulk && bulkThreshold ? Number(bulkThreshold) : null,
        is_group_buy_enabled: isGroup,
        group_buy_price: isGroup && groupPrice ? Number(groupPrice) : null,
        group_threshold: isGroup && groupThreshold ? Number(groupThreshold) : null,
        group_buy_deadline: isGroup && groupDeadline ? new Date(groupDeadline).toISOString() : null,
      };

      const inventoryMetaPayload = {
        low_stock_threshold: Number(lowStockThreshold) || 10,
        shelf_life_days: Number(shelfLifeDays) || getDefaultShelfLife(category),
        harvest_date: harvestDate,
        expiry_date: expiryDate || null,
        storage_tip: storageTip,
        cost_price: costPrice ? Number(costPrice) : null,
      };

      let targetId = editingId;

      if (editingId) {
        const res = await fetch('/api/admin/products', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingId,
            productData,
            inventoryMeta: inventoryMetaPayload,
          }),
        });
        const payload = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(payload.error || 'Failed to update product');
        toast.success('Product updated successfully!');
      } else {
        const res = await fetch('/api/admin/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productData,
            inventoryMeta: inventoryMetaPayload,
          }),
        });
        const payload = (await res.json()) as { id?: string; error?: string };
        if (!res.ok) throw new Error(payload.error || 'Failed to create product');
        targetId = payload.id || null;
        toast.success('Product created successfully!');
      }

      // Save Feature 4 metadata to localStorage cache for instant UI display
      if (targetId) {
        saveProductInventoryMeta(targetId, {
          low_stock_threshold: Number(lowStockThreshold) || 10,
          shelf_life_days: Number(shelfLifeDays) || getDefaultShelfLife(category),
          harvest_date: harvestDate,
          expiry_date: expiryDate || undefined,
          storage_tip: storageTip,
          cost_price: costPrice ? Number(costPrice) : undefined,
        });
      }

      resetForm();
      fetchProducts();
    } catch (error) {
      if (newlyUploadedFiles.length > 0) {
        await fetch('/api/admin/upload', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileNames: newlyUploadedFiles }),
        });
      }
      toast.error(`Error saving product: ${getErrorMessage(error)}`);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`Permanently delete ${product.name}? This will also remove its images from storage.`)) return;
    try {
      const filesToDelete: string[] = [];
      const mainFile = extractFileName(product.image_url);
      if (mainFile) filesToDelete.push(mainFile);

      if (product.additional_images && product.additional_images.length > 0) {
        product.additional_images.forEach((img) => {
          const fileName = extractFileName(img);
          if (fileName) filesToDelete.push(fileName);
        });
      }

      const res = await fetch('/api/admin/products', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product.id, imageFiles: filesToDelete }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to delete product');

      toast.success('Product deleted successfully!');
      fetchProducts();
    } catch (error) {
      toast.error(`Error deleting product: ${getErrorMessage(error)}`);
    }
  };

  const handleRestartCampaign = async (id: string, productName: string) => {
    if (
      !window.confirm(
        `Start a new Group Buy campaign for ${productName}? This will reset the current buyer count to 0.`
      )
    )
      return;
    try {
      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          productData: { current_group_buyers: 0, group_buy_deadline: null },
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to restart campaign');
      toast.success(`New campaign started for ${productName}!`);
      fetchProducts();
    } catch (error) {
      toast.error(`Error restarting campaign: ${getErrorMessage(error)}`);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setIsFormOpen(false);
    setName('');
    setDescription('');
    setCategory('');
    setPrice('');
    setOriginalPrice('');
    setCostPrice('');
    setStock('');
    setUnit('kg');
    setLowStockThreshold('10');
    setShelfLifeDays('7');
    setHarvestDate(new Date().toISOString().split('T')[0]);
    setExpiryDate('');
    setStorageTip('');
    setNewMainImageFile(null);
    setNewAdditionalFiles([]);
    setTempMainImageUrl(null);
    setTempAdditionalUrls([]);
    setIsBulk(false);
    setBulkPrice('');
    setBulkThreshold('');
    setIsGroup(false);
    setGroupPrice('');
    setGroupThreshold('');
    setGroupDeadline('');
  };

  const copySqlToClipboard = async () => {
    const sql = `-- GGN Inventory & Shelf-Life PostgreSQL Schema Expansion
ALTER TABLE products 
ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER DEFAULT 10,
ADD COLUMN IF NOT EXISTS shelf_life_days INTEGER DEFAULT 7,
ADD COLUMN IF NOT EXISTS harvest_date DATE DEFAULT CURRENT_DATE,
ADD COLUMN IF NOT EXISTS expiry_date DATE,
ADD COLUMN IF NOT EXISTS storage_tip TEXT,
ADD COLUMN IF NOT EXISTS cost_price NUMERIC;`;

    try {
      await navigator.clipboard.writeText(sql);
      setCopiedSql(true);
      toast.success('SQL migration script copied to clipboard!');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      toast.error('Failed to copy SQL');
    }
  };

  const InteractiveImagePreview = ({ url, onRemove }: { url: string; onRemove: () => void }) => (
    <div className="relative group w-20 h-20 border-2 border-gray-200 rounded-lg overflow-hidden shadow-inner bg-gray-100">
      <img src={url} alt="Preview" className="w-full h-full object-cover" />
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );

  return (
    <div>
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
              Inventory & Spoilage Intelligence
            </span>
            <span className="text-xs text-gray-500 font-medium">Freshness Tracking</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#0F3024] tracking-tight">Products & Perishability Hub</h1>
          <p className="text-gray-600 mt-1 text-sm">
            Manage catalog pricing, track stock depletion thresholds, and prevent agro spoilage with automated alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* SQL Setup Helper Button */}
          <button
            onClick={() => setIsSqlModalOpen(true)}
            className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-3.5 rounded-xl transition-all shadow-2xs text-xs flex items-center gap-1.5"
            title="Database Schema Setup"
          >
            <FiCode className="w-4 h-4 text-gray-500" />
            <span>Schema Helper</span>
          </button>

          {/* Export Inventory CSV */}
          <button
            onClick={exportInventoryCSV}
            disabled={loading || processedProducts.length === 0}
            className="border border-[#0F3024]/30 bg-white hover:bg-gray-50 text-[#0F3024] font-bold py-2.5 px-4 rounded-xl transition-all shadow-2xs text-xs flex items-center gap-1.5 disabled:opacity-40"
          >
            <FiDownload className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          {/* New Product Trigger Button */}
          <button
            onClick={() => (isFormOpen ? resetForm() : setIsFormOpen(true))}
            className={`font-bold py-2.5 px-5 rounded-xl transition-all shadow-sm text-sm flex items-center gap-1.5 ${
              isFormOpen
                ? 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                : 'bg-[#0F3024] hover:bg-[#164332] text-white'
            }`}
          >
            {isFormOpen ? '✕ Close Form' : '+ Add New Product'}
          </button>
        </div>
      </div>

      {/* --- INTERACTIVE INVENTORY & SPOILAGE METRIC CARDS --- */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        {/* Total Catalog Items */}
        <button
          onClick={() => setAlertFilter('all')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            alertFilter === 'all'
              ? 'bg-[#0F3024] text-white border-[#0F3024] shadow-md ring-2 ring-[#0F3024]/20'
              : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-80">Catalog Assets</span>
            <span className="text-base">📦</span>
          </div>
          <p className="text-xl font-black mt-1">{inventoryMetrics.totalItems} Items</p>
          <p className={`text-[11px] font-medium mt-0.5 truncate ${alertFilter === 'all' ? 'text-gray-300' : 'text-gray-500'}`}>
            Valuation: {formatNaira(inventoryMetrics.totalValuation)}
          </p>
        </button>

        {/* Low Stock Warning */}
        <button
          onClick={() => setAlertFilter('low_stock')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            alertFilter === 'low_stock'
              ? 'bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-500/20'
              : 'bg-amber-50/70 hover:bg-amber-100/70 border-amber-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Low Stock Alert</span>
            <span className="text-base">⚠️</span>
          </div>
          <p className="text-xl font-black text-amber-900 mt-1">{inventoryMetrics.lowStockCount}</p>
          <p className="text-[11px] font-medium text-amber-700 mt-0.5">&le; 10 units left</p>
        </button>

        {/* Out of Stock */}
        <button
          onClick={() => setAlertFilter('out_of_stock')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            alertFilter === 'out_of_stock'
              ? 'bg-red-700 text-white border-red-700 shadow-md ring-2 ring-red-500/20'
              : 'bg-red-50/70 hover:bg-red-100/70 border-red-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-red-800">Out of Stock</span>
            <span className="text-base">🚨</span>
          </div>
          <p className="text-xl font-black text-red-900 mt-1">{inventoryMetrics.outOfStockCount}</p>
          <p className="text-[11px] font-medium text-red-700 mt-0.5">0 units available</p>
        </button>

        {/* Expiring Soon (Urgent Liquidation) */}
        <button
          onClick={() => setAlertFilter('expiring_soon')}
          className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden ${
            alertFilter === 'expiring_soon'
              ? 'bg-orange-600 text-white border-orange-600 shadow-md ring-2 ring-orange-500/20'
              : 'bg-orange-50/70 hover:bg-orange-100/70 border-orange-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-900">Expiring Soon</span>
            <span className="text-base animate-pulse">⏰</span>
          </div>
          <p className="text-xl font-black text-orange-900 mt-1">{inventoryMetrics.expiringSoonCount}</p>
          <p className="text-[11px] font-medium text-orange-700 mt-0.5">&le; 3 days freshness</p>
        </button>

        {/* Spoilage Risk / Surpassed Window */}
        <button
          onClick={() => setAlertFilter('spoiled')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            alertFilter === 'spoiled'
              ? 'bg-rose-700 text-white border-rose-700 shadow-md ring-2 ring-rose-500/20'
              : 'bg-rose-50/70 hover:bg-rose-100/70 border-rose-200 text-gray-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-800">Spoilage Alert</span>
            <span className="text-base">🥀</span>
          </div>
          <p className="text-xl font-black text-rose-900 mt-1">{inventoryMetrics.spoiledCount}</p>
          <p className="text-[11px] font-medium text-rose-700 mt-0.5">Past freshness window</p>
        </button>
      </div>

      {/* --- CRUD FORM WITH FEATURE 4 INVENTORY FIELDS --- */}
      {isFormOpen && (
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-200 mb-8 border-t-4 border-t-[#0F3024] animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-6">
            <div>
              <h2 className="text-xl font-black text-gray-900">
                {editingId ? `Editing Product: ${name}` : 'Create New Produce Listing'}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Set baseline inventory numbers, category perishability rules, and pricing structure.
              </p>
            </div>
            <button
              onClick={resetForm}
              className="text-xs font-bold text-gray-500 hover:text-gray-800 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSaveProduct} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fresh Ugu Leaves (Pumpkin)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Category *
                </label>
                <input
                  list="categories"
                  required
                  placeholder="Select or type category..."
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm"
                />
                <datalist id="categories">
                  <option value="Vegetables" />
                  <option value="Fruits" />
                  <option value="Tubers" />
                  <option value="Grains" />
                  <option value="Livestock" />
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                Description *
              </label>
              <textarea
                required
                rows={3}
                placeholder="Detailed description of produce quality, farm origin, or nutritional benefits..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Standard Price (₦) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-800 mb-1">
                  Farm Cost Price (₦) <span className="text-gray-400 font-normal lowercase">(COGS)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 1200"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full px-4 py-2.5 border border-emerald-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm bg-emerald-50/20"
                />
                {price && costPrice && Number(price) > 0 && Number(costPrice) > 0 && (
                  <p className="text-[10px] font-bold text-emerald-700 mt-0.5">
                    +{formatNaira(Number(price) - Number(costPrice))} ({(((Number(price) - Number(costPrice)) / Number(price)) * 100).toFixed(0)}% margin)
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Unit of Measurement *
                </label>
                <select
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm bg-white"
                >
                  <option value="kg">Per kg</option>
                  <option value="bag">Per Bag</option>
                  <option value="pack">Per Pack</option>
                  <option value="bunch">Per Bunch</option>
                  <option value="crate">Per Crate</option>
                  <option value="unit">Per Unit/Item</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Original / Strike Price (₦) <span className="text-gray-400 font-normal lowercase">(optional)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="Triggers SALE badge"
                  className="w-full px-4 py-2.5 border border-amber-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm bg-amber-50/40"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Stock Quantity *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm"
                />
              </div>
            </div>

            {/* ============================================================ */}
            {/* FEATURE 4: INVENTORY, SHELF-LIFE & SPOILAGE CONFIGURATION */}
            {/* ============================================================ */}
            <div className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-200 space-y-4">
              <div className="flex items-center gap-2 border-b border-emerald-200 pb-2">
                <span className="p-1 rounded bg-emerald-600 text-white text-xs font-black">F4</span>
                <h3 className="font-bold text-emerald-950 text-sm uppercase tracking-wider">
                  Agro Shelf-Life & Spoilage Intelligence
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                    Low Stock Alert At (&le;)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl outline-none text-sm bg-white"
                  />
                  <p className="text-[10px] text-emerald-700 mt-1">Triggers amber warning when stock drops to this.</p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                    Shelf Life (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={shelfLifeDays}
                    onChange={(e) => {
                      setShelfLifeDays(e.target.value);
                      updateCalculatedExpiry(harvestDate, e.target.value);
                    }}
                    className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl outline-none text-sm bg-white"
                  />
                  <p className="text-[10px] text-emerald-700 mt-1">Expected freshness duration from harvest.</p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                    Harvest / Arrival Date
                  </label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={(e) => {
                      setHarvestDate(e.target.value);
                      updateCalculatedExpiry(e.target.value, shelfLifeDays);
                    }}
                    className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl outline-none text-sm bg-white"
                  />
                  <p className="text-[10px] text-emerald-700 mt-1">When this batch was picked or delivered.</p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                    Calculated Expiry Date
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl outline-none text-sm bg-white"
                  />
                  <p className="text-[10px] text-emerald-700 mt-1">Computed best-before freshness deadline.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                  Storage & Handling Advice
                </label>
                <input
                  type="text"
                  placeholder="e.g. Keep chilled at 4°C-8°C. Do not store in airtight plastic bags."
                  value={storageTip}
                  onChange={(e) => setStorageTip(e.target.value)}
                  className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl outline-none text-xs bg-white text-gray-800"
                />
              </div>
            </div>

            {/* Image Upload UI */}
            <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200 space-y-6">
              <h3 className="font-bold text-gray-800 border-b pb-2 text-sm uppercase tracking-wider">
                Image Management
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-2">
                    Main Product Image
                  </label>
                  {tempMainImageUrl && (
                    <div className="mb-3 flex items-center gap-3 bg-white p-2 rounded-xl border border-gray-200">
                      <InteractiveImagePreview url={tempMainImageUrl} onRemove={() => setTempMainImageUrl(null)} />
                      <p className="text-xs text-gray-500">Current main image. Click X to replace.</p>
                    </div>
                  )}
                  <input
                    type="file"
                    required={!tempMainImageUrl}
                    accept="image/*"
                    onChange={(e) => setNewMainImageFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-2">
                    Additional Gallery Images
                  </label>
                  {tempAdditionalUrls.length > 0 && (
                    <div className="mb-3 bg-white p-3 rounded-xl border border-gray-200">
                      <div className="flex gap-2.5 overflow-x-auto pb-1">
                        {tempAdditionalUrls.map((url, idx) => (
                          <InteractiveImagePreview
                            key={idx}
                            url={url}
                            onRemove={() => removeExistingGalleryImage(url)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => setNewAdditionalFiles(Array.from(e.target.files || []))}
                    className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Bulk Buy Toggle */}
            <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100">
              <label className="flex items-center gap-2 cursor-pointer mb-4">
                <input
                  type="checkbox"
                  checked={isBulk}
                  onChange={(e) => setIsBulk(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-bold text-blue-900 text-sm">Enable Bulk Buying Discount</span>
              </label>
              {isBulk && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-blue-800 mb-1">
                      Bulk Discounted Price (₦)
                    </label>
                    <input
                      type="number"
                      required={isBulk}
                      min={0}
                      value={bulkPrice}
                      onChange={(e) => setBulkPrice(e.target.value)}
                      className="w-full px-4 py-2 border rounded-xl outline-none text-gray-900 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-blue-800 mb-1">
                      Min Order Quantity (Threshold)
                    </label>
                    <input
                      type="number"
                      required={isBulk}
                      min={2}
                      value={bulkThreshold}
                      onChange={(e) => setBulkThreshold(e.target.value)}
                      className="w-full px-4 py-2 border rounded-xl outline-none text-gray-900 text-sm bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Group Buy Campaign Toggle */}
            {FEATURES.ENABLE_GROUP_BUY && (
              <div className="bg-green-50/70 p-4 rounded-2xl border border-green-100">
                <label className="flex items-center gap-2 cursor-pointer mb-4">
                  <input
                    type="checkbox"
                    checked={isGroup}
                    onChange={(e) => setIsGroup(e.target.checked)}
                    className="w-4 h-4 text-green-600 rounded"
                  />
                  <span className="font-bold text-green-900 text-sm">Enable Group Buy Campaign</span>
                </label>
                {isGroup && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-green-800 mb-1">
                        Group Share Price (₦)
                      </label>
                      <input
                        type="number"
                        required={isGroup}
                        min={0}
                        value={groupPrice}
                        onChange={(e) => setGroupPrice(e.target.value)}
                        className="w-full px-4 py-2 border rounded-xl outline-none text-gray-900 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-green-800 mb-1">
                        Target Buyers Needed
                      </label>
                      <input
                        type="number"
                        required={isGroup}
                        min={2}
                        value={groupThreshold}
                        onChange={(e) => setGroupThreshold(e.target.value)}
                        className="w-full px-4 py-2 border rounded-xl outline-none text-gray-900 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-green-800 mb-1">
                        Campaign Deadline
                      </label>
                      <input
                        type="datetime-local"
                        required={isGroup}
                        value={groupDeadline}
                        onChange={(e) => setGroupDeadline(e.target.value)}
                        className="w-full px-4 py-2 border rounded-xl outline-none text-gray-900 text-sm bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={processing}
              className="w-full bg-[#0F3024] hover:bg-[#164332] text-white font-bold py-3.5 rounded-xl transition-all disabled:bg-gray-400 shadow-md text-sm"
            >
              {processing ? 'Saving Changes...' : editingId ? 'Update Product Listing' : 'Publish Product to Store'}
            </button>
          </form>
        </div>
      )}

      {/* --- FILTER & SEARCH BAR --- */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-200 mb-6 flex flex-col gap-4">
        <div className="w-full relative">
          <input
            type="text"
            placeholder="Search by produce name, category, or storage advice..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-sm bg-gray-50/50 focus:bg-white transition-all text-gray-900"
          />
          <FiSearch className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
        </div>

        <div className="flex flex-wrap gap-4 justify-between border-t border-gray-100 pt-4">
          <div className="flex flex-wrap gap-3 items-center">
            {/* INVENTORY STATUS FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                <FiFilter className="w-3.5 h-3.5" /> Status:
              </label>
              <select
                value={alertFilter}
                onChange={(e) => setAlertFilter(e.target.value as typeof alertFilter)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0F3024] outline-none bg-white font-medium text-gray-800"
              >
                <option value="all">📦 All Inventory ({products.length})</option>
                <option value="low_stock">⚠️ Low Stock (&le;10) ({inventoryMetrics.lowStockCount})</option>
                <option value="out_of_stock">🚨 Out of Stock (0) ({inventoryMetrics.outOfStockCount})</option>
                <option value="expiring_soon">⏰ Expiring Soon (&le;3d) ({inventoryMetrics.expiringSoonCount})</option>
                <option value="spoiled">🥀 Spoilage Alert (Expired) ({inventoryMetrics.spoiledCount})</option>
                <option value="optimal">🟢 Fresh & In Stock</option>
              </select>
            </div>

            {/* CATEGORY FILTER */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Category:</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0F3024] outline-none bg-white text-gray-700"
              >
                <option value="all">All Categories</option>
                {uniqueCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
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
              <option value="expiry-asc">⏰ Expiry: Most Urgent First</option>
              <option value="stock-asc">📉 Stock: Lowest First</option>
              <option value="stock-desc">📈 Stock: Highest First</option>
              <option value="name-asc">🔤 Name: A to Z</option>
              <option value="price-desc">💰 Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* --- PRODUCTS & INVENTORY TABLE --- */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden mb-6">
        {loading ? (
          <div className="p-16 text-center text-gray-500 animate-pulse font-medium">
            Loading secure agricultural inventory & freshness metrics...
          </div>
        ) : processedProducts.length === 0 ? (
          <div className="p-16 text-center text-gray-500 border border-dashed border-gray-200 m-4 rounded-xl bg-gray-50/50">
            <p className="text-base font-bold text-gray-700">No products match your current filters</p>
            <p className="text-xs text-gray-500 mt-1">Try resetting the freshness filter or search keywords.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs font-bold uppercase tracking-wider text-gray-500">
                  <th className="p-4 w-16">Img</th>
                  <th className="p-4">Produce Details</th>
                  <th className="p-4">Stock Level</th>
                  <th className="p-4">Freshness & Shelf-Life</th>
                  <th className="p-4">Price & Markdown</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {processedProducts.map((product) => {
                  const stockStatus = calculateStockStatus(product.stock_quantity, product.low_stock_threshold);
                  const freshness = calculateFreshness(
                    product.category,
                    product.harvest_date,
                    product.shelf_life_days,
                    product.expiry_date,
                    product.created_at
                  );

                  return (
                    <tr key={product.id} className="hover:bg-gray-50/80 transition-colors">
                      {/* Image Thumbnail */}
                      <td className="p-4 relative">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="w-12 h-12 object-cover rounded-xl border border-gray-200 shadow-2xs"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center text-gray-400 text-[10px] font-bold border border-gray-200">
                            No Img
                          </div>
                        )}
                      </td>

                      {/* Product Details */}
                      <td className="p-4 pr-6">
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-gray-900 text-sm leading-tight">{product.name}</p>
                          {product.original_price && product.original_price > product.price_per_unit && (
                            <span className="bg-red-100 text-red-700 text-[10px] font-black px-1.5 py-0.2 rounded uppercase">
                              SALE
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {product.category} • Unit: <span className="font-semibold text-gray-700">{product.unit}</span>
                        </p>
                        {product.storage_tip && (
                          <p className="text-[11px] text-gray-400 mt-1 truncate max-w-xs" title={product.storage_tip}>
                            💡 {product.storage_tip}
                          </p>
                        )}
                      </td>

                      {/* Stock Level & Inline Quick Adjust (+/-) */}
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border shadow-2xs w-fit ${stockStatus.badgeClass}`}
                          >
                            <span>{stockStatus.icon}</span>
                            <span>{stockStatus.label}</span>
                          </span>

                          {/* Quick Adjust Buttons */}
                          <div className="flex items-center gap-1 mt-0.5">
                            <button
                              type="button"
                              onClick={() => handleInlineStockAdjust(product, -5)}
                              disabled={product.stock_quantity <= 0}
                              className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs flex items-center justify-center transition-colors disabled:opacity-30"
                              title="Decrease stock by 5"
                            >
                              -5
                            </button>
                            <button
                              type="button"
                              onClick={() => handleInlineStockAdjust(product, 5)}
                              className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs flex items-center justify-center transition-colors"
                              title="Increase stock by 5"
                            >
                              +5
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickRestockProduct(product);
                                setQuickRestockQty('10');
                              }}
                              className="text-[10px] font-bold text-[#0F3024] bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded-md border border-emerald-200 transition-colors ml-1"
                              title="Quick Restock Batch"
                            >
                              Restock...
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Freshness & Shelf-Life Bar */}
                      <td className="p-4 min-w-[190px]">
                        <div className="flex flex-col gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-full border shadow-2xs w-fit ${freshness.badgeClass}`}
                            title={freshness.recommendation}
                          >
                            <span>{freshness.icon}</span>
                            <span>{freshness.label}</span>
                          </span>

                          {/* Freshness Progress Bar */}
                          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full transition-all ${
                                freshness.status === 'spoiled'
                                  ? 'bg-rose-500'
                                  : freshness.status === 'expiring_soon'
                                  ? 'bg-amber-500'
                                  : freshness.status === 'warning'
                                  ? 'bg-yellow-400'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${freshness.percentRemaining}%` }}
                            />
                          </div>

                          <div className="flex justify-between text-[10px] text-gray-500 font-medium">
                            <span>Harvest: {freshness.harvestDateStr}</span>
                            <span>Best: {freshness.expiryDateStr}</span>
                          </div>
                        </div>
                      </td>

                      {/* Pricing & 1-Click Flash Markdown */}
                      <td className="p-4">
                        <p className="font-black text-gray-900 text-sm">{formatNaira(product.price_per_unit)}</p>
                        {product.cost_price && product.cost_price > 0 ? (
                          <p className="text-[11px] text-gray-500 font-medium">
                            Cost: {formatNaira(product.cost_price)}{' '}
                            <span className="font-bold text-emerald-700">
                              ({(((product.price_per_unit - product.cost_price) / product.price_per_unit) * 100).toFixed(0)}% margin)
                            </span>
                          </p>
                        ) : null}
                        {product.original_price && product.original_price > product.price_per_unit && (
                          <p className="text-xs text-gray-400 line-through">
                            {formatNaira(product.original_price)}
                          </p>
                        )}

                        {/* 1-Click Flash Markdown Button for Expiring Items */}
                        {freshness.status === 'expiring_soon' && (
                          <button
                            type="button"
                            onClick={() => handleFlashMarkdown(product)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-700 text-white px-2 py-1 rounded-md shadow-2xs transition-colors"
                            title="Apply immediate 20% discount to liquidate"
                          >
                            <FiZap className="w-3 h-3" />
                            <span>Flash -20%</span>
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-right space-x-2 whitespace-nowrap pr-4">
                        <button
                          onClick={() => handleEditClick(product)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                        >
                          <FiEdit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(product)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-700 transition-colors"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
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

      {/* --- QUICK RESTOCK BATCH MODAL --- */}
      {quickRestockProduct && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-emerald-50 text-emerald-800 text-lg">🌱</span>
                <div>
                  <h3 className="text-base font-black text-gray-900">Quick Batch Restock</h3>
                  <p className="text-xs text-gray-500">{quickRestockProduct.name}</p>
                </div>
              </div>
              <button
                onClick={() => setQuickRestockProduct(null)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleQuickRestockSubmit} className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-gray-600 mb-2">
                  Current Stock: <span className="font-bold text-gray-900">{quickRestockProduct.stock_quantity} {quickRestockProduct.unit}</span>
                </p>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Quantity Received ({quickRestockProduct.unit})
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={quickRestockQty}
                  onChange={(e) => setQuickRestockQty(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0F3024] outline-none text-gray-900 text-sm font-bold"
                />
              </div>

              {/* Quick Increment Pill Shortcuts */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Quick:</span>
                {[10, 25, 50, 100].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuickRestockQty(q.toString())}
                    className="text-xs font-bold px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                  >
                    +{q}
                  </button>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 text-[11px] text-emerald-800 leading-relaxed border border-emerald-200">
                💡 Restocking will reset the <strong>Harvest Date</strong> to today ({new Date().toLocaleDateString()}), resetting the freshness countdown!
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickRestockProduct(null)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingStock}
                  className="flex-1 py-2.5 bg-[#0F3024] hover:bg-[#164332] text-white rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50"
                >
                  {updatingStock ? 'Saving...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                  <p className="text-xs text-gray-500">
                    Add shelf-life and perishability columns to your database
                  </p>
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
                <strong>Supabase SQL Editor</strong> allows shelf-life and spoilage data to sync across all admin devices:
              </p>

              <pre className="p-4 bg-gray-900 text-emerald-400 font-mono text-xs rounded-xl overflow-x-auto leading-relaxed border border-gray-800">
{`ALTER TABLE products 
ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER DEFAULT 10,
ADD COLUMN IF NOT EXISTS shelf_life_days INTEGER DEFAULT 7,
ADD COLUMN IF NOT EXISTS harvest_date DATE DEFAULT CURRENT_DATE,
ADD COLUMN IF NOT EXISTS expiry_date DATE,
ADD COLUMN IF NOT EXISTS storage_tip TEXT;`}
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

      {/* --- CAMPAIGN PARTICIPANTS MODAL --- */}
      {selectedCampaign && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-100">
            <div className="p-6 border-b border-gray-100 flex justify-between items-start bg-gray-50">
              <div>
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  Live Campaign CRM
                </p>
                <h2 className="text-2xl font-black text-gray-900">{selectedCampaign.name}</h2>
                <p className="text-gray-500 text-xs mt-1">
                  Target: {selectedCampaign.group_threshold} | Current: {selectedCampaign.current_group_buyers ?? 0}
                  {(selectedCampaign.current_group_buyers ?? 0) >= (selectedCampaign.group_threshold || 1) && (
                    <span className="text-emerald-600 font-bold ml-2">✅ Target Reached!</span>
                  )}
                </p>
              </div>
              <button
                onClick={() => setSelectedCampaign(null)}
                className="text-gray-400 hover:text-gray-700 bg-white p-2 rounded-full shadow-2xs"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-0 overflow-y-auto bg-white flex-1">
              {loadingParticipants ? (
                <div className="p-12 text-center text-gray-500 animate-pulse font-medium">
                  Fetching current campaign participants...
                </div>
              ) : participants.length === 0 ? (
                <div className="p-12 text-center text-gray-500">No one is currently in this active campaign.</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                    <tr>
                      <th className="p-4 font-bold text-gray-500 uppercase tracking-wider">Date Joined</th>
                      <th className="p-4 font-bold text-gray-500 uppercase tracking-wider">Customer Name</th>
                      <th className="p-4 font-bold text-gray-500 uppercase tracking-wider">Contact Info</th>
                      <th className="p-4 font-bold text-gray-500 uppercase tracking-wider text-right">Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {participants.map((p, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="p-4 text-gray-600 font-medium">
                          {new Date(p.date_joined).toLocaleDateString()}
                        </td>
                        <td className="p-4 font-bold text-gray-900">
                          {p.first_name} {p.last_name}
                        </td>
                        <td className="p-4">
                          <p className="text-blue-600 font-medium">
                            <a href={`mailto:${p.email}`}>{p.email}</a>
                          </p>
                          <p className="text-gray-500 text-xs mt-0.5">{p.phone}</p>
                        </td>
                        <td className="p-4 text-right">
                          <span
                            className={`text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider ${
                              p.payment_status === 'paid'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}
                          >
                            {p.payment_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
              <button
                onClick={() => toast.info('Emailing all participants feature is coming soon!')}
                className="bg-[#0F3024] text-white font-bold py-2 px-5 rounded-xl text-xs hover:bg-[#164332] transition-colors"
              >
                Contact All Participants
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
