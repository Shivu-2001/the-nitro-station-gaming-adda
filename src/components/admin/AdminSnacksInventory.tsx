import React, { useEffect, useState } from 'react';
import { Coffee, Package } from 'lucide-react';
import { SnackBeverageItem } from '../../../shared/types';
import { AdminSnacks, AdminSnacksSummary } from './AdminSnacks';
import { AdminInventory } from './AdminInventory';

interface AdminSnacksInventoryProps {
  snacks: SnackBeverageItem[];
  snacksSummary?: AdminSnacksSummary;
  initialSubTab?: 'menu' | 'inventory';
  onRefresh: () => void;
}

export const AdminSnacksInventory: React.FC<AdminSnacksInventoryProps> = ({
  snacks,
  snacksSummary,
  initialSubTab = 'menu',
  onRefresh
}) => {
  const [subTab, setSubTab] = useState<'menu' | 'inventory'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Snacks &amp; Inventory</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Manage snack &amp; drink menu pricing alongside live stock levels, restocks, and stock movement logs.
            </p>
          </div>
        </div>

        <div className="px-5 border-t border-slate-100 bg-slate-50/50 flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubTab('menu')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'menu'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Coffee className="w-4 h-4" />
            <span>Menu &amp; Pricing</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 font-mono text-[11px] tabular-nums text-slate-700">
              {snacks.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inventory')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'inventory'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Stock &amp; Movement Ledger</span>
          </button>
        </div>
      </div>

      {subTab === 'menu' ? (
        <AdminSnacks snacks={snacks} snacksSummary={snacksSummary} onRefresh={onRefresh} />
      ) : (
        <AdminInventory />
      )}
    </div>
  );
};
