import React from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import { FinanceDatePreset } from '../../../shared/types';
import { formatDateIN, resolveFinanceDatePreset } from '../../utils/financeExport';

export const FINANCE_DATE_PRESETS: Array<{ id: FinanceDatePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'last_30_days', label: 'Last 30 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'previous_month', label: 'Previous Month' },
  { id: 'this_quarter', label: 'This Quarter' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom Range' }
];

interface FinanceDateRangeBarProps {
  preset: FinanceDatePreset;
  startDate: string;
  endDate: string;
  onChange: (next: { preset: FinanceDatePreset; startDate: string; endDate: string }) => void;
  onRefresh?: () => void;
  loading?: boolean;
  rightSlot?: React.ReactNode;
}

export const FinanceDateRangeBar: React.FC<FinanceDateRangeBarProps> = ({
  preset,
  startDate,
  endDate,
  onChange,
  onRefresh,
  loading,
  rightSlot
}) => {
  const handleSelectPreset = (nextPreset: FinanceDatePreset) => {
    const resolved = resolveFinanceDatePreset(nextPreset, startDate, endDate);
    onChange({
      preset: nextPreset,
      startDate: resolved.startDate,
      endDate: resolved.endDate
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {FINANCE_DATE_PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPreset(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-between lg:justify-end">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {formatDateIN(startDate)}
              {startDate !== endDate ? ` to ${formatDateIN(endDate)}` : ''}
            </span>
            <span className="text-slate-400">IST</span>
          </div>

          <div className="flex items-center gap-2">
            {rightSlot}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                title="Refresh data"
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span>From</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) =>
                onChange({
                  preset: 'custom',
                  startDate: e.target.value,
                  endDate: endDate < e.target.value ? e.target.value : endDate
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-400"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span>To</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) =>
                onChange({
                  preset: 'custom',
                  startDate: e.target.value < startDate ? e.target.value : startDate,
                  endDate: e.target.value
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-400"
            />
          </label>
        </div>
      )}
    </div>
  );
};
