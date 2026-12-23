import React, { useState } from 'react';
import {
  Users,
  Clock,
  CheckCircle2,
  Phone,
  MessageCircle,
  Play,
  FileText,
  AlertTriangle,
  Search,
  ChevronRight,
  X,
  Plus,
  QrCode
} from 'lucide-react';
import { Booking } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';

interface AdminCustomerArrivalsProps {
  bookings: Booking[];
  onRefreshData: () => void;
  userPermissions: string[];
  onOpenQrCheckIn?: () => void;
}

export const AdminCustomerArrivals: React.FC<AdminCustomerArrivalsProps> = ({
  bookings,
  onRefreshData,
  userPermissions,
  onOpenQrCheckIn
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [noteInput, setNoteText] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const hasPerm = (p: string) => userPermissions.includes('*') || userPermissions.includes(p);

  const todayStr = new Date().toISOString().split('T')[0];

  // Filter today's bookings for arrivals (Confirmed, Customer Arrived, Playing)
  const todayArrivals = bookings.filter((b) => {
    if (b.date !== todayStr) return false;
    if (b.status === 'Cancelled' || b.status === 'Rejected') return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      b.customerName.toLowerCase().includes(q) ||
      b.customerPhone.includes(q) ||
      b.bookingCode.toLowerCase().includes(q) ||
      (b.gameName && b.gameName.toLowerCase().includes(q))
    );
  });

  const handleCheckIn = async (bId: string) => {
    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.checkInBooking(bId);
      setActionFeedback('Customer checked in successfully!');
      onRefreshData();
    } catch (err: any) {
      setActionFeedback(err.message || 'Check-in failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartSession = async (bId: string) => {
    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.startSession(bId);
      setActionFeedback('Session started! Station status updated.');
      onRefreshData();
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to start session');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddNote = async (bId: string) => {
    if (!noteInput.trim()) return;
    try {
      setActionLoading(true);
      await adminApi.addBookingNote(bId, noteInput);
      setNoteText('');
      setActionFeedback('Operational note recorded.');
      onRefreshData();
      if (selectedBooking) {
        const updated = await adminApi.getBookingById(bId);
        if (updated) setSelectedBooking(updated);
      }
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to add note');
    } finally {
      setActionLoading(false);
    }
  };

  const calculateLateArrival = (b: Booking) => {
    if (b.checkInTime) {
      // Calculate delay based on actual check-in time vs scheduled start time
      const [sh, sm] = b.startTime.split(':').map(Number);
      const scheduledMinutes = sh * 60 + sm;
      const checkInDate = new Date(b.checkInTime);
      const actualMinutes = checkInDate.getHours() * 60 + checkInDate.getMinutes();
      const diff = actualMinutes - scheduledMinutes;
      if (diff > 2) {
        return `${diff} mins late`;
      }
    } else {
      // If not yet checked in, check if current time is past start time
      const now = new Date();
      const [sh, sm] = b.startTime.split(':').map(Number);
      const scheduledMinutes = sh * 60 + sm;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const diff = currentMinutes - scheduledMinutes;
      if (diff > 5 && (b.status === 'Confirmed' || b.status === 'Pending')) {
        return `${diff} mins past start`;
      }
    }
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Today's Customer Arrivals & Check-In
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage upcoming customer arrivals, check-in verification, late arrival tracking, and quick session initiation.
          </p>
        </div>

        {/* Search + QR Scanner Shortcut */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {onOpenQrCheckIn && hasPerm('CHECK_IN') && (
            <button
              type="button"
              onClick={onOpenQrCheckIn}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] px-3.5 text-xs font-bold text-[#0F172A] shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan QR / Desk Check-In</span>
            </button>
          )}
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, phone, code..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#EAB308]/40 shadow-2xs"
            />
          </div>
        </div>
      </div>

      {actionFeedback && (
        <div className="p-3 rounded-xl bg-[#f4f4f5] border border-neutral-900/[0.10] text-xs text-[#171717] font-medium flex items-center justify-between">
          <span>{actionFeedback}</span>
          <button onClick={() => setActionFeedback(null)} className="text-[#b45309] hover:text-[#171717]">
            ✕
          </button>
        </div>
      )}

      {/* Table / Cards List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Today's Expected Customers ({todayArrivals.length})
          </span>
          <span className="text-[11px] font-semibold text-slate-400">
            Auto-synced with central database
          </span>
        </div>

        {todayArrivals.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-bold text-slate-600">No expected customer arrivals matching criteria for today.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {todayArrivals.map((b) => {
              const lateText = calculateLateArrival(b);
              const isArrived = b.status === 'Customer Arrived';
              const isPlaying = b.status === 'Playing';
              const isConfirmed = b.status === 'Confirmed';

              return (
                <div key={b.id} className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Left: Time & Customer Info */}
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="px-3 py-2 rounded-xl bg-[#f4f4f5] border border-neutral-900/[0.10] text-center shrink-0">
                      <span className="text-xs font-semibold text-[#171717] block">{b.startTime}</span>
                      <span className="text-[10px] text-[#b45309] font-bold block">{b.durationMinutes}m</span>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">{b.customerName}</span>
                        <span className="text-xs font-mono text-slate-500">({b.bookingCode})</span>
                        
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                          isPlaying
                            ? 'bg-[#FACC15] text-[#0F172A] font-semibold'
                            : isArrived
                            ? 'bg-cyan-100 text-cyan-900'
                            : isConfirmed
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {b.status}
                        </span>

                        {lateText && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            {lateText}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                        <span>Station: <strong className="text-slate-800">{b.stationName}</strong></span>
                        <span>•</span>
                        <span>Experience: <strong className="text-slate-800">{b.experienceName}</strong></span>
                        {b.gameName && (
                          <>
                            <span>•</span>
                            <span>Game: <strong className="text-[#171717]">{b.gameName}</strong></span>
                          </>
                        )}
                        <span>•</span>
                        <span>Players: <strong>{b.playersCount}P</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
                    {/* Contact Customer Link */}
                    <a
                      href={`https://wa.me/91${b.customerPhone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 flex items-center gap-1 cursor-pointer transition-colors"
                      title="WhatsApp Customer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="hidden sm:inline">WhatsApp</span>
                    </a>

                    {/* Check In Action */}
                    {isConfirmed && hasPerm('CHECK_IN') && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleCheckIn(b.id)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-700 shadow-2xs flex items-center gap-1 cursor-pointer transition-colors active:translate-y-0.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>CHECK IN</span>
                      </button>
                    )}

                    {/* Start Session Action */}
                    {(isArrived || isConfirmed) && hasPerm('START_SESSION') && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleStartSession(b.id)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-2xs flex items-center gap-1 cursor-pointer transition-colors active:translate-y-0.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>START SESSION</span>
                      </button>
                    )}

                    {/* View Booking Details */}
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BOOKING DETAILS & OPERATIONAL NOTES MODAL */}
      {selectedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Booking Details — {selectedBooking.bookingCode}
                </h3>
                <span className="text-xs text-slate-500">
                  {selectedBooking.customerName} ({selectedBooking.customerPhone})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Summary Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block font-medium">Experience & Game:</span>
                <span className="font-bold text-slate-900">{selectedBooking.experienceName}</span>
                <span className="text-slate-600 block">{getDisplayGameTitle(selectedBooking.gameName)}</span>
                {isAnyGameBooking(selectedBooking.gameName) && (
                  <span className="text-[10px] text-slate-400 block">{ANY_GAME_FLEX_NOTE}</span>
                )}
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Station & Time:</span>
                <span className="font-bold text-slate-900">{selectedBooking.stationName}</span>
                <span className="text-[#171717] font-semibold block">{selectedBooking.displayTimeRange}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Check-In Info:</span>
                <span className="font-semibold text-slate-800">
                  {selectedBooking.checkInTime ? new Date(selectedBooking.checkInTime).toLocaleTimeString('en-IN') : 'Not Checked In'}
                </span>
                {selectedBooking.checkedInBy && (
                  <span className="text-slate-500 block text-[10px]">By: {selectedBooking.checkedInBy}</span>
                )}
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Grand Total:</span>
                <span className="font-semibold text-emerald-700 text-sm">₹{selectedBooking.pricing?.grandTotal}</span>
                <span className="text-amber-600 block text-[10px] capitalize">{selectedBooking.paymentStatus}</span>
              </div>
            </div>

            {/* Operational Notes Section */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-800 block">Operational Staff Notes</span>
              
              {selectedBooking.staffNotes ? (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-slate-700 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
                  {selectedBooking.staffNotes}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No operational notes recorded yet.</p>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Add note (e.g. extra controller given, VR adjusted)..."
                  value={noteInput}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#EAB308]/40"
                />
                <button
                  type="button"
                  disabled={actionLoading || !noteInput.trim()}
                  onClick={() => handleAddNote(selectedBooking.id)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  Add Note
                </button>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
