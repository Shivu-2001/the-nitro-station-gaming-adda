import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  IndianRupee,
  Play,
  Plus,
  QrCode,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { Booking, OfflineDailyRevenueEntry } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateIN } from '../../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';
import { AdminStoreStatusCard } from './AdminStoreStatusCard';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

interface DashboardStats {
  today: string;
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
  activeSessions: number;
  completedSessions: number;
  cancelledBookings: number;
  noShows: number;
  todayGamingRevenue: number;
  todaySnacksRevenue: number;
  todayOnlineRevenue?: number;
  todayOfflineRevenue?: number;
  todayTotalRevenue: number;
  todayCollectedRevenue?: number;
  todayExpenses?: number;
  todayNetOperatingResult?: number;
  occupancyPercent?: number;
  pendingCancellationRequests?: number;
  todayOfflineEntries?: OfflineDailyRevenueEntry[];
  stations: {
    available: number;
    currentlyPlaying: number;
    reserved: number;
    maintenance: number;
    offline: number;
    total: number;
  };
}

interface AdminDashboardHomeProps {
  stats: DashboardStats | null;
  pendingBookings: Booking[];
  activeBookings: Booking[];
  waitingArrivalsCount?: number;
  onOpenWalkIn: () => void;
  onNavigate: (tab: string) => void;
  onAcceptBooking: (id: string) => void;
  onRejectBooking: (id: string) => void;
  onStartSession: (id: string) => void;
  onRefreshData: () => void;
  canManageStore?: boolean;
}

function formatInr(amount: number | undefined): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

function getSessionCountdown(booking: Booking, nowMs: number): {
  remainingSeconds: number;
  totalSeconds: number;
  progressPct: number;
  label: string;
  isOvertime: boolean;
  isEndingSoon: boolean;
} | null {
  if (booking.status !== 'Playing' && booking.sessionStatus !== 'active') {
    return null;
  }

  const totalMinutes = booking.durationMinutes || 60;
  const totalSeconds = Math.max(60, totalMinutes * 60);

  let endMs: number | null = null;
  if (booking.sessionEndTime) {
    const parsed = Date.parse(booking.sessionEndTime);
    if (!Number.isNaN(parsed)) endMs = parsed;
  }
  if (endMs === null && booking.sessionStartTime) {
    const startParsed = Date.parse(booking.sessionStartTime);
    if (!Number.isNaN(startParsed)) {
      endMs = startParsed + totalSeconds * 1000;
    }
  }
  if (endMs === null && booking.date && booking.endTime) {
    const normalizedTime = booking.endTime.length === 5 ? `${booking.endTime}:00` : booking.endTime;
    const istEnd = Date.parse(`${booking.date}T${normalizedTime}+05:30`);
    if (!Number.isNaN(istEnd)) endMs = istEnd;
  }

  if (endMs === null) return null;

  const diffSec = Math.round((endMs - nowMs) / 1000);
  const isOvertime = diffSec <= 0;
  const absSec = Math.abs(diffSec);
  const hrs = Math.floor(absSec / 3600);
  const mins = Math.floor((absSec % 3600) / 60);
  const secs = absSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted = hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;

  const elapsedSeconds = totalSeconds - diffSec;
  const progressPct = Math.max(0, Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100)));

  return {
    remainingSeconds: diffSec,
    totalSeconds,
    progressPct,
    label: isOvertime ? `+${formatted} over` : `${formatted} left`,
    isOvertime,
    isEndingSoon: !isOvertime && diffSec <= 600,
  };
}

export const AdminDashboardHome: React.FC<AdminDashboardHomeProps> = ({
  stats,
  pendingBookings,
  activeBookings,
  waitingArrivalsCount = 0,
  onOpenWalkIn,
  onNavigate,
  onAcceptBooking,
  onRejectBooking,
  onStartSession,
  onRefreshData,
  canManageStore = false,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [startingId, setStartingId] = useState<string | null>(null);

  const hasPlayingSession = activeBookings.some(
    (b) => b.status === 'Playing' || b.sessionStatus === 'active'
  );

  useEffect(() => {
    if (!hasPlayingSession) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [hasPlayingSession]);

  const handleStartClick = async (id: string) => {
    setStartingId(id);
    try {
      await Promise.resolve(onStartSession(id));
    } finally {
      setStartingId(null);
    }
  };
  const [showOfflineForm, setShowOfflineForm] = useState(false);
  const [offlineAmount, setOfflineAmount] = useState('');
  const [offlineMethod, setOfflineMethod] = useState<'cash' | 'upi' | 'mixed'>('cash');
  const [offlineNote, setOfflineNote] = useState('');
  const [isSavingOffline, setIsSavingOffline] = useState(false);
  const [deletingOfflineId, setDeletingOfflineId] = useState<string | null>(null);
  const [offlineFeedback, setOfflineFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const totalRevenue = stats?.todayTotalRevenue ?? 0;
  const gamingRevenue = stats?.todayGamingRevenue ?? 0;
  const snacksRevenue = stats?.todaySnacksRevenue ?? 0;
  const offlineRevenue = stats?.todayOfflineRevenue ?? 0;
  const todayExpenses = stats?.todayExpenses ?? 0;
  const todayNetResult = stats?.todayNetOperatingResult ?? (totalRevenue - todayExpenses);
  const occupancyPct = stats?.occupancyPercent ?? 0;
  const offlineEntries = stats?.todayOfflineEntries ?? [];

  const gamingSharePct =
    totalRevenue > 0 ? Math.round((gamingRevenue / totalRevenue) * 100) : 0;
  const snacksSharePct =
    totalRevenue > 0 ? Math.round((snacksRevenue / totalRevenue) * 100) : 0;
  const offlineSharePct =
    totalRevenue > 0 ? Math.max(0, 100 - gamingSharePct - snacksSharePct) : 0;

  const handleSaveOfflineRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(offlineAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setOfflineFeedback({ type: 'error', text: 'Enter a valid amount greater than ₹0.' });
      return;
    }

    setIsSavingOffline(true);
    setOfflineFeedback(null);
    try {
      await adminApi.addOfflineRevenue({
        amount: Math.round(parsedAmount),
        paymentMethod: offlineMethod,
        note: offlineNote.trim() || undefined,
      });
      setOfflineAmount('');
      setOfflineNote('');
      setShowOfflineForm(false);
      setOfflineFeedback({
        type: 'success',
        text: `Added ${formatInr(parsedAmount)} to today's offline store revenue.`,
      });
      onRefreshData();
    } catch (err: any) {
      setOfflineFeedback({
        type: 'error',
        text: err.message || 'Could not save offline revenue entry.',
      });
    } finally {
      setIsSavingOffline(false);
    }
  };

  const handleDeleteOfflineEntry = async (id: string) => {
    setDeletingOfflineId(id);
    setOfflineFeedback(null);
    try {
      await adminApi.deleteOfflineRevenue(id);
      setOfflineFeedback({
        type: 'success',
        text: 'Offline revenue entry removed.',
      });
      onRefreshData();
    } catch (err: any) {
      setOfflineFeedback({
        type: 'error',
        text: err.message || 'Could not remove entry.',
      });
    } finally {
      setDeletingOfflineId(null);
    }
  };

  const stations = stats?.stations ?? {
    available: 0,
    currentlyPlaying: 0,
    reserved: 0,
    maintenance: 0,
    offline: 0,
    total: 6,
  };
  const stationTotal = Math.max(stations.total || 6, 1);

  const bookingLedger = [
    { label: 'Total today', value: stats?.totalBookings ?? 0, tone: 'text-[#171717]' },
    {
      label: 'Pending approval',
      value: stats?.pendingBookings ?? 0,
      tone: (stats?.pendingBookings ?? 0) > 0 ? 'text-[#b45309]' : 'text-[#525252]',
    },
    { label: 'Confirmed', value: stats?.confirmedBookings ?? 0, tone: 'text-[#171717]' },
    { label: 'Active sessions', value: stats?.activeSessions ?? 0, tone: 'text-[#16a34a]' },
    { label: 'Completed', value: stats?.completedSessions ?? 0, tone: 'text-[#525252]' },
    {
      label: 'Cancelled',
      value: stats?.cancelledBookings ?? 0,
      tone: (stats?.cancelledBookings ?? 0) > 0 ? 'text-[#dc2626]' : 'text-[#737373]',
    },
    { label: 'No-shows', value: stats?.noShows ?? 0, tone: 'text-[#737373]' },
  ];

  const stationBreakdown = [
    {
      label: 'Available',
      count: stations.available,
      barColor: 'bg-[#16a34a]',
      dotColor: 'bg-[#16a34a]',
    },
    {
      label: 'Playing',
      count: stations.currentlyPlaying,
      barColor: 'bg-[#d97706]',
      dotColor: 'bg-[#d97706]',
    },
    {
      label: 'Reserved',
      count: stations.reserved,
      barColor: 'bg-[#525252]',
      dotColor: 'bg-[#525252]',
    },
    {
      label: 'Maintenance',
      count: stations.maintenance,
      barColor: 'bg-[#dc2626]',
      dotColor: 'bg-[#dc2626]',
    },
    {
      label: 'Offline',
      count: stations.offline,
      barColor: 'bg-[#d4d4d8]',
      dotColor: 'bg-[#a1a1aa]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-[#171717]">
            Operations overview
          </h1>
          <p className="mt-1 text-sm text-[#525252]">
            {stats?.today || 'Today'} · Vidya Nagar floor capacity, approvals, and shift revenue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('qr_checkin')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-900/[0.1] bg-white px-3.5 text-[13px] font-medium text-[#171717] transition-colors duration-150 hover:bg-[#f4f4f5] cursor-pointer whitespace-nowrap shrink-0"
          >
            <QrCode className="h-4 w-4 text-amber-600" strokeWidth={1.75} />
            <span>QR Check-In</span>
            {waitingArrivalsCount > 0 && (
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900 tabular-nums">
                {waitingArrivalsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('floor')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-900/[0.1] bg-white px-3.5 text-[13px] font-medium text-[#171717] transition-colors duration-150 hover:bg-[#f4f4f5] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Live floor</span>
            <ArrowRight className="h-4 w-4 text-[#737373]" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-900/[0.1] bg-white px-3.5 text-[13px] font-medium text-[#171717] transition-colors duration-150 hover:bg-[#f4f4f5] cursor-pointer whitespace-nowrap shrink-0"
          >
            <IndianRupee className="h-4 w-4 text-slate-600" strokeWidth={1.75} />
            <span>Expenses</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowOfflineForm((prev) => !prev);
              setOfflineFeedback(null);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAB308] bg-[#FEF9C3] px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#FACC15] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Store className="h-4 w-4" strokeWidth={1.75} />
            <span>Add offline revenue</span>
          </button>
          <button
            type="button"
            onClick={onOpenWalkIn}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 text-[13px] font-semibold text-[#0F172A] transition-[background-color,transform] duration-150 hover:bg-[#EAB308] active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>New walk-in</span>
          </button>
        </div>
      </div>

      {/* One-Click Store Closure & Booking Control (Hold to confirm) */}
      <AdminStoreStatusCard
        canManageStore={canManageStore}
        onNavigateBookings={() => onNavigate('bookings')}
        onRefreshData={onRefreshData}
      />

      {/* Revenue Strip: 4 clean numeric cards + proportional mix bar + quick offline entry */}
      <section aria-label="Today's revenue" className="rounded-2xl border border-neutral-900/[0.08] bg-white overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-neutral-900/[0.08] sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-4">
          <div className="p-6">
            <span className="block text-[13px] text-[#525252]">Today's total revenue</span>
            <span className="mt-2 block font-mono text-[30px] font-medium leading-none tabular-nums text-[#171717]">
              {formatInr(totalRevenue)}
            </span>
            <span className="mt-2 block font-mono text-xs tabular-nums text-emerald-700">
              Collected today: {formatInr(stats?.todayCollectedRevenue ?? 0)}
            </span>
          </div>

          <div className="p-6 border-t border-neutral-900/[0.08] sm:border-t-0">
            <span className="block text-[13px] text-[#525252]">Gaming sessions</span>
            <span className="mt-2 block font-mono text-[30px] font-medium leading-none tabular-nums text-[#171717]">
              {formatInr(gamingRevenue)}
            </span>
            <span className="mt-2 block font-mono text-xs tabular-nums text-[#b45309]">
              {totalRevenue > 0 ? `${gamingSharePct}% of daily total` : 'No sessions settled yet'}
            </span>
          </div>

          <div className="p-6 border-t border-neutral-900/[0.08] xl:border-t-0">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[13px] text-[#525252]">Snacks & drinks</span>
              <button
                type="button"
                onClick={() => onNavigate('snacks')}
                className="text-[11px] font-medium text-amber-700 hover:text-[#0F172A] cursor-pointer"
              >
                View menu
              </button>
            </div>
            <span className="mt-2 block font-mono text-[30px] font-medium leading-none tabular-nums text-[#171717]">
              {formatInr(snacksRevenue)}
            </span>
            <span className="mt-2 block font-mono text-xs tabular-nums text-[#737373]">
              {totalRevenue > 0 ? `${snacksSharePct}% of daily total` : 'No refreshment sales yet'}
            </span>
          </div>

          <div className="p-6 border-t border-neutral-900/[0.08] xl:border-t-0 bg-[#FFFDF2]/70">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[13px] font-medium text-[#0F172A]">Offline store</span>
              <button
                type="button"
                onClick={() => {
                  setShowOfflineForm((prev) => !prev);
                  setOfflineFeedback(null);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-[#FACC15] px-2 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EAB308] cursor-pointer transition-colors"
              >
                <Plus className="h-3 w-3" />
                <span>{showOfflineForm ? 'Close' : 'Add'}</span>
              </button>
            </div>
            <span className="mt-2 block font-mono text-[30px] font-medium leading-none tabular-nums text-[#171717]">
              {formatInr(offlineRevenue)}
            </span>
            <span className="mt-2 block text-xs text-[#737373]">
              {offlineEntries.length > 0
                ? `${offlineEntries.length} lump-sum ${offlineEntries.length === 1 ? 'entry' : 'entries'} today`
                : 'Single total entry — no walk-in forms'}
            </span>
          </div>
        </div>

        {/* Inline Single-Amount Daily Offline Revenue Form */}
        {showOfflineForm && (
          <form
            onSubmit={handleSaveOfflineRevenue}
            className="border-t border-amber-200 bg-[#FEFCE8]/70 px-6 py-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Log today's offline store revenue
                </h3>
                <p className="text-xs text-slate-600">
                  Enter one combined amount for walk-in store collections — updates Overview, P&L, Daily Closing, and Reports automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfflineForm(false)}
                className="self-end sm:self-center p-1 rounded-lg text-slate-500 hover:bg-amber-100 hover:text-[#0F172A] cursor-pointer"
                aria-label="Close offline revenue form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Total Amount (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  autoFocus
                  value={offlineAmount}
                  onChange={(e) => setOfflineAmount(e.target.value)}
                  placeholder="e.g. 2500"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/30 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Mode (Optional)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['cash', 'upi', 'mixed'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setOfflineMethod(mode)}
                      className={`h-10 rounded-lg text-xs font-semibold uppercase transition-colors cursor-pointer border ${
                        offlineMethod === mode
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={offlineNote}
                  onChange={(e) => setOfflineNote(e.target.value)}
                  placeholder="e.g. Afternoon & evening walk-ins"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/30 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="submit"
                  disabled={isSavingOffline}
                  className="h-10 w-full rounded-lg bg-[#FACC15] px-4 text-xs font-bold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSavingOffline ? 'Saving...' : 'Save Total'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Inline Feedback Banner */}
        {offlineFeedback && (
          <div
            className={`border-t px-6 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
              offlineFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {offlineFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              )}
              <span>{offlineFeedback.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setOfflineFeedback(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Today's Recorded Offline Entries (compact removable list) */}
        {offlineEntries.length > 0 && (
          <div className="border-t border-neutral-900/[0.08] bg-[#F8F9FB] px-6 py-3">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              <span>Today's offline store entries</span>
              <span className="font-mono text-[#0F172A]">Total {formatInr(offlineRevenue)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {offlineEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                >
                  <span className="font-mono font-bold text-[#0F172A]">{formatInr(entry.amount)}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    {entry.paymentMethod}
                  </span>
                  {entry.note && (
                    <span className="text-slate-500 max-w-[180px] truncate">{entry.note}</span>
                  )}
                  <HoldToConfirmButton
                    size="sm"
                    variant="danger"
                    durationMs={1150}
                    isSubmitting={deletingOfflineId === entry.id}
                    submittingLabel="Deleting…"
                    label="Hold to delete"
                    holdingLabel="Keep holding…"
                    earlyReleaseLabel="Hold longer"
                    icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                    onConfirm={() => handleDeleteOfflineEntry(entry.id)}
                    className="ml-1 shrink-0 whitespace-nowrap"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quiet Revenue Mix Bar + Operating Result Strip */}
        <div className="border-t border-neutral-900/[0.08] px-6 py-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-neutral-900/[0.06]">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase block">Today&apos;s Expenses</span>
                <span className="font-mono text-sm font-bold text-orange-700">{formatInr(todayExpenses)}</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-[11px] font-semibold text-amber-700 hover:text-slate-900 cursor-pointer"
              >
                Ledger →
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase block">Net Operating Result</span>
                <span className={`font-mono text-sm font-bold ${todayNetResult >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {todayNetResult >= 0 ? formatInr(todayNetResult) : `-${formatInr(Math.abs(todayNetResult))}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pnl')}
                className="text-[11px] font-semibold text-amber-700 hover:text-slate-900 cursor-pointer"
              >
                P&amp;L →
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase block">Live Floor Occupancy</span>
                <span className="font-mono text-sm font-bold text-slate-900">{occupancyPct}%</span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {stations.available}/{stationTotal} free
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#737373]">
            <span>Revenue split</span>
            <span className="font-mono tabular-nums">
              Gaming {gamingSharePct}% · Snacks {snacksSharePct}% · Offline {offlineSharePct}%
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#f4f4f5]">
            {totalRevenue > 0 && (
              <>
                <div
                  className="h-full bg-[#d97706] transition-[width] duration-300"
                  style={{ width: `${gamingSharePct}%` }}
                />
                <div
                  className="h-full bg-[#78716c] transition-[width] duration-300"
                  style={{ width: `${snacksSharePct}%` }}
                />
                <div
                  className="h-full bg-[#0F172A] transition-[width] duration-300"
                  style={{ width: `${offlineSharePct}%` }}
                />
              </>
            )}
          </div>
        </div>
      </section>

      {/* Main Asymmetric Operations Grid (8 cols primary work / 4 cols ledger & live play) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Floor Capacity + Pending Approvals Queue */}
        <div className="space-y-6 lg:col-span-8">
          {/* 6-Bay Station Capacity */}
          <section
            aria-label="Station capacity"
            className="rounded-2xl border border-neutral-900/[0.08] bg-white p-6"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-medium text-[#171717]">
                  Floor capacity
                </h2>
                <p className="mt-0.5 text-[13px] text-[#737373]">
                  {stations.total || 6} physical bays across PS5, racing simulator, and VR
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('floor')}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#525252] transition-colors hover:text-[#171717] cursor-pointer"
              >
                <span>Open grid</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Single stacked capacity bar */}
            <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#f4f4f5]">
              {stationBreakdown.map((seg) =>
                seg.count > 0 ? (
                  <div
                    key={seg.label}
                    className={`${seg.barColor} h-full`}
                    style={{ width: `${(seg.count / stationTotal) * 100}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                ) : null
              )}
            </div>

            {/* Aligned 5-column numeric legend */}
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">
              {stationBreakdown.map((seg) => (
                <div key={seg.label}>
                  <div className="flex items-center gap-2 text-xs text-[#525252]">
                    <span className={`h-2 w-2 rounded-full ${seg.dotColor}`} aria-hidden="true" />
                    <span>{seg.label}</span>
                  </div>
                  <span className="mt-1 block font-mono text-xl font-medium tabular-nums text-[#171717]">
                    {seg.count}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Pending Approvals Queue (Hairline-divided rows, no nested boxes) */}
          <section
            aria-label="Pending bookings"
            className="rounded-2xl border border-neutral-900/[0.08] bg-white"
          >
            <div className="flex items-center justify-between gap-4 border-b border-neutral-900/[0.08] px-6 py-4">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-display text-base font-medium text-[#171717]">
                  Pending approvals
                </h2>
                <span className="font-mono text-xs tabular-nums text-[#737373]">
                  {pendingBookings.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="text-[13px] font-medium text-[#525252] transition-colors hover:text-[#171717] cursor-pointer"
              >
                View all bookings
              </button>
            </div>

            {pendingBookings.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-[#171717]">Queue is clear</p>
                <p className="mt-1 text-xs text-[#737373]">
                  All customer slot requests have been processed
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-900/[0.08]">
                {pendingBookings.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col gap-3 px-6 py-4 transition-colors duration-150 hover:bg-[#fafafa] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium text-[#171717]">{b.customerName}</span>
                        <span className="font-mono text-xs tabular-nums text-[#737373]">
                          {b.customerPhone}
                        </span>
                        <span className="text-[#d4d4d8]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#737373]">
                          {b.bookingCode}
                        </span>
                      </div>
                      <div className="text-[13px] text-[#525252]">
                        <span>{b.experienceName}</span>
                        <span className="mx-1.5 text-[#d4d4d8]" aria-hidden="true">
                          ·
                        </span>
                        <span title={isAnyGameBooking(b.gameName) ? ANY_GAME_FLEX_NOTE : undefined}>
                          {getDisplayGameTitle(b.gameName)}
                        </span>
                        <span className="mx-1.5 text-[#d4d4d8]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#171717]">
                          {b.displayTimeRange}
                        </span>
                        <span className="ml-1.5 text-xs text-[#737373]">({formatDateIN(b.date)})</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
                      <span className="font-mono text-sm font-medium tabular-nums text-[#171717]">
                        {formatInr(b.pricing?.grandTotal)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRejectBooking(b.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-900/[0.1] bg-white px-3 text-xs font-medium text-[#525252] transition-colors duration-150 hover:border-[#dc2626]/40 hover:text-[#dc2626] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAcceptBooking(b.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#FACC15] px-3 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#EAB308] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Accept</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns: Today's Bookings Ledger + Active Floor Sessions */}
        <div className="space-y-6 lg:col-span-4">
          {/* Booking Status Ledger */}
          <section
            aria-label="Today's bookings summary"
            className="rounded-2xl border border-neutral-900/[0.08] bg-white p-6"
          >
            <h2 className="font-display text-base font-medium text-[#171717]">
              Today's bookings
            </h2>
            <p className="mt-0.5 text-[13px] text-[#737373]">
              Status breakdown across all channels
            </p>

            <dl className="mt-4 divide-y divide-neutral-900/[0.06]">
              {bookingLedger.map((row) => (
                <div
                  key={row.label}
                  className="flex h-9 items-center justify-between text-sm"
                >
                  <dt className="text-[#525252]">{row.label}</dt>
                  <dd className={`font-mono font-medium tabular-nums ${row.tone}`}>
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Active & Checked-In Sessions */}
          <section
            aria-label="Active sessions"
            className="rounded-2xl border border-neutral-900/[0.08] bg-white"
          >
            <div className="flex items-center justify-between gap-4 border-b border-neutral-900/[0.08] px-6 py-4">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-base font-medium text-[#171717]">
                  Active on floor
                </h2>
                <span className="font-mono text-xs tabular-nums text-[#737373]">
                  {activeBookings.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('qr_checkin')}
                className="text-[13px] font-medium text-[#525252] transition-colors hover:text-[#171717] cursor-pointer"
              >
                Check-In
              </button>
            </div>

            {activeBookings.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-[#171717]">No active sessions</p>
                <p className="mt-1 text-xs text-[#737373]">
                  Start a walk-in or check in an arriving guest
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-900/[0.08]">
                {activeBookings.slice(0, 6).map((b) => {
                  const countdown = getSessionCountdown(b, nowMs);
                  return (
                    <div key={b.id} className="px-6 py-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-[#b45309]">
                          {b.stationName}
                        </span>
                        {countdown ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              countdown.isOvertime
                                ? 'bg-rose-100 text-rose-700'
                                : countdown.isEndingSoon
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <Clock className="h-3 w-3" strokeWidth={2} />
                            <span>{countdown.label}</span>
                          </span>
                        ) : (
                          <span className="text-[#525252]">{b.status}</span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-[#171717] truncate">
                          {b.customerName}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#737373] shrink-0">
                          {b.displayTimeRange}
                        </span>
                      </div>
                      <div className="text-xs text-[#737373]">
                        {b.gameName || b.experienceName} · {b.playersCount}{' '}
                        {b.playersCount === 1 ? 'player' : 'players'}
                      </div>
                      {countdown && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full transition-[width] duration-500 ${
                              countdown.isOvertime
                                ? 'bg-rose-500'
                                : countdown.isEndingSoon
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${countdown.progressPct}%` }}
                          />
                        </div>
                      )}
                      {b.status === 'Customer Arrived' && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={startingId === b.id}
                            onClick={() => handleStartClick(b.id)}
                            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>{startingId === b.id ? 'Starting...' : 'Start session'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
