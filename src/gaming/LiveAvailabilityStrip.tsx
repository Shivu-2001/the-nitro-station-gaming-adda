import React, { useCallback, useEffect, useState } from 'react';
import { CalendarOff, Monitor, RefreshCw } from 'lucide-react';
import { PublicLiveZoneStatus, StoreClosureStatusPayload } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { formatDateIN } from '../utils/dateFormat';

interface LiveAvailabilityStripProps {
  onSelectZone: (experienceId: string) => void;
}

export const LiveAvailabilityStrip: React.FC<LiveAvailabilityStripProps> = ({
  onSelectZone,
}) => {
  const [zones, setZones] = useState<PublicLiveZoneStatus[]>([]);
  const [storeClosure, setStoreClosure] = useState<StoreClosureStatusPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const [data, closure] = await Promise.all([
        api.getLiveStatus(),
        api.getStoreStatus().catch(() => null),
      ]);
      setZones(Array.isArray(data) ? data : []);
      if (closure) {
        setStoreClosure(closure);
      }
      setLastUpdated(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
    } catch {
      // Keep prior state silently if offline
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const interval = window.setInterval(loadStatus, 45000);
    return () => window.clearInterval(interval);
  }, [loadStatus]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'STATION_STATUS_CHANGED' ||
      event.type === 'MAINTENANCE_BLOCK' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'BOOKING_CANCELLED' ||
      event.type === 'STORE_HOURS_CHANGED' ||
      event.type === 'SETTINGS_UPDATED' ||
      event.type === 'AVAILABILITY_INVALIDATED'
    ) {
      loadStatus();
    }
  });

  if (isLoading && zones.length === 0 && !storeClosure) return null;
  if (zones.length === 0 && !storeClosure?.isClosedToday) return null;

  const isClosedToday = Boolean(storeClosure?.isClosedToday);
  const todayClosure = storeClosure?.todayClosure;
  const isPartialClosureToday = Boolean(
    isClosedToday && todayClosure?.startTime && todayClosure?.endTime
  );
  const isFullClosureToday = isClosedToday && !isPartialClosureToday;
  const upcomingClosures = storeClosure?.upcomingClosures || [];

  return (
    <div
      aria-label="Live station availability right now"
      className="mt-8 rounded-2xl border border-rule bg-paper-2 p-4 sm:mt-10 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-rule">
        <div className="flex items-center gap-2">
          {isFullClosureToday ? (
            <CalendarOff className="h-4 w-4 text-amber-300" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Monitor className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          )}
          <h3 className="font-syne text-sm font-bold tracking-[-0.01em] text-ink">
            {isFullClosureToday ? "We're Closed Today!" : 'Live floor availability'}
          </h3>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-space text-muted">
          {lastUpdated && <span>Updated {lastUpdated}</span>}
          <button
            type="button"
            onClick={loadStatus}
            aria-label="Refresh live station availability"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-rule text-muted transition-colors hover:border-rule-strong hover:text-ink cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {isFullClosureToday ? (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-space text-sm font-semibold text-amber-200">
              We&apos;re Closed Today!
            </p>
            <p className="font-space text-xs text-ink-2 sm:text-[13px]">
              Our store is currently closed. Online bookings are temporarily unavailable for this date. Please check another available date.
            </p>
            {todayClosure?.reason && (
              <p className="font-space text-xs text-muted">
                Note: {todayClosure.reason}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              soundSystem.playNavClick(computePanFromElement(e.currentTarget));
              hapticSystem.navTap(e.currentTarget);
              onSelectZone(zones[0]?.experienceId || '');
            }}
            className="shrink-0 self-start rounded-lg border border-amber-400/40 bg-paper-2 px-3.5 py-2 font-space text-xs font-semibold text-amber-200 transition-colors hover:border-amber-300 hover:text-ink cursor-pointer sm:self-center"
          >
            Check another date
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {zones.map((z) => {
            const allOffline = z.totalStations > 0 && z.onlineStations === 0;
            const isOpen = z.availableNow > 0;
            return (
              <button
                key={z.experienceId}
                type="button"
                onClick={(e) => {
                  soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                  hapticSystem.navTap(e.currentTarget);
                  onSelectZone(z.experienceId);
                }}
                className="flex items-center justify-between gap-3 rounded-xl border border-rule bg-paper px-3.5 py-2.5 text-left transition-colors duration-150 hover:border-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate font-space text-[13px] font-semibold text-ink">
                    {z.experienceName}
                  </p>
                  <p className="mt-0.5 font-space text-[11px] text-muted tabular-nums">
                    {allOffline
                      ? 'Temporarily offline'
                      : z.occupiedNow > 0 || z.reservedNow > 0
                      ? `${z.occupiedNow} playing, ${z.reservedNow} reserved`
                      : `${z.onlineStations} station${z.onlineStations === 1 ? '' : 's'} ready`}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                    allOffline
                      ? 'bg-neutral-800 text-neutral-300'
                      : isOpen
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                  }`}
                >
                  {allOffline
                    ? 'Offline'
                    : isOpen
                    ? `${z.availableNow} open`
                    : 'Full now'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {upcomingClosures.length > 0 && (
        <p className="mt-3 font-space text-xs text-muted">
          Upcoming scheduled closure:{' '}
          <span className="font-medium text-ink-2">
            {upcomingClosures.slice(0, 3).map((c) => formatDateIN(c.date)).join(', ')}
            {upcomingClosures.length > 3 ? ` +${upcomingClosures.length - 3} more` : ''}
          </span>
        </p>
      )}
    </div>
  );
};
