import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  IndianRupee,
  Gamepad2,
  Coffee,
  PieChart,
  BarChart3,
  Calendar,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Tv,
  Layers,
  ArrowRight,
  Filter,
  Check
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { BusinessAnalyticsSummary } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';
import { AdminAnalyticsSkeleton } from '../ui/skeleton';

export const AdminBusinessDashboard: React.FC = () => {
  const [period, setPeriod] = useState<'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'custom'>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [analytics, setAnalytics] = useState<BusinessAnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'pnl' | 'gaming' | 'snacks' | 'expenses' | 'staff_stations'>('overview');

  const loadAnalytics = async () => {
    try {
      setIsLoading(true);
      const res = await adminApi.getBusinessAnalytics(period, customStart, customEnd);
      const data = res?.data ?? res;
      if (data) {
        setAnalytics(data);
      }
    } catch (err) {
      console.error('Failed to load business analytics', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [period]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED' ||
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'EXPENSE_UPDATED' ||
      event.type === 'CANCELLATION_UPDATED'
    ) {
      loadAnalytics();
    }
  });

  const handleCustomApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (customStart && customEnd) {
      loadAnalytics();
    }
  };

  const formatCurrency = (val: number) => {
    return `₹${(val || 0).toLocaleString('en-IN')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Date Filter */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase leading-tight">
              Business Management &amp; P&amp;L Analytics
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Authoritative financial ledger, gross &amp; net revenue, operating expenses, and station metrics calculated directly from recorded transactions.
            </p>
          </div>

          <button
            type="button"
            onClick={loadAnalytics}
            className="shrink-0 p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors border border-slate-200 cursor-pointer"
            title="Refresh analytics data"
            aria-label="Refresh analytics data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>

        {/* Date Range Picker */}
        <div className="grid grid-cols-3 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 w-full sm:w-auto">
          {(['today', 'yesterday', 'this_week', 'this_month', 'last_month', 'custom'] as const).map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg transition-colors capitalize font-semibold whitespace-nowrap text-center cursor-pointer ${
                period === p
                  ? 'bg-[#FACC15] text-[#0F172A] shadow-xs'
                  : 'hover:text-slate-900 hover:bg-slate-200/80'
              }`}
            >
              {p.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Date Selector */}
      {period === 'custom' && (
        <form onSubmit={handleCustomApply} className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <Calendar className="w-4 h-4 text-[#b45309]" />
            <span className="font-semibold">From:</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3 py-1.5 text-xs focus:ring-1 focus:ring-neutral-900/15 outline-none"
              required
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <span className="font-semibold">To:</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3 py-1.5 text-xs focus:ring-1 focus:ring-neutral-900/15 outline-none"
              required
            />
          </div>
          <button
            type="submit"
            className="px-4 py-1.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-semibold text-xs rounded-lg transition-colors cursor-pointer"
          >
            Apply Date Range
          </button>
        </form>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {[
          { id: 'overview', label: 'Overview & 10 KPIs' },
          { id: 'pnl', label: 'Profit & Loss Statement' },
          { id: 'gaming', label: 'Gaming Revenue Breakdown' },
          { id: 'snacks', label: 'Snacks & Beverages' },
          { id: 'expenses', label: 'Operating Expenses' },
          { id: 'staff_stations', label: 'Staff & Station Utilization' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-[#FACC15] text-[#0F172A] font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 bg-white border border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <AdminAnalyticsSkeleton cardCount={10} />
      ) : !analytics ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl shadow-xs">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
          <p className="text-sm text-slate-600">No financial data available for this range.</p>
        </div>
      ) : (
        <>
          {/* Main 10 Summary Cards (Requirement 1) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {/* 1. Today's / Period's Gross Revenue */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Period Gross Revenue
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-emerald-700 font-display">
                  {formatCurrency(analytics.grossRevenue)}
                </span>
                <IndianRupee className="w-4 h-4 text-emerald-600 opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                {(analytics.offlineRevenue || 0) > 0 ? 'Gaming + Snacks + Offline' : 'Gaming + Snacks'}
              </p>
            </div>

            {/* 2. Today's Gaming Revenue */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Gaming Revenue
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-[#171717] font-display">
                  {formatCurrency(analytics.gamingRevenue)}
                </span>
                <Gamepad2 className="w-4 h-4 text-[#b45309] opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">PS5, Racing & VR</p>
            </div>

            {/* 3. Today's Snacks Revenue */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Snacks Revenue
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-amber-700 font-display">
                  {formatCurrency(analytics.snackRevenue)}
                </span>
                <Coffee className="w-4 h-4 text-amber-600 opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Café sales</p>
            </div>

            {/* 4. Today's Refunds */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Total Refunds
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-rose-700 font-display">
                  {formatCurrency(analytics.refunds)}
                </span>
                <IndianRupee className="w-4 h-4 text-rose-600 opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Refunded payments</p>
            </div>

            {/* 5. Today's Expenses */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Store Expenses
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-orange-700 font-display">
                  {formatCurrency(analytics.expenses)}
                </span>
                <PieChart className="w-4 h-4 text-orange-600 opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Operating costs</p>
            </div>

            {/* 6. Today's Net Result (Profit or Loss) */}
            <div className={`p-4 rounded-xl border shadow-xs transition-colors ${
              analytics.netProfit >= 0
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-rose-50 border-rose-200'
            }`}>
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-700 font-display block">
                Net Result (P&L)
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className={`text-lg sm:text-xl font-semibold font-display ${
                  analytics.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-800'
                }`}>
                  {formatCurrency(analytics.netProfit)}
                </span>
                {analytics.netProfit >= 0 ? (
                  <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 text-rose-600" />
                )}
              </div>
              <p className="text-[10px] text-slate-600 mt-1">
                Margin: {analytics.profitMarginPercentage}%
              </p>
            </div>

            {/* 7. Today's Bookings */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Today's Bookings
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-slate-900 font-display">
                  {analytics.todayBookings}
                </span>
                <Calendar className="w-4 h-4 text-[#b45309] opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Reservations</p>
            </div>

            {/* 8. Today's Completed Sessions */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Completed Sessions
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-[#171717] font-display">
                  {analytics.todayCompletedSessions}
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#b45309] opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Finished playtimes</p>
            </div>

            {/* 9. Today's Customers */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Unique Customers
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-cyan-700 font-display">
                  {analytics.todayCustomers}
                </span>
                <Users className="w-4 h-4 text-cyan-600 opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Gamers today</p>
            </div>

            {/* 10. Today's Occupancy / Utilization */}
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs hover:border-slate-300 transition-colors">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 font-display block">
                Station Occupancy
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg sm:text-xl font-semibold text-[#171717] font-display">
                  {analytics.todayOccupancyPercentage}%
                </span>
                <BarChart3 className="w-4 h-4 text-[#b45309] opacity-70" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Floor capacity usage</p>
            </div>
          </div>

          {/* TAB 1: OVERVIEW & TREND CHARTS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Daily Trend Chart (Clean Light Design) */}
              {analytics.dailyTrends && analytics.dailyTrends.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide font-display">
                        Revenue vs. Expense Trend Timeline
                      </h3>
                      <p className="text-xs text-slate-500">Daily gross sales vs expenses recorded in database</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 bg-[#FACC15] border border-[#EAB308] rounded-xs"></span>
                        <span className="text-slate-600 font-medium">Gross Sales</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 bg-orange-500 rounded-sm"></span>
                        <span className="text-slate-600 font-medium">Expenses</span>
                      </div>
                    </div>
                  </div>

                  <div className="h-48 w-full flex items-end gap-2 pt-6 pb-2 px-2 bg-slate-50 rounded-xl border border-slate-200 overflow-x-auto">
                    {analytics.dailyTrends.map((d, idx) => {
                      const dayGross = d.gamingRevenue + d.snackRevenue + (d.offlineRevenue || 0);
                      const maxVal = Math.max(
                        1,
                        ...analytics.dailyTrends.map((item) =>
                          Math.max(item.gamingRevenue + item.snackRevenue + (item.offlineRevenue || 0), item.expenses)
                        )
                      );
                      const revHeight = Math.round((dayGross / maxVal) * 100);
                      const expHeight = Math.round((d.expenses / maxVal) * 100);

                      return (
                        <div key={idx} className="flex-1 min-w-[42px] flex flex-col items-center h-full justify-end group relative">
                          {/* Tooltip on hover */}
                          <div className="absolute -top-14 hidden group-hover:flex flex-col items-center bg-slate-900 text-white text-[10px] p-2 rounded-lg z-20 whitespace-nowrap shadow-lg">
                            <span className="font-bold">{formatDateIN(d.date)}</span>
                            <span className="text-emerald-400">Gross: {formatCurrency(dayGross)}</span>
                            <span className="text-orange-400">Expenses: {formatCurrency(d.expenses)}</span>
                            <span className="text-[#e5a832]">Net: {formatCurrency(d.netProfit)}</span>
                          </div>

                          <div className="w-full flex items-end justify-center gap-1 h-36">
                            <div
                              style={{ height: `${Math.max(6, revHeight)}%` }}
                              className="w-1/2 bg-[#FACC15] hover:bg-[#EAB308] rounded-t transition-colors"
                            />
                            <div
                              style={{ height: `${Math.max(6, expHeight)}%` }}
                              className="w-1/2 bg-orange-500 hover:bg-orange-600 rounded-t transition-colors"
                            />
                          </div>

                          <span className="text-[9px] text-slate-500 mt-2 font-mono">
                            {d.date.substring(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Channels & Summary Quick Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Booking Channel Distribution */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display mb-3 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#b45309]" />
                    <span>Booking Channel Distribution</span>
                  </h3>
                  <div className="space-y-2.5">
                    {(analytics.gamingByChannel || []).map((ch, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800 text-xs block">{ch.channelLabel}</span>
                          <span className="text-[11px] text-slate-500">
                            {ch.bookingCount} bookings ({ch.completedCount} completed, {ch.cancelledCount} cancelled)
                          </span>
                        </div>
                        <span className="font-bold text-slate-900 text-xs font-mono">{formatCurrency(ch.revenue)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Selling Snacks Quick View */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display mb-3 flex items-center gap-2">
                    <Coffee className="w-4 h-4 text-amber-600" />
                    <span>Top-Selling Food & Beverages</span>
                  </h3>
                  <div className="space-y-2.5">
                    {(analytics.topSellingSnacks || []).slice(0, 4).map((s, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800 text-xs block">{s.productName}</span>
                          <span className="text-[11px] text-slate-500">
                            {s.quantitySold} units sold @ {formatCurrency(s.sellingPrice)}
                          </span>
                        </div>
                        <span className="font-bold text-amber-700 text-xs font-mono">{formatCurrency(s.totalRevenue)}</span>
                      </div>
                    ))}
                    {(!analytics.topSellingSnacks || analytics.topSellingSnacks.length === 0) && (
                      <p className="text-xs text-slate-400 py-4 text-center">No snack sales in this date range.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: P&L / PROFIT & LOSS STATEMENT (Requirement 7) */}
          {activeTab === 'pnl' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 uppercase tracking-wide font-display">
                    Profit & Loss Statement (P&L) — {analytics.dateRangeLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Official formula: Gaming + Snacks + Offline Store = Gross Revenue - Refunds = Net Revenue - Operating Expenses = Net Profit / Loss
                  </p>
                </div>
                <span className="text-xs font-bold text-[#171717] bg-[#f4f4f5] px-3 py-1 rounded-full border border-neutral-900/[0.10] self-start sm:self-center">
                  {formatDateIN(analytics.startDate)} to {formatDateIN(analytics.endDate)}
                </span>
              </div>

              {/* Step-by-Step Ledger Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-display">Ledger Item</th>
                      <th className="py-3 px-4 font-display">Classification</th>
                      <th className="py-3 px-4 text-right font-display">Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    <tr>
                      <td className="py-3.5 px-4 font-sans font-semibold text-slate-900">+ Gaming Revenue</td>
                      <td className="py-3.5 px-4 text-slate-500 font-sans">PS5, Racing Simulator, VR Gaming sessions</td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#171717]">{formatCurrency(analytics.gamingRevenue)}</td>
                    </tr>
                    <tr>
                      <td className="py-3.5 px-4 font-sans font-semibold text-slate-900">+ Snacks & Beverages Revenue</td>
                      <td className="py-3.5 px-4 text-slate-500 font-sans">Café counter & booking refreshments</td>
                      <td className="py-3.5 px-4 text-right font-bold text-amber-700">{formatCurrency(analytics.snackRevenue)}</td>
                    </tr>
                    <tr>
                      <td className="py-3.5 px-4 font-sans font-semibold text-slate-900">+ Offline Store Revenue</td>
                      <td className="py-3.5 px-4 text-slate-500 font-sans">Daily lump-sum walk-in & counter total</td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#0F172A]">{formatCurrency(analytics.offlineRevenue || 0)}</td>
                    </tr>
                    <tr className="bg-slate-50 font-bold border-t border-b border-slate-200">
                      <td className="py-4 px-4 font-sans text-slate-900 uppercase font-display">= Gross Business Revenue</td>
                      <td className="py-4 px-4 text-slate-600 font-sans">Total Sales Collections</td>
                      <td className="py-4 px-4 text-right text-slate-900 font-display text-sm">{formatCurrency(analytics.grossRevenue)}</td>
                    </tr>
                    <tr className="text-rose-700">
                      <td className="py-3.5 px-4 font-sans font-semibold">- Total Refunds Processed</td>
                      <td className="py-3.5 px-4 text-slate-500 font-sans">Cancelled / Refunded Bookings</td>
                      <td className="py-3.5 px-4 text-right font-bold text-rose-700">({formatCurrency(analytics.refunds)})</td>
                    </tr>
                    <tr className="bg-[#f4f4f5] font-bold border-t border-b border-neutral-900/[0.10]">
                      <td className="py-4 px-4 font-sans text-[#171717] uppercase font-display">= Net Revenue Before Expenses</td>
                      <td className="py-4 px-4 text-slate-600 font-sans">Gross Revenue - Refunds</td>
                      <td className="py-4 px-4 text-right text-[#171717] font-display text-sm">{formatCurrency(analytics.netRevenue)}</td>
                    </tr>
                    <tr className="text-orange-700">
                      <td className="py-3.5 px-4 font-sans font-semibold">- Total Operating Expenses</td>
                      <td className="py-3.5 px-4 text-slate-500 font-sans">Rent, Electricity, Internet, Salary, Maintenance, etc.</td>
                      <td className="py-3.5 px-4 text-right font-bold text-orange-700">({formatCurrency(analytics.expenses)})</td>
                    </tr>
                    <tr className={`font-semibold text-sm border-t-2 ${
                      analytics.netProfit >= 0
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-rose-50 text-rose-900 border-rose-300'
                    }`}>
                      <td className="py-4 px-4 font-sans uppercase font-display flex items-center gap-2">
                        <span>= Net Profit / (Loss) Result</span>
                        {analytics.netProfit < 0 ? (
                          <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded uppercase font-sans">NET LOSS</span>
                        ) : (
                          <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded uppercase font-sans">NET PROFIT</span>
                        )}
                      </td>
                      <td className="py-4 px-4 font-sans text-xs">
                        Profit Margin: <span className="font-bold">{analytics.profitMarginPercentage}%</span>
                      </td>
                      <td className="py-4 px-4 text-right font-display text-base font-semibold">
                        {formatCurrency(analytics.netProfit)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: GAMING REVENUE ANALYSIS (Requirement 4) */}
          {activeTab === 'gaming' && (
            <div className="space-y-6">
              {/* Experience Breakdown Cards */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                  Gaming Revenue by Experience
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(analytics.gamingByExperience || []).map((exp, idx) => (
                    <div key={idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-900 text-sm block">{exp.experienceName}</span>
                      <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                        <div className="flex justify-between">
                          <span>Total Sessions:</span>
                          <span className="font-semibold text-slate-900">{exp.sessionsCount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Players Served:</span>
                          <span className="font-semibold text-slate-900">{exp.playersCount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Avg Session Value:</span>
                          <span className="font-semibold text-slate-900">{formatCurrency(exp.avgValue)}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-[#171717] font-mono">
                          <span>Total Revenue:</span>
                          <span>{formatCurrency(exp.revenue)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Game Performance List (Requirement 17) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                  Game Performance & Playtime Leaderboard
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-display">Game Title</th>
                        <th className="py-2.5 px-3 font-display">Platform</th>
                        <th className="py-2.5 px-3 text-center font-display">Sessions</th>
                        <th className="py-2.5 px-3 text-center font-display">Players</th>
                        <th className="py-2.5 px-3 text-right font-display">Avg Value</th>
                        <th className="py-2.5 px-3 text-right font-display">Total Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {(analytics.gamingByGame || []).map((gm, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">{gm.gameName}</td>
                          <td className="py-2.5 px-3 font-sans text-slate-500">{gm.platform}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-700">{gm.sessionsCount}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-700">{gm.playersCount}</td>
                          <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(gm.avgValue)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#171717]">{formatCurrency(gm.revenue)}</td>
                        </tr>
                      ))}
                      {(!analytics.gamingByGame || analytics.gamingByGame.length === 0) && (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-400">No game sessions recorded in this range.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SNACKS REVENUE ANALYSIS (Requirement 5) */}
          {activeTab === 'snacks' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                Snacks & Beverages Itemized Sales
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-display">Product Item</th>
                      <th className="py-2.5 px-3 font-display">Category</th>
                      <th className="py-2.5 px-3 text-center font-display">Quantity Sold</th>
                      <th className="py-2.5 px-3 text-right font-display">Selling Price</th>
                      <th className="py-2.5 px-3 text-right font-display">Total Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {(analytics.topSellingSnacks || []).map((snk, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">{snk.productName}</td>
                        <td className="py-2.5 px-3 font-sans text-slate-500">{snk.category}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-900">{snk.quantitySold} units</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(snk.sellingPrice)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-700">{formatCurrency(snk.totalRevenue)}</td>
                      </tr>
                    ))}
                    {(!analytics.topSellingSnacks || analytics.topSellingSnacks.length === 0) && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">No snack items sold in this period.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: OPERATING EXPENSES (Requirement 6) */}
          {activeTab === 'expenses' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                Operating Expenses by Category
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {(analytics.expensesByCategory || []).map((cat, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-xs font-bold text-slate-900 block">{cat.category}</span>
                    <span className="text-[11px] text-slate-500">{cat.count} expense bills</span>
                    <span className="text-sm font-bold text-orange-700 font-mono block mt-2">
                      {formatCurrency(cat.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: STAFF PERFORMANCE & STATION UTILIZATION (Requirements 15, 16 & 20) */}
          {activeTab === 'staff_stations' && (
            <div className="space-y-6">
              {/* Staff Activity Breakdown (Requirement 15) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                  Staff Operational Activity
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-display">Staff Member</th>
                        <th className="py-2.5 px-3 text-center font-display">Bookings</th>
                        <th className="py-2.5 px-3 text-center font-display">Check-ins</th>
                        <th className="py-2.5 px-3 text-center font-display">Sessions Done</th>
                        <th className="py-2.5 px-3 text-center font-display">Snacks Sold</th>
                        <th className="py-2.5 px-3 text-right font-display">Payments Recorded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {(analytics.staffPerformance || []).map((stf, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">{stf.staffName}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{stf.bookingsHandled}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{stf.checkIns}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{stf.sessionsCompleted}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{stf.snacksSoldQuantity}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#171717]">
                            {formatCurrency(stf.paymentsRecordedSum)} ({stf.paymentsRecordedCount})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Station Utilization (Requirement 16) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide font-display">
                  Station Hardware Utilization
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-display">Station</th>
                        <th className="py-2.5 px-3 font-display">Experience</th>
                        <th className="py-2.5 px-3 text-center font-display">Operating Hrs</th>
                        <th className="py-2.5 px-3 text-center font-display">Session Hrs</th>
                        <th className="py-2.5 px-3 text-center font-display">Maintenance</th>
                        <th className="py-2.5 px-3 text-right font-display">Utilization %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {(analytics.stationUtilization || []).map((su, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">{su.stationName}</td>
                          <td className="py-2.5 px-3 font-sans text-slate-500">{su.experienceName}</td>
                          <td className="py-2.5 px-3 text-center text-slate-700">{su.availableHours}h</td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#171717]">{su.actualSessionHours}h</td>
                          <td className="py-2.5 px-3 text-center text-slate-500">{su.maintenanceHours}h</td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">{su.utilizationPercentage}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
