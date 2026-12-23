import React, { useEffect, useState } from 'react';
import { QrCode, ShieldAlert } from 'lucide-react';
import { Booking } from '../../shared/types';
import {
  formatBookingQrExpiryLabel,
  generateBookingQrDataUrl,
  isBookingQrExpiredClient
} from '../utils/bookingExport';

interface BookingQrBadgeProps {
  booking: Booking;
  size?: number;
  variant?: 'dark' | 'light';
  compact?: boolean;
  flat?: boolean;
  showCode?: boolean;
}

export const BookingQrBadge: React.FC<BookingQrBadgeProps> = ({
  booking,
  size = 148,
  variant = 'dark',
  compact = false,
  flat = false,
  showCode = true
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [isExpired, setIsExpired] = useState<boolean>(() => isBookingQrExpiredClient(booking));

  useEffect(() => {
    setIsExpired(isBookingQrExpiredClient(booking));
    const timer = window.setInterval(() => {
      setIsExpired(isBookingQrExpiredClient(booking));
    }, 30000);
    return () => window.clearInterval(timer);
  }, [booking.id, booking.date, booking.endTime, booking.qrExpiresAt]);

  useEffect(() => {
    let active = true;
    generateBookingQrDataUrl(booking, Math.max(240, size * 2))
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [booking.id, booking.bookingCode, booking.qrToken, booking.qrExpiresAt, size]);

  const isDark = variant === 'dark';
  const expiryLabel = formatBookingQrExpiryLabel(booking);

  return (
    <div
      className={`flex flex-col sm:flex-row items-center gap-4 ${
        flat
          ? 'py-1'
          : isExpired
          ? isDark
            ? 'rounded-2xl border p-4 bg-red-950/25 border-red-500/35 text-[var(--color-ink)]'
            : 'rounded-2xl border p-4 bg-rose-50 border-rose-200 text-slate-900'
          : isDark
          ? 'rounded-2xl border p-4 bg-[var(--color-paper-2)] border-white/10 text-[var(--color-ink)]'
          : 'rounded-2xl border p-4 bg-slate-50 border-slate-200 text-slate-900'
      }`}
    >
      <div className="relative shrink-0 bg-white p-2 rounded-xl flex items-center justify-center overflow-hidden">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt={`Check-in QR for ${booking.bookingCode}`}
            width={size}
            height={size}
            className={`block rounded-md transition-opacity ${isExpired ? 'opacity-25 grayscale' : ''}`}
            style={{ width: size, height: size }}
          />
        ) : (
          <div
            className="flex items-center justify-center bg-slate-100 rounded-md text-slate-400"
            style={{ width: size, height: size }}
          >
            <QrCode className="w-7 h-7" />
          </div>
        )}
        {isExpired && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
            <span className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              Expired
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
        {isExpired ? (
          <p className={`inline-flex items-center gap-1.5 text-xs font-semibold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>QR pass expired</span>
          </p>
        ) : (
          <p className={`text-xs font-medium ${isDark ? 'text-[var(--color-accent)]' : 'text-amber-700'}`}>
            Desk check-in pass
          </p>
        )}

        {showCode && (
          <p className={`font-mono font-semibold tabular-nums ${compact ? 'text-sm' : 'text-base'} ${isDark ? 'text-[var(--color-ink)]' : 'text-slate-900'}`}>
            {booking.bookingCode}
          </p>
        )}

        <p className={`text-xs tabular-nums ${isExpired ? (isDark ? 'text-rose-200' : 'text-rose-700') : isDark ? 'text-[var(--color-ink-2)]' : 'text-slate-700'}`}>
          {isExpired ? `Expired at ${expiryLabel}` : `Valid until ${expiryLabel}`}
        </p>

        <p className={`text-xs leading-relaxed ${isDark ? 'text-[var(--color-muted)]' : 'text-slate-600'}`}>
          {isExpired
            ? 'This slot has ended and the QR can no longer be scanned.'
            : 'Show this QR at the desk for quick check-in.'}
        </p>
      </div>
    </div>
  );
};
