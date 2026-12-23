import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import {
  Download,
  FileSpreadsheet,
  FileText,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle
} from 'lucide-react';
import { adminApi } from '../../services/api';
import {
  FinanceDatePreset,
  FinancialAnalyticsPayload,
  ProfitLossStatement
} from '../../../shared/types';
import {
  formatINR,
  formatDateIN,
  formatDateTimeIN,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';

interface AdminProfitLossProps {
  currentUserName?: string;
}

const compactINR = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

export const AdminProfitLoss: React.FC<AdminProfitLossProps> = ({ currentUserName }) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [analytics, setAnalytics] = useState<FinancialAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatement = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getFinancialAnalytics(
        preset,
        preset === 'custom' ? startDate : undefined,
        preset === 'custom' ? endDate : undefined
      );
      setAnalytics(data);
    } catch (err: any) {
      setError(err.message || 'Failed to generate Profit & Loss statement');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    loadStatement();
  }, [loadStatement]);

  const pnl: ProfitLossStatement | null = analytics?.pnl || null;

  const buildLedgerRows = (stmt: ProfitLossStatement) => {
    const rb = stmt.revenueBreakdown;
    const totalExpenses = stmt.totalAllExpenses ?? stmt.directOperatingCosts + stmt.totalOperatingExpenses;
    return [
      { section: 'REVENUE (NON-DOUBLE-COUNTED BREAKDOWN)', particulars: 'PS5 Gaming Bookings', amount: rb?.ps5Bookings ?? 0 },
      { section: 'REVENUE', particulars: 'Racing Simulator Bookings', amount: rb?.racingSimBookings ?? 0 },
      { section: 'REVENUE', particulars: 'VR Gaming Bookings', amount: rb?.vrBookings ?? 0 },
      { section: 'REVENUE', particulars: 'Other Gaming Bookings', amount: rb?.otherGamingBookings ?? 0 },
      { section: 'REVENUE', particulars: 'Walk-in & Counter Revenue', amount: rb?.walkInRevenue ?? stmt.walkInCollections },
      { section: 'REVENUE', particulars: 'Snacks Revenue', amount: rb?.snacksRevenue ?? 0 },
      { section: 'REVENUE', particulars: 'Beverage Revenue', amount: rb?.beverageRevenue ?? 0 },
      { section: 'REVENUE', particulars: 'Membership Revenue', amount: rb?.membershipRevenue ?? stmt.membershipCollections },
      { section: 'REVENUE', particulars: 'Other Income', amount: rb?.otherIncome ?? stmt.otherIncome },
      { section: 'TOTAL', particulars: 'Gross Revenue (Before Deductions)', amount: stmt.grossRevenue },
      { section: 'DEDUCTIONS', particulars: 'Less: Discounts Granted', amount: -stmt.discounts },
      { section: 'DEDUCTIONS', particulars: 'Less: Customer Refunds', amount: -stmt.refunds },
      { section: 'NET REVENUE', particulars: 'Net Recognised Revenue', amount: stmt.netRevenue },
      { section: 'DIRECT COSTS', particulars: 'Snacks, Beverages & Direct Inventory Purchases', amount: -stmt.directOperatingCosts },
      { section: 'GROSS PROFIT', particulars: 'Gross Profit', amount: stmt.grossProfit },
      { section: 'OPERATING EXPENSES', particulars: 'Staff Salary & Employee Expenses', amount: -stmt.operatingExpenses.employeeExpenses },
      { section: 'OPERATING EXPENSES', particulars: 'Shop Rent', amount: -stmt.operatingExpenses.rent },
      { section: 'OPERATING EXPENSES', particulars: 'Electricity Bill', amount: -stmt.operatingExpenses.electricity },
      { section: 'OPERATING EXPENSES', particulars: 'Internet Bill', amount: -stmt.operatingExpenses.internet },
      { section: 'OPERATING EXPENSES', particulars: 'Equipment Maintenance & Repairs', amount: -stmt.operatingExpenses.maintenance },
      { section: 'OPERATING EXPENSES', particulars: 'Marketing & Advertising', amount: -stmt.operatingExpenses.marketing },
      { section: 'OPERATING EXPENSES', particulars: 'Other Operating Expenses', amount: -stmt.operatingExpenses.otherExpenses },
      { section: 'TOTAL EXPENSES', particulars: 'Total Direct + Operating Expenses', amount: -totalExpenses },
      { section: 'NET RESULT', particulars: stmt.operatingProfitLoss >= 0 ? 'Operating Net Profit' : 'Operating Net Loss', amount: stmt.operatingProfitLoss }
    ];
  };

  const handleExport = (format: 'csv' | 'excel' | 'pdf') => {
    if (!pnl) return;
    const rows = buildLedgerRows(pnl);
    const totalExpenses = pnl.totalAllExpenses ?? pnl.directOperatingCosts + pnl.totalOperatingExpenses;
    const meta = {
      title: 'Profit & Loss Statement (Income Statement)',
      subtitle: pnl.revenueRecognitionBasis,
      dateRangeLabel: `${formatDateIN(pnl.startDate)} to ${formatDateIN(pnl.endDate)}`,
      generatedBy: currentUserName || 'Administrator',
      summaryKPIs: [
        { label: 'Gross Revenue', value: formatINR(pnl.grossRevenue) },
        { label: 'Net Revenue', value: formatINR(pnl.netRevenue) },
        { label: 'Total Expenses', value: formatINR(totalExpenses) },
        { label: pnl.operatingProfitLoss >= 0 ? 'Net Profit' : 'Net Loss', value: formatINR(pnl.operatingProfitLoss) },
        { label: 'Profit Margin', value: `${pnl.operatingMarginPercent}%` },
        { label: 'Actual Collections', value: formatINR(pnl.actualCollections ?? (pnl.cashCollections + pnl.upiCollections)) }
      ]
    };
    const columns = [
      { key: 'section', label: 'Account Group' },
      { key: 'particulars', label: 'Particulars' },
      { key: 'amount', label: 'Amount (₹)', format: (v: number) => formatINR(v) }
    ];
    if (format === 'csv') exportToCSV('nitro_profit_loss_statement', meta, columns, rows);
    else if (format === 'excel') exportToExcel('nitro_profit_loss_statement', meta, columns, rows);
    else exportToPDF(meta, columns, rows);
  };

  const isProfitable = (pnl?.operatingProfitLoss || 0) >= 0;
  const totalAllExpenses = pnl ? pnl.totalAllExpenses ?? pnl.directOperatingCosts + pnl.totalOperatingExpenses : 0;
  const actualCollections = pnl
    ? pnl.actualCollections ?? pnl.cashCollections + pnl.upiCollections + (pnl.bankCollections || 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Profit &amp; Loss Statement</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Chartered Accountant–grade income statement, non-double-counted revenue heads, and cash/UPI collection reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={!pnl}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={!pnl}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={!pnl}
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
        onRefresh={loadStatement}
        loading={loading}
      />

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Primary P&L KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Net Recognised Revenue</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {pnl ? formatINR(pnl.netRevenue) : '—'}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Gross {formatINR(pnl?.grossRevenue || 0)}</span>
            {pnl?.revenueGrowthPercent !== null && pnl?.revenueGrowthPercent !== undefined && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold ${
                  pnl.revenueGrowthPercent >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {pnl.revenueGrowthPercent >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {Math.abs(pnl.revenueGrowthPercent)}%
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Expenses</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {pnl ? formatINR(totalAllExpenses) : '—'}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Direct {formatINR(pnl?.directOperatingCosts || 0)}</span>
            {pnl?.expenseGrowthPercent !== null && pnl?.expenseGrowthPercent !== undefined && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold ${
                  pnl.expenseGrowthPercent <= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {pnl.expenseGrowthPercent >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {Math.abs(pnl.expenseGrowthPercent)}%
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isProfitable ? 'Operating Profit' : 'Operating Loss'}
            </span>
            {isProfitable ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-600" />
            )}
          </div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              isProfitable ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {pnl ? formatINR(pnl.operatingProfitLoss) : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Profit Margin: <strong className="font-mono text-slate-900">{pnl?.operatingMarginPercent ?? 0}%</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Actual Collections vs Pending</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {pnl ? formatINR(actualCollections) : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            Receivables: <strong className="text-amber-700">{formatINR(pnl?.outstandingReceivables || 0)}</strong>
          </div>
        </div>
      </div>

      {/* Main Ledger + Side Reconciliation */}
      {pnl && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Formal Statement Table (2 cols) */}
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Statement of Profit &amp; Loss</h2>
                <p className="text-xs text-slate-500 mt-0.5">{pnl.revenueRecognitionBasis}</p>
              </div>
              <span className="font-mono text-xs text-slate-500">
                {formatDateIN(pnl.startDate)} to {formatDateIN(pnl.endDate)}
              </span>
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              {/* Revenue Breakdown */}
              <div className="px-5 py-2.5 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                I. Revenue Breakdown (Non-Double-Counted)
              </div>
              {[
                { label: 'PS5 Bookings Revenue', val: pnl.revenueBreakdown?.ps5Bookings ?? 0 },
                { label: 'Racing Simulator Bookings Revenue', val: pnl.revenueBreakdown?.racingSimBookings ?? 0 },
                { label: 'VR Bookings Revenue', val: pnl.revenueBreakdown?.vrBookings ?? 0 },
                { label: 'Other Gaming Bookings', val: pnl.revenueBreakdown?.otherGamingBookings ?? 0 },
                { label: 'Walk-In & Offline Counter Revenue', val: pnl.revenueBreakdown?.walkInRevenue ?? pnl.walkInCollections },
                { label: 'Snacks Sales Revenue', val: pnl.revenueBreakdown?.snacksRevenue ?? 0 },
                { label: 'Beverages Sales Revenue', val: pnl.revenueBreakdown?.beverageRevenue ?? 0 },
                { label: 'Membership Subscriptions', val: pnl.revenueBreakdown?.membershipRevenue ?? pnl.membershipCollections },
                { label: 'Other Income', val: pnl.revenueBreakdown?.otherIncome ?? pnl.otherIncome }
              ].map((row) => (
                <div key={row.label} className="px-5 py-2.5 flex items-center justify-between">
                  <span className="text-slate-700">{row.label}</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900">{formatINR(row.val)}</span>
                </div>
              ))}
              <div className="px-5 py-3 bg-slate-50/60 flex items-center justify-between font-semibold">
                <span className="text-slate-900">Gross Revenue (Includes Discounts Granted)</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINR(pnl.grossRevenue)}</span>
              </div>

              {/* Deductions */}
              <div className="px-5 py-2.5 flex items-center justify-between text-red-700">
                <span>Less: Discounts Granted</span>
                <span className="font-mono tabular-nums">({formatINR(pnl.discounts)})</span>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between text-red-700">
                <span>Less: Customer Refunds</span>
                <span className="font-mono tabular-nums">({formatINR(pnl.refunds)})</span>
              </div>
              <div className="px-5 py-3 bg-slate-100/70 flex items-center justify-between font-bold">
                <span className="text-slate-900">Net Recognised Revenue</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINR(pnl.netRevenue)}</span>
              </div>

              {/* Direct Costs */}
              <div className="px-5 py-2.5 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                II. Direct Costs (COGS)
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between">
                <span className="text-slate-700">Snacks, Food &amp; Inventory Purchases</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(pnl.operatingExpenses.snacksPurchases ?? pnl.directOperatingCosts)}
                </span>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between">
                <span className="text-slate-700">Beverages Purchases</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(pnl.operatingExpenses.beveragePurchases ?? 0)}
                </span>
              </div>
              <div className="px-5 py-3 bg-slate-50/60 flex items-center justify-between font-semibold">
                <span className="text-slate-900">Gross Profit (Net Revenue − Direct Costs)</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINR(pnl.grossProfit)}</span>
              </div>

              {/* Operating Expenses */}
              <div className="px-5 py-2.5 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                III. Operating Expenses
              </div>
              {[
                { label: 'Staff Salary & Employee Expenses', val: pnl.operatingExpenses.employeeExpenses },
                { label: 'Shop Rent', val: pnl.operatingExpenses.rent },
                { label: 'Electricity Bill', val: pnl.operatingExpenses.electricity },
                { label: 'Internet & Broadband Bill', val: pnl.operatingExpenses.internet },
                { label: 'Equipment Maintenance & Repairs (PS5 / VR / Sim / Controllers)', val: pnl.operatingExpenses.maintenance },
                { label: 'Marketing & Advertising', val: pnl.operatingExpenses.marketing },
                { label: 'Cleaning, Software, Stationery & Miscellaneous', val: pnl.operatingExpenses.otherExpenses }
              ].map((row) => (
                <div key={row.label} className="px-5 py-2.5 flex items-center justify-between">
                  <span className="text-slate-700">{row.label}</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatINR(row.val)}</span>
                </div>
              ))}
              <div className="px-5 py-3 bg-slate-50/60 flex items-center justify-between font-semibold">
                <span className="text-slate-900">Total Operating Expenses</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINR(pnl.totalOperatingExpenses)}</span>
              </div>

              {/* Net Operating Profit / Loss */}
              <div
                className={`px-5 py-4 flex items-center justify-between font-bold text-base ${
                  isProfitable ? 'bg-emerald-50/70 text-emerald-900' : 'bg-red-50/70 text-red-900'
                }`}
              >
                <span>{isProfitable ? 'Net Operating Profit' : 'Net Operating Loss'}</span>
                <span className="font-mono tabular-nums">
                  {formatINR(pnl.operatingProfitLoss)} ({pnl.operatingMarginPercent}%)
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Collections Reconciliation & Mini P&L Trend */}
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Cashflow &amp; Collections Reconciliation</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Actual money received vs paid expenses and pending dues
                </p>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Cash Collected</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatINR(pnl.cashCollections)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">UPI Collected</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatINR(pnl.upiCollections)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Bank / Other Collected</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatINR(pnl.bankCollections || 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Cash Expenses Paid</span>
                  <span className="font-mono tabular-nums font-semibold text-red-700">({formatINR(pnl.cashExpenses || 0)})</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">UPI / Bank Expenses Paid</span>
                  <span className="font-mono tabular-nums font-semibold text-red-700">
                    ({formatINR((pnl.upiExpenses || 0) + (pnl.bankExpenses || 0))})
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Outstanding Receivables (Customer Dues)</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-700">{formatINR(pnl.outstandingReceivables)}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-600">Pending / Unpaid Vendor Bills</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-700">{formatINR(pnl.pendingBillsTotal || 0)}</span>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
                Sessions completed: <strong className="text-slate-700">{pnl.totalCompletedSessions}</strong> / {pnl.totalBookingsCount} bookings · Generated {formatDateTimeIN(pnl.generatedAt)}
              </div>
            </div>

            {/* Embedded Profit/Loss Bar Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-bold text-slate-900 mb-1">Period Profit / Loss Trend</h2>
              <p className="text-xs text-slate-500 mb-4">Net daily/monthly operating result</p>
              <div className="h-56 w-full">
                {analytics && analytics.revenueVsExpenseSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.revenueVsExpenseSeries} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={compactINR} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
                      <ReferenceLine y={0} stroke="#94a3b8" />
                      <Tooltip
                        formatter={(v: any) => formatINR(Number(v || 0))}
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                      />
                      <Bar dataKey="profit" name="Net Result" radius={[3, 3, 0, 0]}>
                        {analytics.revenueVsExpenseSeries.map((pt, i) => (
                          <Cell key={`pnl-bar-${i}`} fill={pt.profit >= 0 ? '#059669' : '#dc2626'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No trend points in selected range.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
