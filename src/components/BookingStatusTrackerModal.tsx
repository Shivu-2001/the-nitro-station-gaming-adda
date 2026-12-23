import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Search,
  Clock,
  Calendar,
  Gamepad2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  MapPin,
  Check,
  Phone,
  MessageCircle,
  FileText
} from 'lucide-react';
import { Booking, RealtimeMessage } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { formatDateIN } from '../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../shared/gameChoice';

interface BookingStatusTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialBookingCode?: string;
}

export const BookingStatusTrackerModal: React.FC<BookingStatusTrackerModalProps> = ({
  isOpen,
  onClose,
  initialBookingCode
}) => {
  const [query, setQuery] = useState(initialBookingCode || '');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isRespondingAlt, setIsRespondingAlt] = useState(false);

  // Realtime listener to update booking automatically when status changes
  const handleRealtimeMessage = useCallback(
    (lastEvent: RealtimeMessage) => {
      if (!booking) return;

      if (
        (lastEvent.type === 'BOOKING_STATUS_CHANGED' || lastEvent.type === 'BOOKING_ALTERNATIVE_OFFERED') &&
        lastEvent.bookingCode === booking.bookingCode
      ) {
        // Re-fetch latest booking data
        api.lookupBooking(booking.bookingCode)
          .then((updated) => {
            setBooking(updated);
            setActionSuccess('Status updated in real-time by store management.');
            setTimeout(() => setActionSuccess(null), 4000);
          })
          .catch(() => {});
      }
    },
    [booking]
  );

  useRealtimeAvailability(handleRealtimeMessage);

  if (!isOpen) return null;

  const handleSearch = async (searchVal?: string) => {
    const q = (searchVal !== undefined ? searchVal : query).trim();
    if (!q) {
      setError('Please enter your Booking ID (e.g. TNS-20261004-0001) or 10-digit Phone Number');
      return;
    }
    setIsLoading(true);
    setError(null);
    setActionSuccess(null);
    try {
      const data = await api.lookupBooking(q);
      setBooking(data);
    } catch (err: any) {
      setError(err.message || 'Booking not found. Please verify details.');
      setBooking(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptAlternative = async () => {
    if (!booking) return;
    setIsRespondingAlt(true);
    setError(null);
    try {
      const updated = await api.acceptAlternativeSlot(booking.id);
      setBooking(updated);
      setActionSuccess('Alternative slot accepted! Your reservation is now Confirmed.');
    } catch (err: any) {
      setError(err.message || 'Failed to accept alternative slot.');
    } finally {
      setIsRespondingAlt(false);
    }
  };

  const handleDeclineAlternative = async () => {
    if (!booking) return;
    setIsRespondingAlt(true);
    setError(null);
    try {
      const updated = await api.declineAlternativeSlot(booking.id);
      setBooking(updated);
      setActionSuccess('Alternative slot offer declined.');
    } catch (err: any) {
      setError(err.message || 'Failed to decline alternative slot.');
    } finally {
      setIsRespondingAlt(false);
    }
  };

  const getStatusBadge = (status: Booking['status']) => {
    switch (status) {
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2A2118] text-[#DFC798] border border-[#C9A96E]/40">
            <Clock className="w-3.5 h-3.5 animate-spin" />
            Pending Staff Review
          </span>
        );
      case 'Confirmed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Reservation Confirmed
          </span>
        );
      case 'Alternative Suggested':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#241216] text-[#DFC798] border border-[#C9A96E]/50">
            <AlertCircle className="w-3.5 h-3.5" />
            Alternative Slot Offered
          </span>
        );
      case 'Customer Arrived':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2A2118] text-[#EAE0CE] border border-[#C9A96E]/40">
            <MapPin className="w-3.5 h-3.5" />
            Customer Arrived / Station Prepping
          </span>
        );
      case 'Playing':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#7A1224] text-[#FAF7F2] border border-[#C9A96E]/50">
            <Gamepad2 className="w-3.5 h-3.5" />
            Currently In Session
          </span>
        );
      case 'Completed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#221A1C] text-[#D8CFC4] border border-[#3A2E31]">
            <Check className="w-3.5 h-3.5" />
            Session Completed
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2A1016] text-[#E8A3AE] border border-[#9E2A3B]/45">
            <X className="w-3.5 h-3.5" />
            Booking Rejected
          </span>
        );
      case 'Cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2A1016] text-[#E8A3AE] border border-[#9E2A3B]/45">
            <AlertTriangle className="w-3.5 h-3.5" />
            Booking Cancelled
          </span>
        );
      case 'Expired':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1F181A] text-[#9E938A] border border-[#33282B]">
            Hold Expired
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#221A1C] text-[#D8CFC4]">
            {status}
          </span>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-[#0D0A0B]/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#141011] text-[#FAF7F2] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#C9A96E]/35 p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain select-auto pointer-events-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2427] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#7A1224] border border-[#C9A96E]/55 flex items-center justify-center text-[#FAF7F2]">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#FAF7F2]">Track Booking Status</h3>
              <span className="text-[11px] text-[#DFC798]">Live Realtime Updates</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#A3988F] hover:text-[#FAF7F2] hover:bg-[#231B1D] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search input form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Booking ID (e.g. TNS-...) or Mobile"
              className="w-full bg-[#1A1415] border border-[#C9A96E]/30 rounded-xl px-3.5 py-2.5 text-xs text-[#FAF7F2] placeholder-[#7A6F69] focus:outline-none focus:border-[#C9A96E]"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#FAF7F2] bg-[#7A1224] hover:bg-[#8F182D] border border-[#C9A96E]/35 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Lookup</span>
          </button>
        </form>

        {/* Feedback messages */}
        {error && (
          <div className="p-3 rounded-xl bg-[#2A1016] border border-[#9E2A3B]/50 text-[#F2C6CD] text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#E8A3AE] shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        {actionSuccess && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p>{actionSuccess}</p>
          </div>
        )}

        {/* Found Booking Card */}
        {booking && (
          <div className="space-y-4 pt-1">
            {/* Status Header */}
            <div className="p-4 rounded-xl bg-[#1A1415] border border-[#C9A96E]/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2427] pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3988F] block">Booking Reference</span>
                  <span className="font-mono text-sm font-extrabold text-[#FAF7F2]">{booking.bookingCode}</span>
                </div>
                <div>{getStatusBadge(booking.status)}</div>
              </div>

              {/* Status explanation notice */}
              {booking.status === 'Pending' && (
                <div className="text-xs text-[#EAE0CE] bg-[#2A2118] p-2.5 rounded-lg border border-[#C9A96E]/35">
                  <strong>Pending:</strong> Our Vidya Nagar desk is reviewing your slot request.
                </div>
              )}

              {booking.status === 'Confirmed' && (
                <div className="text-xs text-emerald-200/90 bg-emerald-950/40 p-2.5 rounded-lg border border-emerald-500/30">
                  <strong>Booking Confirmed!</strong> {booking.bookingCode} · {booking.experienceName} · {booking.displayTimeRange} · ₹{booking.pricing.grandTotal} ({booking.paymentStatus || 'Pay at counter'})
                </div>
              )}

              {/* Step 9 Requirement 7: Alternative Slot Offer */}
              {booking.status === 'Alternative Suggested' && booking.alternativeSlot && (
                <div className="p-3.5 rounded-xl bg-[#241216] border border-[#C9A96E]/50 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-5 h-5 text-[#C9A96E] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-[#FAF7F2] uppercase tracking-wider">
                        Slot Reschedule Proposal
                      </h4>
                      <p className="text-xs text-[#EAE0CE] mt-1 leading-relaxed">
                        Your requested slot is unavailable. We have offered this alternative slot for your reservation:
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-[#141011] p-3 rounded-lg border border-[#C9A96E]/25 text-xs">
                    <div>
                      <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Offered Date</span>
                      <span className="font-bold text-[#FAF7F2]">{formatDateIN(booking.alternativeSlot.date)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Offered Time</span>
                      <span className="font-bold text-[#DFC798]">{booking.alternativeSlot.startTime} – {booking.alternativeSlot.endTime}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Experience</span>
                      <span className="font-semibold text-[#D8CFC4]">{booking.experienceName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Station</span>
                      <span className="font-semibold text-[#D8CFC4]">{booking.alternativeSlot.stationName || booking.stationName || 'Assigned Rig'}</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#DFC798] italic">
                    Please confirm if this alternative time works for you. Your booking will only be confirmed once accepted.
                  </p>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isRespondingAlt}
                      onClick={handleAcceptAlternative}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accept Alternative</span>
                    </button>
                    <button
                      type="button"
                      disabled={isRespondingAlt}
                      onClick={handleDeclineAlternative}
                      className="py-2 px-3 rounded-xl text-xs font-semibold text-[#E8A3AE] bg-[#2A1016] hover:bg-[#3A161E] border border-[#9E2A3B]/45 cursor-pointer disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {booking.status === 'Rejected' && (
                <div className="text-xs text-[#F2C6CD] bg-[#2A1016] p-2.5 rounded-lg border border-[#9E2A3B]/45 space-y-1">
                  <p><strong>Status: Rejected</strong></p>
                  {booking.rejectionReason && <p>Reason: {booking.rejectionReason}</p>}
                  <p className="text-[11px] text-[#E8A3AE]">
                    For inquiries or custom reservations, contact us at +91 8088147099.
                  </p>
                </div>
              )}

              {/* Booking Details Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Customer</span>
                  <span className="font-bold text-[#FAF7F2]">{booking.customerName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Contact</span>
                  <span className="font-mono text-[#D8CFC4]">{booking.customerPhone}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Experience</span>
                  <span className="font-bold text-[#DFC798]">{booking.experienceName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Game Title</span>
                  <span className="font-semibold text-[#D8CFC4] block">{getDisplayGameTitle(booking.gameName)}</span>
                  {isAnyGameBooking(booking.gameName) && (
                    <span className="text-[11px] text-[#A3988F] block mt-0.5">{ANY_GAME_FLEX_NOTE}</span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Date & Time</span>
                  <span className="font-semibold text-[#FAF7F2]">{formatDateIN(booking.date)} • {booking.displayTimeRange}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A3988F] block uppercase font-bold">Players & Duration</span>
                  <span className="font-semibold text-[#FAF7F2]">{booking.playersCount}P • {booking.durationLabel}</span>
                </div>
              </div>

              {/* Price Details */}
              <div className="pt-2 border-t border-[#2E2427] flex justify-between items-center text-xs">
                <span className="text-[#A3988F]">Total Payable at Store:</span>
                <span className="text-sm font-black text-[#DFC798]">₹{booking.pricing.grandTotal}</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2 text-xs">
              <a
                href="https://maps.app.goo.gl/oNoAPxpcmVDkoER57"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-[#1F1719] hover:bg-[#2A181C] border border-[#C9A96E]/30 text-[#EAE0CE] flex items-center justify-center gap-1.5 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C9A96E]" />
                <span>Get Directions</span>
              </a>

              <a
                href={`https://wa.me/918088147099?text=${encodeURIComponent(`Hello, checking status of my booking ${booking.bookingCode}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp Support</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
