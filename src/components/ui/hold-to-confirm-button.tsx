import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { hapticSystem } from '../../utils/haptics';
import { soundSystem } from '../../utils/soundEffects';

export interface HoldToConfirmButtonProps {
  onConfirm: () => void | Promise<void>;
  label: string;
  holdingLabel?: string;
  earlyReleaseLabel?: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  disabled?: boolean;
  durationMs?: number;
  variant?: 'confirm' | 'danger';
  size?: 'md' | 'sm';
  icon?: React.ReactNode;
  className?: string;
}

type HoldPhase = 'idle' | 'holding' | 'early' | 'done';

const RING_RADIUS = 8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Tactile press-and-hold confirmation control for high-commitment customer actions.
 * - Zero per-frame React re-renders: animates GPU scaleX sweep + SVG ring via direct rAF refs.
 * - Supports mouse, touch, pen (with pointer capture & contextmenu guard) + keyboard Space/Enter hold.
 * - Paired with escalating DualSense haptic micro-ticks and rising harmonic audio feedback.
 */
export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  label,
  holdingLabel = 'Keep holding…',
  earlyReleaseLabel = 'Hold a bit longer',
  submittingLabel = 'Processing…',
  isSubmitting = false,
  disabled = false,
  durationMs = 1150,
  variant = 'confirm',
  size = 'md',
  icon,
  className = '',
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fillBarRef = useRef<HTMLSpanElement>(null);
  const ringProgressRef = useRef<SVGCircleElement>(null);

  const rafIdRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const lastProgressRef = useRef<number>(0);
  const nextShockAtRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);
  const earlyTimerRef = useRef<number | null>(null);
  const doneResetTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<HoldPhase>('idle');

  const isDisabled = disabled || isSubmitting;

  const paintProgress = useCallback((progress: number, instant = true) => {
    const clamped = Math.max(0, Math.min(1, progress));
    const fillEl = fillBarRef.current;
    if (fillEl) {
      fillEl.style.transition = instant
        ? 'none'
        : 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
      fillEl.style.transform = `scaleX(${clamped.toFixed(4)})`;
    }
    const ringEl = ringProgressRef.current;
    if (ringEl) {
      ringEl.style.transition = instant
        ? 'none'
        : 'stroke-dashoffset 190ms cubic-bezier(0.22, 1, 0.36, 1)';
      ringEl.style.strokeDashoffset = String(
        RING_CIRCUMFERENCE * (1 - clamped)
      );
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (earlyTimerRef.current !== null) {
      window.clearTimeout(earlyTimerRef.current);
      earlyTimerRef.current = null;
    }
    if (doneResetTimerRef.current !== null) {
      window.clearTimeout(doneResetTimerRef.current);
      doneResetTimerRef.current = null;
    }
  }, []);

  const cancelHold = useCallback(
    (showEarlyHint: boolean) => {
      if (!isHoldingRef.current) return;
      isHoldingRef.current = false;
      stopLoop();
      soundSystem.stopElectricShockHold();
      hapticSystem.stopElectricShock(buttonRef.current);

      const progressed = lastProgressRef.current;
      lastProgressRef.current = 0;
      nextShockAtRef.current = 0;
      paintProgress(0, false);

      if (showEarlyHint && progressed > 0.08 && progressed < 1) {
        setPhase('early');
        if (earlyTimerRef.current !== null) {
          window.clearTimeout(earlyTimerRef.current);
        }
        earlyTimerRef.current = window.setTimeout(() => {
          earlyTimerRef.current = null;
          setPhase((prev) => (prev === 'early' ? 'idle' : prev));
        }, 1200);
      } else {
        setPhase('idle');
      }
    },
    [paintProgress, stopLoop]
  );

  const completeHold = useCallback(() => {
    isHoldingRef.current = false;
    stopLoop();
    clearTimers();
    lastProgressRef.current = 1;
    paintProgress(1, true);
    setPhase('done');

    const isDanger = variant === 'danger';
    // Final synchronized electric-wire capacitor discharge sound + exact matched jolt
    const dischargeMeta = soundSystem.playElectricShockDischarge(isDanger);
    hapticSystem.electricShockDischarge(isDanger, buttonRef.current, dischargeMeta);

    Promise.resolve(onConfirm()).finally(() => {
      doneResetTimerRef.current = window.setTimeout(() => {
        doneResetTimerRef.current = null;
        lastProgressRef.current = 0;
        nextShockAtRef.current = 0;
        paintProgress(0, false);
        setPhase('idle');
      }, 360);
    });
  }, [clearTimers, onConfirm, paintProgress, stopLoop, variant]);

  const startHold = useCallback(() => {
    if (isDisabled || isHoldingRef.current || phase === 'done') return;

    clearTimers();
    isHoldingRef.current = true;
    const nowStart = performance.now();
    startTimeRef.current = nowStart;
    lastProgressRef.current = 0;
    setPhase('holding');
    paintProgress(0.02, true);

    const isDanger = variant === 'danger';
    // Kick off gentle light-tingle hum + initial arc burst paired via exact burst metadata
    soundSystem.startElectricShockHold(isDanger);
    const firstArc = soundSystem.pulseElectricArc(0.04, isDanger);
    hapticSystem.electricShockPulse(0.04, isDanger, buttonRef.current, firstArc);
    nextShockAtRef.current = nowStart + 132;

    const tick = (now: number) => {
      if (!isHoldingRef.current) return;
      const elapsed = now - startTimeRef.current;
      const progress = Math.min(1, elapsed / durationMs);
      lastProgressRef.current = progress;
      paintProgress(progress, true);

      // Update live electric hum curve & drive haptics/shake directly from the live sound wave
      soundSystem.updateElectricShockHold(progress, isDanger);
      const envelope = soundSystem.sampleElectricShockEnvelope();
      hapticSystem.syncElectricShockFrame(envelope, progress, isDanger, buttonRef.current);

      // Single shared clock triggers crackling electric arc sound & matched haptic pulse together
      if (now >= nextShockAtRef.current && progress < 0.96) {
        const arcMeta = soundSystem.pulseElectricArc(progress, isDanger);
        hapticSystem.electricShockPulse(progress, isDanger, buttonRef.current, arcMeta);
        // Smooth tingle-to-surge acceleration like a live wire building toward discharge
        const baseGap = 132 - Math.pow(progress, 1.2) * 72;
        const jitter = Math.random() * 20;
        nextShockAtRef.current = now + Math.max(52, baseGap + jitter);
      }

      if (progress >= 1) {
        completeHold();
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [clearTimers, completeHold, durationMs, isDisabled, paintProgress, phase, variant]);

  useEffect(() => {
    if (isDisabled && isHoldingRef.current) {
      cancelHold(false);
    }
  }, [cancelHold, isDisabled]);

  useEffect(() => {
    return () => {
      stopLoop();
      clearTimers();
      soundSystem.stopElectricShockHold();
      hapticSystem.stopElectricShock(buttonRef.current);
    };
  }, [clearTimers, stopLoop]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isDisabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }
    startHold();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isHoldingRef.current) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const slop = e.pointerType === 'touch' ? 44 : 28;
    const outside =
      e.clientX < rect.left - slop ||
      e.clientX > rect.right + slop ||
      e.clientY < rect.top - slop ||
      e.clientY > rect.bottom + slop;
    if (outside) {
      activePointerIdRef.current = null;
      cancelHold(true);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      activePointerIdRef.current = null;
    }
    if (isHoldingRef.current) {
      cancelHold(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isDisabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) {
        startHold();
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (isHoldingRef.current) {
        cancelHold(true);
      }
    }
  };

  const isDanger = variant === 'danger';

  const baseTone = isDanger
    ? 'bg-[#361113] border-[#F87171]/40 text-white hover:border-[#F87171]/70'
    : 'bg-[#1F1C0D] border-[#FACC15]/60 text-[#FEF08A] hover:border-[#FACC15]';

  const fillTone = isDanger
    ? 'bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#F87171]'
    : 'bg-gradient-to-r from-[#CA8A04] via-[#EAB308] to-[#FACC15]';

  const ringStroke = isDanger ? '#FECACA' : '#FACC15';

  const displayLabel = isSubmitting
    ? submittingLabel
    : phase === 'holding'
    ? holdingLabel
    : phase === 'early'
    ? earlyReleaseLabel
    : phase === 'done'
    ? 'Confirmed'
    : label;

  const sizeCls =
    size === 'sm'
      ? 'rounded-lg px-2.5 py-1 min-h-[30px] text-xs gap-1.5'
      : 'rounded-xl px-3.5 py-2 min-h-[38px] text-[13px]';

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={isDisabled}
      data-haptic="none"
      aria-label={`${label}. Press and hold to confirm.`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onBlur={() => cancelHold(false)}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative overflow-hidden select-none touch-none border font-bold leading-snug shadow-md transition-[border-color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer ${sizeCls} ${baseTone} ${className}`}
    >
      {/* GPU-composited left-to-right progress fill */}
      <span
        ref={fillBarRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left ${fillTone}`}
        style={{ transform: 'scaleX(0)' }}
      />

      {/* Foreground label & radial hold progress indicator */}
      <span className="relative z-10 flex items-center justify-center gap-2">
        {isSubmitting ? (
          <RefreshCw className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
            <svg
              className="h-5 w-5 -rotate-90"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <circle
                cx="10"
                cy="10"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="2"
              />
              <circle
                ref={ringProgressRef}
                cx="10"
                cy="10"
                r={RING_RADIUS}
                fill="none"
                stroke={ringStroke}
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center">
              {phase === 'done' ? (
                <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
              ) : (
                icon ?? <Check className="h-2.5 w-2.5 opacity-90" aria-hidden="true" />
              )}
            </span>
          </span>
        )}

        <span className="text-center leading-snug">{displayLabel}</span>
      </span>

      <span className="sr-only" aria-live="polite">
        {phase === 'holding'
          ? 'Holding to confirm'
          : phase === 'early'
          ? 'Released too early. Hold a bit longer to confirm.'
          : phase === 'done'
          ? 'Confirmed'
          : ''}
      </span>
    </button>
  );
};
