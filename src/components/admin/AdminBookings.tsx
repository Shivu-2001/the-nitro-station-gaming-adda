import React, { useState } from 'react';
import {
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  User,
  Phone,
  IndianRupee,
  Coffee,
  Download,
  Share2,
  Check,
  X,
  Play,
  RotateCcw,
  CreditCard,
  Eye,
  AlertCircle,
  Plus,
  Edit2
} from 'lucide-react';
import { Booking, GamingExperience, GameItem } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, ANY_GAME_OPTION_LABEL, ANY_GAME_SENTINEL, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';

interface AdminBookingsProps {
  bookings: Booking[];
  experiences: GamingExperience[];
  games: GameItem[];
  userPermissions: string[];
  onRefresh: () => void;
  onOpenWalkIn: () => void;
}

export const AdminBookings: React.FC<AdminBookingsProps> = ({
  bookings,
  experiences,
  games,
  userPermissions,
  onRefresh,
  onOpenWalkIn
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'pending'>('all');
  const [dateFilter, setDateFilter] = useState<'today' | 'tomorrow' | 'all' | 'custom'>('all');
  const [customDate, setCustomDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [experienceFilter, setExperienceFilter] = useState('all');
  const [gameFilter, setGameFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [selectedBookingForDetails, setSelectedBookingForDetails] = useState<Booking | null>(null);
  const [extendModalBooking, setExtendModalBooking] = useState<Booking | null>(null);
  const [extendMinutes, setExtendMinutes] = useState(30);
  const [paymentModalBooking, setPaymentModalBooking] = useState<Booking | null>(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi'>('cash');
  const [paymentRefNumber, setPaymentRefNumber] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [rejectModalBooking, setRejectModalBooking] = useState<Booking | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [alternativeModalBooking, setAlternativeModalBooking] = useState<Booking | null>(null);
  const [alternativeDate, setAlternativeDate] = useState('');
  const [alternativeTime, setAlternativeTime] = useState('18:00');
  const [alternativeNote, setAlternativeNote] = useState('');

  // Edit / Reschedule modal state
  const [editModalBooking, setEditModalBooking] = useState<Booking | null>(null);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editPlayers, setEditPlayers] = useState(1);
  const [editStaffNotes, setEditStaffNotes] = useState('');

  // Inline Cancel confirmation modal (replaces window.confirm)
  const [cancelModalBooking, setCancelModalBooking] = useState<Booking | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const hasPerm = (p: string) => userPermissions.includes('*') || userPermissions.includes(p);

  // Filter bookings (IST dates)
  const formatISTDate = (date: Date) => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    } catch {
      return date.toISOString().split('T')[0];
    }
  };
  const nowDate = new Date();
  const todayStr = formatISTDate(nowDate);
  const tomStr = formatISTDate(new Date(nowDate.getTime() + 24 * 60 * 60 * 1000));

  let filtered = bookings.filter((b) => {
    if (activeTab === 'pending' && b.status !== 'Pending') return false;

    if (dateFilter === 'today' && b.date !== todayStr) return false;
    if (dateFilter === 'tomorrow' && b.date !== tomStr) return false;
    if (dateFilter === 'custom' && customDate && b.date !== customDate) return false;

    if (statusFilter !== 'all' && b.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
    if (paymentFilter !== 'all' && (b.paymentStatus || 'unpaid').toLowerCase() !== paymentFilter.toLowerCase()) return false;
    if (experienceFilter !== 'all' && b.experienceId !== experienceFilter) return false;
    if (gameFilter === ANY_GAME_SENTINEL && b.gameId) return false;
    if (gameFilter !== 'all' && gameFilter !== ANY_GAME_SENTINEL && b.gameId !== gameFilter) return false;
    if (sourceFilter !== 'all' && (b.bookingSource || b.bookingMethod).toLowerCase() !== sourceFilter.toLowerCase()) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchCode = b.bookingCode.toLowerCase().includes(q);
      const matchName = b.customerName.toLowerCase().includes(q);
      const matchPhone = b.customerPhone.includes(q);
      if (!matchCode && !matchName && !matchPhone) return false;
    }

    return true;
  });

  const pendingCount = bookings.filter((b) => b.status === 'Pending').length;

  // Actions
  const handleAccept = async (id: string) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.acceptBooking(id);
      setActionSuccess('Booking confirmed successfully.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to accept booking');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.rejectBooking(rejectModalBooking.id, rejectReason);
      setRejectModalBooking(null);
      setRejectReason('');
      setActionSuccess('Booking rejected and slot released.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to reject booking');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSuggestAlternative = async () => {
    if (!alternativeModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.suggestAlternativeSlot(
        alternativeModalBooking.id,
        alternativeDate || alternativeModalBooking.date,
        alternativeTime,
        alternativeNote || undefined
      );
      setActionSuccess('Alternative time suggested to customer via WhatsApp and notification.');
      setAlternativeModalBooking(null);
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to suggest alternative slot');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckIn = async (id: string) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.checkInBooking(id);
      setActionSuccess('Customer marked as Arrived.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to check-in customer');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartSession = async (id: string) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.startSession(id);
      setActionSuccess('Session started. Station in session.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to start session');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtendSession = async () => {
    if (!extendModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.extendSession(extendModalBooking.id, extendMinutes);
      setExtendModalBooking(null);
      setActionSuccess(`Session extended by ${extendMinutes} minutes.`);
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to extend session');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCompleteSession = async (id: string) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.completeSession(id);
      setActionSuccess('Session completed. Station marked available.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to complete session');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.cancelBooking(cancelModalBooking.id, cancelReasonInput.trim() || 'Admin cancellation');
      setCancelModalBooking(null);
      setCancelReasonInput('');
      setActionSuccess('Booking cancelled and slot released.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to cancel booking');
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = (b: Booking) => {
    setEditModalBooking(b);
    setEditCustomerName(b.customerName);
    setEditCustomerPhone(b.customerPhone);
    setEditDate(b.date);
    setEditStartTime(b.startTime);
    setEditDuration(b.durationMinutes);
    setEditPlayers(b.playersCount);
    setEditStaffNotes(b.staffNotes || '');
  };

  const handleSaveEditBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.updateBooking(editModalBooking.id, {
        customerName: editCustomerName.trim(),
        customerPhone: editCustomerPhone.replace(/\D/g, '').slice(-10),
        date: editDate,
        startTime: editStartTime,
        durationMinutes: editDuration,
        playersCount: editPlayers,
        staffNotes: editStaffNotes.trim() || undefined
      });
      setEditModalBooking(null);
      setActionSuccess('Booking updated & slot validated successfully.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3500);
    } catch (err: any) {
      setActionError(err.message || 'Failed to update booking');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!paymentModalBooking) return;
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.recordPayment(paymentModalBooking.id, {
        amount: paymentAmount,
        paymentMethod,
        paymentStatus: 'paid',
        referenceNumber: paymentRefNumber,
        notes: paymentNotes
      });
      setPaymentModalBooking(null);
      setActionSuccess('Payment recorded successfully.');
      onRefresh();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to record payment');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Bookings & Reservations
          </h1>
          <p className="text-xs text-slate-500">
            Complete booking lifecycle management, customer check-ins, sessions & billing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasPerm('CREATE_BOOKING') && (
            <button
              type="button"
              onClick={onOpenWalkIn}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Walk-In Booking</span>
            </button>
          )}
        </div>
      </div>

      {/* Notifications / Alerts */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'all'
              ? 'bg-[#FACC15] text-[#0F172A] font-semibold shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          All Bookings ({bookings.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'pending'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200'
          }`}
        >
          <span>Pending Approvals</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
            activeTab === 'pending' ? 'bg-amber-800 text-white' : 'bg-amber-200 text-amber-900'
          }`}>
            {pendingCount}
          </span>
        </button>
      </div>

      {/* Search & Comprehensive Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Booking ID (e.g. TN-20260930-001), Customer Name, or Phone..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#EAB308]/40 focus:bg-white"
          />
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {/* Date Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Date</label>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as any)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="custom">Custom Date</option>
            </select>
          </div>

          {dateFilter === 'custom' && (
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Select Date</label>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
              />
            </div>
          )}

          {/* Status Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="customer arrived">Customer Arrived</option>
              <option value="playing">Playing (Active)</option>
              <option value="completed">Completed</option>
              <option value="cancellation requested">Cancellation Requested</option>
              <option value="cancelled">Cancelled</option>
              <option value="no-show">No-Show</option>
              <option value="rejected">Rejected</option>
              <option value="expired">Expired</option>
            </select>
          </div>

          {/* Payment Status */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Payment</label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          {/* Experience */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Experience</label>
            <select
              value={experienceFilter}
              onChange={(e) => setExperienceFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Experiences</option>
              {experiences.map((exp) => (
                <option key={exp.id} value={exp.id}>{exp.name}</option>
              ))}
            </select>
          </div>

          {/* Game */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Game</label>
            <select
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Games</option>
              <option value={ANY_GAME_SENTINEL}>{ANY_GAME_OPTION_LABEL}</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>

          {/* Source */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
            >
              <option value="all">All Sources</option>
              <option value="website">Website</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="walk_in">Walk-In</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bookings Table / Card View (Responsive on Mobile, Tablet, Laptop) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-bold text-slate-700">No bookings match the selected criteria.</p>
            <p className="text-[11px] text-slate-400 mt-1">Try resetting filters or searching a different term.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3.5">Booking ID</th>
                  <th className="py-3 px-3.5">Customer</th>
                  <th className="py-3 px-3.5">Experience & Game</th>
                  <th className="py-3 px-3.5">Date & Time</th>
                  <th className="py-3 px-3.5">Station</th>
                  <th className="py-3 px-3.5">Total & Payment</th>
                  <th className="py-3 px-3.5">Status</th>
                  <th className="py-3 px-3.5">Source</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Booking ID */}
                    <td className="py-3 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {b.bookingCode}
                    </td>

                    {/* Customer */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="font-bold text-slate-800">{b.customerName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{b.customerPhone}</div>
                    </td>

                    {/* Experience & Game */}
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-[#171717]">{b.experienceName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[170px]">{getDisplayGameTitle(b.gameName)}</div>
                      {isAnyGameBooking(b.gameName) && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[170px]">{ANY_GAME_FLEX_NOTE}</div>
                      )}
                    </td>

                    {/* Date & Time */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{formatDateIN(b.date)}</div>
                      <div className="text-[11px] text-slate-500">{b.displayTimeRange}</div>
                    </td>

                    {/* Station */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span className="text-xs text-slate-700">{b.stationName}</span>
                      <span className="block text-[10px] text-slate-400">{b.playersCount} Player{b.playersCount > 1 ? 's' : ''}</span>
                    </td>

                    {/* Total & Payment */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="font-semibold font-mono text-slate-900">{formatINR(b.pricing.grandTotal)}</div>
                      <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                        b.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : b.paymentStatus === 'partially_paid'
                          ? 'bg-amber-100 text-amber-800'
                          : b.paymentStatus === 'refunded'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {b.paymentStatus || 'unpaid'}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        b.status === 'Confirmed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : b.status === 'Pending' || b.status === 'Cancellation Requested'
                          ? 'bg-amber-50 text-amber-800 border border-amber-300'
                          : b.status === 'Customer Arrived'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : b.status === 'Playing'
                          ? 'bg-[#f4f4f5] text-[#171717] border border-neutral-900/[0.10]'
                          : b.status === 'Completed'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {b.status}
                      </span>
                    </td>

                    {/* Source */}
                    <td className="py-3 px-3.5 whitespace-nowrap text-[11px] text-slate-500 capitalize">
                      {b.bookingSource || b.bookingMethod}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Pending: Accept / Reject */}
                        {b.status === 'Pending' && hasPerm('ACCEPT_BOOKING') && (
                          <button
                            type="button"
                            onClick={() => handleAccept(b.id)}
                            className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="Accept Booking"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        {b.status === 'Pending' && hasPerm('REJECT_BOOKING') && (
                          <button
                            type="button"
                            onClick={() => setRejectModalBooking(b)}
                            className="p-1 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Reject Booking"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}

                        {/* Confirmed: Check-in */}
                        {b.status === 'Confirmed' && hasPerm('CHECK_IN') && (
                          <button
                            type="button"
                            onClick={() => handleCheckIn(b.id)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Check In
                          </button>
                        )}

                        {/* Customer Arrived: Start Session */}
                        {b.status === 'Customer Arrived' && hasPerm('START_SESSION') && (
                          <button
                            type="button"
                            onClick={() => handleStartSession(b.id)}
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Start</span>
                          </button>
                        )}

                        {/* Playing: Extend / Complete */}
                        {b.status === 'Playing' && hasPerm('EXTEND_SESSION') && (
                          <button
                            type="button"
                            onClick={() => setExtendModalBooking(b)}
                            className="px-2 py-1 rounded-md text-[11px] font-semibold text-[#171717] bg-[#f4f4f5] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] cursor-pointer"
                          >
                            + Extend
                          </button>
                        )}
                        {b.status === 'Playing' && hasPerm('START_SESSION') && (
                          <button
                            type="button"
                            onClick={() => handleCompleteSession(b.id)}
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                          >
                            Finish
                          </button>
                        )}

                        {/* Payment */}
                        {b.paymentStatus !== 'paid' && hasPerm('MANAGE_PAYMENTS') && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalBooking(b);
                              setPaymentAmount(b.pricing.grandTotal - (b.amountPaid || 0));
                            }}
                            className="p-1 rounded-md text-amber-700 hover:bg-amber-50 cursor-pointer"
                            title="Record Payment"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                        )}

                        {/* Suggest Alternative Time (Step 9 Requirement 7) */}
                        {(b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Alternative Suggested') && hasPerm('EDIT_BOOKING') && (
                          <button
                            type="button"
                            onClick={() => {
                              setAlternativeModalBooking(b);
                              setAlternativeDate(b.date);
                              setAlternativeTime(b.startTime);
                              setAlternativeNote('');
                            }}
                            className="p-1 rounded-md text-[#b45309] hover:bg-[#f4f4f5] cursor-pointer"
                            title="Suggest Alternative Time Slot"
                          >
                            <Clock className="w-4 h-4" />
                          </button>
                        )}

                        {/* Edit / Reschedule */}
                        {b.status !== 'Completed' && b.status !== 'Cancelled' && b.status !== 'Rejected' && hasPerm('EDIT_BOOKING') && (
                          <button
                            type="button"
                            onClick={() => openEditModal(b)}
                            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Edit / Reschedule Booking"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}

                        {/* View Details */}
                        <button
                          type="button"
                          onClick={() => setSelectedBookingForDetails(b)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Cancel */}
                        {b.status !== 'Completed' && b.status !== 'Cancelled' && b.status !== 'Rejected' && hasPerm('CANCEL_BOOKING') && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalBooking(b);
                              setCancelReasonInput('');
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Cancel Booking"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* EXTEND SESSION MODAL (Point 12) */}
      {extendModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setExtendModalBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Extend Active Session</h3>
              <button
                type="button"
                onClick={() => setExtendModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Extend play session for <span className="font-bold">{extendModalBooking.customerName}</span> at <span className="font-bold">{extendModalBooking.stationName}</span>.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Additional Duration</label>
              <select
                value={extendMinutes}
                onChange={(e) => setExtendMinutes(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              >
                <option value={30}>+ 30 Minutes</option>
                <option value={60}>+ 1 Hour</option>
                <option value={90}>+ 1 Hour 30 Minutes</option>
                <option value={120}>+ 2 Hours</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[#f4f4f5] border border-neutral-900/[0.10] text-xs text-[#171717]">
              Current End Time: <span className="font-bold">{extendModalBooking.endTime}</span>
              <p className="text-[11px] text-[#171717] mt-0.5">
                Central conflict protection verifies the station is free before applying.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExtendModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleExtendSession}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
              >
                {actionLoading ? 'Checking conflict...' : 'Confirm Extension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL (Point 21) */}
      {paymentModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setPaymentModalBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Record Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Booking:</span>
                <span className="font-mono font-bold text-slate-800">{paymentModalBooking.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-bold text-slate-800">{paymentModalBooking.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Grand Total:</span>
                <span className="font-semibold text-[#171717]">₹{paymentModalBooking.pricing.grandTotal}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Amount to Collect (₹)</label>
              <input
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              >
                <option value="cash">Cash (Counter)</option>
                <option value="upi">UPI (GPay / PhonePe / QR)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">UPI Ref / Transaction ID (Optional)</label>
              <input
                type="text"
                value={paymentRefNumber}
                onChange={(e) => setPaymentRefNumber(e.target.value)}
                placeholder="e.g. 408892182019"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleRecordPayment}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
              >
                {actionLoading ? 'Recording...' : `Record Payment (₹${paymentAmount})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT BOOKING MODAL */}
      {rejectModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setRejectModalBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Reject Booking</h3>
              <button
                type="button"
                onClick={() => setRejectModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Rejecting booking <span className="font-bold">{rejectModalBooking.bookingCode}</span> will free the station slot.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reason for Rejection</label>
              <input
                type="text"
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Station undergoing scheduled maintenance"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleReject}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL BOOKING DETAILS MODAL */}
      {selectedBookingForDetails && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setSelectedBookingForDetails(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:px-6 bg-[#F8F9FB] border-b border-slate-200 text-[#0F172A] flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">Booking Voucher Details</h3>
                <span className="text-[11px] font-mono text-slate-500">{selectedBookingForDetails.bookingCode}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBookingForDetails(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer Name</span>
                  <span className="font-bold text-slate-800 text-sm">{selectedBookingForDetails.customerName}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Mobile</span>
                  <span className="font-mono text-slate-800">{selectedBookingForDetails.customerPhone}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Experience</span>
                  <span className="font-bold text-[#171717]">{selectedBookingForDetails.experienceName}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Game</span>
                  <span className="font-semibold text-slate-800 block">{getDisplayGameTitle(selectedBookingForDetails.gameName)}</span>
                  {isAnyGameBooking(selectedBookingForDetails.gameName) && (
                    <span className="text-[11px] text-slate-500 block mt-0.5">{ANY_GAME_FLEX_NOTE}</span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Slot Date & Time</span>
                  <span className="font-semibold text-slate-800">{formatDateIN(selectedBookingForDetails.date)} • {selectedBookingForDetails.displayTimeRange}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Station</span>
                  <span className="font-semibold text-slate-800">{selectedBookingForDetails.stationName}</span>
                </div>
              </div>

              {/* Snacks booked */}
              {selectedBookingForDetails.snacks && selectedBookingForDetails.snacks.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 block mb-1">Pre-ordered Snacks</span>
                  <div className="space-y-1">
                    {selectedBookingForDetails.snacks.map((snk) => (
                      <div key={snk.id} className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                        <span>{snk.name} × {snk.quantity}</span>
                        <span className="font-bold">₹{snk.total}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Price Breakdown */}
              <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 space-y-1.5 font-mono">
                {selectedBookingForDetails.pricing.basePrice !== undefined && (
                  <div className="flex justify-between">
                    <span className="font-sans">Base Session Price:</span>
                    <span className="font-semibold">{formatINR(selectedBookingForDetails.pricing.basePrice)}</span>
                  </div>
                )}
                {(selectedBookingForDetails.pricing.additionalPlayerCharges || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans">Additional Player Charges:</span>
                    <span className="font-semibold">{formatINR(selectedBookingForDetails.pricing.additionalPlayerCharges)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="font-sans">Gaming Subtotal:</span>
                  <span className="font-semibold">{formatINR(selectedBookingForDetails.pricing.gamingTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Snacks Subtotal:</span>
                  <span className="font-semibold">{formatINR(selectedBookingForDetails.pricing.snacksTotal)}</span>
                </div>
                {(selectedBookingForDetails.pricing.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span className="font-sans">
                      Discount{selectedBookingForDetails.pricing.offerCode ? ` (${selectedBookingForDetails.pricing.offerCode})` : ''}:
                    </span>
                    <span className="font-semibold">-{formatINR(selectedBookingForDetails.pricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 border-t border-slate-300 font-bold text-sm">
                  <span className="font-sans">Grand Total:</span>
                  <span className="text-[#171717] font-semibold">{formatINR(selectedBookingForDetails.pricing.grandTotal)}</span>
                </div>
              </div>

              {/* Operational Metadata */}
              <div className="text-[11px] text-slate-500 space-y-0.5 border-t border-slate-100 pt-2">
                <div>Source: <span className="font-semibold capitalize">{selectedBookingForDetails.bookingSource || selectedBookingForDetails.bookingMethod}</span></div>
                <div>Created: {formatDateTimeIN(selectedBookingForDetails.createdAt)}</div>
                {selectedBookingForDetails.checkInTime && (
                  <div>Checked In: {formatDateTimeIN(selectedBookingForDetails.checkInTime)} by {selectedBookingForDetails.checkedInBy}</div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedBookingForDetails(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUGGEST ALTERNATIVE TIME MODAL (Step 9 Requirement 7) */}
      {alternativeModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setAlternativeModalBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#b45309]" />
                <h3 className="text-sm font-bold text-slate-900">Suggest Alternative Slot</h3>
              </div>
              <button
                type="button"
                onClick={() => setAlternativeModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Booking:</span>
                <span className="font-mono font-bold text-slate-800">{alternativeModalBooking.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-bold text-slate-800">{alternativeModalBooking.customerName} ({alternativeModalBooking.customerPhone})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Original Requested:</span>
                <span className="text-slate-700">{formatDateIN(alternativeModalBooking.date)} at {alternativeModalBooking.displayTimeRange}</span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Alternative Date</label>
                <input
                  type="date"
                  value={alternativeDate || alternativeModalBooking.date}
                  onChange={(e) => setAlternativeDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Alternative Start Time (HH:MM)</label>
                <input
                  type="time"
                  value={alternativeTime}
                  onChange={(e) => setAlternativeTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Note to Customer (Optional)</label>
                <textarea
                  rows={2}
                  value={alternativeNote}
                  onChange={(e) => setAlternativeNote(e.target.value)}
                  placeholder="e.g. Current slot is reserved, but PS5 Station #2 is free at this time."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-500 bg-[#f4f4f5] p-2.5 rounded-xl border border-neutral-900/[0.10]">
              💡 The booking will move to <span className="font-bold">Alternative Suggested</span>. The slot will only change permanently when the customer confirms.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAlternativeModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleSuggestAlternative}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? 'Proposing...' : 'Send Alternative to Customer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT / RESCHEDULE BOOKING MODAL */}
      {editModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setEditModalBooking(null)}
        >
          <form
            onSubmit={handleSaveEditBooking}
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit / Reschedule Booking</h3>
                <span className="text-[11px] font-mono text-slate-500">{editModalBooking.bookingCode}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={editCustomerPhone}
                  onChange={(e) => setEditCustomerPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Duration</label>
                <select
                  value={editDuration}
                  onChange={(e) => setEditDuration(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value={30}>30 Mins</option>
                  <option value={60}>1 Hour</option>
                  <option value={90}>1.5 Hours</option>
                  <option value={120}>2 Hours</option>
                  <option value={180}>3 Hours</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Players</label>
                <select
                  value={editPlayers}
                  onChange={(e) => setEditPlayers(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value={1}>1 Player</option>
                  <option value={2}>2 Players</option>
                  <option value={3}>3 Players</option>
                  <option value={4}>4 Players</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Staff Notes</label>
              <input
                type="text"
                value={editStaffNotes}
                onChange={(e) => setEditStaffNotes(e.target.value)}
                placeholder="Internal counter notes..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INLINE CANCEL BOOKING CONFIRMATION MODAL */}
      {cancelModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setCancelModalBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Cancel Booking</h3>
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Cancel booking <span className="font-mono font-bold text-slate-900">{cancelModalBooking.bookingCode}</span> ({formatDateIN(cancelModalBooking.date)})? This will immediately release the reserved station slot.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cancellation Reason</label>
              <input
                type="text"
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder="e.g. Guest requested cancellation at counter"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleConfirmCancel}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
