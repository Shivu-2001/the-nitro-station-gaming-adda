import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Play,
  Plus,
  Power,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { AdminLiveFloorSkeleton } from '../ui/skeleton';

interface LiveStation {
  stationId: string;
  name: string;
  type: string;
  experienceId: string;
  status: 'AVAILABLE' | 'RESERVED' | 'CUSTOMER PLAYING' | 'MAINTENANCE' | 'OFFLINE';
  hardwareSpecs: {
    consoleOrRig: string;
    display: string;
    audio: string;
    controllers: number;
  };
  activeBooking: {
    id: string;
    bookingCode: string;
    customerName: string;
    customerPhone: string;
    gameName?: string;
    startTime: string;
    endTime: string;
    sessionStartTime?: string;
    sessionEndTime?: string;
    remainingSeconds: number;
    isSessionEnded: boolean;
    playersCount: number;
  } | null;
  upcomingBooking: {
    id: string;
    bookingCode: string;
    customerName: string;
    gameName?: string;
    startTime: string;
    endTime: string;
  } | null;
}

interface AdminLiveFloorProps {
  userPermissions: string[];
  onOpenWalkIn: () => void;
  onRefreshBookings: () => void;
}

type StatusFilter = 'all' | 'available' | 'occupied' | 'offline' | 'maintenance';
type SortOption = 'number' | 'experience' | 'status';

function getStationCode(st: LiveStation): string {
  if (st.type === 'racing_simulator') return 'SIM';
  if (st.type === 'vr') return 'VR';
  return 'PS5';
}

function getExperienceLabel(st: LiveStation): string {
  if (st.type === 'racing_simulator') return 'Racing Simulator';
  if (st.type === 'vr') return 'VR Arena';
  return 'PS5 Lounge';
}

function extractStationNumber(name: string): number {
  const match = name.match(/(\d+)/);
  return match ? Number(match[1]) : 9999;
}

function formatCountdown(seconds: number): string {
  if (seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs > 0 ? `${hrs}:` : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AdminLiveFloor: React.FC<AdminLiveFloorProps> = ({
  userPermissions,
  onOpenWalkIn,
  onRefreshBookings,
}) => {
  const [stations, setStations] = useState<LiveStation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('number');

  // Extend Session modal state
  const [extendModalStation, setExtendModalStation] = useState<LiveStation | null>(null);
  const [extendMinutes, setExtendMinutes] = useState(30);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const hasPerm = (p: string) =>
    userPermissions.includes('*') || userPermissions.includes(p);

  const canManageEquipment = hasPerm('MANAGE_EQUIPMENT') || hasPerm('MANAGE_SETTINGS');
  const canOperateSessions =
    hasPerm('CHECK_IN') || hasPerm('EDIT_BOOKING') || hasPerm('VIEW_FLOOR');

  const loadFloor = useCallback(async () => {
    try {
      const data = await adminApi.getLiveFloor();
      setStations(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load live floor');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFloor();
    const interval = setInterval(() => void loadFloor(), 10000);
    return () => clearInterval(interval);
  }, [loadFloor]);

  // Real-time live floor updates on station, booking, or maintenance events
  useRealtimeAvailability((event) => {
    if (
      event.type === 'STATION_STATUS_CHANGED' ||
      event.type === 'MAINTENANCE_BLOCK' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'BOOKING_CANCELLED' ||
      event.type === 'SESSION_COMPLETED'
    ) {
      void loadFloor();
    }
  });

  // Client-side local 1-second countdown ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setStations((prev) =>
        prev.map((st) => {
          if (!st.activeBooking || st.activeBooking.remainingSeconds <= 0) return st;
          const rem = st.activeBooking.remainingSeconds - 1;
          return {
            ...st,
            activeBooking: {
              ...st.activeBooking,
              remainingSeconds: rem,
              isSessionEnded: rem <= 0,
            },
          };
        })
      );
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleStartSession = async (station: LiveStation) => {
    const bId = station.activeBooking?.id || station.upcomingBooking?.id;
    if (!bId) return;
    try {
      setActionLoading(true);
      setActionMessage(null);
      await adminApi.startSession(bId);
      setActionMessage({ type: 'success', text: `Session started on ${station.name}` });
      await loadFloor();
      onRefreshBookings();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message || 'Failed to start session' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCompleteSession = async (station: LiveStation) => {
    if (!station.activeBooking) return;
    try {
      setActionLoading(true);
      setActionMessage(null);
      await adminApi.completeSession(station.activeBooking.id);
      setActionMessage({
        type: 'success',
        text: `Session completed. ${station.name} is now available.`,
      });
      await loadFloor();
      onRefreshBookings();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err.message || 'Failed to complete session',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtendSession = async () => {
    if (!extendModalStation?.activeBooking) return;
    try {
      setActionLoading(true);
      setActionMessage(null);
      await adminApi.extendSession(extendModalStation.activeBooking.id, extendMinutes);
      setActionMessage({
        type: 'success',
        text: `${extendModalStation.name} extended by ${extendMinutes} minutes`,
      });
      setExtendModalStation(null);
      await loadFloor();
      onRefreshBookings();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err.message || 'Failed to extend session',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusChange = async (
    stationId: string,
    newStatus: 'available' | 'maintenance' | 'offline'
  ) => {
    try {
      setActionLoading(true);
      setActionMessage(null);
      await adminApi.updateEquipmentStatus(stationId, newStatus);
      setActionMessage({ type: 'success', text: 'Station status updated' });
      await loadFloor();
      onRefreshBookings();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err.message || 'Failed to update station status',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const counts = useMemo(() => {
    const available = stations.filter((s) => s.status === 'AVAILABLE').length;
    const occupied = stations.filter(
      (s) => s.status === 'CUSTOMER PLAYING' || s.status === 'RESERVED'
    ).length;
    const offline = stations.filter((s) => s.status === 'OFFLINE').length;
    const maintenance = stations.filter((s) => s.status === 'MAINTENANCE').length;
    return { all: stations.length, available, occupied, offline, maintenance };
  }, [stations]);

  const sortStations = useCallback(
    (list: LiveStation[]) => {
      return [...list].sort((a, b) => {
        if (sortBy === 'experience') {
          return (
            getExperienceLabel(a).localeCompare(getExperienceLabel(b)) ||
            extractStationNumber(a.name) - extractStationNumber(b.name) ||
            a.name.localeCompare(b.name)
          );
        }
        if (sortBy === 'status') {
          const rank = (s: LiveStation['status']) =>
            s === 'CUSTOMER PLAYING'
              ? 0
              : s === 'RESERVED'
              ? 1
              : s === 'AVAILABLE'
              ? 2
              : s === 'MAINTENANCE'
              ? 3
              : 4;
          return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
        }
        return (
          extractStationNumber(a.name) - extractStationNumber(b.name) ||
          a.name.localeCompare(b.name)
        );
      });
    },
    [sortBy]
  );

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortStations(
      stations.filter((st) => {
        if (statusFilter === 'available' && st.status !== 'AVAILABLE') return false;
        if (
          statusFilter === 'occupied' &&
          st.status !== 'CUSTOMER PLAYING' &&
          st.status !== 'RESERVED'
        ) {
          return false;
        }
        if (statusFilter === 'offline' && st.status !== 'OFFLINE') return false;
        if (statusFilter === 'maintenance' && st.status !== 'MAINTENANCE') return false;

        if (!q) return true;
        const fields = [
          st.name,
          st.stationId,
          getStationCode(st),
          getExperienceLabel(st),
          st.activeBooking?.customerName,
          st.activeBooking?.bookingCode,
          st.activeBooking?.gameName,
          st.upcomingBooking?.customerName,
          st.upcomingBooking?.bookingCode,
          st.upcomingBooking?.gameName,
        ];
        return fields.some((f) => f && f.toLowerCase().includes(q));
      })
    );
  }, [stations, searchQuery, statusFilter, sortStations]);

  const groupedSections = useMemo(() => {
    const groups = [
      {
        key: 'occupied' as const,
        title: 'Occupied Stations',
        subtitle: 'Active play sessions and reserved bays',
        accentClass: 'text-amber-800 border-amber-200 bg-amber-50/60',
        items: filteredStations.filter(
          (s) => s.status === 'CUSTOMER PLAYING' || s.status === 'RESERVED'
        ),
      },
      {
        key: 'available' as const,
        title: 'Available Stations',
        subtitle: 'Ready for walk-ins or new bookings',
        accentClass: 'text-emerald-800 border-emerald-200 bg-emerald-50/60',
        items: filteredStations.filter((s) => s.status === 'AVAILABLE'),
      },
      {
        key: 'maintenance' as const,
        title: 'Maintenance Stations',
        subtitle: 'Temporarily hidden from public bookings',
        accentClass: 'text-rose-800 border-rose-200 bg-rose-50/60',
        items: filteredStations.filter((s) => s.status === 'MAINTENANCE'),
      },
      {
        key: 'offline' as const,
        title: 'Offline Stations',
        subtitle: 'Powered down and unavailable',
        accentClass: 'text-slate-700 border-slate-200 bg-slate-100/70',
        items: filteredStations.filter((s) => s.status === 'OFFLINE'),
      },
    ];
    return groups.filter((g) => g.items.length > 0);
  }, [filteredStations]);

  const renderStationCard = (st: LiveStation) => {
    const isPlaying = st.status === 'CUSTOMER PLAYING';
    const isReserved = st.status === 'RESERVED';
    const isAvailable = st.status === 'AVAILABLE';
    const isMaintenance = st.status === 'MAINTENANCE';
    const isOffline = st.status === 'OFFLINE';

    const isEndingSoon =
      isPlaying &&
      st.activeBooking &&
      st.activeBooking.remainingSeconds > 0 &&
      st.activeBooking.remainingSeconds <= 900;
    const isOvertime = isPlaying && st.activeBooking?.isSessionEnded;

    const statusBadge = isOvertime
      ? { label: 'Time ended', className: 'bg-rose-50 text-rose-700 border-rose-200' }
      : isEndingSoon
      ? { label: 'Ending soon', className: 'bg-amber-50 text-amber-800 border-amber-200' }
      : isPlaying
      ? { label: 'Occupied', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : isReserved
      ? { label: 'Reserved', className: 'bg-amber-50 text-amber-800 border-amber-200' }
      : isMaintenance
      ? { label: 'Maintenance', className: 'bg-rose-50 text-rose-700 border-rose-200' }
      : isOffline
      ? { label: 'Offline', className: 'bg-slate-100 text-slate-600 border-slate-200' }
      : { label: 'Available', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };

    return (
      <article
        key={st.stationId}
        className={`flex flex-col rounded-xl border bg-white transition-colors duration-150 ${
          isOvertime
            ? 'border-rose-300'
            : isPlaying
            ? 'border-amber-300/80'
            : isReserved
            ? 'border-amber-200'
            : isOffline
            ? 'border-slate-200 bg-slate-50/70'
            : isMaintenance
            ? 'border-rose-200/80 bg-rose-50/20'
            : 'border-slate-200'
        }`}
      >
        {/* Compact Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 shrink-0">
                {getStationCode(st)}
              </span>
              <h3 className="font-display text-[14px] font-semibold text-[#0F172A] truncate">
                {st.name}
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
              {getExperienceLabel(st)}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadge.className}`}
          >
            {statusBadge.label}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 px-3.5 py-3 space-y-2.5">
          {isPlaying && st.activeBooking && (
            <>
              <div
                className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                  isOvertime
                    ? 'border-rose-200 bg-rose-50/80'
                    : isEndingSoon
                    ? 'border-amber-200 bg-amber-50/80'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    {st.activeBooking.sessionStartTime || st.activeBooking.startTime} to{' '}
                    {st.activeBooking.endTime}
                  </span>
                </div>
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    isOvertime
                      ? 'text-rose-700'
                      : isEndingSoon
                      ? 'text-amber-800'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {isOvertime ? 'Ended' : formatCountdown(st.activeBooking.remainingSeconds)}
                </span>
              </div>

              <dl className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Customer</dt>
                  <dd className="font-medium text-[#0F172A] truncate">
                    {st.activeBooking.customerName}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Booking ID</dt>
                  <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                    {st.activeBooking.bookingCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Game</dt>
                  <dd className="text-slate-700 truncate max-w-[165px]">
                    {st.activeBooking.gameName || 'Open play'} ({st.activeBooking.playersCount}P)
                  </dd>
                </div>
              </dl>
            </>
          )}

          {isReserved && st.upcomingBooking && (
            <dl className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Customer</dt>
                <dd className="font-medium text-[#0F172A] truncate">
                  {st.upcomingBooking.customerName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Booking ID</dt>
                <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                  {st.upcomingBooking.bookingCode}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Start slot</dt>
                <dd className="font-mono text-[11px] tabular-nums text-amber-800 font-medium">
                  {st.upcomingBooking.startTime} to {st.upcomingBooking.endTime}
                </dd>
              </div>
              {st.upcomingBooking.gameName && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Game</dt>
                  <dd className="text-slate-700 truncate">{st.upcomingBooking.gameName}</dd>
                </div>
              )}
            </dl>
          )}

          {isAvailable && (
            <div className="py-2 text-xs text-slate-600 space-y-1">
              <p className="font-medium text-emerald-700">Online and ready</p>
              <p className="text-[11px] text-slate-500 truncate">
                {st.hardwareSpecs.consoleOrRig} ({st.hardwareSpecs.controllers} controllers)
              </p>
            </div>
          )}

          {isMaintenance && (
            <div className="py-2 text-xs text-rose-700 space-y-1">
              <p className="font-medium">Under maintenance</p>
              <p className="text-[11px] text-slate-500">Hidden from public booking slots</p>
            </div>
          )}

          {isOffline && (
            <div className="py-2 text-xs text-slate-600 space-y-1">
              <p className="font-medium">Station offline</p>
              <p className="text-[11px] text-slate-500">Powered down until brought back online</p>
            </div>
          )}
        </div>

        {/* Contextual Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 rounded-b-xl">
          {isPlaying && canOperateSessions && (
            <>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setExtendModalStation(st)}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#0F172A] transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Extend
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleCompleteSession(st)}
                className="inline-flex h-8 items-center rounded-lg bg-[#FACC15] px-3 text-[11px] font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
              >
                End session
              </button>
            </>
          )}

          {isReserved && canOperateSessions && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleStartSession(st)}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] px-3 text-[11px] font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Check in & start</span>
            </button>
          )}

          {isAvailable && (
            <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
              {hasPerm('CREATE_BOOKING') && (
                <button
                  type="button"
                  onClick={onOpenWalkIn}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#FACC15] px-2.5 text-[11px] font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Walk-in</span>
                </button>
              )}
              {canManageEquipment && (
                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusChange(st.stationId, 'maintenance')}
                    title="Mark maintenance"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <Wrench className="h-3 w-3" />
                    <span>Maint</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusChange(st.stationId, 'offline')}
                    title="Mark offline"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 hover:text-[#0F172A] cursor-pointer"
                  >
                    <Power className="h-3 w-3" />
                    <span>Offline</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {(isMaintenance || isOffline) && canManageEquipment && (
            <div className="flex w-full items-center justify-between gap-1.5">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleStatusChange(st.stationId, 'available')}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Power className="h-3 w-3" />
                <span>Mark online</span>
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() =>
                  handleStatusChange(st.stationId, isMaintenance ? 'offline' : 'maintenance')
                }
                className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                {isMaintenance ? 'Offline' : 'Maintenance'}
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Summary Counts */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0F172A]">
            Live floor
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{counts.available}</span> available,{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{counts.occupied}</span> occupied,{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{counts.maintenance}</span> maintenance,{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{counts.offline}</span> offline
          </p>
        </div>

        {hasPerm('CREATE_BOOKING') && (
          <button
            type="button"
            onClick={onOpenWalkIn}
            className="inline-flex h-9 items-center gap-1.5 self-start sm:self-auto rounded-lg bg-[#FACC15] px-3.5 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#EAB308] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>New walk-in</span>
          </button>
        )}
      </div>

      {/* Controls: Search + Status Filter Pills + Sort */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search station, customer, booking ID, or experience"
              aria-label="Search live floor stations"
              className="h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] pl-9 pr-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Sort stations"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-9 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-xs font-medium text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none shrink-0"
          >
            <option value="number">Sort: Station number</option>
            <option value="experience">Sort: Experience</option>
            <option value="status">Sort: Status</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter stations by status">
          {(
            [
              { id: 'all', label: 'All', count: counts.all },
              { id: 'available', label: 'Available', count: counts.available },
              { id: 'occupied', label: 'Occupied', count: counts.occupied },
              { id: 'offline', label: 'Offline', count: counts.offline },
              { id: 'maintenance', label: 'Maintenance', count: counts.maintenance },
            ] as const
          ).map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-[#FACC15]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#FACC15]' : 'text-slate-400'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {actionMessage && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            actionMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            aria-label="Dismiss message"
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Status-Grouped Multi-Column Grids */}
      {isLoading ? (
        <AdminLiveFloorSkeleton />
      ) : groupedSections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No stations match your filters</p>
          <p className="mt-1 text-xs text-slate-500">
            Clear the search query or switch back to All stations.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-3 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-slate-50 cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSections.map((section) => (
            <section key={section.key} aria-label={section.title} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                    {section.title}
                  </h2>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${section.accentClass}`}
                  >
                    {section.items.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">{section.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {section.items.map(renderStationCard)}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Extend Session Modal */}
      {extendModalStation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="extend-session-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={() => setExtendModalStation(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="extend-session-title" className="text-base font-semibold text-[#0F172A]">
                Extend session
              </h3>
              <button
                type="button"
                onClick={() => setExtendModalStation(null)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Add play time on <span className="font-semibold text-[#0F172A]">{extendModalStation.name}</span> for{' '}
              <span className="font-semibold text-[#0F172A]">
                {extendModalStation.activeBooking?.customerName}
              </span>
              . Upcoming reservations are checked automatically.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="extend-minutes-select"
                className="block text-xs font-medium text-slate-700"
              >
                Additional duration
              </label>
              <select
                id="extend-minutes-select"
                value={extendMinutes}
                onChange={(e) => setExtendMinutes(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
              >
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>1 hour 30 minutes</option>
                <option value={120}>2 hours</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExtendModalStation(null)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleExtendSession}
                className="h-9 rounded-lg bg-[#FACC15] px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {actionLoading ? 'Checking availability...' : 'Confirm extension'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
