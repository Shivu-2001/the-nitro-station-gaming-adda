import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Download,
  FileSpreadsheet,
  FileText,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { FinanceDatePreset, UnifiedTransaction } from '../../../shared/types';
import {
  formatINR,
  formatDateIN,
  formatTime12hIN,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';

interface AdminTransactionsProps {
  currentUserName?: string;
  embedded?: boolean;
}

export const AdminTransactions: React.FC<AdminTransactionsProps> = ({ currentUserName, embedded = false }) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);

  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [staffFilter, setStaffFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [rows, setRows] = useState<UnifiedTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getUnifiedTransactions({
        preset,
        fromDate: preset === 'custom' ? startDate : undefined,
        toDate: preset === 'custom' ? endDate : undefined,
        type: typeFilter,
        category: categoryFilter,
        paymentMethod: methodFilter,
        staff: staffFilter,
        status: statusFilter,
        search: searchQuery || undefined
      });
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load unified transactions');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate, typeFilter, categoryFilter, methodFilter, staffFilter, statusFilter, searchQuery]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'EXPENSE_UPDATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'CANCELLATION_UPDATED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED'
    ) {
      loadTransactions();
    }
  });

  // Distinct dropdown options derived from current dataset
  const { categoryOptions, staffOptions, totals } = useMemo(() => {
    const cats = new Set<string>();
    const staffs = new Set<string>();
    let income = 0;
    let expense = 0;
    let refunds = 0;

    rows.forEach((r) => {
      if (r.category) cats.add(r.category);
      if (r.createdBy) staffs.add(r.createdBy);
      if (r.status === 'Voided') return;
      if (r.type === 'Income') income += r.amount;
      else if (r.type === 'Expense') expense += r.amount;
      else if (r.type === 'Refund') refunds += r.amount;
    });

    return {
      categoryOptions: Array.from(cats).sort(),
      staffOptions: Array.from(staffs).sort(),
      totals: {
        income,
        expense,
        refunds,
        net: income - expense - refunds
      }
    };
  }, [rows]);

  const handleExport = (format: 'csv' | 'excel' | 'pdf') => {
    const meta = {
      title: 'Complete Financial Transaction Ledger',
      subtitle: 'Unified Income, Expenses & Refunds Register (The Nitro Station)',
      dateRangeLabel: `${formatDateIN(startDate)} to ${formatDateIN(endDate)}`,
      generatedBy: currentUserName || 'Administrator',
      summaryKPIs: [
        { label: 'Total Income', value: formatINR(totals.income) },
        { label: 'Total Expenses', value: formatINR(totals.expense) },
        { label: 'Total Refunds', value: formatINR(totals.refunds) },
        { label: 'Net Cashflow', value: formatINR(totals.net) }
      ]
    };
    const columns = [
      { key: 'transactionCode', label: 'Transaction ID' },
      { key: 'date', label: 'Date', format: (v: string) => formatDateIN(v) },
      { key: 'time', label: 'Time (IST)', format: (v: string, r: UnifiedTransaction) => formatTime12hIN(v || r.timestamp) },
      { key: 'type', label: 'Type' },
      { key: 'category', label: 'Category' },
      { key: 'description', label: 'Description' },
      { key: 'partyName', label: 'Party / Vendor', format: (v: string) => v || '-' },
      { key: 'paymentMethod', label: 'Payment Method' },
      { key: 'status', label: 'Status' },
      { key: 'amount', label: 'Amount (₹)', format: (v: number) => formatINR(v) },
      { key: 'referenceId', label: 'Reference ID', format: (v: string) => v || '-' },
      { key: 'createdBy', label: 'Created By' },
      { key: 'updatedBy', label: 'Updated By', format: (v: string) => v || '-' }
    ];
    if (format === 'csv') exportToCSV('nitro_transactions_ledger', meta, columns, rows);
    else if (format === 'excel') exportToExcel('nitro_transactions_ledger', meta, columns, rows);
    else exportToPDF(meta, columns, rows);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Transaction History</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Complete unified financial ledger across bookings, walk-ins, memberships, expenses, and refunds.
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">All Transactions Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Combined cashflow across bookings, walk-ins, memberships, expenses, and refunds.
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Universal 9-Preset Date Bar */}
      <FinanceDateRangeBar
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        onChange={(next) => {
          setPreset(next.preset);
          setStartDate(next.startDate);
          setEndDate(next.endDate);
        }}
        onRefresh={loadTransactions}
        loading={loading}
      />

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>
      )}

      {/* 4 Summary Strip Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Inflow</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-emerald-700">
            {formatINR(totals.income)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Expenses</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-red-700">
            {formatINR(totals.expense)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Refunds Issued</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-amber-700">
            {formatINR(totals.refunds)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Net Period Flow</div>
          <div
            className={`mt-1.5 font-mono tabular-nums text-xl font-bold ${
              totals.net >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {totals.net >= 0 ? '+' : ''}
            {formatINR(totals.net)}
          </div>
        </div>
      </div>

      {/* Multi-Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col xl:flex-row gap-2.5 items-stretch xl:items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, description, customer/vendor, reference, or staff..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Types</option>
            <option value="Income">Income</option>
            <option value="Expense">Expense</option>
            <option value="Refund">Refund</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Categories</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Payment Modes</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Other">Other</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Refunded">Refunded</option>
            <option value="Voided">Voided</option>
          </select>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Staff</option>
            {staffOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Unified Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Date &amp; Time (IST)</th>
                <th className="px-4 py-3">Txn ID / Ref</th>
                <th className="px-4 py-3">Type &amp; Category</th>
                <th className="px-4 py-3">Description / Party</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Recorded By</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    Loading unified financial ledger...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    No financial transactions match the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((tx) => {
                  const isVoided = tx.status === 'Voided';
                  return (
                    <tr key={tx.id} className={`hover:bg-slate-50/70 ${isVoided ? 'opacity-50' : ''}`}>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                          {formatDateIN(tx.date)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {formatTime12hIN(tx.time || tx.timestamp)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-800">{tx.transactionCode}</div>
                        {tx.referenceId && tx.referenceId !== tx.transactionCode && (
                          <div className="font-mono text-[11px] text-slate-400 truncate max-w-[130px]">
                            {tx.referenceId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-xs font-bold">
                          {tx.type === 'Income' && <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />}
                          {tx.type === 'Expense' && <ArrowDownRight className="w-3.5 h-3.5 text-red-600" />}
                          {tx.type === 'Refund' && <RotateCcw className="w-3.5 h-3.5 text-amber-600" />}
                          <span
                            className={
                              tx.type === 'Income'
                                ? 'text-emerald-700'
                                : tx.type === 'Expense'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }
                          >
                            {tx.type}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{tx.category}</div>
                      </td>
                      <td className="px-4 py-3 max-w-[260px]">
                        <div className={`text-xs font-medium text-slate-900 truncate ${isVoided ? 'line-through' : ''}`}>
                          {tx.description}
                        </div>
                        {tx.partyName && <div className="text-[11px] text-slate-500 truncate mt-0.5">{tx.partyName}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-slate-700">
                        {tx.paymentMethod}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-semibold">
                        <span
                          className={
                            tx.status === 'Paid'
                              ? 'text-emerald-700'
                              : tx.status === 'Pending'
                              ? 'text-amber-700'
                              : tx.status === 'Refunded'
                              ? 'text-amber-800'
                              : 'text-red-600'
                          }
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-xs text-slate-700">{tx.createdBy}</div>
                        {tx.updatedBy && tx.updatedBy !== tx.createdBy && (
                          <div className="text-[11px] text-slate-400">Ed: {tx.updatedBy}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums font-bold">
                        <span
                          className={
                            isVoided
                              ? 'line-through text-slate-400'
                              : tx.type === 'Income'
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }
                        >
                          {tx.type === 'Income' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {rows.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Total records: <strong className="text-slate-900">{rows.length}</strong>
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              Net Flow: {totals.net >= 0 ? '+' : ''}
              {formatINR(totals.net)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
