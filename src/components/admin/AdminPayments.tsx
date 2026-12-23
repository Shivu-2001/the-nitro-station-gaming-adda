import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IndianRupee,
  Plus,
  RotateCcw,
  Search,
  RefreshCw,
  Download,
  FileSpreadsheet,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Smartphone,
  Clock,
  ArrowLeftRight,
  Landmark
} from 'lucide-react';
import { Booking, PaymentRecord } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  getTodayIST
} from '../../utils/financeExport';
import { useLockBodyScroll } from '../../utils/adminScrollLock';
import { AdminTableSkeleton } from '../ui/skeleton';
import { AdminTransactions } from './AdminTransactions';

interface AdminPaymentsProps {
  bookings: Booking[];
  userPermissions: string[];
  currentUserName?: string;
  initialSubTab?: 'payments' | 'transactions';
  onRefreshGlobal: () => void;
}

export const AdminPayments: React.FC<AdminPaymentsProps> = ({
  bookings,
  userPermissions,
  currentUserName,
  initialSubTab = 'payments',
  onRefreshGlobal
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'payments' | 'transactions'>(initialSubTab);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday' | 'this_month' | 'custom'>('all');
  const [fromDate, setFromDate] = useState(getTodayIST());
  const [toDate, setToDate] = useState(getTodayIST());
  const [methodFilter, setMethodFilter] = useState<'all' | 'cash' | 'upi' | 'bank'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'collections' | 'refunds' | 'other_income'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incomeForm, setIncomeForm] = useState({
    date: getTodayIST(),
    category: 'Tournament Entry',
    description: '',
    amount: '',
    paymentMethod: 'upi' as 'cash' | 'upi' | 'bank',
    referenceNumber: '',
    customerName: ''
  });

  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundForm, setRefundForm] = useState({
    bookingId: '',
    refundAmount: '',
    paymentMethod: 'upi' as 'cash' | 'upi' | 'bank',
    referenceNumber: '',
    reason: ''
  });

  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canManage = userPermissions.includes('*') || userPermissions.includes('MANAGE_PAYMENTS');
  const anyModalOpen = showIncomeModal || showRefundModal;

  useLockBodyScroll(anyModalOpen);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setShowIncomeModal(false);
        setShowRefundModal(false);
        setModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, submitting]);

  const loadPayments = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getPayments({
        dateFilter: dateFilter !== 'all' && dateFilter !== 'custom' ? dateFilter : undefined,
        fromDate: dateFilter === 'custom' && fromDate ? fromDate : undefined,
        toDate: dateFilter === 'custom' && toDate ? toDate : undefined,
        paymentMethod: methodFilter !== 'all' ? methodFilter : undefined
      });
      setPayments(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load payments ledger.' });
    } finally {
      setIsLoading(false);
    }
  }, [dateFilter, fromDate, toDate, methodFilter]);

  useEffect(() => {
    if (activeSubTab === 'payments') {
      loadPayments();
    }
  }, [loadPayments, activeSubTab]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'PAYMENT_UPDATED' ||
      event.type === 'OFFLINE_REVENUE_UPDATED' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'CANCELLATION_UPDATED'
    ) {
      loadPayments();
    }
  });

  const entryCounts = useMemo(() => {
    let collections = 0;
    let refunds = 0;
    let otherIncome = 0;
    payments.forEach((p) => {
      const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
      const isOther = p.entryType === 'other_income';
      if (isRefund) refunds += 1;
      else collections += 1;
      if (isOther) otherIncome += 1;
    });
    return {
      all: payments.length,
      collections,
      refunds,
      other_income: otherIncome
    };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
      const isOther = p.entryType === 'other_income';
      if (typeFilter === 'refunds' && !isRefund) return false;
      if (typeFilter === 'other_income' && !isOther) return false;
      if (typeFilter === 'collections' && isRefund) return false;

      if (q) {
        const hit =
          (p.bookingCode || '').toLowerCase().includes(q) ||
          (p.customerName || '').toLowerCase().includes(q) ||
          (p.customerPhone || '').includes(q) ||
          (p.referenceNumber || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.notes || '').toLowerCase().includes(q) ||
          (p.recordedBy || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [payments, typeFilter, searchQuery]);

  const summary = useMemo(() => {
    let cashIn = 0;
    let upiIn = 0;
    let bankIn = 0;
    let cashCount = 0;
    let upiCount = 0;
    let bankCount = 0;
    let refunds = 0;
    let refundCount = 0;
    let otherIncome = 0;
    let walkInRevenue = 0;
    let bookingRevenue = 0;

    filteredPayments.forEach((p) => {
      const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
      if (isRefund) {
        refunds += p.amount || 0;
        refundCount += 1;
      } else {
        if (p.paymentMethod === 'cash') {
          cashIn += p.amount || 0;
          cashCount += 1;
        } else if (p.paymentMethod === 'bank') {
          bankIn += p.amount || 0;
          bankCount += 1;
        } else {
          upiIn += p.amount || 0;
          upiCount += 1;
        }

        if (p.entryType === 'other_income') otherIncome += p.amount || 0;
        else if ((p.bookingSource || '').toLowerCase().includes('walk')) walkInRevenue += p.amount || 0;
        else bookingRevenue += p.amount || 0;
      }
    });

    const activeUnpaidBookings = bookings.filter((b) => {
      if (['Cancelled', 'Rejected', 'Expired', 'No-show'].includes(b.status)) return false;
      if (b.paymentStatus === 'paid' || b.paymentStatus === 'refunded') return false;
      return Math.max(0, (b.pricing?.grandTotal || 0) - (b.amountPaid || 0)) > 0;
    });

    const pendingReceivables = activeUnpaidBookings.reduce(
      (sum, b) => sum + Math.max(0, (b.pricing?.grandTotal || 0) - (b.amountPaid || 0)),
      0
    );

    const totalCollected = cashIn + upiIn + bankIn;
    return {
      cashIn,
      upiIn,
      bankIn,
      cashCount,
      upiCount,
      bankCount,
      collectionCount: cashCount + upiCount + bankCount,
      totalCollected,
      refunds,
      refundCount,
      netCollections: Math.max(0, totalCollected - refunds),
      otherIncome,
      walkInRevenue,
      bookingRevenue,
      pendingReceivables,
      pendingCount: activeUnpaidBookings.length
    };
  }, [filteredPayments, bookings]);

  const refundableBookings = useMemo(
    () => bookings.filter((b) => (b.amountPaid || 0) > 0),
    [bookings]
  );

  const openIncomeModal = () => {
    setModalError(null);
    setIncomeForm({
      date: getTodayIST(),
      category: 'Tournament Entry',
      description: '',
      amount: '',
      paymentMethod: 'upi',
      referenceNumber: '',
      customerName: ''
    });
    setShowIncomeModal(true);
  };

  const openRefundModal = () => {
    setModalError(null);
    setRefundForm({
      bookingId: '',
      refundAmount: '',
      paymentMethod: 'upi',
      referenceNumber: '',
      reason: ''
    });
    setShowRefundModal(true);
  };

  const handleRecordOtherIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(incomeForm.amount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setModalError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (!incomeForm.description.trim()) {
      setModalError('Please enter a short description.');
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      setFeedback(null);
      await adminApi.recordOtherIncome({
        date: incomeForm.date,
        category: incomeForm.category,
        description: incomeForm.description.trim(),
        amount: numericAmt,
        paymentMethod: incomeForm.paymentMethod,
        referenceNumber: incomeForm.referenceNumber.trim() || undefined,
        customerName: incomeForm.customerName.trim() || undefined
      });
      setShowIncomeModal(false);
      setFeedback({ type: 'success', text: 'Other income recorded and added to ledger.' });
      await loadPayments();
      onRefreshGlobal();
    } catch (err: any) {
      setModalError(err.message || 'Failed to record income.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(refundForm.refundAmount);
    if (!refundForm.bookingId) {
      setModalError('Select a paid booking to refund.');
      return;
    }
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setModalError('Enter a valid refund amount greater than ₹0.');
      return;
    }
    if (!refundForm.reason.trim()) {
      setModalError('Refund reason is required for the audit log.');
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      setFeedback(null);
      await adminApi.recordRefund({
        bookingId: refundForm.bookingId,
        refundAmount: numericAmt,
        paymentMethod: refundForm.paymentMethod,
        referenceNumber: refundForm.referenceNumber.trim() || undefined,
        reason: refundForm.reason.trim()
      });
      setShowRefundModal(false);
      setFeedback({ type: 'success', text: 'Refund processed and logged in audit trail.' });
      await loadPayments();
      onRefreshGlobal();
    } catch (err: any) {
      setModalError(err.message || 'Failed to record refund.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildExportSections = () => [
    {
      title: 'Collection & Refund Summary',
      headers: ['Metric', 'Count', 'Amount (INR)'],
      rows: [
        ['Cash Collections', summary.cashCount, formatINR(summary.cashIn)],
        ['UPI Collections', summary.upiCount, formatINR(summary.upiIn)],
        ['Bank Transfer Collections', summary.bankCount, formatINR(summary.bankIn)],
        ['Gross Collections', summary.collectionCount, formatINR(summary.totalCollected)],
        ['Refunds Issued', summary.refundCount, formatINR(summary.refunds)],
        ['Net Collections', summary.collectionCount, formatINR(summary.netCollections)],
        ['Outstanding Receivables (Pending)', summary.pendingCount, formatINR(summary.pendingReceivables)]
      ]
    },
    {
      title: 'Transaction Ledger',
      headers: ['Date & Time', 'Ref / Code', 'Type', 'Customer / Party', 'Method', 'Amount (INR)', 'Recorded By'],
      rows: filteredPayments.map((p) => {
        const isRef = p.paymentStatus === 'refunded' || p.entryType === 'refund';
        return [
          formatDateTimeIN(p.recordedAt),
          p.referenceNumber || p.bookingCode,
          isRef ? 'Refund' : p.entryType === 'other_income' ? p.category || 'Other Income' : p.category || 'Booking Payment',
          p.customerName || p.bookingCode,
          p.paymentMethod.toUpperCase(),
          isRef ? `-${formatINR(p.amount)}` : formatINR(p.amount),
          p.recordedBy
        ];
      })
    }
  ];

  const dateFilterLabel =
    dateFilter === 'custom'
      ? `${fromDate ? formatDateIN(fromDate) : 'Start'} to ${toDate ? formatDateIN(toDate) : 'End'}`
      : dateFilter === 'today'
      ? `Today (${formatDateIN(getTodayIST())})`
      : dateFilter === 'yesterday'
      ? 'Yesterday'
      : dateFilter === 'this_month'
      ? 'This Month (IST)'
      : 'All Dates';

  return (
    <div className="space-y-5">
      {/* Top Header + Mode Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IndianRupee className="w-5 h-5 text-[#B45309] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Income &amp; Payments
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Manage booking collections, other income, refunds, and your complete unified cashflow ledger.
            </p>
          </div>

          {activeSubTab === 'payments' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
              {canManage && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openIncomeModal}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Add Other Income</span>
                  </button>
                  <button
                    type="button"
                    onClick={openRefundModal}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Record Refund</span>
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 sm:pl-2 sm:border-l sm:border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    exportToPDF('NitroStation_Payments_Ledger', 'Payments & Refunds Ledger', `Filter: ${dateFilterLabel}`, buildExportSections())
                  }
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToExcel('NitroStation_Payments_Ledger', 'Payments & Refunds Ledger', `Filter: ${dateFilterLabel}`, buildExportSections())
                  }
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToCSV('NitroStation_Payments_Ledger', 'Payments & Refunds Ledger', `Filter: ${dateFilterLabel}`, buildExportSections())
                  }
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>CSV</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sub-Tabs Bar */}
        <div className="px-4 sm:px-6 border-t border-slate-100 bg-slate-50/50 flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveSubTab('payments')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'payments'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <IndianRupee className="w-4 h-4" />
            <span>Collections &amp; Refunds</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 font-mono text-[11px] tabular-nums text-slate-700">
              {payments.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('transactions')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'transactions'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>All Transactions Ledger</span>
          </button>
        </div>
      </div>

      {activeSubTab === 'transactions' ? (
        <AdminTransactions currentUserName={currentUserName} embedded />
      ) : (
        <>
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Balanced Responsive Summary KPIs: Verified Collections vs Separate Pending/Refunds */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="bg-white rounded-xl p-4 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span>Net Collections</span>
                <IndianRupee className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-2 truncate">
                {formatINR(summary.netCollections)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {summary.collectionCount} inflow{summary.collectionCount === 1 ? '' : 's'} minus refunds
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span>Cash Received</span>
                <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-2 truncate">
                {formatINR(summary.cashIn)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {summary.cashCount} cash txn{summary.cashCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span>UPI Received</span>
                <Smartphone className="w-4 h-4 text-sky-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-sky-700 mt-2 truncate">
                {formatINR(summary.upiIn)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {summary.upiCount} UPI txn{summary.upiCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span>Bank Transfer</span>
                <Landmark className="w-4 h-4 text-indigo-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-indigo-700 mt-2 truncate">
                {formatINR(summary.bankIn)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {summary.bankCount} bank txn{summary.bankCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="bg-rose-50/40 rounded-xl p-4 border border-rose-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-rose-700">
                <span>Refunds Issued</span>
                <RotateCcw className="w-4 h-4 text-rose-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-2 truncate">
                {formatINR(summary.refunds)}
              </p>
              <p className="text-[11px] text-rose-600 mt-1 tabular-nums">
                {summary.refundCount} refund{summary.refundCount === 1 ? '' : 's'} issued
              </p>
            </div>

            <div className="bg-amber-50/40 rounded-xl p-4 border border-amber-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-800">
                <span>Pending Payments</span>
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-amber-800 mt-2 truncate">
                {formatINR(summary.pendingReceivables)}
              </p>
              <p className="text-[11px] text-amber-700 mt-1 tabular-nums">
                {summary.pendingCount} unpaid booking{summary.pendingCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Clean Two-Row Responsive Filter Bar */}
          <div className="bg-white rounded-xl p-3.5 sm:p-4 border border-slate-200 space-y-3">
            {/* Row 1: Scrollable Entry Type Tabs + Refresh */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto no-scrollbar max-w-full">
                {(['all', 'collections', 'refunds', 'other_income'] as const).map((t) => {
                  const label =
                    t === 'all'
                      ? 'All Entries'
                      : t === 'collections'
                      ? 'Collections'
                      : t === 'refunds'
                      ? 'Refunds'
                      : 'Other Income';
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        typeFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {entryCounts[t]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={loadPayments}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer shrink-0"
                title="Refresh payments"
                aria-label="Refresh payments"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Row 2: Search + Method + Date Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
              <div className="relative sm:col-span-2 lg:col-span-5">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search booking code, customer, phone, ref, note..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="lg:col-span-3">
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as any)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
                >
                  <option value="all">All Payment Methods</option>
                  <option value="cash">Cash Only</option>
                  <option value="upi">UPI Only</option>
                  <option value="bank">Bank Transfer Only</option>
                </select>
              </div>

              <div className="lg:col-span-4">
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as any)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today (IST)</option>
                  <option value="yesterday">Yesterday (IST)</option>
                  <option value="this_month">This Month (IST)</option>
                  <option value="custom">Custom Date Range</option>
                </select>
              </div>

              {dateFilter === 'custom' && (
                <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs font-medium text-slate-500">Range:</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-800"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-800"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Ledger Table (Desktop) + Clean Stacked List (Mobile) */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {isLoading ? (
              <div className="p-4">
                <AdminTableSkeleton />
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <IndianRupee className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">No payment transactions match this filter</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Booking payments, QR check-in settlements, refunds, and other income entries appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card View */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredPayments.map((p) => {
                    const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
                    return (
                      <div key={p.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {isRefund ? 'Refund' : p.category || 'Booking Payment'}
                              {p.customerName ? ` — ${p.customerName}` : ''}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {p.bookingCode}
                              {p.referenceNumber ? ` • Ref: ${p.referenceNumber}` : ''}
                            </p>
                          </div>
                          <p
                            className={`text-sm font-bold font-mono tabular-nums whitespace-nowrap shrink-0 ${
                              isRefund ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {isRefund ? `-${formatINR(p.amount)}` : `+${formatINR(p.amount)}`}
                          </p>
                        </div>
                        {p.notes && <p className="text-xs text-slate-500 line-clamp-2">{p.notes}</p>}
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span className="font-mono tabular-nums">{formatDateTimeIN(p.recordedAt)}</span>
                          <span className="font-semibold uppercase text-slate-700">
                            {p.paymentMethod} • {p.recordedBy}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="px-4 py-3">Date &amp; Time (IST)</th>
                        <th className="px-4 py-3">Booking / Reference</th>
                        <th className="px-4 py-3">Category &amp; Party</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredPayments.map((p) => {
                        const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {formatDateTimeIN(p.recordedAt)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-mono font-semibold text-slate-900">{p.bookingCode}</p>
                              {p.referenceNumber && (
                                <p className="text-[11px] font-mono text-slate-500">Ref: {p.referenceNumber}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 min-w-[200px]">
                              <p className="font-semibold text-slate-800">
                                {isRefund ? 'Refund' : p.category || 'Booking Payment'}
                                {p.customerName ? ` — ${p.customerName}` : ''}
                              </p>
                              {p.notes && <p className="text-[11px] text-slate-500 truncate max-w-sm">{p.notes}</p>}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                                {p.paymentMethod}
                              </span>
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                isRefund ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {isRefund ? `-${formatINR(p.amount)}` : `+${formatINR(p.amount)}`}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.recordedBy}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Modal: Record Other Income */}
      {showIncomeModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !submitting && setShowIncomeModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
              <h3 className="text-base font-bold text-slate-900">Record Other Income</h3>
              <button
                type="button"
                onClick={() => setShowIncomeModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordOtherIncome} className="p-5 space-y-3.5 overflow-y-auto">
              {modalError && (
                <div className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700 flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Date (IST) *</label>
                  <input
                    type="date"
                    required
                    value={incomeForm.date}
                    onChange={(e) => setIncomeForm({ ...incomeForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Category *</label>
                  <select
                    value={incomeForm.category}
                    onChange={(e) => setIncomeForm({ ...incomeForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="Tournament Entry">Tournament Entry</option>
                    <option value="Private Party / Event">Private Party / Event</option>
                    <option value="Counter Snack Sale">Counter Snack Sale</option>
                    <option value="Merchandise / Accessories">Merchandise / Accessories</option>
                    <option value="Other Income">Other Income</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="e.g. 1500"
                    value={incomeForm.amount}
                    onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Payment Method *</label>
                  <select
                    value={incomeForm.paymentMethod}
                    onChange={(e) => setIncomeForm({ ...incomeForm, paymentMethod: e.target.value as 'cash' | 'upi' | 'bank' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Weekend FIFA Tournament Entry Fees (10 players)"
                  value={incomeForm.description}
                  onChange={(e) => setIncomeForm({ ...incomeForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Reference ID (Optional)</label>
                  <input
                    type="text"
                    placeholder="UTR / Receipt No."
                    value={incomeForm.referenceNumber}
                    onChange={(e) => setIncomeForm({ ...incomeForm, referenceNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Party / Name</label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={incomeForm.customerName}
                    onChange={(e) => setIncomeForm({ ...incomeForm, customerName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowIncomeModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Income'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Refund */}
      {showRefundModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !submitting && setShowRefundModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
              <h3 className="text-base font-bold text-slate-900">Record Customer Refund</h3>
              <button
                type="button"
                onClick={() => setShowRefundModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordRefund} className="p-5 space-y-3.5 overflow-y-auto">
              {modalError && (
                <div className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700 flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Select Paid Booking *</label>
                <select
                  required
                  value={refundForm.bookingId}
                  onChange={(e) => {
                    const bk = refundableBookings.find((b) => b.id === e.target.value);
                    setRefundForm({
                      ...refundForm,
                      bookingId: e.target.value,
                      refundAmount: bk ? String(bk.amountPaid || 0) : ''
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="">Choose a booking...</option>
                  {refundableBookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingCode} — {b.customerName} (Paid: {formatINR(b.amountPaid)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Refund Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={refundForm.refundAmount}
                    onChange={(e) => setRefundForm({ ...refundForm, refundAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Refund Mode *</label>
                  <select
                    value={refundForm.paymentMethod}
                    onChange={(e) => setRefundForm({ ...refundForm, paymentMethod: e.target.value as 'cash' | 'upi' | 'bank' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Refund Reference ID (Optional)</label>
                <input
                  type="text"
                  placeholder="UPI UTR or voucher number"
                  value={refundForm.referenceNumber}
                  onChange={(e) => setRefundForm({ ...refundForm, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Refund Reason (Mandatory) *</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Reason for audit trail..."
                  value={refundForm.reason}
                  onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRefundModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Processing...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
