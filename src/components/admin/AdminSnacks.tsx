import React, { useState, useMemo } from 'react';
import { Plus, Search, Edit, Eye, EyeOff, CheckCircle2, AlertCircle, Archive, X } from 'lucide-react';
import { SnackBeverageItem } from '../../../shared/types';
import { adminApi } from '../../services/api';

export interface AdminSnacksSummary {
  todaySnacksRevenue: number;
  todaySnacksUnitsSold: number;
  totalSnacksRevenue: number;
  totalSnacksUnitsSold: number;
  topSnacks: Array<{ name: string; quantity: number; revenue: number }>;
}

interface AdminSnacksProps {
  snacks: SnackBeverageItem[];
  snacksSummary?: AdminSnacksSummary;
  onRefresh: () => void;
}

export const AdminSnacks: React.FC<AdminSnacksProps> = ({ snacks, snacksSummary, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'category' | 'price_asc' | 'price_desc'>('name');
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingSnack, setEditingSnack] = useState<SnackBeverageItem | null>(null);
  const [hideTarget, setHideTarget] = useState<SnackBeverageItem | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<'Beverages' | 'Energy Drinks' | 'Quick Bites' | 'Snacks'>('Beverages');
  const [price, setPrice] = useState(50);
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [servingSize, setServingSize] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openAdd = () => {
    setModalMode('add');
    setEditingSnack(null);
    setName('');
    setCategory('Beverages');
    setPrice(50);
    setImage('https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=600&q=80');
    setDescription('');
    setServingSize('1 Unit');
  };

  const openEdit = (s: SnackBeverageItem) => {
    setModalMode('edit');
    setEditingSnack(s);
    setName(s.name);
    setCategory(s.category as any);
    setPrice(s.price);
    setImage(s.image);
    setDescription(s.description);
    setServingSize(s.servingSize || '');
  };

  const handleConfirmHide = async () => {
    if (!hideTarget) return;
    try {
      await adminApi.toggleSnack(hideTarget.id, false, hideReason.trim() || undefined);
      setFeedback({ type: 'success', text: `"${hideTarget.name}" moved to Hidden Snacks.` });
      setHideTarget(null);
      setHideReason('');
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to hide snack' });
    }
  };

  const handleRestore = async (s: SnackBeverageItem) => {
    try {
      if (s.isArchived) {
        await adminApi.updateSnack(s.id, { isArchived: false, isAvailable: true, hiddenReason: undefined });
      } else {
        await adminApi.toggleSnack(s.id, true);
      }
      setFeedback({ type: 'success', text: `"${s.name}" restored to live menu.` });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to restore snack' });
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await adminApi.deleteSnack(id, 'Archived from admin panel');
      setConfirmArchiveId(null);
      setFeedback({ type: 'success', text: 'Snack archived safely (historical sales preserved).' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to archive snack' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setIsLoading(true);
      if (modalMode === 'add') {
        await adminApi.addSnack({
          name: name.trim(),
          category,
          price: Number(price),
          image,
          description: description.trim(),
          isAvailable: true,
          servingSize: servingSize.trim() || undefined,
          sortOrder: snacks.length + 1
        });
        setFeedback({ type: 'success', text: `Product "${name}" added to menu.` });
      } else if (modalMode === 'edit' && editingSnack) {
        await adminApi.updateSnack(editingSnack.id, {
          name: name.trim(),
          category,
          price: Number(price),
          image,
          description: description.trim(),
          servingSize: servingSize.trim() || undefined
        });
        setFeedback({ type: 'success', text: `Product "${name}" updated.` });
      }
      setModalMode(null);
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save product' });
    } finally {
      setIsLoading(false);
    }
  };

  const filterAndSort = (list: SnackBeverageItem[]) => {
    const filtered = list.filter((s) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'category') return a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      return a.name.localeCompare(b.name);
    });
  };

  const visibleSnacks = useMemo(() => filterAndSort(snacks.filter((s) => s.isAvailable && !s.isArchived)), [snacks, search, sortBy]);
  const hiddenSnacks = useMemo(() => filterAndSort(snacks.filter((s) => !s.isAvailable || s.isArchived)), [snacks, search, sortBy]);

  const renderSnackCard = (s: SnackBeverageItem, isHidden: boolean) => (
    <div
      key={s.id}
      className={`bg-white rounded-2xl border overflow-hidden shadow-2xs flex flex-col transition-colors ${
        isHidden ? 'border-slate-200 bg-slate-50 opacity-85' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
        <img src={s.image} alt={s.name} className="w-full h-full object-cover" />
        <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-950/80 text-white backdrop-blur-xs">
          {s.category}
        </span>
        <span className={`absolute bottom-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-md ${
          s.isArchived ? 'bg-rose-600 text-white' : isHidden ? 'bg-slate-600 text-white' : 'bg-emerald-600 text-white'
        }`}>
          {s.isArchived ? 'Archived' : isHidden ? 'Hidden' : 'Available'}
        </span>
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-1">{s.name}</h3>
            <span className="font-semibold text-[#171717] text-sm shrink-0">₹{s.price}</span>
          </div>
          <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{s.description}</p>
          {s.servingSize && (
            <span className="text-[10px] text-slate-400 font-mono block mt-1">Size: {s.servingSize}</span>
          )}
          {isHidden && s.hiddenReason && (
            <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
              Reason: {s.hiddenReason}
            </p>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-end gap-1 text-xs">
          <button
            type="button"
            onClick={() => openEdit(s)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-[#171717] hover:bg-slate-100 cursor-pointer"
            title="Edit Item"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>

          {isHidden ? (
            <button
              type="button"
              onClick={() => handleRestore(s)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer flex items-center gap-1"
              title="Restore to live menu"
            >
              <Eye className="w-3.5 h-3.5" />
              Restore
            </button>
          ) : (
            <button
              type="button"
              onClick={() => { setHideTarget(s); setHideReason(''); }}
              className="p-1.5 rounded-lg text-slate-600 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
              title="Hide from menu"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}

          {!s.isArchived && (
            confirmArchiveId === s.id ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleArchive(s.id)}
                  className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmArchiveId(null)}
                  className="px-1.5 py-1 rounded bg-slate-100 text-slate-600 text-[10px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmArchiveId(s.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="Archive item"
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Snacks &amp; Beverages Menu
          </h1>
          <p className="text-xs text-slate-500">
            Manage café refreshments, pricing, sorting, and hidden/archived items without losing sales history.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Menu Item</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Live Snacks Revenue Summary */}
      <section aria-label="Snacks revenue summary" className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Today's Snacks Revenue</span>
            <span className="mt-1.5 block font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
              ₹{Math.round(snacksSummary?.todaySnacksRevenue ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="mt-1 block text-[11px] text-slate-500">Auto-synced from QR check-ins &amp; bookings</span>
          </div>
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Items Ordered Today</span>
            <span className="mt-1.5 block font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {snacksSummary?.todaySnacksUnitsSold ?? 0}
            </span>
            <span className="mt-1 block text-[11px] text-slate-500">Refreshment units served today</span>
          </div>
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Total Snacks Revenue</span>
            <span className="mt-1.5 block font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              ₹{Math.round(snacksSummary?.totalSnacksRevenue ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="mt-1 block text-[11px] text-slate-500">
              {snacksSummary?.totalSnacksUnitsSold ?? 0} total units recorded
            </span>
          </div>
        </div>
        {snacksSummary?.topSnacks && snacksSummary.topSnacks.length > 0 && (
          <div className="border-t border-slate-200 bg-[#F8F9FB] px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">Top ordered:</span>
            {snacksSummary.topSnacks.slice(0, 5).map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">
                <span className="font-semibold text-[#0F172A]">{item.name}</span>
                <span className="font-mono text-[11px] text-slate-500">×{item.quantity}</span>
                <span className="font-mono text-[11px] font-semibold text-amber-700">₹{Math.round(item.revenue).toLocaleString('en-IN')}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Search & Sort */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search refreshments, beverages, quick bites..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#EAB308]/40"
          />
        </div>
        <select
          aria-label="Sort snacks"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800"
        >
          <option value="name">Sort: Name</option>
          <option value="category">Sort: Category</option>
          <option value="price_asc">Sort: Price (Low to High)</option>
          <option value="price_desc">Sort: Price (High to Low)</option>
        </select>
      </div>

      {/* Active Snacks */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Active Menu ({visibleSnacks.length})</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleSnacks.map((s) => renderSnackCard(s, false))}
        </div>
      </section>

      {/* Hidden & Archived Snacks */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Hidden Snacks ({hiddenSnacks.length})</h2>
          <p className="text-xs text-slate-500">Hidden and archived snacks stay off the customer menu until restored.</p>
        </div>
        {hiddenSnacks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
            No hidden or archived snacks.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {hiddenSnacks.map((s) => renderSnackCard(s, true))}
          </div>
        )}
      </section>

      {/* Hide Reason Modal */}
      {hideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 border border-slate-200 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Hide "{hideTarget.name}"</h3>
            <p className="text-xs text-slate-500">
              This item will be removed from the customer ordering menu and moved to Hidden Snacks.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reason for hiding (optional)</label>
              <input
                type="text"
                value={hideReason}
                onChange={(e) => setHideReason(e.target.value)}
                placeholder="e.g. Out of stock / seasonal item"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHideTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmHide}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer"
              >
                Hide Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Snack Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setModalMode(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:px-6 bg-[#F8F9FB] border-b border-slate-200 text-[#0F172A] flex items-center justify-between">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                {modalMode === 'add' ? 'Add Item to Menu' : 'Edit Refreshment Details'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Red Bull Energy Drink (250ml)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-800"
                  >
                    <option value="Beverages">Beverages</option>
                    <option value="Energy Drinks">Energy Drinks</option>
                    <option value="Quick Bites">Quick Bites</option>
                    <option value="Snacks">Snacks</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Serving Size</label>
                <input
                  type="text"
                  value={servingSize}
                  onChange={(e) => setServingSize(e.target.value)}
                  placeholder="e.g. 250ml Can or 1 Basket"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Image Artwork URL</label>
                <input
                  type="url"
                  required
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
                >
                  {isLoading ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
