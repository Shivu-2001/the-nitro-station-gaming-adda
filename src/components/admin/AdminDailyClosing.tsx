import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  IndianRupee,
  Calendar,
  RefreshCw,
  Printer,
  ShieldAlert,
  X,
  Download,
  FileSpreadsheet,
  FileText,
  History
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { DailyClosingRecord, User as StaffUser } from '../../../shared/types';
import { AdminAnalyticsSkeleton } from '../ui/skeleton';
import {
  formatINR,
  formatDateIN,
  formatDateTimeIN,
  getTodayIST,
  exportToCSV,
  exportToExcel,
  exportToPDF,
  ExportTableSection
} from '../../utils/financeExport';

interface AdminDailyClosingProps {
  currentUser: StaffUser;
}

export const AdminDailyClosing: React.FC<AdminDailyClosingProps> = ({ currentUser }) => {
  const [targetDate, setTargetDate] = useState(() => getTodayIST());
  const [closingPreview, setClosingPreview] = useState<DailyClosingRecord | null>(null);
  const [existingRecord, setExistingRecord] = useState<DailyClosingRecord | null>(null);
  const [closingHistory, setClosingHistory] = useState<DailyClosingRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reconciliation Form inputs
  const [openingCashInput, setOpeningCashInput] = useState<string>('0');
  const [actualCashInput, setActualCashInput] = useState<string>('');
  const [cashDiffReason, setCashDiffReason] = useState<string>('');
  const [recordedUpiInput, setRecordedUpiInput] = useState<string>('');
  const [upiDiffReason, setUpiDiffReason] = useState<string>('');
  const [recordedBankInput, setRecordedBankInput] = useState<string>('0');
  const [bankDiffReason, setBankDiffReason] = useState<string>('');
  const [closingNotes, setClosingNotes] = useState<string>('');

  // Reopen Modal state
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState('');

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const permissions = currentUser?.permissions || [];
  const canCreateClosing = permissions.includes('*') || permissions.includes('CREATE_DAILY_CLOSING');
  const canReopenClosing = permissions.includes('*') || permissions.includes('REOPEN_DAILY_CLOSING');

  const loadData = useCallback(async (dateStr: string) => {
    try {
      setIsLoading(true);
      setFeedback(null);
      const [res, histRes] = await Promise.all([
        adminApi.getDailyClosingPreview(dateStr),
        adminApi.getDailyClosingRecords().catch(() => [])
      ]);

      const histList = Array.isArray(histRes) ? histRes : (histRes?.data || []);
      setClosingHistory(histList);

      const payload = res?.data ?? res;
      if (payload && payload.preview) {
        const p: DailyClosingRecord = payload.preview;
        const e: DailyClosingRecord | null = payload.existingRecord || null;
        setClosingPreview(p);
        setExistingRecord(e);

        if (e) {
          setOpeningCashInput(String(e.openingCashBalance ?? p.openingCashBalance ?? 0));
          setActualCashInput(String(e.actualCash));
          setCashDiffReason(e.cashDifferenceReason || '');
          setRecordedUpiInput(String(e.recordedUpi));
          setUpiDiffReason(e.upiDifferenceReason || '');
          setRecordedBankInput(String(e.recordedBank ?? e.expectedBank ?? p.expectedBank ?? 0));
          setBankDiffReason(e.bankDifferenceReason || '');
          setClosingNotes(e.notes || '');
        } else {
          const openCash = Number(p.openingCashBalance || 0);
          setOpeningCashInput(String(openCash));
          setActualCashInput(String(p.expectedCash));
          setCashDiffReason('');
          setRecordedUpiInput(String(p.expectedUpi));
          setUpiDiffReason('');
          setRecordedBankInput(String(p.expectedBank ?? 0));
          setBankDiffReason('');
          setClosingNotes('');
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load closing preview' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(targetDate);
  }, [targetDate, loadData]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED' ||
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'EXPENSE_UPDATED' ||
      event.type === 'CANCELLATION_UPDATED'
    ) {
      loadData(targetDate);
    }
  });

  useEffect(() => {
    if (showReopenModal) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [showReopenModal]);

  const isClosed = existingRecord?.status === 'CLOSED';
  const activeRecord = isClosed && existingRecord ? existingRecord : closingPreview;

  const openingCashVal = Math.max(0, parseFloat(openingCashInput) || 0);
  const cashRefunds = activeRecord?.cashRefunds || 0;
  const upiRefunds = activeRecord?.upiRefunds || 0;

  const expectedCash = isClosed && existingRecord
    ? existingRecord.expectedCash
    : openingCashVal + (closingPreview?.cashCollected || 0) - (closingPreview?.cashExpenses || 0) - cashRefunds;

  const actualCashVal = parseFloat(actualCashInput) || 0;
  const cashDifference = actualCashVal - expectedCash;

  const expectedUpi = activeRecord?.expectedUpi || 0;
  const recordedUpiVal = parseFloat(recordedUpiInput) || 0;
  const upiDifference = recordedUpiVal - expectedUpi;

  const expectedBank = activeRecord?.expectedBank ?? -(activeRecord?.bankExpenses || 0);
  const recordedBankVal = parseFloat(recordedBankInput) || 0;
  const bankDifference = recordedBankVal - expectedBank;

  const buildExportSections = (): ExportTableSection[] => {
    if (!activeRecord) return [];
    return [
      {
        title: '1. Bookings & Operations Summary',
        headers: ['Metric', 'Count / Value'],
        rows: [
          ['Closing Date', formatDateIN(targetDate)],
          ['Status', isClosed ? 'CLOSED & LOCKED' : 'OPEN (PREVIEW)'],
          ['Total Bookings', activeRecord.totalBookings],
          ['Confirmed Bookings', activeRecord.confirmedBookings],
          ['Completed Sessions', activeRecord.completedBookings],
          ['Walk-in Bookings', activeRecord.walkInBookings],
          ['Cancelled / Rejected', activeRecord.cancelledBookings],
          ['No-Show Bookings', activeRecord.noShowBookings],
          ['Snacks Units Sold', activeRecord.snacksSoldQuantity]
        ]
      },
      {
        title: '2. Revenue, Collections & Expenses (INR)',
        headers: ['Particulars', 'Amount (INR)'],
        rows: [
          ['Gaming Revenue', formatINR(activeRecord.gamingRevenue)],
          ['Snack & Beverage Sales', formatINR(activeRecord.snackRevenue)],
          ['Offline / Counter Sales', formatINR(activeRecord.offlineRevenue || 0)],
          ['Other Income', formatINR(activeRecord.otherIncome || 0)],
          ['Gross Revenue', formatINR(activeRecord.grossRevenue)],
          ['Less: Discounts', formatINR(-(activeRecord.discounts || 0))],
          ['Less: Refunds', formatINR(-activeRecord.refunds)],
          ['Net Revenue', formatINR(activeRecord.netRevenue)],
          ['Actual Collections Received', formatINR(activeRecord.actualCollections ?? (activeRecord.cashCollected + activeRecord.upiCollected))],
          ['Cash Expenses (Paid)', formatINR(activeRecord.cashExpenses)],
          ['UPI Expenses (Paid)', formatINR(activeRecord.upiExpenses)],
          ['Bank Transfer Expenses (Paid)', formatINR(activeRecord.bankExpenses || 0)],
          ['Total Paid Expenses', formatINR(activeRecord.totalExpenses)],
          ['Outstanding Unpaid/Pending Bills', `${formatINR(activeRecord.outstandingBillsAmount || 0)} (${activeRecord.outstandingBillsCount || 0} bills)`],
          ['Net Day Operating Result', formatINR(activeRecord.netProfitOrLoss)]
        ]
      },
      {
        title: '3. Cash, UPI & Bank Register Reconciliation (INR)',
        headers: ['Ledger Line', 'Amount (INR)'],
        rows: [
          ['Opening Cash Balance', formatINR(openingCashVal)],
          ['Add: Cash Collections', formatINR(activeRecord.cashCollected)],
          ['Less: Cash Expenses', formatINR(-activeRecord.cashExpenses)],
          ['Less: Cash Refunds', formatINR(-cashRefunds)],
          ['Expected Closing Cash', formatINR(expectedCash)],
          ['Actual Counted Cash', formatINR(actualCashVal)],
          ['Cash Variance (Over / Short)', formatINR(cashDifference, true)],
          ['Expected UPI Settlement', formatINR(expectedUpi)],
          ['Verified UPI Statement Sum', formatINR(recordedUpiVal)],
          ['UPI Variance', formatINR(upiDifference, true)],
          ['Expected Bank Net Movement', formatINR(expectedBank)],
          ['Verified Bank Statement Net', formatINR(recordedBankVal)],
          ['Bank Variance', formatINR(bankDifference, true)]
        ]
      }
    ];
  };

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    const sections = buildExportSections();
    if (sections.length === 0) return;
    const base = `NitroStation_DailyClosing_${targetDate}`;
    const title = `Daily Business Closing & Reconciliation — ${formatDateIN(targetDate)}`;
    const sub = `Status: ${isClosed ? 'CLOSED' : 'OPEN PREVIEW'} | Prepared by ${existingRecord?.closedBy || currentUser.name}`;
    const genBy = currentUser?.fullName || currentUser?.name || currentUser?.username || 'Administrator';
    if (format === 'pdf') exportToPDF(base, title, sub, sections, genBy);
    else if (format === 'excel') exportToExcel(base, title, sub, sections, genBy);
    else exportToCSV(base, title, sub, sections, genBy);
  };

  const handleCloseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingPreview) return;

    if (cashDifference !== 0 && !cashDiffReason.trim()) {
      setFeedback({ type: 'error', text: `Cash discrepancy of ${formatINR(cashDifference, true)}. Please provide an explanatory note.` });
      return;
    }

    if (upiDifference !== 0 && !upiDiffReason.trim()) {
      setFeedback({ type: 'error', text: `UPI discrepancy of ${formatINR(upiDifference, true)}. Please provide an explanatory note.` });
      return;
    }

    if (bankDifference !== 0 && !bankDiffReason.trim()) {
      setFeedback({ type: 'error', text: `Bank transfer discrepancy of ${formatINR(bankDifference, true)}. Please provide an explanatory note.` });
      return;
    }

    try {
      setIsSubmitting(true);
      setFeedback(null);
      const payload = {
        closingDate: targetDate,
        openingCashBalance: openingCashVal,
        actualCash: actualCashVal,
        cashDifferenceReason: cashDiffReason,
        recordedUpi: recordedUpiVal,
        upiDifferenceReason: upiDiffReason,
        recordedBank: recordedBankVal,
        bankDifferenceReason: bankDiffReason,
        notes: closingNotes
      };

      await adminApi.createDailyClosing(payload);
      setFeedback({ type: 'success', text: `Daily closing for ${formatDateIN(targetDate)} saved and locked successfully!` });
      loadData(targetDate);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to complete daily closing' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenReason.trim()) {
      setReopenError('Reopen reason is required');
      return;
    }

    try {
      setIsSubmitting(true);
      setReopenError('');
      await adminApi.reopenDailyClosing(targetDate, reopenReason);
      setShowReopenModal(false);
      setReopenReason('');
      setFeedback({ type: 'success', text: `Business day ${formatDateIN(targetDate)} reopened for adjustments.` });
      loadData(targetDate);
    } catch (err: any) {
      setReopenError(err.message || 'Failed to reopen business day');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with Date, Export & Status */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-xl border ${
            isClosed
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}>
            {isClosed ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
                Daily Business Closing & Reconciliation
              </h1>
              <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-display ${
                isClosed ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              }`}>
                {isClosed ? 'DAY CLOSED' : 'DAY OPEN'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Verify opening cash, collections, refunds, expenses, and lock daily register accounts in INR.
            </p>
          </div>
        </div>

        {/* Date Selector, Export & Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs text-slate-700 font-medium">
            <Calendar className="w-4 h-4 text-[#b45309]" />
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="bg-transparent text-slate-900 font-mono outline-none cursor-pointer text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={!activeRecord}
            className="px-3 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#FACC15]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={!activeRecord}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={!activeRecord}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => loadData(targetDate)}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors border border-slate-200 cursor-pointer"
            title="Refresh calculations"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-xs ${
          feedback.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-800 border-rose-200'
        }`}>
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <AdminAnalyticsSkeleton cardCount={5} />
      ) : !activeRecord ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl shadow-xs">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
          <p className="text-sm text-slate-600">Unable to load daily closing preview.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Day Status Notice */}
          {isClosed ? (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
              <div>
                <h3 className="text-sm font-semibold text-rose-900 uppercase tracking-wide font-display flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                  Business Day {formatDateIN(targetDate)} is CLOSED & LOCKED
                </h3>
                <p className="text-xs text-rose-700 mt-1">
                  Closed by <span className="font-bold">{existingRecord?.closedBy || 'Admin'}</span> on{' '}
                  {existingRecord?.closedAt ? formatDateTimeIN(existingRecord.closedAt) : ''}. Financial edits for this date are locked.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs rounded-xl border border-slate-200 shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-500" />
                  Print
                </button>

                {canReopenClosing && (
                  <button
                    type="button"
                    onClick={() => setShowReopenModal(true)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 font-display cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    REOPEN DAY
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex items-center justify-between shadow-xs">
              <div>
                <h3 className="text-sm font-semibold text-emerald-900 uppercase tracking-wide font-display flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Ready For Daily Business Closing — {formatDateIN(targetDate)}
                </h3>
                <p className="text-xs text-emerald-700 mt-1">
                  Opening cash is carried forward from the previous closed day. Count register cash, verify UPI settlement, and lock the day.
                </p>
              </div>
            </div>
          )}

          {/* 6-Box Operations & Finance Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Box 1: Bookings Summary */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-[#171717] uppercase font-display">1. Bookings Summary</span>
                <span className="text-xs font-bold text-slate-900">{activeRecord.totalBookings} Total</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Confirmed Bookings:</span>
                  <span className="font-bold text-slate-900">{activeRecord.confirmedBookings}</span>
                </div>
                <div className="flex justify-between">
                  <span>Completed Sessions:</span>
                  <span className="font-bold text-[#171717]">{activeRecord.completedBookings}</span>
                </div>
                <div className="flex justify-between">
                  <span>Walk-in Bookings:</span>
                  <span className="font-bold text-slate-900">{activeRecord.walkInBookings}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cancelled / Rejected:</span>
                  <span className="font-bold text-rose-600">{activeRecord.cancelledBookings}</span>
                </div>
                <div className="flex justify-between">
                  <span>No-show Bookings:</span>
                  <span className="font-bold text-amber-600">{activeRecord.noShowBookings}</span>
                </div>
              </div>
            </div>

            {/* Box 2: Revenue Matrix */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-emerald-700 uppercase font-display">2. Revenue Matrix</span>
                <span className="text-xs font-bold text-emerald-700 font-mono">{formatINR(activeRecord.netRevenue)} Net</span>
              </div>
              <div className="space-y-1.5 text-xs font-mono text-slate-600">
                <div className="flex justify-between">
                  <span className="font-sans">Gaming Revenue:</span>
                  <span className="font-bold text-[#171717]">{formatINR(activeRecord.gamingRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Snack Sales:</span>
                  <span className="font-bold text-amber-700">{formatINR(activeRecord.snackRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Offline & Other Income:</span>
                  <span className="font-bold text-[#0F172A]">
                    {formatINR((activeRecord.offlineRevenue || 0) + (activeRecord.otherIncome || 0))}
                  </span>
                </div>
                {(activeRecord.discounts || 0) > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span className="font-sans">Discounts Allowed:</span>
                    <span className="font-bold">({formatINR(activeRecord.discounts || 0)})</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-100 pt-1">
                  <span className="font-sans font-semibold text-slate-900">Gross Revenue:</span>
                  <span className="font-bold text-slate-900">{formatINR(activeRecord.grossRevenue)}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span className="font-sans">Less: Refunds:</span>
                  <span className="font-bold">({formatINR(activeRecord.refunds)})</span>
                </div>
              </div>
            </div>

            {/* Box 3: Payments Collected */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-cyan-700 uppercase font-display">3. Payments & Refunds</span>
                <span className="text-xs font-bold text-cyan-800 font-mono">
                  {formatINR(activeRecord.actualCollections ?? (activeRecord.cashCollected + activeRecord.upiCollected))} In
                </span>
              </div>
              <div className="space-y-1.5 text-xs font-mono text-slate-600">
                <div className="flex justify-between">
                  <span className="font-sans">Actual Collections:</span>
                  <span className="font-bold text-slate-900">
                    {formatINR(activeRecord.actualCollections ?? (activeRecord.cashCollected + activeRecord.upiCollected))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Cash Collected:</span>
                  <span className="font-bold text-emerald-700">{formatINR(activeRecord.cashCollected)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">UPI Collected:</span>
                  <span className="font-bold text-[#171717]">{formatINR(activeRecord.upiCollected)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span className="font-sans">Cash / UPI Refunds:</span>
                  <span className="font-bold">{formatINR(cashRefunds)} / {formatINR(upiRefunds)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Unpaid Balance:</span>
                  <span className="font-bold text-amber-600">{formatINR(activeRecord.unpaidAmount)}</span>
                </div>
              </div>
            </div>

            {/* Box 4: Store Expenses */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-orange-700 uppercase font-display">4. Expenses</span>
                <span className="text-xs font-bold text-orange-700 font-mono">{formatINR(activeRecord.totalExpenses)} Paid</span>
              </div>
              <div className="space-y-1.5 text-xs font-mono text-slate-600">
                <div className="flex justify-between">
                  <span className="font-sans">Cash Expenses:</span>
                  <span className="font-bold text-orange-700">{formatINR(activeRecord.cashExpenses)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">UPI Expenses:</span>
                  <span className="font-bold text-[#171717]">{formatINR(activeRecord.upiExpenses)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Bank Expenses:</span>
                  <span className="font-bold text-slate-700">{formatINR(activeRecord.bankExpenses || 0)}</span>
                </div>
                {(activeRecord.outstandingBillsAmount || 0) > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span className="font-sans">Unpaid/Pending Bills ({activeRecord.outstandingBillsCount || 0}):</span>
                    <span className="font-bold">{formatINR(activeRecord.outstandingBillsAmount || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-100 pt-1">
                  <span className="font-sans font-semibold text-slate-900">Net Day Result:</span>
                  <span className={`font-bold ${activeRecord.netProfitOrLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatINR(activeRecord.netProfitOrLoss)}
                  </span>
                </div>
              </div>
            </div>

            {/* Box 5: Snacks Inventory */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-amber-700 uppercase font-display">5. Inventory</span>
                <span className="text-xs font-bold text-amber-800">{activeRecord.snacksSoldQuantity} Sold</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Units Sold Today:</span>
                  <span className="font-bold text-slate-900">{activeRecord.snacksSoldQuantity}</span>
                </div>
                <div className="flex justify-between">
                  <span>Low Stock Warnings:</span>
                  <span className="font-bold text-amber-600">{activeRecord.lowStockItemsCount} items</span>
                </div>
                <div className="flex justify-between">
                  <span>Out of Stock Products:</span>
                  <span className="font-bold text-rose-600">{activeRecord.outOfStockItemsCount} items</span>
                </div>
              </div>
            </div>

            {/* Box 6: Store Operations */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-[#171717] uppercase font-display">6. Operations</span>
                <span className="text-xs font-bold text-[#171717]">{activeRecord.completedSessionsCount} Sessions</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Active Sessions:</span>
                  <span className="font-bold text-emerald-700">{activeRecord.activeSessionsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Maintenance Tickets:</span>
                  <span className="font-bold text-slate-900">{activeRecord.maintenanceIncidentsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Blocked Time Slots:</span>
                  <span className="font-bold text-slate-700">{activeRecord.blockedTimeSlotsCount}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Cash, UPI & Bank Reconciliation Form */}
          <form onSubmit={handleCloseSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900 uppercase tracking-wide font-display border-b border-slate-200 pb-3 flex items-center gap-2">
              <IndianRupee className="w-5 h-5 text-[#b45309]" />
              Cash, UPI & Bank Register Reconciliation
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {/* Cash Reconciliation */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <h3 className="text-xs font-bold text-emerald-800 uppercase font-display">Cash Register Drawer</h3>
                  <span className="text-[11px] text-slate-600 font-mono font-semibold">Expected: {formatINR(expectedCash)}</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Opening Cash Balance (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    disabled={isClosed}
                    className="w-full bg-white border border-slate-300 text-slate-900 font-mono text-sm px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60"
                    placeholder="Carried forward opening cash..."
                  />
                  <p className="text-[11px] text-slate-500">
                    Formula: Opening ({formatINR(openingCashVal)}) + Cash In ({formatINR(activeRecord.cashCollected)}) − Cash Expenses ({formatINR(activeRecord.cashExpenses)}) − Cash Refunds ({formatINR(cashRefunds)})
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Actual Physical Cash Counted (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    disabled={isClosed}
                    className="w-full bg-white border border-slate-300 text-slate-900 font-mono text-sm px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60"
                    placeholder="Enter cash count..."
                    required
                  />
                </div>

                <div className="flex items-center justify-between text-xs py-2 px-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-600">Cash Over / Short Variance:</span>
                  <span className={`font-mono font-bold ${
                    cashDifference === 0 ? 'text-emerald-700' : cashDifference > 0 ? 'text-cyan-700' : 'text-rose-700'
                  }`}>
                    {formatINR(cashDifference, true)}
                  </span>
                </div>

                {cashDifference !== 0 && (
                  <div className="space-y-1.5 bg-rose-50 p-3 rounded-xl border border-rose-200">
                    <label className="text-xs font-semibold text-rose-800 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Cash Discrepancy Explanation Note (Required)
                    </label>
                    <input
                      type="text"
                      value={cashDiffReason}
                      onChange={(e) => setCashDiffReason(e.target.value)}
                      disabled={isClosed}
                      className="w-full bg-white border border-rose-300 text-slate-900 text-xs px-3 py-2 rounded-lg focus:ring-1 focus:ring-rose-500 outline-none disabled:opacity-60"
                      placeholder="e.g. Petty change variance or counter adjustment..."
                      required
                    />
                  </div>
                )}
              </div>

              {/* UPI Reconciliation */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <h3 className="text-xs font-bold text-[#171717] uppercase font-display">UPI Reconciliation</h3>
                  <span className="text-[11px] text-slate-600 font-mono font-semibold">Expected: {formatINR(expectedUpi)}</span>
                </div>

                <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl p-3 space-y-1 font-mono">
                  <div className="flex justify-between">
                    <span className="font-sans">UPI Collections:</span>
                    <span className="font-bold text-slate-900">{formatINR(activeRecord.upiCollected)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans">Less: UPI Expenses:</span>
                    <span className="font-bold text-orange-700">-{formatINR(activeRecord.upiExpenses)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans">Less: UPI Refunds:</span>
                    <span className="font-bold text-rose-700">-{formatINR(upiRefunds)}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Verified UPI Statement Sum (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordedUpiInput}
                    onChange={(e) => setRecordedUpiInput(e.target.value)}
                    disabled={isClosed}
                    className="w-full bg-white border border-slate-300 text-slate-900 font-mono text-sm px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none disabled:opacity-60"
                    placeholder="Enter verified UPI sum..."
                    required
                  />
                </div>

                <div className="flex items-center justify-between text-xs py-2 px-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-600">UPI Variance:</span>
                  <span className={`font-mono font-bold ${
                    upiDifference === 0 ? 'text-emerald-700' : upiDifference > 0 ? 'text-cyan-700' : 'text-rose-700'
                  }`}>
                    {formatINR(upiDifference, true)}
                  </span>
                </div>

                {upiDifference !== 0 && (
                  <div className="space-y-1.5 bg-rose-50 p-3 rounded-xl border border-rose-200">
                    <label className="text-xs font-semibold text-rose-800 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      UPI Discrepancy Explanation Note (Required)
                    </label>
                    <input
                      type="text"
                      value={upiDiffReason}
                      onChange={(e) => setUpiDiffReason(e.target.value)}
                      disabled={isClosed}
                      className="w-full bg-white border border-rose-300 text-slate-900 text-xs px-3 py-2 rounded-lg focus:ring-1 focus:ring-rose-500 outline-none disabled:opacity-60"
                      placeholder="e.g. Settlement pending T+1 bank cycle..."
                      required
                    />
                  </div>
                )}
              </div>

              {/* Bank Transfer Reconciliation */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4 md:col-span-2 xl:col-span-1">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <h3 className="text-xs font-bold text-slate-800 uppercase font-display">Bank Transfers</h3>
                  <span className="text-[11px] text-slate-600 font-mono font-semibold">Expected: {formatINR(expectedBank)}</span>
                </div>

                <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl p-3 space-y-1 font-mono">
                  <div className="flex justify-between">
                    <span className="font-sans">Bank Expenses Paid:</span>
                    <span className="font-bold text-orange-700">-{formatINR(activeRecord.bankExpenses || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans">Expected Net Bank Flow:</span>
                    <span className="font-bold text-slate-900">{formatINR(expectedBank)}</span>
                  </div>
                  <p className="font-sans text-[10px] text-slate-500 pt-1">
                    Negative value reflects direct NEFT/IMPS/Bank vendor payouts on this business day.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Verified Bank Statement Net (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordedBankInput}
                    onChange={(e) => setRecordedBankInput(e.target.value)}
                    disabled={isClosed}
                    className="w-full bg-white border border-slate-300 text-slate-900 font-mono text-sm px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none disabled:opacity-60"
                    placeholder="Enter verified net bank movement..."
                    required
                  />
                </div>

                <div className="flex items-center justify-between text-xs py-2 px-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-600">Bank Variance:</span>
                  <span className={`font-mono font-bold ${
                    bankDifference === 0 ? 'text-emerald-700' : bankDifference > 0 ? 'text-cyan-700' : 'text-rose-700'
                  }`}>
                    {formatINR(bankDifference, true)}
                  </span>
                </div>

                {bankDifference !== 0 && (
                  <div className="space-y-1.5 bg-rose-50 p-3 rounded-xl border border-rose-200">
                    <label className="text-xs font-semibold text-rose-800 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Bank Discrepancy Explanation Note (Required)
                    </label>
                    <input
                      type="text"
                      value={bankDiffReason}
                      onChange={(e) => setBankDiffReason(e.target.value)}
                      disabled={isClosed}
                      className="w-full bg-white border border-rose-300 text-slate-900 text-xs px-3 py-2 rounded-lg focus:ring-1 focus:ring-rose-500 outline-none disabled:opacity-60"
                      placeholder="e.g. NEFT debit clearing next business day..."
                      required
                    />
                  </div>
                )}
              </div>
            </div>

            {/* General Remarks / Closing Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Daily Closing Remarks & Shift Notes</label>
              <textarea
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                disabled={isClosed}
                rows={2}
                className="w-full bg-white border border-slate-300 text-slate-900 text-xs p-3 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none disabled:opacity-60 resize-none"
                placeholder="Optional notes regarding staff shifts, hardware notes, or walk-in surge..."
              />
            </div>

            {/* Action Buttons */}
            {!isClosed && canCreateClosing && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 uppercase tracking-wider font-display disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {isSubmitting ? 'SAVING CLOSING...' : 'COMPLETE & LOCK DAILY CLOSING'}
                </button>
              </div>
            )}
          </form>

          {/* Historical Closing Reports Ledger */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide font-display flex items-center gap-2">
                <History className="w-4 h-4 text-[#b45309]" />
                Previous Daily Closing Reports ({closingHistory.length})
              </h3>
              <span className="text-[11px] text-slate-500">Click any date to inspect</span>
            </div>

            {closingHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No closed business days recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Net Revenue</th>
                      <th className="py-2.5 px-3 text-right">Expenses</th>
                      <th className="py-2.5 px-3 text-right">Cash Counted</th>
                      <th className="py-2.5 px-3 text-right">Cash Var.</th>
                      <th className="py-2.5 pl-3">Closed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {closingHistory.slice(0, 15).map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => setTargetDate(rec.closingDate)}
                        className={`hover:bg-slate-50 cursor-pointer transition-colors ${
                          rec.closingDate === targetDate ? 'bg-amber-50/50' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                          {formatDateIN(rec.closingDate)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            rec.status === 'CLOSED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">
                          {formatINR(rec.netRevenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-orange-700">
                          {formatINR(rec.totalExpenses)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                          {formatINR(rec.actualCash)}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold ${
                          rec.cashDifference === 0
                            ? 'text-emerald-700'
                            : rec.cashDifference > 0
                            ? 'text-cyan-700'
                            : 'text-rose-700'
                        }`}>
                          {formatINR(rec.cashDifference, true)}
                        </td>
                        <td className="py-2.5 pl-3 text-slate-600 truncate max-w-[140px]">
                          {rec.closedBy || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reopen Day Modal */}
      {showReopenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide font-display flex items-center gap-2">
                <Unlock className="w-5 h-5 text-rose-600" />
                Reopen Business Day ({formatDateIN(targetDate)})
              </h3>
              <button onClick={() => setShowReopenModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Reopening a closed business day allows authorized financial adjustments. All reopening actions are permanently audited with staff ID and reason.
            </p>

            {reopenError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {reopenError}
              </div>
            )}

            <form onSubmit={handleReopenSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Reason For Reopening Day (Mandatory)</label>
                <textarea
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 text-xs p-3 rounded-xl focus:ring-1 focus:ring-rose-500 outline-none resize-none"
                  placeholder="State reason for unlocking financial records for this date..."
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReopenModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-colors font-display uppercase disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'REOPENING...' : 'CONFIRM REOPEN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
