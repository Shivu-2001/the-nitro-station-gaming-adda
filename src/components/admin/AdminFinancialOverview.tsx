import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';
import {
  ArrowUpRight,
  ArrowDownRight,
  FileText,
  FileSpreadsheet,
  Download,
  TrendingUp,
  TrendingDown,
  Wallet,
  IndianRupee
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { FinanceDatePreset, FinancialAnalyticsPayload } from '../../../shared/types';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';
import {
  formatINR,
  formatDateIN,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';

interface AdminFinancialOverviewProps {
  currentUserName?: string;
  onNavigateTab?: (tabId: string) => void;
}

const CHART_PALETTE = [
  '#0f172a',
  '#f59e0b',
  '#0284c7',
  '#10b981',
  '#8b5cf6',
  '#ef4444',
  '#ec4899',
  '#14b8a6'
];

const compactINR = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

export const AdminFinancialOverview: React.FC<AdminFinancialOverviewProps> = ({
  currentUserName,
  onNavigateTab
}) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [data, setData] = useState<FinancialAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await adminApi.getFinancialAnalytics(
        preset,
        preset === 'custom' ? startDate : undefined,
        preset === 'custom' ? endDate : undefined
      );
      setData(payload);
    } catch (err: any) {
      setError(err.message || 'Failed to load financial analytics');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExport = (format: 'csv' | 'excel' | 'pdf') => {
    if (!data) return;
    const pnl = data.pnl;
    const totalExpenses = pnl.totalAllExpenses ?? (pnl.directOperatingCosts + pnl.totalOperatingExpenses);
    const meta = {
      title: 'Financial Overview & Monthly Performance Summary',
      subtitle: 'The Nitro Station – Gaming Adda (Authoritative Live Database Figures)',
      dateRangeLabel: `${formatDateIN(data.startDate)} to ${formatDateIN(data.endDate)}`,
      generatedBy: currentUserName || 'Administrator',
      summaryKPIs: [
        { label: 'Net Revenue', value: formatINR(pnl.netRevenue) },
        { label: 'Actual Collections', value: formatINR(pnl.actualCollections ?? (pnl.cashCollections + pnl.upiCollections)) },
        { label: 'Total Expenses', value: formatINR(totalExpenses) },
        { label: 'Operating Profit / Loss', value: formatINR(pnl.operatingProfitLoss) },
        { label: 'Profit Margin', value: `${pnl.operatingMarginPercent}%` },
        { label: 'Outstanding Receivables', value: formatINR(pnl.outstandingReceivables) }
      ]
    };
    const columns = [
      { key: 'label', label: 'Period' },
      { key: 'revenue', label: 'Revenue (₹)', format: (v: number) => formatINR(v) },
      { key: 'expenses', label: 'Expenses (₹)', format: (v: number) => formatINR(v) },
      { key: 'profit', label: 'Profit (₹)', format: (v: number) => formatINR(v) },
      { key: 'loss', label: 'Loss (₹)', format: (v: number) => formatINR(v) }
    ];
    if (format === 'csv') exportToCSV('nitro_financial_overview', meta, columns, data.monthlyPerformance);
    else if (format === 'excel') exportToExcel('nitro_financial_overview', meta, columns, data.monthlyPerformance);
    else exportToPDF(meta, columns, data.monthlyPerformance);
  };

  const pnl = data?.pnl;
  const totalExpenses = pnl ? pnl.totalAllExpenses ?? pnl.directOperatingCosts + pnl.totalOperatingExpenses : 0;
  const actualCollections = pnl
    ? pnl.actualCollections ?? pnl.cashCollections + pnl.upiCollections + (pnl.bankCollections || 0)
    : 0;
  const isProfitable = (pnl?.operatingProfitLoss || 0) >= 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Financial Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time revenue, operating expenses, profit &amp; loss trends, and payment channels in INR (IST).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Universal 9-Preset Date Range Bar */}
      <FinanceDateRangeBar
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        onChange={(next) => {
          setPreset(next.preset);
          setStartDate(next.startDate);
          setEndDate(next.endDate);
        }}
        onRefresh={loadAnalytics}
        loading={loading}
      />

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAnalytics}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Primary Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Net Revenue</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {loading && !pnl ? '—' : formatINR(pnl?.netRevenue || 0)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Gross {formatINR(pnl?.grossRevenue || 0)}</span>
            {pnl?.revenueGrowthPercent !== null && pnl?.revenueGrowthPercent !== undefined && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold ${
                  pnl.revenueGrowthPercent >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {pnl.revenueGrowthPercent >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(pnl.revenueGrowthPercent)}%
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Actual Collections</span>
            <Wallet className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {loading && !pnl ? '—' : formatINR(actualCollections)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Cash {formatINR(pnl?.cashCollections || 0)} · UPI {formatINR(pnl?.upiCollections || 0)}</span>
          </div>
          {(pnl?.outstandingReceivables || 0) > 0 && (
            <div className="mt-1 text-xs font-medium text-amber-700 font-mono tabular-nums">
              Pending Receivables: {formatINR(pnl?.outstandingReceivables || 0)}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Expenses</span>
            <IndianRupee className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {loading && !pnl ? '—' : formatINR(totalExpenses)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Unpaid/Pending {formatINR(pnl?.pendingBillsTotal || 0)}</span>
            {pnl?.expenseGrowthPercent !== null && pnl?.expenseGrowthPercent !== undefined && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold ${
                  pnl.expenseGrowthPercent <= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {pnl.expenseGrowthPercent >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(pnl.expenseGrowthPercent)}%
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isProfitable ? 'Operating Profit' : 'Operating Loss'}
            </span>
            {isProfitable ? (
              <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-600 shrink-0" />
            )}
          </div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              isProfitable ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {loading && !pnl ? '—' : formatINR(pnl?.operatingProfitLoss || 0)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Margin: <strong className="font-mono text-slate-800">{pnl?.operatingMarginPercent ?? 0}%</strong></span>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('pnl')}
                className="text-slate-700 font-semibold hover:underline cursor-pointer"
              >
                Full P&amp;L →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Graph 1 & Graph 2 Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Graph 1: Revenue vs Expenses */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">1. Revenue vs Expenses</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Net revenue compared with active expenses across selected period
              </p>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Transactions →
              </button>
            )}
          </div>
          <div className="h-72 w-full">
            {data && data.revenueVsExpenseSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.revenueVsExpenseSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip
                    formatter={(value: any) => formatINR(Number(value || 0))}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#059669"
                    strokeWidth={2}
                    fill="#10b981"
                    fillOpacity={0.14}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#dc2626"
                    strokeWidth={2}
                    fill="#ef4444"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                {loading ? 'Loading financial chart...' : 'No recorded transactions in this period.'}
              </div>
            )}
          </div>
        </div>

        {/* Graph 2: Profit & Loss Trend */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">2. Profit &amp; Loss Trend</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Net operating result per period (green = profit, red = loss)
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            {data && data.revenueVsExpenseSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.revenueVsExpenseSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={60} />
                  <ReferenceLine y={0} stroke="#94a3b8" />
                  <Tooltip
                    formatter={(value: any) => [formatINR(Number(value || 0)), Number(value || 0) >= 0 ? 'Profit' : 'Loss']}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)'
                    }}
                  />
                  <Bar dataKey="profit" name="Net Profit / Loss" radius={[4, 4, 0, 0]}>
                    {data.revenueVsExpenseSeries.map((entry, idx) => (
                      <Cell key={`pl-${idx}`} fill={entry.profit >= 0 ? '#059669' : '#dc2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                {loading ? 'Loading trend...' : 'No profit or loss entries in this period.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Graph 3 & Graph 5 Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Graph 3: Expense Breakdown by Category */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">3. Expense Breakdown by Category</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Where business expenditure went during the selected period
              </p>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('expenses')}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Manage Expenses →
              </button>
            )}
          </div>

          {data && data.expenseByCategory.length > 0 ? (
            <div className="space-y-4">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.expenseByCategory.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={130}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value: any) => [formatINR(Number(value || 0)), 'Expense']}
                      contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                    <Bar dataKey="amount" name="Expense" radius={[0, 4, 4, 0]}>
                      {data.expenseByCategory.slice(0, 8).map((_, idx) => (
                        <Cell key={`cat-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                {data.expenseByCategory.slice(0, 6).map((item, idx) => (
                  <div key={item.category} className="flex items-center justify-between gap-2 text-xs py-1">
                    <span className="flex items-center gap-1.5 text-slate-600 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                      />
                      <span className="truncate">{item.category}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {item.sharePercent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-sm text-slate-400 text-center">
              <p>No active expenses recorded in this date range.</p>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('expenses')}
                  className="mt-2 text-xs font-semibold text-slate-700 underline cursor-pointer"
                >
                  Record an expense
                </button>
              )}
            </div>
          )}
        </div>

        {/* Graph 5: Payment Method Breakdown */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">5. Payment Method Breakdown</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Collections vs Expenses across Cash, UPI, Bank Transfer, and Other
              </p>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('closing')}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Daily Closing →
              </button>
            )}
          </div>
          <div className="h-60 w-full">
            {data ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.paymentMethodBreakdown} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="method" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip
                    formatter={(value: any) => formatINR(Number(value || 0))}
                    contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="collections" name="Collections" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">Loading...</div>
            )}
          </div>

          {data && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 mt-3 border-t border-slate-100">
              {data.paymentMethodBreakdown.map((pm) => (
                <div key={pm.method} className="text-xs">
                  <div className="text-slate-500 font-medium">{pm.method}</div>
                  <div className={`font-mono tabular-nums font-bold mt-0.5 ${pm.netFlow >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {pm.netFlow >= 0 ? '+' : ''}
                    {formatINR(pm.netFlow)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Graph 4: Monthly Performance (Full Width, 12 Months) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">4. Monthly Performance (Last 12 Months)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Month-by-month Revenue, Operating Expenses, Net Profit, and Loss trajectory
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">Asia/Kolkata (IST)</span>
        </div>
        <div className="h-80 w-full">
          {data && data.monthlyPerformance.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyPerformance} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={60} />
                <Tooltip
                  formatter={(value: any) => formatINR(Number(value || 0))}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f172a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#059669" radius={[3, 3, 0, 0]} />
                <Bar dataKey="loss" name="Loss" fill="#dc2626" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              {loading ? 'Loading 12-month performance...' : 'No monthly data recorded yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
