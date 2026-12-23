import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarOff,
  CheckCircle2,
  Clock,
  DoorClosed,
  DoorOpen,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AffectedBookingSummary, StoreClosureStatusPayload } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { formatDateIN } from '../../utils/financeExport';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

interface AdminStoreStatusCardProps {
  canManageStore: boolean;
  onNavigateBookings?: () => void;
  onRefreshData?: () => void;
}

type ConfirmModalState =
  | { kind: 'close_today' }
  | { kind: 'reopen_today' }
  | { kind: 'reopen_date'; date: string }
  | { kind: 'schedule_dates' }
  | null;

function buildUpcomingIstDates(todayIso: string, days: number): Array<{ dateStr: string; dayShort: string; shortLabel: string; isToday: boolean }> {
  const [y, m, d] = todayIso.split('-').map(Number);
  const out: Array<{ dateStr: string; dayShort: string; shortLabel: string; isToday: boolean }> = [];
  for (let i = 0; i < days; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const dateStr = `${yy}-${mm}-${dd}`;
    out.push({
      dateStr,
      dayShort: i === 0 ? 'Today' : i === 1 ? 'Tmrw' : dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
      shortLabel: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
      isToday: i === 0,
    });
  }
  return out;
}

function parseTimeToMinutes(hm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function minutesToTimeStr(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatTimeDisplay(hm: string): string {
  const total = parseTimeToMinutes(hm);
  if (total === null) return hm;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function getCurrentIstMinutes(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hh * 60 + mm;
}

function getDefaultCloseTimeRange(): { startTime: string; endTime: string } {
  const nowMin = getCurrentIstMinutes();
  const roundedStart = Math.ceil(nowMin / 30) * 30;
  if (roundedStart >= 23 * 60 + 30) {
    return { startTime: '23:00', endTime: '23:59' };
  }
  const end = Math.min(roundedStart + 120, 23 * 60 + 59);
  return {
    startTime: minutesToTimeStr(roundedStart),
    endTime: minutesToTimeStr(end),
  };
}

export const AdminStoreStatusCard: React.FC<AdminStoreStatusCardProps> = ({
  canManageStore,
  onNavigateBookings,
  onRefreshData,
}) => {
  const [storeStatus, setStoreStatus] = useState<StoreClosureStatusPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [modalState, setModalState] = useState<ConfirmModalState>(null);
  const [reason, setReason] = useState('');
  const [closeTodayMode, setCloseTodayMode] = useState<'full_day' | 'time_range'>('full_day');
  const [closeStartTime, setCloseStartTime] = useState('14:00');
  const [closeEndTime, setCloseEndTime] = useState('16:00');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [customDate, setCustomDate] = useState('');
  const [affectedBookings, setAffectedBookings] = useState<AffectedBookingSummary[]>([]);
  const [isCheckingAffected, setIsCheckingAffected] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await adminApi.getStoreStatus();
      setStoreStatus(data);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load store status.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'STORE_HOURS_CHANGED' ||
      event.type === 'SETTINGS_UPDATED' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'BOOKING_CANCELLED'
    ) {
      void loadStatus();
    }
  });

  const upcomingPickerDates = useMemo(() => {
    if (!storeStatus?.todayDate) return [];
    return buildUpcomingIstDates(storeStatus.todayDate, 14);
  }, [storeStatus?.todayDate]);

  const closeTodayTimeError = useMemo(() => {
    if (modalState?.kind !== 'close_today' || closeTodayMode !== 'time_range') return null;
    const startMin = parseTimeToMinutes(closeStartTime);
    const endMin = parseTimeToMinutes(closeEndTime);
    if (startMin === null || endMin === null) {
      return 'Choose both a start time and an end time.';
    }
    if (startMin >= endMin) {
      return 'End time must be after start time.';
    }
    if (endMin <= getCurrentIstMinutes()) {
      return 'End time must be in the future (IST).';
    }
    return null;
  }, [modalState?.kind, closeTodayMode, closeStartTime, closeEndTime]);

  const fetchAffectedPreview = useCallback(
    async (dates: string[], timeRange?: { startTime: string; endTime: string }) => {
      if (!canManageStore || dates.length === 0) {
        setAffectedBookings([]);
        return;
      }
      setIsCheckingAffected(true);
      try {
        const list = await adminApi.getAffectedBookings(dates, timeRange);
        setAffectedBookings(list);
      } catch {
        setAffectedBookings([]);
      } finally {
        setIsCheckingAffected(false);
      }
    },
    [canManageStore]
  );

  useEffect(() => {
    if (modalState?.kind !== 'close_today' || !storeStatus?.todayDate) return;
    if (closeTodayMode === 'full_day') {
      void fetchAffectedPreview([storeStatus.todayDate]);
      return;
    }
    if (closeTodayTimeError) {
      setAffectedBookings([]);
      return;
    }
    void fetchAffectedPreview([storeStatus.todayDate], {
      startTime: closeStartTime,
      endTime: closeEndTime,
    });
  }, [
    modalState?.kind,
    storeStatus?.todayDate,
    closeTodayMode,
    closeStartTime,
    closeEndTime,
    closeTodayTimeError,
    fetchAffectedPreview,
  ]);

  const openCloseTodayModal = () => {
    if (!storeStatus) return;
    const defaults = getDefaultCloseTimeRange();
    setReason('');
    setCloseTodayMode('full_day');
    setCloseStartTime(defaults.startTime);
    setCloseEndTime(defaults.endTime);
    setFeedback(null);
    setModalState({ kind: 'close_today' });
  };

  const openScheduleModal = () => {
    setReason('');
    setSelectedDates([]);
    setCustomDate('');
    setAffectedBookings([]);
    setFeedback(null);
    setModalState({ kind: 'schedule_dates' });
  };

  const openReopenTodayModal = () => {
    setReason('');
    setFeedback(null);
    setAffectedBookings([]);
    setModalState({ kind: 'reopen_today' });
  };

  const openReopenDateModal = (date: string) => {
    setReason('');
    setFeedback(null);
    setAffectedBookings([]);
    setModalState({ kind: 'reopen_date', date });
  };

  const toggleDateSelection = (dateStr: string) => {
    setSelectedDates((prev) => {
      const next = prev.includes(dateStr)
        ? prev.filter((d) => d !== dateStr)
        : [...prev, dateStr].sort();
      void fetchAffectedPreview(next);
      return next;
    });
  };

  const handleAddCustomDate = () => {
    if (!customDate || !storeStatus) return;
    if (customDate < storeStatus.todayDate) return;
    setSelectedDates((prev) => {
      if (prev.includes(customDate)) return prev;
      const next = [...prev, customDate].sort();
      void fetchAffectedPreview(next);
      return next;
    });
    setCustomDate('');
  };

  const executeConfirmedAction = async () => {
    if (!modalState) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      if (modalState.kind === 'close_today') {
        if (closeTodayMode === 'time_range' && closeTodayTimeError) {
          throw new Error(closeTodayTimeError);
        }
        const res = await adminApi.closeStore({
          mode: 'today',
          reason: reason.trim() || undefined,
          ...(closeTodayMode === 'time_range'
            ? { startTime: closeStartTime, endTime: closeEndTime }
            : {}),
        });
        setStoreStatus(res.data);
        setFeedback({ type: 'success', text: res.message });
      } else if (modalState.kind === 'schedule_dates') {
        if (selectedDates.length === 0) {
          throw new Error('Select at least one date to close.');
        }
        const res = await adminApi.closeStore({
          mode: 'dates',
          dates: selectedDates,
          reason: reason.trim() || undefined,
        });
        setStoreStatus(res.data);
        setFeedback({ type: 'success', text: res.message });
      } else if (modalState.kind === 'reopen_today') {
        const res = await adminApi.reopenStore({
          mode: 'today',
          reason: reason.trim() || undefined,
        });
        setStoreStatus(res.data);
        setFeedback({ type: 'success', text: res.message });
      } else if (modalState.kind === 'reopen_date') {
        const res = await adminApi.reopenStore({
          mode: 'dates',
          dates: [modalState.date],
          reason: reason.trim() || undefined,
        });
        setStoreStatus(res.data);
        setFeedback({ type: 'success', text: `Reopened ${formatDateIN(modalState.date)}.` });
      }
      setModalState(null);
      setReason('');
      setSelectedDates([]);
      setAffectedBookings([]);
      onRefreshData?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not update store status.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading && !storeStatus) {
    return (
      <section
        aria-label="Store status control"
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
              Store Status
            </h2>
            <p className="text-xs text-slate-500">Loading store open and scheduled closure status...</p>
          </div>
        </div>
      </section>
    );
  }

  if (!storeStatus) {
    return (
      <section
        aria-label="Store status control"
        className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>{loadError || 'Store status could not be loaded.'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void loadStatus();
            }}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      </section>
    );
  }

  const isClosedToday = storeStatus.isClosedToday;
  const hasScheduled = storeStatus.upcomingClosures.length > 0;
  const closedDatesSet = new Set(storeStatus.activeClosures.map((c) => c.date));

  const todayStart = storeStatus.todayClosure?.startTime;
  const todayEnd = storeStatus.todayClosure?.endTime;
  const isPartialTodayClosure = Boolean(isClosedToday && todayStart && todayEnd);

  const statusMeta = isClosedToday
    ? isPartialTodayClosure
      ? {
          label: `Closed ${formatTimeDisplay(todayStart!)} – ${formatTimeDisplay(todayEnd!)}`,
          pillClass: 'border-rose-300 bg-rose-50 text-rose-800',
          dotClass: 'bg-rose-600',
          cardBorder: 'border-rose-200 bg-rose-50/35',
          summary: storeStatus.todayClosure?.reason
            ? `${storeStatus.todayClosure.reason} — Online bookings paused from ${formatTimeDisplay(todayStart!)} to ${formatTimeDisplay(todayEnd!)} (auto-reopens after ${formatTimeDisplay(todayEnd!)} IST).`
            : `Online bookings are paused from ${formatTimeDisplay(todayStart!)} to ${formatTimeDisplay(todayEnd!)} (auto-reopens after ${formatTimeDisplay(todayEnd!)} IST). Other hours stay open.`,
        }
      : {
          label: 'Closed Today',
          pillClass: 'border-rose-300 bg-rose-50 text-rose-800',
          dotClass: 'bg-rose-600',
          cardBorder: 'border-rose-200 bg-rose-50/35',
          summary:
            storeStatus.todayClosure?.reason ||
            'Online bookings are paused for the rest of today (auto-reopens tomorrow IST).',
        }
    : hasScheduled
    ? {
        label: 'Scheduled Closure',
        pillClass: 'border-amber-300 bg-amber-50 text-amber-900',
        dotClass: 'bg-amber-600',
        cardBorder: 'border-amber-200 bg-amber-50/30',
        summary: `Open today. ${storeStatus.upcomingClosures.length} upcoming closed ${
          storeStatus.upcomingClosures.length === 1 ? 'date' : 'dates'
        } scheduled.`,
      }
    : {
        label: 'Open',
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        dotClass: 'bg-emerald-600',
        cardBorder: 'border-slate-200 bg-white',
        summary: 'Online bookings are open for all operating hours (Asia/Kolkata).',
      };

  return (
    <section
      aria-label="Store status control"
      className={`rounded-2xl border p-4 sm:p-5 transition-colors ${statusMeta.cardBorder}`}
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
              Store Status
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.pillClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
              <span>{statusMeta.label}</span>
            </span>
            {storeStatus.affectedBookingsToday > 0 && !isClosedToday && (
              <span className="text-[11px] font-medium text-slate-500">
                {storeStatus.affectedBookingsToday} active booking{storeStatus.affectedBookingsToday === 1 ? '' : 's'} today
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{statusMeta.summary}</p>
        </div>

        {canManageStore && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isClosedToday ? (
              <button
                type="button"
                onClick={openReopenTodayModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <DoorOpen className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Reopen Store</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openCloseTodayModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 cursor-pointer whitespace-nowrap"
              >
                <DoorClosed className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Close Store Today</span>
              </button>
            )}

            <button
              type="button"
              onClick={openScheduleModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <CalendarOff className="h-4 w-4 shrink-0 text-slate-600" strokeWidth={1.75} />
              <span>Close Selected Dates</span>
            </button>
          </div>
        )}
      </div>

      {/* Upcoming scheduled closure dates list with individual Reopen actions */}
      {storeStatus.upcomingClosures.length > 0 && (
        <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500">Scheduled closed dates:</span>
          {storeStatus.upcomingClosures.map((c) => (
            <span
              key={c.date}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs text-slate-800"
              title={c.reason || `Closed by ${c.closedBy}`}
            >
              <Calendar className="h-3 w-3 text-amber-700 shrink-0" />
              <span className="font-mono font-semibold tabular-nums">{formatDateIN(c.date)}</span>
              {c.reason && <span className="text-[11px] text-slate-500 max-w-[120px] truncate">{c.reason}</span>}
              {canManageStore && (
                <button
                  type="button"
                  onClick={() => openReopenDateModal(c.date)}
                  aria-label={`Reopen ${formatDateIN(c.date)}`}
                  title={`Reopen ${formatDateIN(c.date)}`}
                  className="ml-0.5 rounded px-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                >
                  Reopen
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss status message"
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Confirmation Dialog with Affected Bookings Protection & Hold-to-Confirm */}
      {modalState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-closure-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4"
          onClick={() => !isSubmitting && setModalState(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <h3 id="store-closure-modal-title" className="font-display text-base font-semibold text-slate-900">
                  {modalState.kind === 'close_today'
                    ? 'Close Store Today'
                    : modalState.kind === 'schedule_dates'
                    ? 'Close Store on Selected Dates'
                    : modalState.kind === 'reopen_today'
                    ? 'Reopen Store Today'
                    : `Reopen ${formatDateIN(modalState.date)}`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Asia/Kolkata timezone. Recorded in the audit log.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setModalState(null)}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {modalState.kind === 'close_today' && (
                <div className="space-y-3">
                  <div
                    role="radiogroup"
                    aria-label="Closure duration for today"
                    className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={closeTodayMode === 'full_day'}
                      onClick={() => setCloseTodayMode('full_day')}
                      className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        closeTodayMode === 'full_day'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Full remaining day
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={closeTodayMode === 'time_range'}
                      onClick={() => setCloseTodayMode('time_range')}
                      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        closeTodayMode === 'time_range'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>Choose time</span>
                    </button>
                  </div>

                  {closeTodayMode === 'full_day' ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 leading-relaxed">
                      Online bookings for the rest of today ({formatDateIN(storeStatus.todayDate)}) will be paused immediately. The store automatically reopens tomorrow without any manual step.
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="close-today-start" className="block text-[11px] font-semibold text-rose-950 mb-1">
                            Close from
                          </label>
                          <input
                            id="close-today-start"
                            type="time"
                            value={closeStartTime}
                            onChange={(e) => setCloseStartTime(e.target.value)}
                            className="h-9 w-full rounded-lg border border-rose-200 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-rose-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="close-today-end" className="block text-[11px] font-semibold text-rose-950 mb-1">
                            Close until
                          </label>
                          <input
                            id="close-today-end"
                            type="time"
                            value={closeEndTime}
                            onChange={(e) => setCloseEndTime(e.target.value)}
                            className="h-9 w-full rounded-lg border border-rose-200 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-rose-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      {closeTodayTimeError ? (
                        <p className="text-[11px] font-medium text-rose-700">{closeTodayTimeError}</p>
                      ) : (
                        <p className="text-[11px] text-rose-900 leading-relaxed">
                          Only slots overlapping {formatTimeDisplay(closeStartTime)} – {formatTimeDisplay(closeEndTime)} today will be blocked. Auto-reopens after {formatTimeDisplay(closeEndTime)} IST.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {modalState.kind === 'reopen_today' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 leading-relaxed">
                  Normal online booking availability for today ({formatDateIN(storeStatus.todayDate)}) will be restored immediately on the website.
                </div>
              )}

              {modalState.kind === 'reopen_date' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 leading-relaxed">
                  Removes the scheduled closure for {formatDateIN(modalState.date)} so customers can book slots again immediately.
                </div>
              )}

              {modalState.kind === 'schedule_dates' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Select one or more dates to close online bookings:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {upcomingPickerDates.map((d) => {
                      const alreadyClosed = closedDatesSet.has(d.dateStr);
                      const isPicked = selectedDates.includes(d.dateStr);
                      return (
                        <button
                          key={d.dateStr}
                          type="button"
                          onClick={() => toggleDateSelection(d.dateStr)}
                          className={`rounded-lg border px-2 py-2 text-center text-xs transition-colors cursor-pointer ${
                            isPicked
                              ? 'border-rose-600 bg-rose-600 text-white font-semibold'
                              : alreadyClosed
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          <span className="block text-[10px] opacity-80">{d.dayShort}</span>
                          <span className="block font-mono tabular-nums font-semibold">{d.shortLabel}</span>
                          {alreadyClosed && !isPicked && (
                            <span className="block text-[9px] text-amber-800">Already closed</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="date"
                      min={storeStatus.todayDate}
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      aria-label="Pick another date"
                      className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-slate-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!customDate}
                      onClick={handleAddCustomDate}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      Add date
                    </button>
                  </div>

                  {selectedDates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDates.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDateSelection(d)}
                          className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
                        >
                          <span>{formatDateIN(d)}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Affected Bookings Warning (Protected — Never Auto-Cancelled) */}
              {(modalState.kind === 'close_today' || (modalState.kind === 'schedule_dates' && selectedDates.length > 0)) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                      <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                      <span>
                        {isCheckingAffected
                          ? 'Checking existing bookings...'
                          : `${affectedBookings.length} existing booking${affectedBookings.length === 1 ? '' : 's'} affected (protected)`}
                      </span>
                    </span>
                    {affectedBookings.length > 0 && onNavigateBookings && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalState(null);
                          onNavigateBookings();
                        }}
                        className="text-[11px] font-semibold text-amber-900 underline hover:text-slate-900 cursor-pointer"
                      >
                        Review in Bookings
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-amber-900/90">
                    Closing the store will NOT cancel or modify existing confirmed bookings. All payment records and history stay protected.
                  </p>
                  {affectedBookings.length > 0 && (
                    <div className="max-h-36 overflow-y-auto divide-y divide-amber-200/70 rounded-lg border border-amber-200 bg-white">
                      {affectedBookings.map((b) => (
                        <div key={b.id} className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {b.customerName} ({b.bookingCode})
                            </p>
                            <p className="text-slate-500 font-mono tabular-nums">
                              {formatDateIN(b.date)} {b.displayTimeRange}
                            </p>
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="store-closure-reason" className="block text-xs font-medium text-slate-700 mb-1">
                  Reason / note (optional)
                </label>
                <input
                  id="store-closure-reason"
                  type="text"
                  maxLength={240}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    modalState.kind === 'reopen_today' || modalState.kind === 'reopen_date'
                      ? 'Back open for regular hours'
                      : 'Maintenance, festival holiday, private event...'
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setModalState(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  disabled={
                    isSubmitting ||
                    (modalState.kind === 'schedule_dates' && selectedDates.length === 0) ||
                    (modalState.kind === 'close_today' && closeTodayMode === 'time_range' && Boolean(closeTodayTimeError))
                  }
                  isSubmitting={isSubmitting}
                  durationMs={1050}
                  variant={
                    modalState.kind === 'close_today' || modalState.kind === 'schedule_dates'
                      ? 'danger'
                      : 'confirm'
                  }
                  label={
                    modalState.kind === 'close_today'
                      ? closeTodayMode === 'time_range' && !closeTodayTimeError
                        ? `Hold to close ${formatTimeDisplay(closeStartTime)} – ${formatTimeDisplay(closeEndTime)}`
                        : 'Hold to close today'
                      : modalState.kind === 'schedule_dates'
                      ? `Hold to close ${selectedDates.length || ''} ${selectedDates.length === 1 ? 'date' : 'dates'}`
                      : 'Hold to reopen store'
                  }
                  holdingLabel="Keep holding..."
                  earlyReleaseLabel="Hold longer"
                  submittingLabel="Saving..."
                  onConfirm={executeConfirmedAction}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
