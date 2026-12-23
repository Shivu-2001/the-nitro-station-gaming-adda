import React, { useEffect } from 'react';
import { Check } from 'lucide-react';

export interface CelebrationEvent {
  id: number;
  title: string;
  subtitle?: string;
}

interface ConfirmationCelebrationProps {
  event: CelebrationEvent | null;
  onDone: () => void;
}

const CONFETTI_PIECES = [
  { tx: -92, ty: -86, rot: -210, delay: 0, w: 7, h: 11, bg: 'var(--color-accent)' },
  { tx: -68, ty: -112, rot: 145, delay: 30, w: 6, h: 6, bg: 'var(--color-cyan)' },
  { tx: -42, ty: -96, rot: -130, delay: 15, w: 8, h: 5, bg: 'var(--color-ink)' },
  { tx: -16, ty: -124, rot: 195, delay: 40, w: 6, h: 10, bg: 'var(--color-ember)' },
  { tx: 14, ty: -118, rot: -165, delay: 20, w: 7, h: 7, bg: 'var(--color-accent-bright)' },
  { tx: 46, ty: -102, rot: 220, delay: 10, w: 8, h: 5, bg: 'var(--color-cyan)' },
  { tx: 76, ty: -92, rot: -190, delay: 35, w: 6, h: 11, bg: 'var(--color-accent)' },
  { tx: 102, ty: -62, rot: 160, delay: 25, w: 7, h: 6, bg: 'var(--color-ink)' },
  { tx: -110, ty: -42, rot: 175, delay: 45, w: 8, h: 5, bg: 'var(--color-ember)' },
  { tx: -104, ty: 8, rot: -155, delay: 50, w: 6, h: 10, bg: 'var(--color-accent)' },
  { tx: -84, ty: 52, rot: 200, delay: 30, w: 6, h: 6, bg: 'var(--color-cyan)' },
  { tx: -52, ty: 78, rot: -230, delay: 55, w: 8, h: 5, bg: 'var(--color-accent-bright)' },
  { tx: 112, ty: -18, rot: -175, delay: 40, w: 7, h: 9, bg: 'var(--color-ember)' },
  { tx: 96, ty: 38, rot: 185, delay: 20, w: 6, h: 6, bg: 'var(--color-accent)' },
  { tx: 66, ty: 72, rot: -145, delay: 50, w: 8, h: 5, bg: 'var(--color-cyan)' },
  { tx: 24, ty: 86, rot: 215, delay: 35, w: 6, h: 10, bg: 'var(--color-ink)' },
  { tx: -18, ty: 88, rot: -180, delay: 25, w: 7, h: 6, bg: 'var(--color-accent)' },
  { tx: -76, ty: -20, rot: 135, delay: 60, w: 5, h: 9, bg: 'var(--color-cyan-bright)' },
  { tx: 78, ty: -36, rot: -125, delay: 60, w: 5, h: 9, bg: 'var(--color-accent-bright)' },
  { tx: -34, ty: -58, rot: 240, delay: 55, w: 6, h: 6, bg: 'var(--color-ink)' },
  { tx: 38, ty: -62, rot: -245, delay: 55, w: 6, h: 6, bg: 'var(--color-ember)' },
  { tx: 0, ty: -82, rot: 180, delay: 45, w: 7, h: 7, bg: 'var(--color-accent)' },
];

export const ConfirmationCelebration: React.FC<ConfirmationCelebrationProps> = ({
  event,
  onDone,
}) => {
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => {
      onDone();
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [event, onDone]);

  if (!event) return null;

  return (
    <div
      key={event.id}
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="nitro-celebrate-card relative flex flex-col items-center justify-center rounded-2xl bg-[var(--color-paper-2)]/95 px-7 py-6 shadow-2xl backdrop-blur-sm">
        {/* Radial confetti shards */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0"
        >
          {CONFETTI_PIECES.map((piece, idx) => (
            <span
              key={idx}
              className="nitro-confetti-piece absolute rounded-[2px]"
              style={
                {
                  width: `${piece.w}px`,
                  height: `${piece.h}px`,
                  marginLeft: `${-piece.w / 2}px`,
                  marginTop: `${-piece.h / 2}px`,
                  backgroundColor: piece.bg,
                  animationDelay: `${piece.delay}ms`,
                  '--tx': `${piece.tx}px`,
                  '--ty': `${piece.ty}px`,
                  '--rot': `${piece.rot}deg`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Animated check badge */}
        <div className="relative flex h-14 w-14 items-center justify-center">
          <span
            aria-hidden="true"
            className="nitro-celebrate-ring absolute inset-0 rounded-full border-2 border-[var(--color-accent)]"
          />
          <div className="nitro-celebrate-check flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
            <Check className="h-7 w-7 stroke-[2.75]" aria-hidden="true" />
          </div>
        </div>

        <p className="mt-3.5 text-base font-semibold tracking-tight text-[var(--color-ink)]">
          {event.title}
        </p>
        {event.subtitle && (
          <p className="mt-0.5 text-xs font-mono tabular-nums text-[var(--color-muted)]">
            {event.subtitle}
          </p>
        )}
      </div>
    </div>
  );
};
