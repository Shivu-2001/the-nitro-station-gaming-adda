import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Gamepad2,
  Tv,
  Filter
} from 'lucide-react';
import { Booking } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';

interface AdminCalendarProps {
  bookings: Booking[];
  onSelectBooking: (booking: Booking) => void;
}

export const AdminCalendar: React.FC<AdminCalendarProps> = ({ bookings, onSelectBooking }) => {
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [currentDate, setCurrentDate] = useState(() => new Date());

  const handlePrev = () => {
    const d = new Date(currentDate);
    if (viewMode === 'day') d.setDate(d.getDate() - 1);
    else if (viewMode === 'week') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (viewMode === 'day') d.setDate(d.getDate() + 1);
    else if (viewMode === 'week') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setCurrentDate(d);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Helper to get week days
  const getWeekDays = (baseDate: Date) => {
    const days = [];
    const curr = new Date(baseDate);
    const first = curr.getDate() - curr.getDay() + 1; // Monday start
    for (let i = 0; i < 7; i++) {
      const next = new Date(curr.setDate(first + i));
      days.push(next);
    }
    return days;
  };

  // Helper to format ISO date
  const toDateStr = (d: Date) => d.toISOString().split('T')[0];

  const weekDays = getWeekDays(currentDate);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Playing':
        return 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold';
      case 'Customer Arrived':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'Pending':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Completed':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'Cancelled':
      case 'Rejected':
        return 'bg-rose-100 text-rose-800 border-rose-300 line-through opacity-60';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-4">
      {/* Title & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Booking Calendar
          </h1>
          <p className="text-xs text-slate-500">
            Real-time multi-view timetable across all stations.
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {/* Day / Week / Month Switch */}
          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'day' ? 'bg-[#FACC15] text-[#0F172A] font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'week' ? 'bg-[#FACC15] text-[#0F172A] font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'month' ? 'bg-[#FACC15] text-[#0F172A] font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Month
            </button>
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs">
            <button
              type="button"
              onClick={handlePrev}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-l-xl cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-r-xl cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Week Calendar View */}
      {viewMode === 'week' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center">
            {weekDays.map((day, idx) => {
              const dStr = toDateStr(day);
              const isToday = dStr === toDateStr(new Date());
              return (
                <div key={idx} className={`py-3 px-2 border-r border-slate-200 last:border-r-0 ${isToday ? 'bg-[#f4f4f5]' : ''}`}>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    {day.toLocaleDateString('en-IN', { weekday: 'short' })}
                  </span>
                  <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold mt-0.5 ${
                    isToday ? 'bg-[#FACC15] text-[#0F172A] font-semibold' : 'text-slate-800'
                  }`}>
                    {day.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Week Days Columns */}
          <div className="grid grid-cols-7 min-h-[450px] divide-x divide-slate-100">
            {weekDays.map((day, idx) => {
              const dStr = toDateStr(day);
              const dayBookings = bookings.filter((b) => b.date === dStr);

              return (
                <div key={idx} className="p-2 space-y-2 bg-white">
                  {dayBookings.length === 0 ? (
                    <div className="pt-6 text-center text-slate-300 text-[11px]">
                      No bookings
                    </div>
                  ) : (
                    dayBookings.map((b) => (
                      <div
                        key={b.id}
                        onClick={() => onSelectBooking(b)}
                        className={`p-2 rounded-xl border text-xs cursor-pointer transition-colors hover:scale-[1.02] shadow-2xs ${getStatusColor(
                          b.status
                        )}`}
                      >
                        <div className="font-bold truncate text-[11px]">{b.customerName}</div>
                        <div className="text-[10px] opacity-90 truncate">{b.displayTimeRange}</div>
                        <div className="text-[9px] font-mono opacity-75 mt-0.5 truncate">{b.stationName}</div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day Calendar View */}
      {viewMode === 'day' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <h3 className="font-bold text-slate-900 text-sm mb-4">
            Day Schedule: {formatDateIN(toDateStr(currentDate))} ({currentDate.toLocaleDateString('en-IN', { weekday: 'long' })})
          </h3>
          <div className="space-y-3">
            {bookings.filter((b) => b.date === toDateStr(currentDate)).length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">No bookings scheduled for this day.</p>
            ) : (
              bookings
                .filter((b) => b.date === toDateStr(currentDate))
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((b) => (
                  <div
                    key={b.id}
                    onClick={() => onSelectBooking(b)}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-neutral-900/[0.20] transition-colors cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 text-center font-bold text-slate-900 font-mono text-xs">
                        {b.startTime}
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-sm block">{b.customerName}</span>
                        <span className="text-[11px] text-slate-500">
                          {b.experienceName} • {getDisplayGameTitle(b.gameName)}
                          {isAnyGameBooking(b.gameName) ? ` (${ANY_GAME_FLEX_NOTE})` : ''} • {b.stationName}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getStatusColor(b.status)}`}>
                        {b.status}
                      </span>
                      <span className="block font-semibold text-slate-900 mt-1">₹{b.pricing.grandTotal}</span>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Month Calendar View */}
      {viewMode === 'month' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <h3 className="font-bold text-slate-900 text-sm mb-3">
            {currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
          </h3>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => {
              const dateObj = new Date(currentDate.getFullYear(), currentDate.getMonth(), dayNum);
              if (dateObj.getMonth() !== currentDate.getMonth()) return null;
              const dateStr = toDateStr(dateObj);
              const dayBookings = bookings.filter((b) => b.date === dateStr);
              return (
                <div
                  key={dayNum}
                  className="min-h-20 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-bold text-slate-700 block mb-1">{dayNum}</span>
                  {dayBookings.length > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f4f4f5] text-[#171717] block text-center">
                      {dayBookings.length} booking{dayBookings.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
