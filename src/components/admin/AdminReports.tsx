import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Download,
  Gamepad2,
  FileSpreadsheet,
  IndianRupee
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import {
  formatINR,
  formatDateIN,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF,
  ExportTableSection
} from '../../utils/financeExport';
import {
  AutomatedBusinessAnalysisPayload,
  DailyClosingRecord,
  ExpenseDashboardSummary,
  ExpenseRecord,
  FinanceDatePreset,
  FinancialAnalyticsPayload,
  PaymentRecord,
  ProfitLossStatement,
  StockMovement
} from '../../../shared/types';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';
import { AdminQuickExportMenu } from './AdminQuickExportMenu';

export const REPORT_TYPES = [
  { id: '1_daily_sales', name: '1. Daily Sales & Revenue Report', category: 'Financial' },
  { id: '2_gaming_revenue', name: '2. Gaming Revenue Report', category: 'Revenue' },
  { id: '3_snack_sales', name: '3. Snack & Beverage Sales Report', category: 'Revenue' },
  { id: '4_expense_report', name: '4. Daily Expense Ledger Report', category: 'Financial' },
  { id: '5_payment_report', name: '5. Payment Collection Report (Cash/UPI)', category: 'Financial' },
  { id: '6_refund_report', name: '6. Refund & Reversal Report', category: 'Financial' },
  { id: '7_booking_report', name: '7. Booking Operations Report', category: 'Operations' },
  { id: '8_customer_report', name: '8. Customer Transaction Report', category: 'Customers' },
  { id: '9_station_utilization', name: '9. Station Utilization Report', category: 'Hardware' },
  { id: '10_game_performance', name: '10. Game Performance Report', category: 'Gaming' },
  { id: '11_experience_performance', name: '11. Experience Performance Report', category: 'Gaming' },
  { id: '12_cash_flow', name: '12. Cash Flow Statement', category: 'Financial' },
  { id: '13_inventory_movement', name: '13. Inventory Stock Movement Report', category: 'Inventory' },
  { id: '14_daily_closing', name: '14. Daily Closing Reconciliation History', category: 'Reconciliation' },
  { id: '15_pnl_report', name: '15. Profit & Loss Statement (CA)', category: 'Financial' },
  { id: '16_monthly_expense', name: '16. Monthly Expense Report', category: 'Expenses' },
  { id: '17_category_expense', name: '17. Category-wise Expense Report', category: 'Expenses' },
  { id: '18_vendor_expense', name: '18. Vendor-wise Expense Report', category: 'Expenses' },
  { id: '19_monthly_financial_summary', name: '19. Monthly Financial Summary (12-Month)', category: 'Financial' },
  { id: '20_business_growth_report', name: '20. Automated Business Growth & Performance Report', category: 'Analysis' }
];

interface AdminReportsProps {
  currentUserName?: string;
  canExportAll?: boolean;
}

export const AdminReports: React.FC<AdminReportsProps> = ({ currentUserName, canExportAll = true }) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [selectedReport, setSelectedReport] = useState('1_daily_sales');
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [reportData, setReportData] = useState<any>(null);
  const [pnlData, setPnlData] = useState<ProfitLossStatement | null>(null);
  const [expenseDashboard, setExpenseDashboard] = useState<ExpenseDashboardSummary | null>(null);
  const [analyticsData, setAnalyticsData] = useState<FinancialAnalyticsPayload | null>(null);
  const [businessAnalysis, setBusinessAnalysis] = useState<AutomatedBusinessAnalysisPayload | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [closings, setClosings] = useState<DailyClosingRecord[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [rep, pnlRes, payRes, expRes, expDashRes, analyticsRes, analysisRes, closeRes, movRes] = await Promise.all([
        adminApi.getReports('custom', startDate, endDate).catch(() => null),
        adminApi.getProfitLossStatement(preset, startDate, endDate).catch(() => null),
        adminApi.getPayments({ fromDate: startDate, toDate: endDate }).catch(() => []),
        adminApi.getExpenses({ fromDate: startDate, toDate: endDate }).catch(() => []),
        adminApi.getExpenseDashboard(preset, startDate, endDate).catch(() => null),
        adminApi.getFinancialAnalytics(preset, startDate, endDate).catch(() => null),
        adminApi.getBusinessFinancialAnalysis(preset, startDate, endDate).catch(() => null),
        adminApi.getDailyClosingRecords().catch(() => []),
        adminApi.getStockMovements().catch(() => [])
      ]);

      setReportData(rep);
      setPnlData(pnlRes || null);
      setPayments(Array.isArray(payRes) ? payRes : []);
      setExpenses(Array.isArray(expRes) ? expRes : []);
      setExpenseDashboard(expDashRes || null);
      setAnalyticsData(analyticsRes || null);
      setBusinessAnalysis(analysisRes || null);
      setClosings(Array.isArray(closeRes) ? closeRes : (closeRes?.data || []));
      setMovements(Array.isArray(movRes) ? movRes : []);
    } catch (err) {
      console.error('Failed to load report data', err);
    } finally {
      setIsLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    loadData();
  }, [loadData, selectedReport]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED' ||
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'EXPENSE_UPDATED' ||
      event.type === 'INVENTORY_UPDATED'
    ) {
      loadData();
    }
  });

  const activeReportMeta = REPORT_TYPES.find((r) => r.id === selectedReport) || REPORT_TYPES[0];
  const periodLabel = `${formatDateIN(startDate)} to ${formatDateIN(endDate)}`;

  const buildSections = (): ExportTableSection[] => {
    const sections: ExportTableSection[] = [];

    if (selectedReport === '15_pnl_report' && pnlData) {
      sections.push({
        title: 'Profit & Loss Statement (Verified Paid Collections Basis)',
        headers: ['Particulars', 'Amount (INR)'],
        rows: [
          ['Booking Collections', formatINR(pnlData.bookingCollections)],
          ['Walk-in Collections', formatINR(pnlData.walkInCollections)],
          ['Membership Collections', formatINR(pnlData.membershipCollections)],
          ['Other Income', formatINR(pnlData.otherIncome)],
          ['Gross Revenue', formatINR(pnlData.grossRevenue)],
          ['Less: Discounts & Offers', formatINR(-pnlData.discounts)],
          ['Less: Refunds Issued', formatINR(-pnlData.refunds)],
          ['Net Revenue', formatINR(pnlData.netRevenue)],
          ['Less: Direct Operating Costs (Snacks / Inventory)', formatINR(-pnlData.directOperatingCosts)],
          ['Gross Profit', formatINR(pnlData.grossProfit)],
          ['Less: Total Operating Expenses', formatINR(-pnlData.totalOperatingExpenses)],
          ['Operating Profit / (Loss)', formatINR(pnlData.operatingProfitLoss)],
          ['Operating Margin %', `${pnlData.operatingMarginPercent.toFixed(1)}%`],
          ['Memo — Outstanding Receivables', formatINR(pnlData.outstandingReceivables)]
        ]
      });
      const opex = pnlData.operatingExpenses;
      if (opex) {
        sections.push({
          title: 'Operating Expenses Breakdown',
          headers: ['Expense Head', 'Amount (INR)'],
          rows: [
            ['Employee / Staff Expenses', formatINR(opex.employeeExpenses)],
            ['Rent', formatINR(opex.rent)],
            ['Electricity', formatINR(opex.electricity)],
            ['Internet', formatINR(opex.internet)],
            ['Maintenance & Repairs', formatINR(opex.maintenance)],
            ['Marketing & Promotions', formatINR(opex.marketing)],
            ['Other Operating Expenses', formatINR(opex.otherExpenses)]
          ]
        });
      }
      return sections;
    }

    if (selectedReport === '4_expense_report') {
      sections.push({
        title: 'Operating Expense Ledger',
        headers: ['Expense ID', 'Date', 'Title', 'Category', 'Vendor', 'Method', 'Status', 'Amount (INR)'],
        rows: expenses.map((e) => [
          e.expenseCode || e.id,
          formatDateIN(e.date),
          e.title || e.description,
          e.category,
          e.vendorName || '—',
          e.paymentMethod,
          e.status === 'voided' ? 'Voided' : e.paymentStatus || 'Paid',
          formatINR(e.amount)
        ])
      });
      return sections;
    }

    if (selectedReport === '16_monthly_expense') {
      const monthMap = new Map<string, { count: number; paid: number; pending: number; total: number }>();
      expenses
        .filter((e) => e.status === 'active')
        .forEach((e) => {
          const ym = (e.date || '').slice(0, 7) || 'Unknown';
          const cur = monthMap.get(ym) || { count: 0, paid: 0, pending: 0, total: 0 };
          cur.count += 1;
          cur.total += e.amount;
          if ((e.paymentStatus || 'paid') === 'paid') cur.paid += e.amount;
          else cur.pending += e.amount;
          monthMap.set(ym, cur);
        });
      sections.push({
        title: 'Monthly Expense Summary (Active Records)',
        headers: ['Month (MM-YYYY)', 'Entries', 'Paid (INR)', 'Unpaid / Pending (INR)', 'Total Expenses (INR)'],
        rows: Array.from(monthMap.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([ym, v]) => {
            const parts = ym.split('-');
            const displayMonth = parts.length === 2 ? `${parts[1]}-${parts[0]}` : ym;
            return [displayMonth, v.count, formatINR(v.paid), formatINR(v.pending), formatINR(v.total)];
          })
      });
      return sections;
    }

    if (selectedReport === '17_category_expense') {
      const rows = (expenseDashboard?.categoryBreakdown || []).map((c) => [
        c.category,
        c.count,
        `${c.sharePercent.toFixed(1)}%`,
        formatINR(c.amount)
      ]);
      sections.push({
        title: 'Category-wise Expense Breakdown',
        headers: ['Category', 'Transactions', 'Share %', 'Total Amount (INR)'],
        rows
      });
      return sections;
    }

    if (selectedReport === '18_vendor_expense') {
      const rows = (expenseDashboard?.vendorBreakdown || []).map((v) => [
        v.vendor,
        v.count,
        formatINR(v.amount)
      ]);
      sections.push({
        title: 'Vendor-wise Expense Breakdown',
        headers: ['Vendor / Supplier', 'Bills Count', 'Total Amount (INR)'],
        rows
      });
      return sections;
    }

    if (selectedReport === '19_monthly_financial_summary') {
      const rows = (analyticsData?.monthlyPerformance || []).map((m) => [
        m.label,
        formatINR(m.revenue),
        formatINR(m.expenses),
        formatINR(m.profit > 0 ? m.profit : 0),
        formatINR(m.loss > 0 ? m.loss : 0),
        formatINR(m.revenue - m.expenses)
      ]);
      sections.push({
        title: '12-Month Financial Performance Summary',
        headers: ['Month', 'Net Revenue (INR)', 'Expenses (INR)', 'Net Profit (INR)', 'Net Loss (INR)', 'Net Result (INR)'],
        rows
      });
      return sections;
    }

    if (selectedReport === '20_business_growth_report' && businessAnalysis) {
      const { summary, healthStatus, insights, recommendations } = businessAnalysis;
      sections.push({
        title: 'Automated Business Performance & Growth Summary (INR)',
        headers: ['Metric', 'Current Period', 'Previous Period', 'Change / Status'],
        rows: [
          ['Business Status', healthStatus.label, '—', healthStatus.shortBadge],
          ['Net Recognised Revenue', formatINR(summary.recognisedNetRevenue), formatINR(businessAnalysis.previousPnl.netRevenue), summary.revenueGrowth.displayPercent],
          ['Total Applicable Expenses', formatINR(summary.totalExpenses), formatINR(businessAnalysis.previousPnl.totalAllExpenses || 0), summary.expenseGrowth.displayPercent],
          [
            summary.netProfitOrLoss >= 0 ? 'Net Operating Profit' : 'Net Operating Loss',
            formatINR(summary.netProfitOrLoss),
            formatINR(businessAnalysis.previousPnl.operatingProfitLoss),
            summary.profitGrowth.displayPercent
          ],
          ['Profit Margin %', `${summary.profitMarginPercent.toFixed(2)}%`, `${businessAnalysis.previousPnl.operatingMarginPercent.toFixed(2)}%`, '—'],
          ['Expense Ratio %', summary.expensePercentage !== null ? `${summary.expensePercentage.toFixed(2)}%` : 'N/A', '—', '—']
        ]
      });
      sections.push({
        title: 'Automated Business Insights & Recommendations',
        headers: ['Category', 'Finding / Action', 'Detail'],
        rows: [
          ...insights.map((i) => [i.category.toUpperCase(), i.headline, i.detail]),
          ...recommendations.map((r) => ['RECOMMENDATION', r, 'Derived from live database records'])
        ]
      });
      return sections;
    }

    if (selectedReport === '5_payment_report' || selectedReport === '6_refund_report' || selectedReport === '8_customer_report') {
      const filtered =
        selectedReport === '6_refund_report'
          ? payments.filter((p) => p.entryType === 'refund' || p.amount < 0 || p.paymentStatus === 'refunded')
          : payments;
      sections.push({
        title: activeReportMeta.name,
        headers: ['Date', 'Type', 'Customer / Party', 'Booking', 'Method', 'Ref #', 'Amount (INR)'],
        rows: filtered.map((p) => [
          formatDateIN(p.recordedAt),
          p.entryType || 'booking_payment',
          p.customerName || p.category || 'Counter',
          p.bookingCode || p.bookingId || '—',
          p.paymentMethod,
          p.referenceNumber || '—',
          formatINR(p.amount)
        ])
      });
      return sections;
    }

    if (selectedReport === '13_inventory_movement') {
      sections.push({
        title: 'Inventory Stock Movements',
        headers: ['Date', 'Product', 'Type', 'Qty Change', 'Before', 'After', 'Reason'],
        rows: movements.map((m) => [
          formatDateIN(m.timestamp),
          m.productName,
          m.movementType,
          m.newStock - m.previousStock,
          m.previousStock,
          m.newStock,
          m.reason || '—'
        ])
      });
      return sections;
    }

    if (selectedReport === '14_daily_closing') {
      sections.push({
        title: 'Daily Business Closing Register History',
        headers: ['Date', 'Status', 'Net Revenue', 'Expenses', 'Cash Counted', 'Cash Variance', 'Closed By'],
        rows: closings.map((c) => [
          formatDateIN(c.closingDate),
          c.status,
          formatINR(c.netRevenue),
          formatINR(c.totalExpenses),
          formatINR(c.actualCash),
          formatINR(c.cashDifference, true),
          c.closedBy || '—'
        ])
      });
      return sections;
    }

    // Default comprehensive revenue, cash flow & operations summary
    sections.push({
      title: 'Financial & Operations Summary',
      headers: ['Metric', 'Value'],
      rows: [
        ['Total Gross Revenue', formatINR(reportData?.totalRevenue || 0)],
        ['Gaming Revenue', formatINR(reportData?.gamingRevenue || 0)],
        ['Snacks & Beverages Revenue', formatINR(reportData?.snacksRevenue || 0)],
        ['Offline Store Revenue', formatINR(reportData?.offlineRevenue || 0)],
        ['Refunds Issued', formatINR(reportData?.refunds || 0)],
        ['Operating Expenses', formatINR(pnlData?.totalOperatingExpenses || 0)],
        ['Net Operating Result', formatINR(pnlData?.operatingProfitLoss || 0)],
        ['Total Bookings', reportData?.totalBookings || 0],
        ['Completed Sessions', reportData?.completedBookings || 0],
        ['Cancelled Bookings', reportData?.cancelledBookings || 0],
        ['Average Booking Value', formatINR(reportData?.avgBookingValue || 0)]
      ]
    });

    if (reportData?.revenueByExperience && Object.keys(reportData.revenueByExperience).length > 0) {
      sections.push({
        title: 'Experience-wise Performance',
        headers: ['Experience', 'Sessions', 'Revenue (INR)'],
        rows: Object.entries(reportData.revenueByExperience).map(([exp, val]: [string, any]) => [
          exp,
          val.count || 0,
          formatINR(val.revenue || 0)
        ])
      });
    }

    if (reportData?.revenueByGame && Object.keys(reportData.revenueByGame).length > 0) {
      sections.push({
        title: 'Game Titles Performance',
        headers: ['Game Title', 'Sessions', 'Revenue (INR)'],
        rows: Object.entries(reportData.revenueByGame).map(([gm, val]: [string, any]) => [
          gm,
          val.count || 0,
          formatINR(val.revenue || 0)
        ])
      });
    }

    return sections;
  };

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    const sections = buildSections();
    if (sections.length === 0) return;
    const base = `NitroStation_${selectedReport}_${formatDateIN(startDate)}_to_${formatDateIN(endDate)}`;
    const genBy = currentUserName || 'Administrator';
    if (format === 'pdf') exportToPDF(base, activeReportMeta.name, `Period: ${periodLabel}`, sections, genBy);
    else if (format === 'excel') exportToExcel(base, activeReportMeta.name, `Period: ${periodLabel}`, sections, genBy);
    else exportToCSV(base, activeReportMeta.name, `Period: ${periodLabel}`, sections, genBy);
  };

  const activeSections = buildSections();

  return (
    <div className="space-y-6">
      {/* Top Banner & Export Actions */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <IndianRupee className="w-6 h-6 text-[#b45309]" />
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
              Financial & Management Reports Center
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Generate and export {REPORT_TYPES.length} real-time database reports in PDF, Excel, or CSV (Indian Rupee format, IST).
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={isLoading}
            className="px-3.5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 font-display disabled:opacity-50 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#FACC15]" />
            <span>EXPORT PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={isLoading}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 font-display disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>EXPORT EXCEL</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={isLoading}
            className="px-3.5 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 font-display disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>EXPORT CSV</span>
          </button>
          {canExportAll && <AdminQuickExportMenu currentUserName={currentUserName} variant="banner" />}
        </div>
      </div>

      {/* Report Selector */}
      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
        <div className="space-y-1.5 max-w-xl">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-display">
            Select Report Module ({REPORT_TYPES.length} Available)
          </label>
          <select
            value={selectedReport}
            onChange={(e) => setSelectedReport(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold rounded-xl px-3.5 py-2.5 outline-none focus:ring-1 focus:ring-neutral-900/15 cursor-pointer"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <FinanceDateRangeBar
          preset={preset}
          startDate={startDate}
          endDate={endDate}
          loading={isLoading}
          onChange={({ preset: p, startDate: s, endDate: e }) => {
            setPreset(p);
            setStartDate(s);
            setEndDate(e);
          }}
          onRefresh={loadData}
        />
      </div>

      {/* Report Active View Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 uppercase font-display">
              {activeReportMeta.name}
            </h2>
            <p className="text-xs text-slate-500">
              Reporting period: <span className="text-[#171717] font-semibold">{periodLabel}</span>
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-600 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200 self-start sm:self-center">
            {formatDateIN(new Date().toISOString())}
          </span>
        </div>

        {/* 4 Summary Indicator Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase font-display block mb-1">
              Net Collected Revenue
            </span>
            <span className="text-xl font-semibold text-emerald-800 font-display font-mono">
              {formatINR(pnlData?.netRevenue ?? reportData?.totalRevenue ?? 0)}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase font-display block mb-1">
              Operating Expenses
            </span>
            <span className="text-xl font-semibold text-orange-700 font-display font-mono">
              {formatINR(pnlData?.totalOperatingExpenses ?? 0)}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase font-display block mb-1">
              Net Operating Profit
            </span>
            <span className={`text-xl font-semibold font-display font-mono ${
              (pnlData?.operatingProfitLoss ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}>
              {formatINR(pnlData?.operatingProfitLoss ?? 0)}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase font-display block mb-1">
              Cash / UPI Split
            </span>
            <span className="text-sm font-semibold text-slate-900 font-mono block mt-1">
              {formatINR(pnlData?.cashCollections ?? 0)} / {formatINR(pnlData?.upiCollections ?? 0)}
            </span>
          </div>
        </div>

        {/* Dynamic Report Data Tables matching exact export sections */}
        <div className="space-y-6">
          {activeSections.map((sec, sIdx) => (
            <div key={sIdx} className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 uppercase font-display flex items-center gap-2">
                  <Gamepad2 className="w-3.5 h-3.5 text-[#b45309]" />
                  {sec.title}
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">{sec.rows.length} rows</span>
              </div>
              {sec.rows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No records recorded for this period.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                        {sec.headers.map((h, hIdx) => (
                          <th key={hIdx} className="py-2.5 px-4 font-semibold whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sec.rows.slice(0, 60).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`py-2.5 px-4 whitespace-nowrap ${
                                cIdx === row.length - 1 ? 'font-mono font-semibold text-slate-900' : 'text-slate-700'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
