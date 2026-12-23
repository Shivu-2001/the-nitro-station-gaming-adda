import { useEffect, useState } from 'react';
import { safeMatchMedia, subscribeMediaQuery } from './safeBrowser';

export type HapticStrength = 'off' | 'subtle' | 'balanced' | 'strong';

export type HapticPatternName =
  | 'microTick'
  | 'navTap'
  | 'filterDetent'
  | 'railNotch'
  | 'triggerPress'
  | 'adaptiveTrigger'
  | 'cardSelect'
  | 'zonePs5'
  | 'zoneRacing'
  | 'zoneVr'
  | 'chapterSnap'
  | 'storeFrame'
  | 'stepTick'
  | 'errorBuzz'
  | 'bookingSymphony'
  | 'calibrationTap';

export type RecoilVariant = 'none' | 'light' | 'trigger' | 'heavy' | 'error' | 'confirm';

export type HapticRingAccent = 'amber' | 'cyan' | 'ember' | 'rose' | 'emerald';

export interface HapticTriggerOptions {
  /** Target element for desktop spring-recoil and localized haptic ring. */
  element?: HTMLElement | null;
  /** True when initiated directly by a user tap/click/key gesture. */
  fromGesture?: boolean;
  /** Optional accent override for localized pulse ring. */
  ringAccent?: HapticRingAccent;
  /** Skip desktop visual recoil/ring (e.g., passive scroll snaps). */
  skipVisual?: boolean;
  /** Bypass per-pattern cooldown (e.g., calibration test). */
  force?: boolean;
  /** Mark as coming from global passive delegation (yields to explicit semantic calls). */
  passiveDelegation?: boolean;
}

export interface HapticStateSnapshot {
  strength: HapticStrength;
  enabled: boolean;
  bars: 0 | 1 | 2 | 3;
  label: string;
  connectedGamepads: number;
  primaryGamepadName: string | null;
  supportsVibration: boolean;
  supportsIosSwitch: boolean;
}

interface GamepadPulseStep {
  delay: number;
  duration: number;
  strong: number;
  weak: number;
}

interface HapticWaveformSpec {
  vibrate: number[];
  gamepad: GamepadPulseStep[];
  iosTaptic: boolean;
  recoil: RecoilVariant;
  ringAccent?: HapticRingAccent;
  cooldownMs: number;
  priority: number;
}

interface StrengthProfile {
  motor: number;
  visual: number;
  bars: 0 | 1 | 2 | 3;
  label: string;
}

const STORAGE_KEY = 'nitro_haptic_strength_v1';

const STRENGTH_PROFILES: Record<HapticStrength, StrengthProfile> = {
  off: { motor: 0, visual: 0, bars: 0, label: 'Off' },
  subtle: { motor: 0.65, visual: 0.65, bars: 1, label: 'Subtle' },
  balanced: { motor: 1.0, visual: 1.0, bars: 2, label: 'Balanced' },
  strong: { motor: 1.45, visual: 1.32, bars: 3, label: 'Strong' },
};

const CYCLE_ORDER: HapticStrength[] = ['balanced', 'strong', 'subtle', 'off'];

/**
 * 16 sculpted PS5 DualSense waveforms balancing crisp high-frequency (weak motor)
 * detents with full low-frequency (strong motor) tactile pulses.
 *
 * Mobile vibrate envelopes are calibrated above the ~18ms Android LRA/ERM motor
 * spin-up floor with 38-55ms inter-pulse gaps so multi-tap signatures feel distinct
 * across Samsung, Pixel, OnePlus, Xiaomi, Realme, Vivo, and Motorola devices.
 */
const WAVEFORMS: Record<HapticPatternName, HapticWaveformSpec> = {
  microTick: {
    vibrate: [18],
    gamepad: [{ delay: 0, duration: 18, strong: 0.04, weak: 0.16 }],
    iosTaptic: false,
    recoil: 'none',
    cooldownMs: 85,
    priority: 1,
  },
  navTap: {
    vibrate: [26],
    gamepad: [{ delay: 0, duration: 24, strong: 0.08, weak: 0.28 }],
    iosTaptic: true,
    recoil: 'light',
    cooldownMs: 55,
    priority: 2,
  },
  filterDetent: {
    vibrate: [24, 42, 20],
    gamepad: [{ delay: 0, duration: 22, strong: 0.1, weak: 0.34 }],
    iosTaptic: true,
    recoil: 'light',
    cooldownMs: 55,
    priority: 2,
  },
  railNotch: {
    vibrate: [18],
    gamepad: [{ delay: 0, duration: 16, strong: 0.05, weak: 0.2 }],
    iosTaptic: false,
    recoil: 'none',
    cooldownMs: 75,
    priority: 1,
  },
  triggerPress: {
    vibrate: [20],
    gamepad: [{ delay: 0, duration: 22, strong: 0.14, weak: 0.26 }],
    iosTaptic: false,
    recoil: 'none',
    cooldownMs: 55,
    priority: 2,
  },
  adaptiveTrigger: {
    // DualSense L2/R2 break-point snap: crisp detent into firm solid pulse
    vibrate: [32, 46, 52],
    gamepad: [
      { delay: 0, duration: 26, strong: 0.18, weak: 0.56 },
      { delay: 32, duration: 54, strong: 0.44, weak: 0.24 },
    ],
    iosTaptic: true,
    recoil: 'trigger',
    ringAccent: 'amber',
    cooldownMs: 90,
    priority: 4,
  },
  cardSelect: {
    vibrate: [28, 44, 24],
    gamepad: [
      { delay: 0, duration: 26, strong: 0.18, weak: 0.38 },
      { delay: 34, duration: 24, strong: 0.12, weak: 0.24 },
    ],
    iosTaptic: true,
    recoil: 'light',
    cooldownMs: 65,
    priority: 3,
  },
  zonePs5: {
    // Iconic crisp DualSense double-pulse
    vibrate: [34, 48, 46],
    gamepad: [
      { delay: 0, duration: 34, strong: 0.26, weak: 0.55 },
      { delay: 54, duration: 48, strong: 0.42, weak: 0.32 },
    ],
    iosTaptic: true,
    recoil: 'trigger',
    ringAccent: 'amber',
    cooldownMs: 110,
    priority: 4,
  },
  zoneRacing: {
    // Fallback spec — primary racing triggers route through start-to-end racingTurbo()
    vibrate: [20, 56, 30, 44, 46, 28, 280, 22, 42, 36, 26, 50, 18],
    gamepad: [
      { delay: 0, duration: 180, strong: 0.16, weak: 0.24 },
      { delay: 180, duration: 240, strong: 0.44, weak: 0.56 },
      { delay: 420, duration: 360, strong: 0.86, weak: 0.82 },
      { delay: 780, duration: 280, strong: 0.42, weak: 0.44 },
      { delay: 1060, duration: 220, strong: 0.14, weak: 0.16 },
    ],
    iosTaptic: true,
    recoil: 'none',
    cooldownMs: 260,
    priority: 5,
  },
  zoneVr: {
    // Floating spatial wave pulse
    vibrate: [36, 46, 34, 44, 26],
    gamepad: [
      { delay: 0, duration: 64, strong: 0.32, weak: 0.22 },
      { delay: 74, duration: 84, strong: 0.44, weak: 0.38 },
      { delay: 168, duration: 50, strong: 0.18, weak: 0.26 },
    ],
    iosTaptic: true,
    recoil: 'trigger',
    ringAccent: 'cyan',
    cooldownMs: 130,
    priority: 4,
  },
  chapterSnap: {
    vibrate: [24, 42, 28],
    gamepad: [
      { delay: 0, duration: 24, strong: 0.16, weak: 0.34 },
      { delay: 34, duration: 30, strong: 0.24, weak: 0.18 },
    ],
    iosTaptic: false,
    recoil: 'none',
    cooldownMs: 180,
    priority: 2,
  },
  storeFrame: {
    // Mechanical shutter-click feel
    vibrate: [26, 40, 22],
    gamepad: [
      { delay: 0, duration: 18, strong: 0.12, weak: 0.44 },
      { delay: 26, duration: 20, strong: 0.16, weak: 0.22 },
    ],
    iosTaptic: true,
    recoil: 'light',
    cooldownMs: 70,
    priority: 3,
  },
  stepTick: {
    vibrate: [24],
    gamepad: [{ delay: 0, duration: 24, strong: 0.14, weak: 0.36 }],
    iosTaptic: true,
    recoil: 'light',
    cooldownMs: 45,
    priority: 3,
  },
  errorBuzz: {
    // Distinct double low-frequency DualSense rejection buzz
    vibrate: [65, 55, 85],
    gamepad: [
      { delay: 0, duration: 65, strong: 0.62, weak: 0.18 },
      { delay: 95, duration: 82, strong: 0.72, weak: 0.24 },
    ],
    iosTaptic: true,
    recoil: 'error',
    ringAccent: 'rose',
    cooldownMs: 170,
    priority: 6,
  },
  bookingSymphony: {
    // Celebratory multi-stage PS5 DualSense crescendo
    vibrate: [34, 42, 48, 42, 92, 52, 50],
    gamepad: [
      { delay: 0, duration: 40, strong: 0.24, weak: 0.42 },
      { delay: 56, duration: 54, strong: 0.42, weak: 0.56 },
      { delay: 126, duration: 96, strong: 0.74, weak: 0.66 },
      { delay: 244, duration: 54, strong: 0.28, weak: 0.44 },
    ],
    iosTaptic: true,
    recoil: 'confirm',
    ringAccent: 'emerald',
    cooldownMs: 300,
    priority: 7,
  },
  calibrationTap: {
    // Crisp, unmistakable DualSense double-pulse when cycling strength in the header
    vibrate: [36, 52, 56],
    gamepad: [
      { delay: 0, duration: 28, strong: 0.22, weak: 0.46 },
      { delay: 46, duration: 40, strong: 0.36, weak: 0.36 },
    ],
    iosTaptic: true,
    recoil: 'trigger',
    ringAccent: 'amber',
    cooldownMs: 40,
    priority: 5,
  },
};

const RECOIL_CLASSES: Record<Exclude<RecoilVariant, 'none'>, string> = {
  light: 'haptic-recoil-light',
  trigger: 'haptic-recoil-trigger',
  heavy: 'haptic-recoil-heavy',
  error: 'haptic-recoil-error',
  confirm: 'haptic-recoil-confirm',
};

const ALL_RECOIL_CLASS_LIST = Object.values(RECOIL_CLASSES);

const RING_COLORS: Record<HapticRingAccent, string> = {
  amber: 'rgba(245, 158, 11, 0.72)',
  cyan: 'rgba(56, 189, 248, 0.72)',
  ember: 'rgba(249, 115, 22, 0.76)',
  rose: 'rgba(244, 63, 94, 0.72)',
  emerald: 'rgba(52, 211, 153, 0.78)',
};

const INTERACTIVE_SELECTOR =
  'button, a[href], [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"], select, summary, [data-haptic], [data-game-card], [data-fan-card]';

interface DuckTypedActuator {
  type?: string;
  playEffect?: (
    type: string,
    params: {
      startDelay?: number;
      duration?: number;
      weakMagnitude?: number;
      strongMagnitude?: number;
    }
  ) => Promise<string> | void;
  pulse?: (value: number, duration: number) => Promise<boolean> | void;
  reset?: () => Promise<string> | void;
}

interface DuckTypedGamepad {
  id: string;
  connected: boolean;
  vibrationActuator?: DuckTypedActuator | null;
  hapticActuators?: readonly DuckTypedActuator[] | null;
}

function asDuckGamepad(pad: Gamepad | null | undefined): DuckTypedGamepad | null {
  if (!pad) return null;
  return pad as unknown as DuckTypedGamepad;
}

function isValidStrength(value: string | null): value is HapticStrength {
  return value === 'off' || value === 'subtle' || value === 'balanced' || value === 'strong';
}

function detectIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosUa = /iPad|iPhone|iPod/.test(ua);
  const isTouchMac = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
  return isIosUa || isTouchMac;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothLerp(a: number, b: number, t: number): number {
  const c = clamp01(t);
  const s = c * c * (3 - 2 * c);
  return a + (b - a) * s;
}

/**
 * Audible window boundaries matching schedule3DStadiumPass:
 *   - 0% -> 6%: sub-audible filter/gain rise (do not kick motor prematurely)
 *   - 6% -> 48%: smooth approach & boost surge to full apex peak
 *   - 48% -> 88%: Doppler flyby recede to soft audible floor (-22 dB)
 *   - 88% -> 100%: silent anti-click tail (motor must be completely still)
 */
const TURBO_AUDIBLE_ONSET = 0.06;
const TURBO_AUDIBLE_CUTOFF = 0.88;

/**
 * Mirrors the exact perceptual acoustic envelope of schedule3DStadiumPass:
 *   6% -> 28%: distant approach & turbo spool-up (0.10 -> 0.45)
 *  28% -> 48%: boost surge to full apex peak roar (0.45 -> 1.00)
 *  48% -> 72%: Doppler flyby recede (1.00 -> 0.42)
 *  72% -> 88%: smooth audible fade-out to silence (0.42 -> 0.06)
 *  >= 88%: silent tail (0)
 */
function evaluateTurboEnvelope(u: number): { intensity: number; spool: number; bass: number } {
  if (u < TURBO_AUDIBLE_ONSET || u >= TURBO_AUDIBLE_CUTOFF) {
    return { intensity: 0, spool: 0, bass: 0 };
  }

  let intensity: number;
  if (u < 0.28) {
    intensity = smoothLerp(0.1, 0.45, (u - TURBO_AUDIBLE_ONSET) / (0.28 - TURBO_AUDIBLE_ONSET));
  } else if (u < 0.48) {
    intensity = smoothLerp(0.45, 1.0, (u - 0.28) / 0.2);
  } else if (u < 0.72) {
    intensity = smoothLerp(1.0, 0.42, (u - 0.48) / 0.24);
  } else {
    intensity = smoothLerp(0.42, 0.06, (u - 0.72) / (TURBO_AUDIBLE_CUTOFF - 0.72));
  }

  // High-frequency turbine spool climbs early and leads through the apex
  const spool = clamp01(intensity * (u < 0.5 ? 0.94 : 0.74));
  // Low-frequency exhaust roar swells fullest right across the 48% apex
  const apexWeight = Math.exp(-Math.pow((u - 0.48) / 0.2, 2));
  const bass = clamp01(intensity * 0.7 + apexWeight * 0.34);

  return { intensity, spool, bass };
}

/**
 * Generates an audio-latency-compensated, audible-window-locked PWM mobile
 * vibration pattern matching the exact heard turbo pass:
 *   - Prepends [0, totalLeadMs] when waiting on Web Audio buffer latency + sub-audible rise
 *     so navigator.vibrate() runs synchronously inside the user gesture without JS timer drift.
 *   - Swells smoothly into an unbroken peak apex roar across 42%..55%.
 *   - Terminates strictly before the 88% audible cutoff so motor spin-down finishes in unison
 *     with the audio tail and NEVER buzzes after the sound has faded out.
 */
function buildTurboVibratePattern(
  durationMs: number,
  motorScale: number,
  audioLeadMs: number = 0
): number[] {
  const safeDur = Math.max(900, Math.round(durationMs));
  const onsetMs = Math.round(safeDur * TURBO_AUDIBLE_ONSET);
  const apexStartMs = Math.round(safeDur * 0.42);
  const apexEndMs = Math.round(safeDur * 0.55);
  // Stop driving motor ~32ms before 88% so physical ERM/LRA inertia coasts to silence right at 88%
  const cutoffMs = Math.max(apexEndMs + 140, Math.round(safeDur * TURBO_AUDIBLE_CUTOFF) - 32);
  const dutyScale = clamp01(0.58 + motorScale * 0.34); // subtle ~0.80, balanced ~0.92, strong ~1.0
  const pattern: number[] = [];

  // Synchronous OS-level lead pause: compensates hardware audio output latency + initial 6% rise
  const totalLeadMs = Math.max(0, Math.round(audioLeadMs) + onsetMs);
  if (totalLeadMs >= 16) {
    pattern.push(0, totalLeadMs);
  }

  let cursor = onsetMs;

  // Phase 1: Approach & Spool-Up (6% -> 42%) — sparse short pulses tightening smoothly
  const approachFrameMs = safeDur >= 2500 ? 104 : 96;
  while (cursor + approachFrameMs <= apexStartMs) {
    const u = (cursor + approachFrameMs * 0.5) / safeDur;
    const { intensity } = evaluateTurboEnvelope(u);
    const duty = clamp01((0.18 + intensity * 0.62) * dutyScale);
    const onMs = Math.max(16, Math.min(approachFrameMs - 18, Math.round(approachFrameMs * duty)));
    const offMs = Math.max(18, approachFrameMs - onMs);
    pattern.push(onMs, offMs);
    cursor += onMs + offMs;
  }

  // Phase 2: Peak Apex Roar (42% -> 55%) — solid unbroken roar centered right on 48% apex
  const apexSpan = Math.max(170, apexEndMs - cursor);
  if (motorScale < 0.8) {
    const firstHalf = Math.round(apexSpan * 0.46);
    const breath = 22;
    const secondHalf = Math.max(68, apexSpan - firstHalf - breath);
    pattern.push(firstHalf, breath, secondHalf);
  } else {
    pattern.push(apexSpan);
  }
  cursor += apexSpan;

  // Phase 3: Doppler Recede & Audible Fade-Out (55% -> 88% cutoff) — thinning pulses ending cleanly
  const fadeFrameMs = safeDur >= 2500 ? 108 : 98;
  let needsLeadingGap = true;

  while (cursor < cutoffMs - 38) {
    const remaining = cutoffMs - cursor;
    const frame = Math.min(fadeFrameMs, remaining);
    const u = (cursor + frame * 0.5) / safeDur;
    const { intensity } = evaluateTurboEnvelope(u);
    if (intensity <= 0.05) break;

    if (needsLeadingGap) {
      const gapMs = Math.max(20, Math.min(frame - 20, Math.round(20 + (1 - intensity) * 40)));
      const onMs = Math.max(16, frame - gapMs);
      pattern.push(gapMs, onMs);
      cursor += gapMs + onMs;
      needsLeadingGap = false;
    } else {
      const duty = clamp01((0.14 + intensity * 0.56) * dutyScale);
      const onMs = Math.max(16, Math.min(frame - 24, Math.round(frame * duty)));
      const gapMs = Math.max(24, frame - onMs);
      pattern.push(gapMs, onMs);
      cursor += gapMs + onMs;
    }
  }

  // Ensure pattern ends on an ON pulse (never trailing dead OFF time)
  if (pattern.length > 1 && pattern.length % 2 === 0) {
    pattern.pop();
  }

  return pattern;
}

function formatGamepadName(rawId: string): string {
  const lower = rawId.toLowerCase();
  if (lower.includes('dualsense') || lower.includes('054c') || lower.includes('wireless controller')) {
    return 'PS5 DualSense';
  }
  if (lower.includes('dualshock')) {
    return 'PS4 DualShock';
  }
  if (lower.includes('xbox')) {
    return 'Xbox Controller';
  }
  const cleaned = rawId.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  return cleaned.length > 26 ? `${cleaned.slice(0, 24)}…` : cleaned || 'Gamepad';
}

class DualSenseHapticEngine {
  private strength: HapticStrength = 'balanced';
  private listeners = new Set<() => void>();
  private lastPatternAt = new Map<HapticPatternName, number>();
  private scheduledGamepadTimers: number[] = [];
  private scheduledVibrationTimers: number[] = [];
  private activeGamepadPriority = 0;
  private activeGamepadEndsAt = 0;
  private activeTurboEndsAt = 0;
  private lastSyncedTurboAt = 0;
  private turboRafId: number | null = null;
  private connectedGamepads = 0;
  private primaryGamepadName: string | null = null;
  private gestureUnlocked = false;
  private globalInitialized = false;
  private reducedMotion = false;
  private iosSwitchLabel: HTMLLabelElement | null = null;
  private iosSwitchInput: HTMLInputElement | null = null;
  private activeEngagedElement: HTMLElement | null = null;
  private lastExplicitAt = 0;
  private lastShockRumbleAt = 0;
  private lastExplicitTarget: WeakRef<HTMLElement> | null = null;
  private supportsVibration = false;
  private supportsIosSwitch = false;
  private cachedSnapshot: HapticStateSnapshot;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (isValidStrength(stored)) {
          this.strength = stored;
        }
      } catch {
        // Ignore storage errors in private iframes
      }

      this.supportsVibration =
        typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
      this.supportsIosSwitch = !this.supportsVibration && detectIosTouchDevice();

      const mq = safeMatchMedia('(prefers-reduced-motion: reduce)');
      if (mq) {
        this.reducedMotion = mq.matches;
        const onMotionChange = (e: MediaQueryListEvent) => {
          this.reducedMotion = e.matches;
          this.syncRootCssScale();
        };
        subscribeMediaQuery(mq, onMotionChange);
      }

      this.syncRootCssScale();
      this.scanGamepads(false);
    }

    this.cachedSnapshot = this.buildSnapshot();
  }

  private buildSnapshot(): HapticStateSnapshot {
    const profile = STRENGTH_PROFILES[this.strength];
    return {
      strength: this.strength,
      enabled: this.strength !== 'off',
      bars: profile.bars,
      label: profile.label,
      connectedGamepads: this.connectedGamepads,
      primaryGamepadName: this.primaryGamepadName,
      supportsVibration: this.supportsVibration,
      supportsIosSwitch: this.supportsIosSwitch,
    };
  }

  public getSnapshot(): HapticStateSnapshot {
    return this.cachedSnapshot;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((fn) => fn());
  }

  private syncRootCssScale(): void {
    if (typeof document === 'undefined') return;
    const profile = STRENGTH_PROFILES[this.strength];
    const visualScale = this.reducedMotion ? profile.visual * 0.25 : profile.visual;
    document.documentElement.style.setProperty('--haptic-scale', visualScale.toFixed(2));
    document.documentElement.dataset.hapticStrength = this.strength;
  }

  public setReducedMotionOverride(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.syncRootCssScale();
  }

  public setStrength(next: HapticStrength, options?: { previewElement?: HTMLElement | null; silent?: boolean }): void {
    if (this.strength === next && options?.silent) return;
    this.strength = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures
    }
    this.syncRootCssScale();
    if (next === 'off') {
      this.stopAllMotors();
    }
    this.emitChange();

    if (!options?.silent && next !== 'off') {
      this.trigger('calibrationTap', {
        element: options?.previewElement ?? null,
        fromGesture: true,
        force: true,
      });
    }
  }

  public cycleStrength(previewElement?: HTMLElement | null): HapticStrength {
    const currentIdx = CYCLE_ORDER.indexOf(this.strength);
    const next = CYCLE_ORDER[(currentIdx + 1) % CYCLE_ORDER.length];
    this.setStrength(next, { previewElement, silent: false });
    return next;
  }

  public stopAllMotors(): void {
    this.clearScheduledGamepadSteps();
    this.clearScheduledVibrationTimers();
    this.activeTurboEndsAt = 0;
    if (this.supportsVibration && typeof navigator !== 'undefined') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const pads = navigator.getGamepads();
        for (const pad of pads) {
          const ext = asDuckGamepad(pad);
          ext?.vibrationActuator?.reset?.();
        }
      } catch {
        // Ignore
      }
    }
  }

  public stopTurboHaptic(): void {
    const hasActiveLoop = this.turboRafId !== null;
    if (
      !hasActiveLoop &&
      performance.now() >= this.activeTurboEndsAt &&
      this.scheduledVibrationTimers.length === 0
    ) {
      return;
    }
    this.stopAllMotors();
  }

  private cancelTurboGamepadLoop(): void {
    if (this.turboRafId !== null) {
      window.cancelAnimationFrame(this.turboRafId);
      this.turboRafId = null;
    }
  }

  private clearScheduledVibrationTimers(): void {
    for (const id of this.scheduledVibrationTimers) {
      window.clearTimeout(id);
    }
    this.scheduledVibrationTimers = [];
  }

  private clearScheduledGamepadSteps(): void {
    this.cancelTurboGamepadLoop();
    for (const id of this.scheduledGamepadTimers) {
      window.clearTimeout(id);
    }
    this.scheduledGamepadTimers = [];
    this.activeGamepadPriority = 0;
    this.activeGamepadEndsAt = 0;
  }

  private scanGamepads(shouldNotify = true): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    try {
      const pads = navigator.getGamepads();
      let count = 0;
      let primaryName: string | null = null;
      for (const pad of pads) {
        if (pad && pad.connected) {
          count += 1;
          if (!primaryName) {
            primaryName = formatGamepadName(pad.id);
          }
        }
      }
      if (count !== this.connectedGamepads || primaryName !== this.primaryGamepadName) {
        this.connectedGamepads = count;
        this.primaryGamepadName = primaryName;
        if (shouldNotify) {
          this.emitChange();
        }
      }
    } catch {
      // Ignore blocked gamepad access in restricted contexts
    }
  }

  private ensureIosSwitchElement(): void {
    if (!this.supportsIosSwitch || this.iosSwitchLabel || typeof document === 'undefined' || !document.body) {
      return;
    }
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.position = 'fixed';
    label.style.top = '-9999px';
    label.style.left = '-9999px';
    label.style.width = '1px';
    label.style.height = '1px';
    label.style.opacity = '0.001';
    label.style.pointerEvents = 'none';
    label.style.overflow = 'hidden';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');

    label.appendChild(input);
    document.body.appendChild(label);
    this.iosSwitchLabel = label;
    this.iosSwitchInput = input;
  }

  private fireIosTaptic(): void {
    if (!this.supportsIosSwitch) return;
    this.ensureIosSwitchElement();
    if (!this.iosSwitchLabel) return;
    try {
      this.iosSwitchLabel.click();
    } catch {
      // Ignore Safari fallback restrictions
    }
  }

  private fireRawVibrationPattern(pattern: number[]): void {
    if (!this.supportsVibration || typeof navigator === 'undefined') return;
    if (pattern.length === 0) return;

    this.clearScheduledVibrationTimers();
    if (this.strength === 'off' || (typeof document !== 'undefined' && document.hidden)) return;

    try {
      const accepted = navigator.vibrate(pattern);
      if (accepted === false) {
        // Fallback for WebViews that reject leading [0, delayMs] pause entries
        const fallback = pattern[0] === 0 && pattern.length > 2 ? pattern.slice(2) : pattern;
        if (fallback.length > 0) {
          const retry = navigator.vibrate(fallback);
          if (retry === false && fallback[0] > 0) {
            navigator.vibrate(fallback[0]);
          }
        }
      }
    } catch {
      // Ignore browser blocks prior to gesture or inside restricted iframes
    }
  }

  /**
   * Drives connected DualSense / Xbox controller dual-rumble in real time from
   * the live Web Audio hardware clock (or performance.now() when muted) so there
   * is zero cumulative drift and motors stop cleanly at the 88% audible cutoff.
   */
  private startTurboGamepadLoop(
    durationMs: number,
    startDelayMs: number,
    motorScale: number,
    getAudioProgress?: () => number
  ): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;

    let hasConnectedPad = false;
    try {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (pad && pad.connected) {
          hasConnectedPad = true;
          break;
        }
      }
    } catch {
      return;
    }
    if (!hasConnectedPad) return;

    this.clearScheduledGamepadSteps();
    this.activeGamepadPriority = 5;

    const perfStart = performance.now() + startDelayMs;
    const hardStopAt = perfStart + durationMs + 180;
    this.activeGamepadEndsAt = perfStart + Math.round(durationMs * TURBO_AUDIBLE_CUTOFF) + 30;

    let lastPushAt = 0;
    let motorsEngaged = false;

    const resetConnectedPads = () => {
      try {
        const livePads = navigator.getGamepads();
        for (const pad of livePads) {
          const ext = asDuckGamepad(pad);
          ext?.vibrationActuator?.reset?.();
        }
      } catch {
        // Ignore
      }
    };

    const tick = (rafNow: number) => {
      if (this.strength === 'off' || (typeof document !== 'undefined' && document.hidden)) {
        this.turboRafId = null;
        if (motorsEngaged) resetConnectedPads();
        return;
      }

      const rawProgress = getAudioProgress
        ? getAudioProgress()
        : (rafNow - perfStart) / durationMs;

      if (rawProgress >= TURBO_AUDIBLE_CUTOFF || rafNow >= hardStopAt) {
        this.turboRafId = null;
        if (motorsEngaged) resetConnectedPads();
        this.activeGamepadPriority = 0;
        this.activeGamepadEndsAt = 0;
        return;
      }

      if (rawProgress >= TURBO_AUDIBLE_ONSET && rafNow - lastPushAt >= 42) {
        lastPushAt = rafNow;
        const { spool, bass } = evaluateTurboEnvelope(rawProgress);
        const strongMag = clamp01(bass * 0.88 * motorScale);
        const weakMag = clamp01(spool * 0.82 * motorScale);
        const remainingMs = Math.max(
          28,
          Math.min(72, Math.round((TURBO_AUDIBLE_CUTOFF - rawProgress) * durationMs))
        );

        let livePads: (Gamepad | null)[] = [];
        try {
          livePads = Array.from(navigator.getGamepads());
        } catch {
          this.turboRafId = null;
          return;
        }

        for (const pad of livePads) {
          const ext = asDuckGamepad(pad);
          if (!ext || !ext.connected) continue;
          motorsEngaged = true;
          try {
            if (ext.vibrationActuator?.playEffect) {
              const maybePromise = ext.vibrationActuator.playEffect('dual-rumble', {
                startDelay: 0,
                duration: remainingMs,
                strongMagnitude: strongMag,
                weakMagnitude: weakMag,
              });
              if (maybePromise && typeof (maybePromise as Promise<string>).catch === 'function') {
                (maybePromise as Promise<string>).catch(() => {});
              }
            } else if (ext.vibrationActuator?.pulse) {
              ext.vibrationActuator.pulse(clamp01(strongMag * 0.65 + weakMag * 0.35), remainingMs);
            } else if (ext.hapticActuators && ext.hapticActuators[0]?.pulse) {
              ext.hapticActuators[0].pulse(clamp01(strongMag * 0.65 + weakMag * 0.35), remainingMs);
            }
          } catch {
            // Gracefully ignore unsupported actuator calls
          }
        }
      }

      this.turboRafId = window.requestAnimationFrame(tick);
    };

    this.turboRafId = window.requestAnimationFrame(tick);
  }

  private fireMobileVibration(pattern: number[], motorScale: number): void {
    if (!this.supportsVibration || typeof navigator === 'undefined') return;
    if (pattern.length === 0) return;

    const scaled = pattern.map((ms, idx) => {
      if (idx % 2 === 1) {
        // Keep inter-pulse gaps wide enough for Android ERM/LRA motors to reset cleanly
        return Math.max(30, Math.round(ms));
      }
      return Math.max(16, Math.min(180, Math.round(ms * motorScale)));
    });

    try {
      // Single-number calls are more reliable across Samsung Internet & older Android WebViews
      if (scaled.length === 1) {
        navigator.vibrate(scaled[0]);
      } else {
        const accepted = navigator.vibrate(scaled);
        if (accepted === false) {
          navigator.vibrate(scaled[0]);
        }
      }
    } catch {
      // Ignore browser blocks prior to gesture or inside restricted cross-origin iframes
    }
  }

  private fireGamepadSequence(steps: GamepadPulseStep[], motorScale: number, priority: number): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;

    const now = performance.now();
    if (now < this.activeGamepadEndsAt && priority < this.activeGamepadPriority) {
      return;
    }

    const activePads: DuckTypedGamepad[] = [];
    try {
      const rawPads = navigator.getGamepads();
      for (const pad of rawPads) {
        const ext = asDuckGamepad(pad);
        if (ext && ext.connected) {
          activePads.push(ext);
        }
      }
    } catch {
      return;
    }

    if (activePads.length === 0) return;

    // Update live count if newly discovered
    if (this.connectedGamepads !== activePads.length) {
      this.connectedGamepads = activePads.length;
      this.primaryGamepadName = formatGamepadName(activePads[0].id);
      this.emitChange();
    }

    this.clearScheduledGamepadSteps();
    this.activeGamepadPriority = priority;

    let maxEndOffset = 0;
    for (const step of steps) {
      const scaledDuration = Math.max(14, Math.round(step.duration * (0.85 + motorScale * 0.15)));
      const strongMag = clamp01(step.strong * motorScale);
      const weakMag = clamp01(step.weak * motorScale);
      maxEndOffset = Math.max(maxEndOffset, step.delay + scaledDuration);

      const dispatchStep = () => {
        if (this.strength === 'off' || document.hidden) return;
        let livePads: (Gamepad | null)[] = [];
        try {
          livePads = Array.from(navigator.getGamepads());
        } catch {
          return;
        }
        for (const pad of livePads) {
          const ext = asDuckGamepad(pad);
          if (!ext || !ext.connected) continue;
          try {
            if (ext.vibrationActuator?.playEffect) {
              const maybePromise = ext.vibrationActuator.playEffect('dual-rumble', {
                startDelay: 0,
                duration: scaledDuration,
                strongMagnitude: strongMag,
                weakMagnitude: weakMag,
              });
              if (maybePromise && typeof (maybePromise as Promise<string>).catch === 'function') {
                (maybePromise as Promise<string>).catch(() => {});
              }
            } else if (ext.vibrationActuator?.pulse) {
              const avg = clamp01(strongMag * 0.65 + weakMag * 0.35);
              ext.vibrationActuator.pulse(avg, scaledDuration);
            } else if (ext.hapticActuators && ext.hapticActuators[0]?.pulse) {
              const avg = clamp01(strongMag * 0.65 + weakMag * 0.35);
              ext.hapticActuators[0].pulse(avg, scaledDuration);
            }
          } catch {
            // Gracefully ignore unsupported actuator calls
          }
        }
      };

      if (step.delay <= 0) {
        dispatchStep();
      } else {
        const timerId = window.setTimeout(dispatchStep, step.delay);
        this.scheduledGamepadTimers.push(timerId);
      }
    }

    this.activeGamepadEndsAt = now + maxEndOffset + 20;
  }

  private applyDesktopRecoil(
    el: HTMLElement | null | undefined,
    variant: RecoilVariant,
    ringAccent?: HapticRingAccent
  ): void {
    if (typeof document === 'undefined' || this.strength === 'off') return;
    if (variant === 'none' && !ringAccent) return;

    if (el && variant !== 'none' && !this.reducedMotion) {
      const targetClass = RECOIL_CLASSES[variant];
      el.classList.remove(...ALL_RECOIL_CLASS_LIST);
      // Force single layout flush so rapid repeat taps restart crisply
      void el.offsetWidth;
      el.classList.add(targetClass);

      const cleanup = () => {
        el.classList.remove(targetClass);
      };
      el.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 360);
    }

    if (ringAccent && el && !this.reducedMotion) {
      this.spawnLocalizedPulseRing(el, ringAccent);
    }
  }

  private spawnLocalizedPulseRing(el: HTMLElement, accent: HapticRingAccent): void {
    if (typeof document === 'undefined' || !document.body) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ring = document.createElement('span');
    ring.className = 'haptic-pulse-ring';
    ring.setAttribute('aria-hidden', 'true');
    const borderRadius = window.getComputedStyle(el).borderRadius || '14px';

    ring.style.left = `${rect.left}px`;
    ring.style.top = `${rect.top}px`;
    ring.style.width = `${rect.width}px`;
    ring.style.height = `${rect.height}px`;
    ring.style.borderRadius = borderRadius;
    ring.style.setProperty('--haptic-ring-color', RING_COLORS[accent]);

    document.body.appendChild(ring);
    window.setTimeout(() => {
      ring.remove();
    }, 420);
  }

  public trigger(pattern: HapticPatternName, options?: HapticTriggerOptions): void {
    if (typeof window === 'undefined') return;
    if (this.strength === 'off') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const now = performance.now();
    const spec = WAVEFORMS[pattern];
    if (!spec) return;

    // De-duplicate passive global delegation if an explicit semantic haptic just fired
    if (options?.passiveDelegation) {
      if (now - this.lastExplicitAt < 130) {
        return;
      }
    } else {
      this.lastExplicitAt = now;
      if (options?.element && typeof WeakRef !== 'undefined') {
        this.lastExplicitTarget = new WeakRef(options.element);
      }
    }

    // Do not let passive low-priority ticks cut off an active start-to-end turbo envelope
    if (!options?.force && now < this.activeTurboEndsAt && spec.priority < 5) {
      return;
    }

    if (!options?.force) {
      const lastAt = this.lastPatternAt.get(pattern) ?? 0;
      if (now - lastAt < spec.cooldownMs) return;
    }
    this.lastPatternAt.set(pattern, now);

    const fromGesture = options?.fromGesture ?? true;
    if (fromGesture) {
      this.gestureUnlocked = true;
    }

    const profile = STRENGTH_PROFILES[this.strength];
    const canFireHardware = fromGesture || this.gestureUnlocked;

    // If a high-priority pattern overrides an in-flight turbo envelope, clear its timers/loop cleanly
    if (spec.priority >= 5 && (now < this.activeTurboEndsAt || this.turboRafId !== null)) {
      this.cancelTurboGamepadLoop();
      this.clearScheduledVibrationTimers();
      this.activeTurboEndsAt = 0;
    }

    // Channel 1: Real PS5 DualSense / Gamepad dual-rumble
    this.fireGamepadSequence(spec.gamepad, profile.motor, spec.priority);

    // Channel 2: Mobile Web Vibration API
    if (canFireHardware && this.supportsVibration) {
      this.fireMobileVibration(spec.vibrate, profile.motor);
    }

    // Channel 3: iOS Safari 18+ Taptic Engine hidden switch fallback (strictly on user gestures)
    if (fromGesture && spec.iosTaptic && this.supportsIosSwitch) {
      this.fireIosTaptic();
    }

    // Channel 4: Desktop & universal tactile spring micro-physics
    if (!options?.skipVisual) {
      const ringAccent = options?.ringAccent ?? spec.ringAccent;
      this.applyDesktopRecoil(options?.element ?? null, spec.recoil, ringAccent);
    }
  }

  /**
   * Synchronizes phone vibration and DualSense/Xbox dual-rumble start-to-end
   * with the Racing Simulator turbo sound (2200ms on taps/buttons, 2750ms on scroll arrival).
   * Strictly hardware haptics — zero visual recoil or card tremor.
   */
  public racingTurbo(
    durationMs: number = 2200,
    options?: {
      element?: HTMLElement | null;
      fromGesture?: boolean;
      startDelayMs?: number;
      force?: boolean;
      syncedSource?: boolean;
      getAudioProgress?: () => number;
    }
  ): void {
    if (typeof window === 'undefined') return;
    if (this.strength === 'off') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const now = performance.now();
    const fromGesture = options?.fromGesture ?? true;
    if (fromGesture) {
      this.gestureUnlocked = true;
    }

    // Register explicit gesture target so global click delegation never double-fires or interrupts
    if (fromGesture) {
      this.lastExplicitAt = now;
      if (options?.element && typeof WeakRef !== 'undefined') {
        this.lastExplicitTarget = new WeakRef(options.element);
      }
    }

    if (options?.syncedSource) {
      this.lastSyncedTurboAt = now;
    }

    const cooldownMs = fromGesture ? 420 : 650;
    if (!options?.force) {
      const lastAt = this.lastPatternAt.get('zoneRacing') ?? 0;
      if (now - lastAt < cooldownMs) return;
    }
    this.lastPatternAt.set('zoneRacing', now);

    const profile = STRENGTH_PROFILES[this.strength];
    const canFireHardware = fromGesture || this.gestureUnlocked;
    const safeDuration = Math.max(900, Math.round(durationMs));
    const startDelayMs = Math.max(0, Math.round(options?.startDelayMs ?? 0));

    // Lock active protection strictly to the audible cutoff window (no overhang past sound finish)
    this.activeTurboEndsAt =
      now + startDelayMs + Math.round(safeDuration * TURBO_AUDIBLE_CUTOFF);

    // Channel 1: Live audio-clock rAF DualSense / Xbox dual-rumble (zero timer drift)
    this.startTurboGamepadLoop(
      safeDuration,
      startDelayMs,
      profile.motor,
      options?.getAudioProgress
    );

    // Channel 2: Synchronous latency-compensated PWM mobile vibration matching audible window
    if (canFireHardware && this.supportsVibration) {
      const vibratePattern = buildTurboVibratePattern(safeDuration, profile.motor, startDelayMs);
      this.fireRawVibrationPattern(vibratePattern);
    }

    // Channel 3: iOS Safari Taptic tap fallback on direct user gesture
    if (fromGesture && this.supportsIosSwitch) {
      this.fireIosTaptic();
    }
  }

  /**
   * Convenience helpers for clean semantic calls across sections and modals.
   */
  public navTap(element?: HTMLElement | null): void {
    this.trigger('navTap', { element, fromGesture: true });
  }

  public adaptiveTrigger(element?: HTMLElement | null, ringAccent?: HapticRingAccent): void {
    this.trigger('adaptiveTrigger', { element, fromGesture: true, ringAccent });
  }

  public cardSelect(element?: HTMLElement | null): void {
    this.trigger('cardSelect', { element, fromGesture: true });
  }

  public filterDetent(element?: HTMLElement | null): void {
    this.trigger('filterDetent', { element, fromGesture: true });
  }

  public railNotch(): void {
    this.trigger('railNotch', { fromGesture: false, skipVisual: true });
  }

  public chapterSnap(): void {
    this.trigger('chapterSnap', { fromGesture: false, skipVisual: true });
  }

  public zonePulse(zone: 'ps5' | 'racing' | 'vr', element?: HTMLElement | null, fromGesture = true): void {
    if (zone === 'racing') {
      // Avoid double-firing if the audio-synced Turbo Conductor just launched this pass
      if (performance.now() - this.lastSyncedTurboAt < 420) {
        if (fromGesture) {
          this.lastExplicitAt = performance.now();
          if (element && typeof WeakRef !== 'undefined') {
            this.lastExplicitTarget = new WeakRef(element);
          }
        }
        return;
      }
      this.racingTurbo(2200, { element, fromGesture });
      return;
    }
    const map: Record<'ps5' | 'vr', HapticPatternName> = {
      ps5: 'zonePs5',
      vr: 'zoneVr',
    };
    this.trigger(map[zone], { element, fromGesture });
  }

  public storeFrame(element?: HTMLElement | null): void {
    this.trigger('storeFrame', { element, fromGesture: true });
  }

  public stepTick(element?: HTMLElement | null): void {
    this.trigger('stepTick', { element, fromGesture: true });
  }

  public errorBuzz(element?: HTMLElement | null): void {
    this.trigger('errorBuzz', { element, fromGesture: true });
  }

  public bookingSymphony(element?: HTMLElement | null): void {
    this.trigger('bookingSymphony', { element, fromGesture: true });
  }

  /**
   * Drives visual GPU micro-shake and live controller rumble strictly from the
   * real-time shock AudioNode waveform envelope (RMS & peak spikes).
   */
  public syncElectricShockFrame(
    envelope: { rms: number; peak: number; active: boolean },
    progress: number,
    destructive: boolean = false,
    element?: HTMLElement | null
  ): void {
    if (typeof window === 'undefined') return;
    if (this.strength === 'off') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const p = clamp01(progress);
    const curve = Math.pow(p, 1.35);
    const profile = STRENGTH_PROFILES[this.strength];
    const waveEnergy = envelope.active
      ? clamp01(envelope.rms * 0.65 + envelope.peak * 0.55)
      : 0;
    const scaled = clamp01(waveEnergy * (0.28 + curve * 0.85));

    if (element && !this.reducedMotion) {
      if (scaled > 0.04) {
        const amp = (destructive ? 3.8 : 3.2) * scaled;
        const jx = ((Math.random() - 0.5) * 2 * amp).toFixed(2);
        const jy = ((Math.random() - 0.5) * 1.35 * amp).toFixed(2);
        const scale = (0.992 - scaled * 0.012).toFixed(3);
        element.style.transform = `translate3d(${jx}px, ${jy}px, 0) scale(${scale})`;
      } else {
        element.style.transform = 'scale(0.992)';
      }
    }

    // Stream live wave energy into DualSense / Xbox motors (throttled cleanly to ~40Hz)
    if (this.connectedGamepads > 0 && scaled > 0.06) {
      const nowMs = performance.now();
      if (nowMs - this.lastShockRumbleAt >= 26) {
        this.lastShockRumbleAt = nowMs;
        this.fireGamepadSequence(
          [
            {
              delay: 0,
              duration: 34,
              strong: clamp01(envelope.rms * (0.25 + curve * 0.68)),
              weak: clamp01(envelope.peak * (0.35 + curve * 0.65)),
            },
          ],
          profile.motor,
          5
        );
      }
    }
  }

  /**
   * Synchronized crackling electric-wire shock pulse driven by the exact
   * scheduled duration & intensity returned from soundSystem.pulseElectricArc().
   */
  public electricShockPulse(
    progress: number,
    destructive: boolean = false,
    element?: HTMLElement | null,
    audioMeta?: { durationMs?: number; intensity?: number }
  ): void {
    if (typeof window === 'undefined') return;
    if (this.strength === 'off') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    this.gestureUnlocked = true;
    const p = clamp01(progress);
    const curve = Math.pow(p, 1.35);
    const profile = STRENGTH_PROFILES[this.strength];
    const intensity = clamp01(audioMeta?.intensity ?? 0.28 + curve * 0.72);
    const rawDuration = audioMeta?.durationMs ?? Math.round((destructive ? 28 : 24) + curve * 30);
    const pulseMs = Math.max(12, Math.min(72, Math.round(rawDuration * profile.motor * (0.7 + intensity * 0.45))));

    if (this.supportsVibration && typeof navigator !== 'undefined') {
      try {
        navigator.vibrate(pulseMs);
      } catch {
        // Ignore restricted environments
      }
    } else if (this.supportsIosSwitch && intensity > 0.35) {
      this.fireIosTaptic();
    }

    // Paired DualSense / Xbox controller high-frequency crackling motor jolt
    this.fireGamepadSequence(
      [
        {
          delay: 0,
          duration: Math.max(18, Math.round(rawDuration * 1.15)),
          strong: clamp01((destructive ? 0.2 : 0.14) + intensity * 0.62),
          weak: clamp01(0.28 + intensity * 0.7),
        },
      ],
      profile.motor,
      6
    );

    if (element && !this.reducedMotion) {
      const amp = (destructive ? 3.4 : 2.8) * intensity;
      const jx = ((Math.random() - 0.5) * 2 * amp).toFixed(2);
      const jy = ((Math.random() - 0.5) * 1.4 * amp).toFixed(2);
      element.style.transform = `translate3d(${jx}px, ${jy}px, 0) scale(0.985)`;
    }
  }

  public electricShockDischarge(
    destructive: boolean = false,
    element?: HTMLElement | null,
    audioMeta?: { crackMs?: number; dropMs?: number; intensity?: number }
  ): void {
    if (typeof window === 'undefined') return;
    if (element) {
      element.style.transform = '';
    }
    this.lastShockRumbleAt = 0;
    if (this.strength === 'off') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const profile = STRENGTH_PROFILES[this.strength];
    const crackMs = Math.max(40, Math.round(audioMeta?.crackMs ?? 110));
    const dropMs = Math.max(60, Math.round(audioMeta?.dropMs ?? 160));
    const intensity = clamp01(audioMeta?.intensity ?? (destructive ? 1.0 : 0.9));
    // Locked to the exact discharge crack + bass drop envelope
    const pattern = [Math.round(crackMs * 0.55), 22, Math.round(dropMs * 0.65)];
    if (this.supportsVibration && typeof navigator !== 'undefined') {
      this.fireMobileVibration(pattern, profile.motor);
    } else if (this.supportsIosSwitch) {
      this.fireIosTaptic();
    }
    this.fireGamepadSequence(
      [
        { delay: 0, duration: Math.round(crackMs * 0.65), strong: clamp01(0.75 * intensity), weak: clamp01(0.98 * intensity) },
        { delay: Math.round(crackMs * 0.62), duration: Math.round(dropMs * 0.72), strong: clamp01(0.96 * intensity), weak: clamp01(0.84 * intensity) },
      ],
      profile.motor,
      7
    );
    if (element && !this.reducedMotion) {
      this.applyDesktopRecoil(element, destructive ? 'error' : 'confirm', destructive ? 'rose' : 'amber');
    }
  }

  public stopElectricShock(element?: HTMLElement | null): void {
    if (element) {
      element.style.transform = '';
    }
    this.lastShockRumbleAt = 0;
    this.stopAllMotors();
  }

  /**
   * Initializes passive site-wide adaptive-trigger press/release physics,
   * live DualSense controller detection, and visibility safety guards.
   */
  public initGlobal(): () => void {
    if (typeof window === 'undefined' || this.globalInitialized) {
      return () => {};
    }
    this.globalInitialized = true;

    const releaseEngaged = () => {
      if (this.activeEngagedElement) {
        this.activeEngagedElement.classList.remove('haptic-trigger-engaged');
        this.activeEngagedElement = null;
      }
    };

    const resolveTarget = (raw: EventTarget | null): HTMLElement | null => {
      if (!(raw instanceof Element)) return null;
      const matched = raw.closest(INTERACTIVE_SELECTOR);
      if (!(matched instanceof HTMLElement)) return null;
      if (matched.dataset.haptic === 'none') return null;
      if ((matched as HTMLButtonElement).disabled) return null;
      return matched;
    };

    const onTouchStart = () => {
      this.gestureUnlocked = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      this.gestureUnlocked = true;
      const target = resolveTarget(e.target);
      if (!target) return;

      releaseEngaged();
      if (this.strength !== 'off' && !this.reducedMotion) {
        target.classList.add('haptic-trigger-engaged');
        this.activeEngagedElement = target;
      }

      // On mouse/pen desktop, give an initial L2/R2 press bite on adaptive CTAs.
      // On touch (Android), wait for the crisp click/release waveform so pointerdown
      // never preempts or muddies the primary DualSense pulse.
      if (e.pointerType !== 'touch') {
        const declared = target.dataset.haptic;
        if (declared === 'adaptiveTrigger' || target.classList.contains('nitro-btn')) {
          this.trigger('triggerPress', {
            element: target,
            fromGesture: true,
            skipVisual: true,
            passiveDelegation: true,
          });
        }
      }
    };

    const onPointerUpOrCancel = () => {
      releaseEngaged();
    };

    const onClick = (e: MouseEvent) => {
      this.gestureUnlocked = true;
      releaseEngaged();
      const target = resolveTarget(e.target);
      if (!target) return;

      // Avoid double-triggering if the React handler already triggered an explicit waveform
      const explicitEl = this.lastExplicitTarget?.deref();
      if (explicitEl === target && performance.now() - this.lastExplicitAt < 180) {
        return;
      }

      const declared = target.dataset.haptic as HapticPatternName | undefined;
      if (declared && declared in WAVEFORMS) {
        this.trigger(declared, {
          element: target,
          fromGesture: true,
          passiveDelegation: true,
        });
        return;
      }

      // Smart automatic classification for unannotated controls across the entire site
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') {
        this.trigger('filterDetent', {
          element: target,
          fromGesture: true,
          passiveDelegation: true,
        });
      } else if (target.classList.contains('nitro-btn')) {
        this.trigger('adaptiveTrigger', {
          element: target,
          fromGesture: true,
          passiveDelegation: true,
        });
      } else {
        this.trigger('navTap', {
          element: target,
          fromGesture: true,
          passiveDelegation: true,
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      this.gestureUnlocked = true;
      const target = resolveTarget(e.target);
      if (!target) return;
      this.trigger('navTap', {
        element: target,
        fromGesture: true,
        passiveDelegation: true,
      });
    };

    const onGamepadConnected = () => {
      this.scanGamepads(true);
      if (this.strength !== 'off') {
        // Welcome pulse directly to the newly paired DualSense controller!
        this.trigger('zonePs5', { fromGesture: true, skipVisual: true, force: true });
      }
    };

    const onGamepadDisconnected = () => {
      this.scanGamepads(true);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        releaseEngaged();
        this.stopAllMotors();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUpOrCancel, { passive: true, capture: true });
    window.addEventListener('pointercancel', onPointerUpOrCancel, { passive: true, capture: true });
    window.addEventListener('click', onClick, { passive: true, capture: false });
    window.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    window.addEventListener('gamepadconnected', onGamepadConnected);
    window.addEventListener('gamepaddisconnected', onGamepadDisconnected);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Periodic lightweight gamepad check in case controller was plugged in before page load
    this.scanGamepads(true);

    return () => {
      this.globalInitialized = false;
      releaseEngaged();
      window.removeEventListener('touchstart', onTouchStart, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUpOrCancel, true);
      window.removeEventListener('pointercancel', onPointerUpOrCancel, true);
      window.removeEventListener('click', onClick, false);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('gamepadconnected', onGamepadConnected);
      window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }
}

export const hapticSystem = new DualSenseHapticEngine();

/**
 * Reactive React hook exposing live PS5 DualSense strength level,
 * active controller count, and cycle/set controls.
 */
export function useHapticState() {
  const [snapshot, setSnapshot] = useState<HapticStateSnapshot>(() => hapticSystem.getSnapshot());

  useEffect(() => {
    setSnapshot(hapticSystem.getSnapshot());
    return hapticSystem.subscribe(() => {
      setSnapshot(hapticSystem.getSnapshot());
    });
  }, []);

  return {
    ...snapshot,
    cycleStrength: (el?: HTMLElement | null) => hapticSystem.cycleStrength(el),
    setStrength: (next: HapticStrength, el?: HTMLElement | null) =>
      hapticSystem.setStrength(next, { previewElement: el }),
  };
}

