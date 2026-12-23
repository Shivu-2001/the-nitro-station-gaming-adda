import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Package,
  AlertTriangle,
  ArrowUpDown,
  RefreshCw,
  Plus,
  Download,
  FileSpreadsheet,
  FileText,
  X,
  History,
  Edit3,
  Archive,
  Search,
  Check
} from 'lucide-react';
import { SnackBeverageItem, StockMovement } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import {
  formatINR,
  formatDateIN,
  formatDateTimeIN,
  getTodayIST,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';

type SortOption = 'name' | 'category' | 'stock_asc' | 'stock_desc' | 'value_desc' | 'status';

const STATUS_PRIORITY: Record<string, number> = {
  'Out of Stock': 0,
  'Low Stock': 1,
  'In Stock': 2
};

export const AdminInventory: React.FC = () => {
  const [summary, setSummary] = useState<{
    totalProducts: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalInventoryValue: number;
    products: SnackBeverageItem[];
  } | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'stock' | 'ledger'>('stock');
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Search & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('name');

  // Stock adjustment modal
  const [adjustProduct, setAdjustProduct] = useState<SnackBeverageItem | null>(null);
  const [movementType, setMovementType] = useState<
    'Stock Added' | 'Stock Removed' | 'Damaged' | 'Expired' | 'Correction'
  >('Stock Added');
  const [quantity, setQuantity] = useState('10');
  const [reason, setReason] = useState('');
  const [logPurchaseExpense, setLogPurchaseExpense] = useState(true);
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('Cash');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit item modal
  const [editProduct, setEditProduct] = useState<SnackBeverageItem | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    category: 'Beverage',
    price: '',
    servingSize: '',
    minimumStock: '5'
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Inline archive confirmation
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [inv, movs] = await Promise.all([
        adminApi.getInventoryDashboard(),
        adminApi.getStockMovements()
      ]);
      setSummary(inv || null);
      setMovements(Array.isArray(movs) ? movs : []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load inventory data' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'INVENTORY_UPDATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'SNACKS_UPDATED'
    ) {
      loadData();
    }
  });

  const getStockStatus = (item: SnackBeverageItem) => {
    const qty = item.currentStock ?? 0;
    const threshold = item.minimumStock ?? 5;
    if (qty <= 0) return 'Out of Stock';
    if (qty <= threshold) return 'Low Stock';
    return 'In Stock';
  };

  const displayedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (summary?.products || []).filter((item) => {
      if (item.isArchived) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.servingSize || '').toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const qtyA = a.currentStock ?? 0;
      const qtyB = b.currentStock ?? 0;
      switch (sortBy) {
        case 'category':
          return (a.category || '').localeCompare(b.category || '') || a.name.localeCompare(b.name);
        case 'stock_asc':
          return qtyA - qtyB || a.name.localeCompare(b.name);
        case 'stock_desc':
          return qtyB - qtyA || a.name.localeCompare(b.name);
        case 'value_desc':
          return qtyB * b.price - qtyA * a.price || a.name.localeCompare(b.name);
        case 'status':
          return (
            (STATUS_PRIORITY[getStockStatus(a)] ?? 9) - (STATUS_PRIORITY[getStockStatus(b)] ?? 9) ||
            a.name.localeCompare(b.name)
          );
        case 'name':
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return list;
  }, [summary?.products, searchQuery, sortBy]);

  const openAdjustModal = (item: SnackBeverageItem) => {
    setAdjustProduct(item);
    setMovementType('Stock Added');
    setQuantity('10');
    setReason('');
    setLogPurchaseExpense(true);
    setPurchaseAmount('');
    setPaymentMethod('Cash');
  };

  const openEditModal = (item: SnackBeverageItem) => {
    setEditProduct(item);
    setEditForm({
      name: item.name,
      category: item.category || 'Beverage',
      price: String(item.price),
      servingSize: item.servingSize || '',
      minimumStock: String(item.minimumStock ?? 5)
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    const price = Number(editForm.price);
    const minimumStock = Math.max(0, Math.floor(Number(editForm.minimumStock) || 0));
    if (!editForm.name.trim()) {
      setFeedback({ type: 'error', text: 'Item name is required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFeedback({ type: 'error', text: 'Enter a valid unit price.' });
      return;
    }
    try {
      setIsSavingEdit(true);
      setFeedback(null);
      await adminApi.updateSnack(editProduct.id, {
        name: editForm.name.trim(),
        category: editForm.category,
        price,
        servingSize: editForm.servingSize.trim() || undefined,
        minimumStock
      });
      setFeedback({
        type: 'success',
        text: `Updated "${editForm.name.trim()}" in inventory and catalog.`
      });
      setEditProduct(null);
      loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update inventory item' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleArchiveItem = async (item: SnackBeverageItem) => {
    try {
      setIsArchiving(true);
      setFeedback(null);
      await adminApi.deleteSnack(item.id, 'Archived from Inventory & Stock Control');
      setConfirmArchiveId(null);
      setFeedback({
        type: 'success',
        text: `"${item.name}" archived safely. Historical stock movements and billing records remain intact.`
      });
      loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to archive inventory item' });
    } finally {
      setIsArchiving(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;
    try {
      setIsSubmitting(true);
      setFeedback(null);
      await adminApi.adjustStock({
        productId: adjustProduct.id,
        movementType,
        quantity: Number(quantity) || 0,
        reason: reason.trim() || `${movementType} via Inventory Control`,
        logPurchaseExpense: movementType === 'Stock Added' && logPurchaseExpense && Number(purchaseAmount) > 0,
        purchaseAmount: movementType === 'Stock Added' && logPurchaseExpense ? Number(purchaseAmount) : undefined,
        paymentMethod
      });
      setFeedback({
        type: 'success',
        text: `Stock updated for ${adjustProduct.name}${movementType === 'Stock Added' && logPurchaseExpense && Number(purchaseAmount) > 0 ? ` and ${formatINR(Number(purchaseAmount))} purchase expense logged.` : '.'}`
      });
      setAdjustProduct(null);
      loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to adjust stock' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    const sections = [
      {
        title: 'Current Inventory Valuation (INR)',
        headers: ['Item', 'Category', 'Price', 'Stock Qty', 'Low Threshold', 'Status', 'Stock Value'],
        rows: displayedProducts.map((p) => {
          const qty = p.currentStock ?? 0;
          const threshold = p.minimumStock ?? 5;
          const status = getStockStatus(p);
          return [
            p.name,
            p.category,
            formatINR(p.price),
            qty,
            threshold,
            status,
            formatINR(qty * p.price)
          ];
        })
      },
      {
        title: 'Recent Stock Movement Audit Ledger',
        headers: ['Timestamp', 'Product', 'Type', 'Delta', 'Before', 'After', 'Reason'],
        rows: movements.slice(0, 80).map((m) => [
          formatDateTimeIN(m.timestamp),
          m.productName,
          m.movementType,
          m.newStock - m.previousStock,
          m.previousStock,
          m.newStock,
          m.reason || '—'
        ])
      }
    ];
    const todayFormatted = formatDateIN(getTodayIST());
    const base = `NitroStation_Inventory_${todayFormatted}`;
    const title = 'Snacks & Beverage Inventory Report';
    const sub = `As of ${todayFormatted} | Total SKUs: ${summary?.totalProducts || 0} | Valuation: ${formatINR(summary?.totalInventoryValue || 0)}`;
    if (format === 'pdf') exportToPDF(base, title, sub, sections);
    else if (format === 'excel') exportToExcel(base, title, sub, sections);
    else exportToCSV(base, title, sub, sections);
  };

  const products = summary?.products || [];
  const categoryOptions = useMemo(() => {
    const defaults = ['Beverage', 'Snacks', 'Energy Drink', 'Combo', 'Quick Bite'];
    const existing = products.map((p) => p.category).filter(Boolean);
    return Array.from(new Set([...defaults, ...existing]));
  }, [products]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Package className="w-6 h-6 text-[#b45309]" />
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
              Inventory &amp; Stock Control
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Edit catalog items, archive discontinued products without losing history, restock with COGS logging, and audit every movement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="px-3 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#FACC15]" /> PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={loadData}
            aria-label="Refresh inventory"
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl border border-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Total SKUs</p>
          <p className="text-xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{summary?.totalProducts ?? 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">In Stock</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">{summary?.inStockCount ?? 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Low Stock Alerts</p>
          <p className="text-xl font-bold text-amber-600 mt-1 font-mono tabular-nums">{summary?.lowStockCount ?? 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Out of Stock</p>
          <p className="text-xl font-bold text-rose-600 mt-1 font-mono tabular-nums">{summary?.outOfStockCount ?? 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold text-slate-500">Retail Valuation</p>
          <p className="text-xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{formatINR(summary?.totalInventoryValue ?? 0)}</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer" aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-tabs + Search/Sort */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('stock')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'stock'
                ? 'bg-slate-900 text-[#FACC15]'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Stock Levels ({displayedProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('ledger')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'ledger'
                ? 'bg-slate-900 text-[#FACC15]'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Movement Audit Ledger ({movements.length})
          </button>
        </div>

        {activeSubTab === 'stock' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item or category..."
                className="w-full pl-8 pr-7 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort inventory items"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-400 cursor-pointer"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="category">Sort: Category</option>
              <option value="stock_asc">Sort: Stock (Low to High)</option>
              <option value="stock_desc">Sort: Stock (High to Low)</option>
              <option value="value_desc">Sort: Stock Value (High)</option>
              <option value="status">Sort: Alert Status</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Content */}
      {activeSubTab === 'stock' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Stock Value</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProducts.map((item) => {
                  const qty = item.currentStock ?? 0;
                  const threshold = item.minimumStock ?? 5;
                  const status = getStockStatus(item);
                  const isConfirmingArchive = confirmArchiveId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.servingSize ? `${item.servingSize} • ` : ''}Alert at {threshold} units
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(item.price)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">{qty}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            status === 'Out of Stock'
                              ? 'bg-rose-100 text-rose-700'
                              : status === 'Low Stock'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {status !== 'In Stock' && <AlertTriangle className="w-3 h-3" />}
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(qty * item.price)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isConfirmingArchive ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] text-rose-700 font-semibold">Archive?</span>
                            <button
                              type="button"
                              disabled={isArchiving}
                              onClick={() => handleArchiveItem(item)}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" /> Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(null)}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(item)}
                              className="px-2.5 py-1.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-[11px] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowUpDown className="w-3 h-3" />
                              Adjust
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="Edit item details"
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(item.id)}
                              title="Archive item (preserves history)"
                              className="p-1.5 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 rounded-lg cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {displayedProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {searchQuery
                        ? 'No inventory items match your search.'
                        : 'No snack or beverage items configured yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Change</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => {
                  const delta = m.newStock - m.previousStock;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">{formatDateTimeIN(m.timestamp)}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{m.productName}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {m.movementType}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                          delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {m.previousStock} to <span className="font-bold text-slate-900">{m.newStock}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{m.reason || '—'}</td>
                      <td className="py-2.5 px-4 text-slate-500">{m.recordedBy || 'System'}</td>
                    </tr>
                  );
                })}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No stock movements logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Item Modal */}
      {editProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-display flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#b45309]" />
                Edit Inventory Item
              </h3>
              <button
                type="button"
                onClick={() => setEditProduct(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Item Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Category *</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Unit Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={editForm.price}
                    onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Serving Size</label>
                  <input
                    type="text"
                    value={editForm.servingSize}
                    onChange={(e) => setEditForm({ ...editForm, servingSize: e.target.value })}
                    placeholder="e.g. 250 ml can"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Low Stock Threshold</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.minimumStock}
                    onChange={(e) => setEditForm({ ...editForm, minimumStock: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Changes save immediately to the connected Snacks &amp; Beverages catalog without altering historical billing or movement records.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditProduct(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-display flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#b45309]" />
                Adjust Stock — {adjustProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustProduct(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close adjust modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex items-center justify-between">
              <span className="text-slate-600">Current On-Hand Stock:</span>
              <span className="font-mono font-bold text-slate-900">{adjustProduct.currentStock ?? 0} units</span>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Action Type</label>
                  <select
                    value={movementType}
                    onChange={(e) => setMovementType(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="Stock Added">Stock Added (Restock)</option>
                    <option value="Stock Removed">Stock Removed</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Expired">Expired</option>
                    <option value="Correction">Correction</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Quantity *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Reason / Supplier Note *</label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Distributor delivery Invoice #412"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>

              {movementType === 'Stock Added' && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={logPurchaseExpense}
                      onChange={(e) => setLogPurchaseExpense(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    Also record as &ldquo;Snacks Purchase&rdquo; expense in P&amp;L
                  </label>

                  {logPurchaseExpense && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Purchase Cost (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={purchaseAmount}
                          onChange={(e) => setPurchaseAmount(e.target.value)}
                          placeholder="e.g. 650"
                          className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Paid Via</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as any)}
                          className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        >
                          <option value="Cash">Cash</option>
                          <option value="UPI">UPI</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustProduct(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Update Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
