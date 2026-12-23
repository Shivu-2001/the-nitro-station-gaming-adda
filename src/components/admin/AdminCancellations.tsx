import React, { useState, useEffect, useCallback } from 'react';
import {
  Ban,
  CheckCircle2,
  XCircle,
  RefreshCw,
  IndianRupee,
  Phone,
  Calendar,
  AlertCircle,
  X,
  RotateCcw
} from 'lucide-react';
import { Booking, User as StaffUser } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/financeExport';

interface AdminCancellationsProps {
  currentUser?: StaffUser;
  onPendingCountChange?: (count: number) => void;
  onRefreshAll?: () => void;
}

const isActionableBooking = (b: Booking) => {
  const req = b.cancellationRequest;
  return (
    b.status === 'Cancellation Requested' ||
    req?.status === 'pending' ||
    (b.status === 'Cancelled' && req?.refundStatus === 'pending_review')
  );
};

export const AdminCancellations: React.FC<AdminCancellationsProps> = ({
  onPendingCountChange,
  onRefreshAll
}) => {
  const [requests, setRequests] = useState<Booking[]>([]);
  const [filterStatus, setFilterStatus] = useState<'pending' | 'all'>('pending');
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Review / Refund modal state
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject' | 'refund_only'>('approve');
  const [refundAmount, setRefundAmount] = useState<string>('0');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'upi' | 'bank'>('upi');
  const [refundReference, setRefundReference] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getCancellationRequests();
      const list = Array.isArray(data) ? data : [];
      setRequests(list);
      const pendingCount = list.filter(isActionableBooking).length;
      onPendingCountChange?.(pendingCount);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load cancellation requests' });
    } finally {
      setIsLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'CANCELLATION_UPDATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'BOOKING_CANCELLED'
    ) {
      loadRequests();
    }
  });

  const openReviewModal = (booking: Booking, mode: 'approve' | 'reject' | 'refund_only') => {
    setReviewBooking(booking);
    setReviewMode(mode);
    const defaultRefund =
      booking.paymentStatus === 'paid'
        ? booking.pricing.grandTotal
        : booking.amountPaid || 0;
    setRefundAmount(mode === 'reject' ? '0' : String(defaultRefund));
    setRefundMethod(booking.paymentMethod === 'cash' ? 'cash' : 'upi');
    setRefundReference('');
    setReviewNotes('');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBooking) return;
    const apiDecision: 'approve' | 'reject' = reviewMode === 'reject' ? 'reject' : 'approve';
    try {
      setIsSubmitting(true);
      setFeedback(null);
      await adminApi.reviewCancellationRequest(reviewBooking.id, {
        decision: apiDecision,
        reviewNotes: reviewNotes.trim() || undefined,
        refundAmount: apiDecision === 'approve' ? Math.max(0, Number(refundAmount) || 0) : undefined,
        refundMethod: apiDecision === 'approve' ? refundMethod : undefined,
        refundReference:
          apiDecision === 'approve' && refundReference.trim() ? refundReference.trim() : undefined
      });
      setFeedback({
        type: 'success',
        text:
          reviewMode === 'refund_only'
            ? `Refund review recorded for ${reviewBooking.bookingCode}${Number(refundAmount) > 0 ? ` (${formatINR(Number(refundAmount))} via ${refundMethod.toUpperCase()})` : ' (no refund issued)'}.`
            : reviewMode === 'approve'
            ? `Cancellation approved for ${reviewBooking.bookingCode}. Slot released${Number(refundAmount) > 0 ? ` and ${formatINR(Number(refundAmount))} refund recorded.` : '.'}`
            : `Cancellation request rejected for ${reviewBooking.bookingCode}. Booking restored.`
      });
      setReviewBooking(null);
      loadRequests();
      onRefreshAll?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to process cancellation request' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingList = requests.filter(isActionableBooking);
  const displayed = filterStatus === 'pending' ? pendingList : requests;

  const getRefundBadge = (b: Booking) => {
    const req = b.cancellationRequest;
    const paid = b.paymentStatus === 'paid' ? b.pricing.grandTotal : b.amountPaid || 0;
    const refundStatus =
      req?.refundStatus ||
      (req?.refundAmount && req.refundAmount > 0
        ? 'refunded'
        : paid > 0 && b.status === 'Cancelled'
        ? 'pending_review'
        : 'not_applicable');

    if (refundStatus === 'pending_review') {
      return { label: 'Refund Pending Review', className: 'bg-amber-100 text-amber-800 border border-amber-200' };
    }
    if (refundStatus === 'refunded') {
      return { label: 'Refunded', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200' };
    }
    return { label: 'Refund N/A', className: 'bg-slate-100 text-slate-600 border border-slate-200' };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Ban className="w-6 h-6 text-rose-600" />
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
              Cancellation &amp; Refund Queue
            </h1>
            {pendingList.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold tabular-nums">
                {pendingList.length} Action Needed
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Eligible pre-check-in cancellations are processed automatically. Review pending requests and record verified Cash, UPI, or Bank refunds here.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setFilterStatus('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                filterStatus === 'pending' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Pending ({pendingList.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                filterStatus === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All History ({requests.length})
            </button>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl border border-slate-200 cursor-pointer"
            title="Refresh"
            aria-label="Refresh cancellation queue"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer" aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
          Loading cancellation records...
        </div>
      ) : displayed.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            {filterStatus === 'pending' ? 'No pending cancellations or refund reviews' : 'No cancellation history yet'}
          </p>
          <p className="text-xs text-slate-500">
            Customer auto-cancellations and refund requests appear here in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map((b) => {
            const req = b.cancellationRequest;
            const isPendingRequest = b.status === 'Cancellation Requested' || req?.status === 'pending';
            const isAutoCancelled = req?.cancellationSource === 'customer_auto' || req?.autoCancelled === true;
            const needsRefundReview = b.status === 'Cancelled' && req?.refundStatus === 'pending_review';
            const paid = b.paymentStatus === 'paid' ? b.pricing.grandTotal : b.amountPaid || 0;
            const refundBadge = getRefundBadge(b);

            return (
              <div
                key={b.id}
                className={`bg-white border rounded-2xl p-5 shadow-xs transition-colors ${
                  isPendingRequest || needsRefundReview
                    ? 'border-amber-300 ring-1 ring-amber-200/60'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-slate-900 text-[#FACC15]">
                        {b.bookingCode}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          isPendingRequest
                            ? 'bg-amber-100 text-amber-800'
                            : b.status === 'Cancelled' || req?.status === 'approved'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isPendingRequest
                          ? 'Awaiting Approval'
                          : isAutoCancelled
                          ? 'Auto-Cancelled'
                          : req?.status === 'approved' || b.status === 'Cancelled'
                          ? 'Cancelled'
                          : 'Rejected'}
                      </span>
                      {isAutoCancelled && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                          Customer Pre-Check-In
                        </span>
                      )}
                      {b.status === 'Cancelled' && (
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${refundBadge.className}`}>
                          {refundBadge.label}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-900">{b.experienceName}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">{b.customerName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {b.customerPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateIN(b.date)} ({b.displayTimeRange || `${b.startTime} – ${b.endTime}`})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900">
                        <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                        Total: {formatINR(b.pricing.grandTotal)} (Paid: {formatINR(paid)})
                      </span>
                    </div>

                    {req?.reason && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">
                            {isAutoCancelled ? 'Cancellation Reason:' : 'Customer Reason:'}
                          </span>{' '}
                          {req.reason}
                          {req.requestedAt && (
                            <span className="block text-[11px] text-amber-700 mt-0.5">
                              {isAutoCancelled ? 'Cancelled automatically on ' : 'Requested on '}
                              {formatDateTimeIN(req.requestedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {!isPendingRequest && req?.reviewedAt && (
                      <p className="text-[11px] text-slate-500">
                        {isAutoCancelled ? 'Refund reviewed by ' : 'Reviewed by '}
                        <span className="font-semibold text-slate-700">{req.reviewedBy || 'Admin'}</span> on{' '}
                        {formatDateTimeIN(req.reviewedAt)}
                        {req.refundAmount && req.refundAmount > 0
                          ? ` — Refunded ${formatINR(req.refundAmount)} via ${(req.refundMethod || 'upi').toUpperCase()}`
                          : ''}
                        {req.refundReference ? ` (Ref: ${req.refundReference})` : ''}
                        {req.reviewNotes ? ` — Note: "${req.reviewNotes}"` : ''}
                      </p>
                    )}
                  </div>

                  {isPendingRequest ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReviewModal(b, 'approve')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve &amp; Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => openReviewModal(b, 'reject')}
                        className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject Request
                      </button>
                    </div>
                  ) : needsRefundReview ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReviewModal(b, 'refund_only')}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Record Refund
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review / Refund Modal */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-display">
                {reviewMode === 'refund_only'
                  ? 'Record Refund for Cancelled Booking'
                  : reviewMode === 'approve'
                  ? 'Approve Cancellation & Refund'
                  : 'Reject Cancellation Request'}
              </h3>
              <button
                type="button"
                onClick={() => setReviewBooking(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close review modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <div className="font-bold text-slate-900">
                {reviewBooking.bookingCode} — {reviewBooking.customerName}
              </div>
              <div className="text-slate-600">
                {reviewBooking.experienceName} ({formatDateIN(reviewBooking.date)}, {reviewBooking.displayTimeRange || reviewBooking.startTime})
              </div>
              <div className="text-slate-600 font-mono">
                Booking Amount: {formatINR(reviewBooking.pricing.grandTotal)} | Paid:{' '}
                {formatINR(
                  reviewBooking.paymentStatus === 'paid'
                    ? reviewBooking.pricing.grandTotal
                    : reviewBooking.amountPaid || 0
                )}
              </div>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              {reviewMode !== 'reject' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Refund Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        max={reviewBooking.pricing.grandTotal}
                        step="1"
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Refund Method</label>
                      <select
                        value={refundMethod}
                        onChange={(e) => setRefundMethod(e.target.value as 'cash' | 'upi' | 'bank')}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="bank">Bank Transfer</option>
                      </select>
                    </div>
                  </div>

                  {Number(refundAmount) > 0 && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">
                        {refundMethod === 'bank' ? 'UTR / Bank Reference (Optional)' : 'UPI Ref / Receipt # (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={refundReference}
                        onChange={(e) => setRefundReference(e.target.value)}
                        placeholder="e.g. UTR / Refund reference number"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Staff Review Notes {reviewMode === 'reject' ? '(Sent to Customer)' : '(Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  required={reviewMode === 'reject'}
                  placeholder={
                    reviewMode === 'refund_only'
                      ? 'e.g. Verified payment and processed refund via UPI/Bank...'
                      : reviewMode === 'approve'
                      ? 'e.g. Approved as per lounge policy; slot released.'
                      : 'Explain why this cancellation request cannot be approved...'
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewBooking(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-4 py-2 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 ${
                    reviewMode === 'reject'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : reviewMode === 'refund_only'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isSubmitting
                    ? 'Processing...'
                    : reviewMode === 'refund_only'
                    ? 'Save Refund Review'
                    : reviewMode === 'approve'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
