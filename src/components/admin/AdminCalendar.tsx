import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import { Booking } from '../../../shared/types';
import { formatDateIN, getTodayIST } from '../../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';

interface AdminCalendarProps {
  bookings: Booking[];
  onSelectBooking: (booking: Booking) => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWeekDays(baseDate: Date): Date[] {
  const dayOfWeek = baseDate.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
  });
}

function getWeekdayShort(d: Date): string {
  return d.toLocaleDateString('en-IN', { weekday: 'short' });
}

function getWeekdayLong(d: Date): string {
  return d.toLocaleDateString('en-IN', { weekday: 'long' });
}

export const AdminCalendar: React.FC<AdminCalendarProps> = ({ bookings, onSelectBooking }) => {
  const todayIso = useMemo(() => getTodayIST(), []);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [currentDate, setCurrentDate] = useState<Date>(() => parseIsoLocal(getTodayIST()));
  const [selectedMobileDay, setSelectedMobileDay] = useState<string | null>(null);

  const handlePrev = () => {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    if (viewMode === 'day') d.setDate(d.getDate() - 1);
    else if (viewMode === 'week') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    setCurrentDate(d);
    setSelectedMobileDay(null);
  };

  const handleNext = () => {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    if (viewMode === 'day') d.setDate(d.getDate() + 1);
    else if (viewMode === 'week') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setCurrentDate(d);
    setSelectedMobileDay(null);
  };

  const handleToday = () => {
    setCurrentDate(parseIsoLocal(todayIso));
    setSelectedMobileDay(null);
  };

  const weekDays = useMemo(() => getWeekDays(currentDate), [currentDate]);

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of bookings) {
      const list = map.get(b.date) || [];
      list.push(b);
      map.set(b.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    }
    return map;
  }, [bookings]);

  const activeMonthMeta = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const startOffset = firstOfMonth.getDay() === 0 ? 6 : firstOfMonth.getDay() - 1; // Mon = 0
    return {
      year,
      month,
      daysInMonth: lastOfMonth.getDate(),
      startOffset,
      monthName: firstOfMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      rangeText: `${formatDateIN(toDateStr(firstOfMonth))} to ${formatDateIN(toDateStr(lastOfMonth))}`,
    };
  }, [currentDate]);

  const activeRangeLabel = useMemo(() => {
    if (viewMode === 'day') {
      const dStr = toDateStr(currentDate);
      return `${formatDateIN(dStr)} (${getWeekdayLong(currentDate)})`;
    }
    if (viewMode === 'week') {
      const start = toDateStr(weekDays[0]);
      const end = toDateStr(weekDays[6]);
      return `${formatDateIN(start)} to ${formatDateIN(end)}`;
    }
    return `${activeMonthMeta.monthName} (${activeMonthMeta.rangeText})`;
  }, [viewMode, currentDate, weekDays, activeMonthMeta]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-emerald-50 text-emerald-900 border-emerald-200';
      case 'Playing':
        return 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold';
      case 'Customer Arrived':
        return 'bg-blue-50 text-blue-900 border-blue-200';
      case 'Pending':
        return 'bg-amber-50 text-amber-900 border-amber-200';
      case 'Completed':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      case 'Cancelled':
      case 'Rejected':
        return 'bg-rose-50 text-rose-800 border-rose-200 line-through opacity-70';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const getStatusDot = (status: string) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-emerald-500';
      case 'Playing':
        return 'bg-[#0F172A]';
      case 'Customer Arrived':
        return 'bg-blue-500';
      case 'Pending':
        return 'bg-amber-500';
      case 'Cancelled':
      case 'Rejected':
        return 'bg-rose-500';
      default:
        return 'bg-slate-400';
    }
  };

  const visibleMobileWeekDays = selectedMobileDay
    ? weekDays.filter((d) => toDateStr(d) === selectedMobileDay)
    : weekDays;

  const currentDayStr = toDateStr(currentDate);
  const currentDayBookings = bookingsByDate.get(currentDayStr) || [];

  return (
    <div className="space-y-4">
      {/* Title & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Booking Calendar
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time multi-view timetable across all stations.
          </p>
          <p className="text-xs font-mono tabular-nums font-medium text-slate-700 mt-1">
            {activeRangeLabel}
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Day / Week / Month Switch */}
          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
            {(['day', 'week', 'month'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setViewMode(mode);
                  setSelectedMobileDay(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  viewMode === mode
                    ? 'bg-[#FACC15] text-[#0F172A]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={`Previous ${viewMode}`}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-l-xl cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={`Next ${viewMode}`}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-r-xl cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <>
          {/* Mobile Week View: compact 7-day strip + full-width readable daily agenda */}
          <div className="md:hidden space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-2">
              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((day) => {
                  const dStr = toDateStr(day);
                  const isToday = dStr === todayIso;
                  const isSelected = selectedMobileDay === dStr;
                  const count = (bookingsByDate.get(dStr) || []).length;

                  return (
                    <button
                      key={dStr}
                      type="button"
                      onClick={() => setSelectedMobileDay(isSelected ? null : dStr)}
                      aria-label={`${getWeekdayLong(day)} ${formatDateIN(dStr)}, ${count} booking${count === 1 ? '' : 's'}`}
                      className={`flex flex-col items-center justify-center rounded-xl py-2 px-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        isSelected
                          ? 'bg-slate-900 text-white'
                          : isToday
                          ? 'bg-[#FACC15] text-[#0F172A]'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-medium ${
                          isSelected
                            ? 'text-slate-300'
                            : isToday
                            ? 'text-[#0F172A]/80'
                            : 'text-slate-500'
                        }`}
                      >
                        {getWeekdayShort(day)}
                      </span>
                      <span className="text-xs font-bold tabular-nums mt-0.5">
                        {String(day.getDate()).padStart(2, '0')}
                      </span>
                      <span
                        className={`mt-1 h-1.5 w-1.5 rounded-full ${
                          count > 0
                            ? isSelected
                              ? 'bg-[#FACC15]'
                              : isToday
                              ? 'bg-[#0F172A]'
                              : 'bg-emerald-500'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {selectedMobileDay && (
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between px-1.5 text-xs">
                  <span className="text-slate-600 font-mono tabular-nums">
                    Showing {formatDateIN(selectedMobileDay)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedMobileDay(null)}
                    className="font-semibold text-slate-900 underline underline-offset-2 cursor-pointer"
                  >
                    Show all 7 days
                  </button>
                </div>
              )}
            </div>

            {/* Full-width daily agenda stack */}
            <div className="space-y-2.5">
              {visibleMobileWeekDays.map((day) => {
                const dStr = toDateStr(day);
                const isToday = dStr === todayIso;
                const dayBookings = bookingsByDate.get(dStr) || [];

                return (
                  <div
                    key={dStr}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                  >
                    <div
                      className={`px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 ${
                        isToday ? 'bg-[#FEF9C3]/60' : 'bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-slate-900">
                          {getWeekdayShort(day)}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-600">
                          {formatDateIN(dStr)}
                        </span>
                        {isToday && (
                          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#FACC15] text-[#0F172A]">
                            Today
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                        {dayBookings.length === 0
                          ? 'No bookings'
                          : `${dayBookings.length} booking${dayBookings.length === 1 ? '' : 's'}`}
                      </span>
                    </div>

                    {dayBookings.length > 0 && (
                      <div className="p-2.5 space-y-2">
                        {dayBookings.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => onSelectBooking(b)}
                            className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${getStatusColor(
                              b.status
                            )}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-sm leading-snug break-words min-w-0">
                                {b.customerName}
                              </span>
                              <span className="text-xs font-mono tabular-nums font-semibold whitespace-nowrap shrink-0">
                                ₹{b.pricing.grandTotal}
                              </span>
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-90">
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                {b.displayTimeRange}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                {b.stationName}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate opacity-80">
                                {b.experienceName}
                              </span>
                              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0">
                                <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(b.status)}`} />
                                {b.status}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop & Tablet Week View: horizontally scrollable 7-column timetable */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[840px]">
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center">
                  {weekDays.map((day) => {
                    const dStr = toDateStr(day);
                    const isToday = dStr === todayIso;
                    return (
                      <div
                        key={dStr}
                        className={`py-3 px-2 border-r border-slate-200 last:border-r-0 ${
                          isToday ? 'bg-[#FEF9C3]/55' : ''
                        }`}
                      >
                        <span className="block text-[11px] font-medium text-slate-500">
                          {getWeekdayShort(day)}
                        </span>
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-mono tabular-nums font-semibold mt-1 ${
                            isToday ? 'bg-[#FACC15] text-[#0F172A]' : 'text-slate-900'
                          }`}
                        >
                          {formatDateIN(dStr)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-7 min-h-[420px] divide-x divide-slate-100">
                  {weekDays.map((day) => {
                    const dStr = toDateStr(day);
                    const dayBookings = bookingsByDate.get(dStr) || [];

                    return (
                      <div key={dStr} className="p-2 space-y-2 bg-white min-w-0">
                        {dayBookings.length === 0 ? (
                          <div className="pt-8 text-center text-slate-400 text-[11px] whitespace-nowrap">
                            No bookings
                          </div>
                        ) : (
                          dayBookings.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => onSelectBooking(b)}
                              className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer transition-colors hover:brightness-95 shadow-2xs focus-visible:outline-2 focus-visible:outline-slate-900 ${getStatusColor(
                                b.status
                              )}`}
                            >
                              <div className="font-semibold truncate text-[11px]">
                                {b.customerName}
                              </div>
                              <div className="text-[10px] opacity-90 truncate tabular-nums mt-0.5">
                                {b.displayTimeRange}
                              </div>
                              <div className="text-[10px] opacity-75 mt-0.5 truncate">
                                {b.stationName}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5">
          <h3 className="font-semibold text-slate-900 text-sm mb-4">
            Day schedule: <span className="font-mono tabular-nums">{formatDateIN(currentDayStr)}</span> ({getWeekdayLong(currentDate)})
          </h3>
          <div className="space-y-3">
            {currentDayBookings.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                No bookings scheduled for {formatDateIN(currentDayStr)}.
              </p>
            ) : (
              currentDayBookings.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBooking(b)}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-400 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs focus-visible:outline-2 focus-visible:outline-slate-900"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-900 font-mono tabular-nums text-xs shrink-0">
                      {b.startTime}
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 text-sm block break-words">
                        {b.customerName}
                      </span>
                      <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
                        {b.experienceName}, {getDisplayGameTitle(b.gameName)}
                        {isAnyGameBooking(b.gameName) ? ` (${ANY_GAME_FLEX_NOTE})` : ''}, {b.stationName}
                      </span>
                    </div>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${getStatusColor(b.status)}`}>
                      {b.status}
                    </span>
                    <span className="font-semibold font-mono tabular-nums text-slate-900">
                      ₹{b.pricing.grandTotal}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3 px-1">
            <h3 className="font-semibold text-slate-900 text-sm">
              {activeMonthMeta.monthName}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {activeMonthMeta.rangeText}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5 text-center">
            {WEEKDAY_HEADERS.map((wd) => (
              <span key={wd} className="text-[11px] font-medium text-slate-500 py-1">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {Array.from({ length: activeMonthMeta.startOffset }).map((_, i) => (
              <div key={`blank-${i}`} className="min-h-12 sm:min-h-20 rounded-xl" />
            ))}
            {Array.from({ length: activeMonthMeta.daysInMonth }, (_, i) => i + 1).map((dayNum) => {
              const dateObj = new Date(activeMonthMeta.year, activeMonthMeta.month, dayNum);
              const dateStr = toDateStr(dateObj);
              const isToday = dateStr === todayIso;
              const dayBookings = bookingsByDate.get(dateStr) || [];

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => {
                    setCurrentDate(dateObj);
                    setViewMode('day');
                  }}
                  aria-label={`${formatDateIN(dateStr)}, ${dayBookings.length} booking${dayBookings.length === 1 ? '' : 's'}`}
                  className={`min-h-12 sm:min-h-20 p-1.5 sm:p-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isToday
                      ? 'bg-[#FEF9C3]/65 border-[#EAB308]'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span
                    className={`text-xs font-semibold tabular-nums block ${
                      isToday ? 'text-[#0F172A]' : 'text-slate-700'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {dayBookings.length > 0 && (
                    <>
                      <span className="sm:hidden inline-flex items-center justify-center self-center min-w-[20px] h-5 px-1 rounded-md bg-slate-900 text-white text-[10px] font-semibold tabular-nums">
                        {dayBookings.length}
                      </span>
                      <span className="hidden sm:block text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-900 text-white text-center tabular-nums">
                        {dayBookings.length} booking{dayBookings.length === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
