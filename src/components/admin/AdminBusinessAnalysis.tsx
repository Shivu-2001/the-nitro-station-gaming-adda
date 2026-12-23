import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Activity,
  FileText,
  FileSpreadsheet,
  Download,
  RefreshCw,
  History,
  BarChart3,
  Lightbulb,
  Printer,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Minus
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import {
  AutomatedBusinessAnalysisPayload,
  BusinessHealthStatus,
  FinanceDatePreset,
  FinancialPeriodSnapshot,
  FinancialPeriodType,
  GrowthMetric
} from '../../../shared/types';
import {
  formatINR,
  formatDateIN,
  formatDateTimeIN,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF,
  ExportTableSection
} from '../../utils/financeExport';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';

interface AdminBusinessAnalysisProps {
  currentUserName?: string;
}

type AnalysisViewTab = 'overview' | 'graphs' | 'history' | 'report';

const compactINR = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

const STATUS_STYLES: Record<
  BusinessHealthStatus,
  {
    surface: string;
    border: string;
    text: string;
    accentText: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  GREEN: {
    surface: 'bg-emerald-50/70',
    border: 'border-emerald-200',
    text: 'text-emerald-950',
    accentText: 'text-emerald-700',
    icon: CheckCircle2
  },
  RED: {
    surface: 'bg-rose-50/70',
    border: 'border-rose-200',
    text: 'text-rose-950',
    accentText: 'text-rose-700',
    icon: ShieldAlert
  },
  YELLOW: {
    surface: 'bg-amber-50/70',
    border: 'border-amber-200',
    text: 'text-amber-950',
    accentText: 'text-amber-700',
    icon: AlertTriangle
  },
  BLUE: {
    surface: 'bg-sky-50/70',
    border: 'border-sky-200',
    text: 'text-sky-950',
    accentText: 'text-sky-700',
    icon: Activity
  }
};

const GrowthInline: React.FC<{ metric: GrowthMetric; invertGood?: boolean }> = ({
  metric,
  invertGood = false
}) => {
  const isUp = metric.direction === 'up';
  const isDown = metric.direction === 'down';
  const isGood = invertGood ? isDown : isUp;
  const isBad = invertGood ? isUp : isDown;

  const colorClass =
    metric.direction === 'flat'
      ? 'text-slate-500'
      : isGood
      ? 'text-emerald-700'
      : isBad
      ? 'text-rose-700'
      : 'text-slate-600';

  return (
    <span className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-xs font-semibold ${colorClass}`}>
      {isUp && <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />}
      {isDown && <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />}
      {!isUp && !isDown && <Minus className="w-3 h-3 shrink-0" />}
      <span>{metric.displayPercent}</span>
    </span>
  );
};

export const AdminBusinessAnalysis: React.FC<AdminBusinessAnalysisProps> = ({ currentUserName }) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);

  const [activeTab, setActiveTab] = useState<AnalysisViewTab>('overview');
  const [analysis, setAnalysis] = useState<AutomatedBusinessAnalysisPayload | null>(null);
  const [snapshots, setSnapshots] = useState<FinancialPeriodSnapshot[]>([]);
  const [historyFilter, setHistoryFilter] = useState<FinancialPeriodType | 'all'>('all');
  const [includeSuperseded, setIncludeSuperseded] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Recalculation modal state
  const [showRecalcModal, setShowRecalcModal] = useState(false);
  const [recalcReason, setRecalcReason] = useState('');
  const [recalcSubmitting, setRecalcSubmitting] = useState(false);

  const loadAnalysis = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [data, snaps] = await Promise.all([
        adminApi.getBusinessFinancialAnalysis(preset, startDate, endDate),
        adminApi.getFinancialSnapshots(historyFilter, includeSuperseded).catch(() => [])
      ]);
      setAnalysis(data);
      setSnapshots(Array.isArray(snaps) ? snaps : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load automated financial analysis');
    } finally {
      setIsLoading(false);
    }
  }, [preset, startDate, endDate, historyFilter, includeSuperseded]);

  useEffect(() => {
    loadAnalysis();
  }, [loadAnalysis]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'EXPENSE_UPDATED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'CANCELLATION_UPDATED'
    ) {
      loadAnalysis();
    }
  });

  const handleSelectPeriodCard = (cardId: string) => {
    const map: Record<string, FinanceDatePreset> = {
      today: 'today',
      yesterday: 'yesterday',
      weekly: 'last_7_days',
      monthly: 'this_month',
      previous_month: 'previous_month',
      yearly: 'this_year'
    };
    const nextPreset = map[cardId];
    if (!nextPreset) return;
    const resolved = resolveFinanceDatePreset(nextPreset);
    setPreset(nextPreset);
    setStartDate(resolved.startDate);
    setEndDate(resolved.endDate);
  };

  const handleRecalculateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recalcReason.trim().length < 4) {
      setFeedback({ type: 'error', text: 'Please enter a brief audit reason (minimum 4 characters).' });
      return;
    }
    try {
      setRecalcSubmitting(true);
      await adminApi.recalculateFinancialSnapshot({
        preset,
        startDate,
        endDate,
        reason: recalcReason.trim()
      });
      setShowRecalcModal(false);
      setRecalcReason('');
      setFeedback({
        type: 'success',
        text: 'Financial period snapshot recalculated and saved as a new audited version.'
      });
      await loadAnalysis();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Recalculation failed.' });
    } finally {
      setRecalcSubmitting(false);
    }
  };

  const buildReportSections = (): ExportTableSection[] => {
    if (!analysis) return [];
    const { summary, healthStatus, currentPnl, previousPnl, graphs, insights, recommendations } = analysis;
    const rb = currentPnl.revenueBreakdown;
    const oe = currentPnl.operatingExpenses;

    const sections: ExportTableSection[] = [
      {
        title: '1. Executive Business Performance Summary (INR)',
        headers: ['Metric', 'Current Period', 'Previous Period', 'Change / Growth'],
        rows: [
          ['Business Status', healthStatus.label, '—', healthStatus.shortBadge],
          ['Booking Value (Total Booked)', formatINR(summary.bookingValue), formatINR(previousPnl.bookingValue || 0), '—'],
          ['Actual Collections Received', formatINR(summary.actualCollections), formatINR(previousPnl.actualCollections || 0), '—'],
          ['Outstanding Payments (Receivables)', formatINR(summary.outstandingPayments), formatINR(previousPnl.outstandingReceivables || 0), '—'],
          ['Total Gross Income', formatINR(summary.totalGrossIncome), formatINR(previousPnl.grossRevenue), '—'],
          ['Less: Discounts', formatINR(-summary.totalDiscounts), formatINR(-previousPnl.discounts), '—'],
          ['Less: Refunds', formatINR(-summary.totalRefunds), formatINR(-previousPnl.refunds), '—'],
          ['Net Recognised Revenue', formatINR(summary.recognisedNetRevenue), formatINR(previousPnl.netRevenue), summary.revenueGrowth.displayPercent],
          ['Total Applicable Expenses', formatINR(summary.totalExpenses), formatINR(previousPnl.totalAllExpenses || 0), summary.expenseGrowth.displayPercent],
          [
            summary.netProfitOrLoss >= 0 ? 'Net Operating Profit' : 'Net Operating Loss',
            formatINR(summary.netProfitOrLoss),
            formatINR(previousPnl.operatingProfitLoss),
            summary.profitGrowth.displayPercent
          ],
          ['Profit Margin %', `${summary.profitMarginPercent.toFixed(2)}%`, `${previousPnl.operatingMarginPercent.toFixed(2)}%`, '—'],
          [
            'Expense Ratio (% of Revenue)',
            summary.expensePercentage !== null ? `${summary.expensePercentage.toFixed(2)}%` : 'N/A',
            previousPnl.expensePercentage != null ? `${previousPnl.expensePercentage.toFixed(2)}%` : 'N/A',
            '—'
          ]
        ]
      },
      {
        title: '2. Revenue Stream Breakdown (INR)',
        headers: ['Revenue Stream', 'Current Period', 'Previous Period', 'Share %', 'Growth'],
        rows: graphs.experienceRevenue.map((r) => [
          r.label,
          formatINR(r.currentAmount),
          formatINR(r.previousAmount),
          `${r.sharePercent.toFixed(1)}%`,
          r.growth.displayPercent
        ])
      },
      {
        title: '3. Expense Head Breakdown (INR)',
        headers: ['Expense Head', 'Amount (INR)'],
        rows: [
          ['Electricity', formatINR(oe.electricity || 0)],
          ['Internet', formatINR(oe.internet || 0)],
          ['Shop Rent', formatINR(oe.rent || 0)],
          ['Staff Salaries', formatINR(oe.employeeExpenses || 0)],
          ['Snacks Purchases', formatINR(oe.snacksPurchases || 0)],
          ['Beverage Purchases', formatINR(oe.beveragePurchases || 0)],
          ['Repairs', formatINR(oe.repairs || 0)],
          ['Maintenance', formatINR(oe.maintenance || 0)],
          ['Marketing & Advertising', formatINR(oe.marketing || 0)],
          ['Transportation', formatINR(oe.transportation || 0)],
          ['Other Expenses', formatINR(oe.otherExpenses || 0)],
          ['Total Applicable Expenses', formatINR(summary.totalExpenses)]
        ]
      },
      {
        title: '4. Multi-Period Profit & Loss Comparison (INR)',
        headers: ['Period', 'Date Range', 'Net Revenue', 'Total Expenses', 'Net Profit / Loss', 'Margin %', 'Revenue Growth'],
        rows: analysis.multiPeriodPnl.map((p) => [
          p.label,
          `${formatDateIN(p.startDate)} – ${formatDateIN(p.endDate)}`,
          formatINR(p.netRevenue),
          formatINR(p.totalExpenses),
          formatINR(p.operatingProfitLoss),
          `${p.profitMarginPercent.toFixed(1)}%`,
          p.revenueGrowth.displayPercent
        ])
      },
      {
        title: '5. Automated Financial Insights & Recommendations',
        headers: ['Type', 'Finding / Recommendation', 'Details'],
        rows: [
          ...insights.map((i) => [i.category.toUpperCase(), i.headline, i.detail]),
          ...recommendations.map((rec) => ['RECOMMENDATION', rec, 'Action item derived from live database records'])
        ]
      }
    ];

    if (rb) {
      // already captured cleanly in Section 2
    }
    return sections;
  };

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    if (!analysis) return;
    const sections = buildReportSections();
    const base = `NitroStation_BusinessAnalysis_${formatDateIN(startDate)}_to_${formatDateIN(endDate)}`;
    const title = `THE NITRO STATION — BUSINESS PERFORMANCE & GROWTH REPORT`;
    const sub = `Period: ${formatDateIN(startDate)} to ${formatDateIN(endDate)} vs ${formatDateIN(analysis.previousStartDate)} to ${formatDateIN(analysis.previousEndDate)} · Status: ${analysis.healthStatus.label}`;
    const genBy = currentUserName || 'Administrator';
    if (format === 'pdf') exportToPDF(base, title, sub, sections, genBy);
    else if (format === 'excel') exportToExcel(base, title, sub, sections, genBy);
    else exportToCSV(base, title, sub, sections, genBy);
  };

  const statusMeta = analysis ? STATUS_STYLES[analysis.healthStatus.code] : STATUS_STYLES.BLUE;
  const StatusIcon = statusMeta.icon;

  return (
    <div className="space-y-6">
      {/* Header & Primary Export Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display">
            Automated Business Financial Analysis
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Live database P&amp;L analysis, period-over-period growth tracking, automated insights, and versioned financial history in INR (IST).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={!analysis || isLoading}
            className="px-3.5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#FACC15]" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={!analysis || isLoading}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={!analysis || isLoading}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Universal 9-Preset IST Date Filter & Automatic Comparison Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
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
          onRefresh={loadAnalysis}
        />

        {analysis && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-700">
                Active: {formatDateIN(analysis.startDate)} – {formatDateIN(analysis.endDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Comparing against: {formatDateIN(analysis.previousStartDate)} – {formatDateIN(analysis.previousEndDate)}
              </span>
              {analysis.snapshotStatus.latestSnapshot && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Snapshot v{analysis.snapshotStatus.latestSnapshot.version} saved {formatDateTimeIN(analysis.snapshotStatus.latestSnapshot.calculatedAt)}
                  </span>
                </>
              )}
            </div>

            {analysis.snapshotStatus.hasUnderlyingChanges && (
              <button
                type="button"
                onClick={() => setShowRecalcModal(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Underlying records updated — Recalculate snapshot
              </button>
            )}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-5 text-sm text-rose-900 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAnalysis}
            className="px-3 py-1.5 bg-white border border-rose-200 text-rose-800 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && !analysis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse">
              <div className="h-3 w-28 bg-slate-200 rounded" />
              <div className="h-7 w-36 bg-slate-200 rounded" />
              <div className="h-3 w-24 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      )}

      {analysis && (
        <>
          {/* Business Health Status Indicator (Color + Explicit Label + Criteria) */}
          <div className={`rounded-xl border p-5 ${statusMeta.surface} ${statusMeta.border}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <StatusIcon className={`w-6 h-6 mt-0.5 shrink-0 ${statusMeta.accentText}`} />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold tracking-wide uppercase font-display ${statusMeta.accentText}`}>
                      Business Status: {analysis.healthStatus.label}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700">
                      {analysis.healthStatus.shortBadge}
                    </span>
                  </div>
                  <p className={`text-sm font-medium ${statusMeta.text}`}>
                    {analysis.healthStatus.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-1">
                    {analysis.healthStatus.criteria.map((c, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                        <span>{c}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRecalcModal(true)}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap self-start md:self-center cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-slate-500" />
                Save / Recalculate Snapshot
              </button>
            </div>
          </div>

          {/* 4 Primary Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Net Recognised Revenue */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">Net Recognised Revenue</span>
                <GrowthInline metric={analysis.summary.revenueGrowth} />
              </div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatINR(analysis.summary.recognisedNetRevenue)}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Prev: {formatINR(analysis.previousPnl.netRevenue)}
              </div>
            </div>

            {/* Total Applicable Expenses */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">Total Expenses</span>
                <GrowthInline metric={analysis.summary.expenseGrowth} invertGood />
              </div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatINR(analysis.summary.totalExpenses)}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Prev: {formatINR(analysis.previousPnl.totalAllExpenses || 0)}
                {analysis.summary.expensePercentage !== null && ` · ${analysis.summary.expensePercentage.toFixed(1)}% of rev`}
              </div>
            </div>

            {/* Net Operating Profit / Loss */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">
                  {analysis.summary.netProfitOrLoss >= 0 ? 'Net Operating Profit' : 'Net Operating Loss'}
                </span>
                <GrowthInline metric={analysis.summary.profitGrowth} />
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums ${
                  analysis.summary.netProfitOrLoss > 0
                    ? 'text-emerald-700'
                    : analysis.summary.netProfitOrLoss < 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {analysis.summary.netProfitOrLoss < 0
                  ? `-${formatINR(Math.abs(analysis.summary.netProfitOrLoss))}`
                  : formatINR(analysis.summary.netProfitOrLoss)}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Prev: {formatINR(analysis.previousPnl.operatingProfitLoss)}
              </div>
            </div>

            {/* Profit Margin & Expense Ratio */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">Profit Margin</span>
                <span className="font-mono tabular-nums text-slate-600 font-semibold">
                  {analysis.summary.expensePercentage !== null
                    ? `Exp ${analysis.summary.expensePercentage.toFixed(1)}%`
                    : 'Exp N/A'}
                </span>
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums ${
                  analysis.summary.profitMarginPercent > 0
                    ? 'text-emerald-700'
                    : analysis.summary.profitMarginPercent < 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {analysis.summary.profitMarginPercent.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Prev margin: {analysis.previousPnl.operatingMarginPercent.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Accounting Distinction Bar: Booking Value vs Actual Collections vs Outstanding vs Recognised Revenue */}
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="pt-2 sm:pt-0">
                <div className="text-xs text-slate-500">Booking Value</div>
                <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.bookingValue)}
                </div>
              </div>
              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">Actual Collections</div>
                <div className="text-sm font-semibold text-emerald-700 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.actualCollections)}
                </div>
              </div>
              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">Outstanding Receivables</div>
                <div className="text-sm font-semibold text-amber-700 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.outstandingPayments)}
                </div>
              </div>
              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">Gross Income</div>
                <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.totalGrossIncome)}
                </div>
              </div>
              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">Discounts / Refunds</div>
                <div className="text-sm font-semibold text-rose-700 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.totalDiscounts)} / {formatINR(analysis.summary.totalRefunds)}
                </div>
              </div>
              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">Recognised Revenue</div>
                <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatINR(analysis.summary.recognisedNetRevenue)}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive View Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'overview', label: 'Insights & Multi-Period P&L', icon: Lightbulb },
                { id: 'graphs', label: 'Interactive Graphs (7)', icon: BarChart3 },
                { id: 'history', label: `Financial History (${snapshots.length})`, icon: History },
                { id: 'report', label: 'Business Growth Report', icon: FileText }
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ========================================================== */}
          {/* VIEW 1: EXECUTIVE OVERVIEW, MULTI-PERIOD P&L & INSIGHTS    */}
          {/* ========================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Automatic Multi-Period Profit & Loss Scoreboard (6 Periods) */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 font-display">
                      Automatic Multi-Period Profit &amp; Loss Comparison
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live calculations across all 6 reporting periods. Click any row to focus the full analysis on that period.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold">
                        <th className="py-3 px-5">Period</th>
                        <th className="py-3 px-4 text-right">Net Revenue</th>
                        <th className="py-3 px-4 text-right">Total Expenses</th>
                        <th className="py-3 px-4 text-right">Net Profit / Loss</th>
                        <th className="py-3 px-4 text-right">Margin</th>
                        <th className="py-3 px-4 text-right">Rev Growth</th>
                        <th className="py-3 px-5 text-right">Profit Growth</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analysis.multiPeriodPnl.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => handleSelectPeriodCard(p.id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-5">
                            <div className="font-semibold text-slate-900">{p.label}</div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {formatDateIN(p.startDate)}
                              {p.startDate !== p.endDate ? ` – ${formatDateIN(p.endDate)}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                            {formatINR(p.netRevenue)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {formatINR(p.totalExpenses)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                              p.isLoss ? 'text-rose-700' : p.operatingProfitLoss > 0 ? 'text-emerald-700' : 'text-slate-600'
                            }`}
                          >
                            {p.isLoss ? `NET LOSS ${formatINR(Math.abs(p.operatingProfitLoss))}` : formatINR(p.operatingProfitLoss)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {p.profitMarginPercent.toFixed(1)}%
                          </td>
                          <td className="py-3 px-4 text-right">
                            <GrowthInline metric={p.revenueGrowth} />
                          </td>
                          <td className="py-3 px-5 text-right">
                            <GrowthInline metric={p.profitGrowth} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Automated Business Insights + Highlights & Recommendations */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Automated Insights Feed (2 cols) */}
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 font-display">
                        Automated Financial Performance Analysis
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Deterministic findings computed strictly from actual payments, bookings, and expense records.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {analysis.insights.map((ins) => {
                      const toneColor =
                        ins.severity === 'positive'
                          ? 'text-emerald-700'
                          : ins.severity === 'critical'
                          ? 'text-rose-700'
                          : ins.severity === 'warning'
                          ? 'text-amber-700'
                          : 'text-slate-600';
                      const toneLabel =
                        ins.severity === 'positive'
                          ? 'Positive'
                          : ins.severity === 'critical'
                          ? 'Critical'
                          : ins.severity === 'warning'
                          ? 'Attention'
                          : 'Info';

                      return (
                        <div key={ins.id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className={`font-semibold ${toneColor}`}>{toneLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{ins.category}</span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900">{ins.headline}</p>
                            <p className="text-xs text-slate-600 leading-relaxed">{ins.detail}</p>
                          </div>
                          {ins.metricValue && (
                            <span className={`font-mono tabular-nums text-xs font-bold whitespace-nowrap shrink-0 ${toneColor}`}>
                              {ins.metricValue}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Key Highlights & Management Actions (1 col) */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 font-display">
                      Period Highlights
                    </h2>
                    <div className="mt-3 divide-y divide-slate-100 text-xs">
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-500">Highest Expense Category</span>
                        <span className="font-semibold text-slate-900 text-right">
                          {analysis.highlights.highestExpenseCategory
                            ? `${analysis.highlights.highestExpenseCategory.category} (${formatINR(analysis.highlights.highestExpenseCategory.amount)})`
                            : 'None recorded'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-500">Top Revenue Experience</span>
                        <span className="font-semibold text-emerald-700 text-right">
                          {analysis.highlights.topRevenueExperience
                            ? `${analysis.highlights.topRevenueExperience.label} (${formatINR(analysis.highlights.topRevenueExperience.amount)})`
                            : 'None recorded'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-500">Fastest-Growing Expense</span>
                        <span className="font-semibold text-amber-700 text-right">
                          {analysis.highlights.fastestGrowingExpense
                            ? `${analysis.highlights.fastestGrowingExpense.category} (${analysis.highlights.fastestGrowingExpense.growthLabel})`
                            : 'No increases'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-500">Best Month (12M)</span>
                        <span className="font-semibold text-emerald-700 font-mono tabular-nums text-right">
                          {analysis.highlights.bestMonth
                            ? `${analysis.highlights.bestMonth.label} (${formatINR(analysis.highlights.bestMonth.netProfit)})`
                            : '—'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-500">Weakest Month (12M)</span>
                        <span className="font-semibold text-rose-700 font-mono tabular-nums text-right">
                          {analysis.highlights.worstMonth
                            ? `${analysis.highlights.worstMonth.label} (${formatINR(analysis.highlights.worstMonth.netProfit)})`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4">
                    <h3 className="text-sm font-semibold text-slate-900 font-display">
                      Management Recommendations
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-xs text-slate-600 list-disc pl-4">
                      {analysis.recommendations.map((rec, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW 2: ALL 7 INTERACTIVE FINANCIAL GRAPHS                 */}
          {/* ========================================================== */}
          {activeTab === 'graphs' && (
            <div className="space-y-6">
              {/* Row 1: Graph 1 (Income vs Expenses - Bar) & Graph 2 (Monthly P&L - Bar) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* GRAPH 1: Income vs Expenses */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 font-display">
                        01. Income vs Expenses
                      </h3>
                      <p className="text-xs text-slate-500">
                        Period comparison · {formatINR(analysis.summary.recognisedNetRevenue)} revenue vs {formatINR(analysis.summary.totalExpenses)} expenses
                      </p>
                    </div>
                    <GrowthInline metric={analysis.summary.revenueGrowth} />
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analysis.graphs.incomeVsExpenses} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} width={58} />
                        <Tooltip
                          formatter={(val: any, name: any) => [formatINR(Number(val) || 0), String(name)]}
                          contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="revenue" name="Net Revenue (₹)" fill="#0f172a" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses (₹)" fill="#d97706" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* GRAPH 2: Monthly Profit & Loss */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 font-display">
                        02. Monthly Profit &amp; Loss (12 Months)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Positive bars indicate Net Profit · Crimson bars indicate Net Loss
                      </p>
                    </div>
                    <GrowthInline metric={analysis.summary.profitGrowth} />
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analysis.graphs.monthlyGrowthTrends} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} width={58} />
                        <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
                        <Tooltip
                          formatter={(val: any) => [formatINR(Number(val) || 0), Number(val) >= 0 ? 'Net Profit' : 'Net Loss']}
                          contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
                        />
                        <Bar dataKey="netProfit" name="Net Profit / Loss (₹)" radius={[4, 4, 4, 4]}>
                          {analysis.graphs.monthlyGrowthTrends.map((entry, idx) => (
                            <Cell key={idx} fill={entry.netProfit >= 0 ? '#16a34a' : '#dc2626'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 2: Graph 3 (Revenue Growth % - Line) & Graph 4 (Expense Growth % - Line) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* GRAPH 3: Revenue Growth Percentage */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 font-display">
                        03. Revenue Growth Percentage (MoM Trend)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Month-over-month revenue growth % (zero-baseline months omitted cleanly)
                      </p>
                    </div>
                    <GrowthInline metric={analysis.summary.revenueGrowth} />
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analysis.graphs.monthlyGrowthTrends} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} width={52} />
                        <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (!active || !payload || !payload.length) return null;
                            const pt = payload[0].payload;
                            return (
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs shadow-sm space-y-1">
                                <div className="font-semibold text-slate-900">{label}</div>
                                <div className="font-mono tabular-nums text-slate-700">Revenue: {formatINR(pt.revenue)}</div>
                                <div className="font-mono tabular-nums text-slate-500">Prev Month: {formatINR(pt.previousRevenue)}</div>
                                <div className="font-mono tabular-nums font-semibold text-emerald-700">Growth: {pt.revenueGrowthLabel}</div>
                              </div>
                            );
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="revenueGrowthPercent"
                          name="Revenue Growth %"
                          stroke="#16a34a"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#16a34a' }}
                          connectNulls={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* GRAPH 4: Expense Growth Percentage */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 font-display">
                        04. Expense Growth Percentage (MoM Trend)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Tracks monthly expense velocity to flag cost spikes early
                      </p>
                    </div>
                    <GrowthInline metric={analysis.summary.expenseGrowth} invertGood />
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analysis.graphs.monthlyGrowthTrends} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} width={52} />
                        <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (!active || !payload || !payload.length) return null;
                            const pt = payload[0].payload;
                            return (
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs shadow-sm space-y-1">
                                <div className="font-semibold text-slate-900">{label}</div>
                                <div className="font-mono tabular-nums text-slate-700">Expenses: {formatINR(pt.expenses)}</div>
                                <div className="font-mono tabular-nums text-slate-500">Prev Month: {formatINR(pt.previousExpenses)}</div>
                                <div className="font-mono tabular-nums font-semibold text-amber-700">Change: {pt.expenseGrowthLabel}</div>
                              </div>
                            );
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="expenseGrowthPercent"
                          name="Expense Growth %"
                          stroke="#d97706"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#d97706' }}
                          connectNulls={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 3: Graph 5 (Net Profit Growth - Line) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 font-display">
                      05. Net Profit Growth Trajectory (12-Month Trend)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Net operating profit line in ₹ with month-over-month growth % and profit/loss transitions in tooltip
                    </p>
                  </div>
                  <GrowthInline metric={analysis.summary.profitGrowth} />
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analysis.graphs.monthlyGrowthTrends} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} width={60} />
                      <ReferenceLine y={0} stroke="#475569" strokeWidth={1.2} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload || !payload.length) return null;
                          const pt = payload[0].payload;
                          return (
                            <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs shadow-sm space-y-1">
                              <div className="font-semibold text-slate-900">{label}</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {pt.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}: {formatINR(pt.netProfit)}
                              </div>
                              <div className="font-mono tabular-nums text-slate-500">Prev Month: {formatINR(pt.previousNetProfit)}</div>
                              <div className="font-mono tabular-nums text-sky-700 font-semibold">
                                Profit Growth: {pt.profitGrowthLabel}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="netProfit"
                        name="Net Operating Profit (₹)"
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#0284c7' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Row 4: Graph 6 (Category-wise Expenses - Bar) & Graph 7 (Experience-wise Revenue - Bar) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* GRAPH 6: Category-wise Expenses */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 font-display">
                      06. Category-wise Expenses (Current vs Previous)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Side-by-side comparison of active expense heads in ₹
                    </p>
                  </div>
                  {analysis.graphs.categoryExpenses.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                      No active expenses recorded for this period or comparison period.
                    </div>
                  ) : (
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={analysis.graphs.categoryExpenses.slice(0, 8)}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                          <XAxis type="number" tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} />
                          <YAxis type="category" dataKey="category" width={130} tick={{ fontSize: 11, fill: '#334155' }} />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || !payload.length) return null;
                              const item = payload[0].payload;
                              return (
                                <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs shadow-sm space-y-1">
                                  <div className="font-semibold text-slate-900">{item.category}</div>
                                  <div className="font-mono tabular-nums text-slate-800">Current: {formatINR(item.currentAmount)} ({item.sharePercent}%)</div>
                                  <div className="font-mono tabular-nums text-slate-500">Previous: {formatINR(item.previousAmount)}</div>
                                  <div className="font-mono tabular-nums font-semibold text-amber-700">Change: {item.growth.displayPercent}</div>
                                </div>
                              );
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar dataKey="currentAmount" name="Current Period (₹)" fill="#d97706" radius={[0, 4, 4, 0]} />
                          <Bar dataKey="previousAmount" name="Previous Period (₹)" fill="#cbd5e1" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* GRAPH 7: Experience-wise Revenue */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 font-display">
                      07. Experience &amp; Stream Revenue (Current vs Previous)
                    </h3>
                    <p className="text-xs text-slate-500">
                      PS5, Racing Simulator, VR, Walk-In, Snacks, Beverages &amp; Memberships
                    </p>
                  </div>
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analysis.graphs.experienceRevenue}
                        margin={{ top: 8, right: 12, left: 0, bottom: 28 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: '#475569' }}
                          angle={-18}
                          textAnchor="end"
                          interval={0}
                        />
                        <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: '#64748b' }} width={58} />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || !payload.length) return null;
                            const item = payload[0].payload;
                            return (
                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs shadow-sm space-y-1">
                                <div className="font-semibold text-slate-900">{item.label}</div>
                                <div className="font-mono tabular-nums text-emerald-700 font-semibold">Current: {formatINR(item.currentAmount)} ({item.sharePercent}%)</div>
                                <div className="font-mono tabular-nums text-slate-500">Previous: {formatINR(item.previousAmount)}</div>
                                <div className="font-mono tabular-nums text-slate-700">Growth: {item.growth.displayPercent}</div>
                              </div>
                            );
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="currentAmount" name="Current Period (₹)" fill="#0f172a" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="previousAmount" name="Previous Period (₹)" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW 3: AUTOMATIC VERSIONED FINANCIAL HISTORY SNAPSHOTS    */}
          {/* ========================================================== */}
          {activeTab === 'history' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Stored Financial Period History (Immutable Version Ledger)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every stored Daily, Weekly, Monthly, Quarterly, and Yearly calculation is traceable to its underlying transaction hash. Recalculations preserve prior versions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['all', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setHistoryFilter(t)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold capitalize cursor-pointer ${
                          historyFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer ml-1">
                    <input
                      type="checkbox"
                      checked={includeSuperseded}
                      onChange={(e) => setIncludeSuperseded(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show superseded versions
                  </label>
                </div>
              </div>

              {snapshots.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 space-y-3">
                  <p>No stored financial snapshots found for this filter yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowRecalcModal(true)}
                    className="px-3.5 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Capture Snapshot Now
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold">
                        <th className="py-3 px-4">Period &amp; Version</th>
                        <th className="py-3 px-3 text-right">Net Revenue</th>
                        <th className="py-3 px-3 text-right">Expenses</th>
                        <th className="py-3 px-3 text-right">Profit / Loss</th>
                        <th className="py-3 px-3 text-right">Margin</th>
                        <th className="py-3 px-3 text-right">Rev Growth</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Source Trace</th>
                        <th className="py-3 px-4">Calculated At &amp; By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {snapshots.map((snap) => (
                        <tr key={snap.id} className={snap.isLatest ? 'hover:bg-slate-50' : 'bg-slate-50/60 text-slate-500'}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {snap.periodKey}{' '}
                              <span className="font-mono text-[11px] text-slate-500">
                                v{snap.version}{!snap.isLatest ? ' (Superseded)' : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 capitalize">
                              {snap.periodType} · {formatDateIN(snap.startDate)} – {formatDateIN(snap.endDate)}
                            </div>
                            {snap.recalculationReason && (
                              <div className="text-[11px] text-amber-700 mt-0.5">
                                Reason: {snap.recalculationReason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                            {formatINR(snap.netRevenue)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatINR(snap.totalExpenses)}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                              snap.operatingProfitLoss < 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatINR(snap.operatingProfitLoss)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {snap.profitMarginPercent.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-right">
                            <GrowthInline metric={snap.revenueGrowth} />
                          </td>
                          <td className="py-3 px-3 text-xs font-semibold">
                            <span
                              className={
                                snap.businessStatus === 'GREEN'
                                  ? 'text-emerald-700'
                                  : snap.businessStatus === 'RED'
                                  ? 'text-rose-700'
                                  : snap.businessStatus === 'YELLOW'
                                  ? 'text-amber-700'
                                  : 'text-sky-700'
                              }
                            >
                              {snap.businessStatusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600 font-mono tabular-nums">
                            <div>
                              {snap.sourceTrace.paymentCount} pay · {snap.sourceTrace.expenseCount} exp · {snap.sourceTrace.bookingCount} bkg
                            </div>
                            <div className="text-slate-400">#{snap.sourceTrace.sourceHash}</div>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-600">
                            <div className="font-medium text-slate-800">{snap.generatedBy}</div>
                            <div className="font-mono tabular-nums">{formatDateTimeIN(snap.calculatedAt)}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW 4: AUTOMATED BUSINESS GROWTH REPORT (PRINT / EXPORT)  */}
          {/* ========================================================== */}
          {activeTab === 'report' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <div className="text-xs font-semibold text-slate-500 tracking-wide uppercase">
                    THE NITRO STATION – GAMING ADDA
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 font-display mt-1">
                    BUSINESS PERFORMANCE &amp; GROWTH REPORT
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Period: {formatDateIN(analysis.startDate)} to {formatDateIN(analysis.endDate)} · Compared with {formatDateIN(analysis.previousStartDate)} to {formatDateIN(analysis.previousEndDate)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('pdf')}
                    className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#FACC15]" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('excel')}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </button>
                </div>
              </div>

              {/* CA-Style Key Financial Figures */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-2 text-xs">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-200">
                    Statement Summary (INR)
                  </h3>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Total Gross Income</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">{formatINR(analysis.summary.totalGrossIncome)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Less: Discounts &amp; Refunds</span>
                    <span className="font-mono tabular-nums text-rose-700">
                      -{formatINR(analysis.summary.totalDiscounts + analysis.summary.totalRefunds)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-900">Net Recognised Revenue</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">{formatINR(analysis.summary.recognisedNetRevenue)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Total Applicable Expenses</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-800">{formatINR(analysis.summary.totalExpenses)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-200 text-sm">
                    <span className="font-bold text-slate-900">
                      {analysis.summary.netProfitOrLoss >= 0 ? 'Net Operating Profit' : 'Net Operating Loss'}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        analysis.summary.netProfitOrLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatINR(analysis.summary.netProfitOrLoss)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-200">
                    Growth &amp; Efficiency Ratios
                  </h3>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Revenue Growth (vs Prior Period)</span>
                    <GrowthInline metric={analysis.summary.revenueGrowth} />
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Expense Growth (vs Prior Period)</span>
                    <GrowthInline metric={analysis.summary.expenseGrowth} invertGood />
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Profit Growth (vs Prior Period)</span>
                    <GrowthInline metric={analysis.summary.profitGrowth} />
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Operating Profit Margin</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {analysis.summary.profitMarginPercent.toFixed(2)}%
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-600">Expense-to-Revenue Ratio</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {analysis.summary.expensePercentage !== null
                        ? `${analysis.summary.expensePercentage.toFixed(2)}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-200">
                    <span className="font-bold text-slate-900">Business Status</span>
                    <span className={`font-bold ${statusMeta.accentText}`}>{analysis.healthStatus.label}</span>
                  </div>
                </div>
              </div>

              {/* Insights & Recommendations in Report */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2 border-t border-slate-200">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                    Automated Business Insights
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4">
                    {analysis.insights.map((ins) => (
                      <li key={ins.id} className="leading-relaxed">
                        <span className="font-semibold text-slate-900">{ins.headline}.</span> {ins.detail}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                    Management Action Recommendations
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4">
                    {analysis.recommendations.map((rec, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {rec}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>Generated automatically from verified Nitro Station database records (Asia/Kolkata).</span>
                <span className="font-mono tabular-nums">
                  Prepared by {currentUserName || 'Administrator'} · {formatDateTimeIN(analysis.generatedAt)}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Recalculate / Capture Financial Snapshot Modal */}
      {showRecalcModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setShowRecalcModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 font-display">
                Recalculate &amp; Version Financial Snapshot
              </h3>
              <button
                type="button"
                onClick={() => setShowRecalcModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Historical financial summaries are never silently overwritten. Saving a recalculation for{' '}
              <span className="font-semibold text-slate-900">
                {formatDateIN(startDate)} – {formatDateIN(endDate)}
              </span>{' '}
              preserves the prior version and logs your audit reason permanently.
            </p>

            <form onSubmit={handleRecalculateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Audit Reason (Required)
                </label>
                <textarea
                  value={recalcReason}
                  onChange={(e) => setRecalcReason(e.target.value)}
                  rows={3}
                  required
                  placeholder="e.g. Incorporated verified electricity bill and late UPI settlement..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-xs text-slate-900 outline-none focus:border-slate-900 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRecalcModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recalcSubmitting}
                  className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {recalcSubmitting ? 'Saving...' : 'Confirm & Save Version'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
