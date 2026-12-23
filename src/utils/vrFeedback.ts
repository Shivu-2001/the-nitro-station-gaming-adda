import { hapticSystem } from './haptics';

export type VrHapticPattern = 'hover' | 'select' | 'open' | 'shelf';

export interface VrFeedbackOptions {
  /** Stereo pan from -1 (left) to +1 (right). Defaults to 0 (center). */
  pan?: number;
  /** Optional DOM element used to compute spatial horizontal stereo pan automatically. */
  element?: HTMLElement | null;
  /** True when called directly from a user click/tap/keydown gesture. */
  fromGesture?: boolean;
}

let lastAudioAt = 0;
let audioCtx: AudioContext | null = null;
let audioUnlocked = false;
let unlockListenersAttached = false;
let lifecycleListenersAttached = false;

function shutdownVrAudio(closeContext: boolean): void {
  if (!audioCtx) return;
  const ctx = audioCtx;
  if (closeContext) {
    audioCtx = null;
    audioUnlocked = false;
    if (ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  } else if (ctx.state === 'running') {
    ctx.suspend().catch(() => {});
  }
}

function ensureLifecycleListeners(): void {
  if (lifecycleListenersAttached || typeof window === 'undefined') return;
  lifecycleListenersAttached = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      shutdownVrAudio(false);
    }
  });
  document.addEventListener('freeze', () => {
    shutdownVrAudio(false);
  });
  window.addEventListener('pagehide', () => {
    shutdownVrAudio(true);
  });
  window.addEventListener('beforeunload', () => {
    shutdownVrAudio(true);
  });
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clampPan(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-0.85, Math.min(0.85, val));
}

export function computeElementPan(el: HTMLElement | null | undefined): number {
  if (!el || typeof window === 'undefined' || window.innerWidth <= 0) return 0;
  const rect = el.getBoundingClientRect();
  const centerX = rect.left + rect.width * 0.5;
  return clampPan((centerX / window.innerWidth) * 2 - 1);
}

function getOrCreateAudioContext(allowCreate: boolean): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return null;
  if (audioCtx) {
    if (audioCtx.state === 'closed') {
      audioCtx = null;
      audioUnlocked = false;
    } else {
      return audioCtx;
    }
  }
  if (!allowCreate) return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    audioCtx = new AudioCtor();
    ensureLifecycleListeners();
    return audioCtx;
  } catch {
    return null;
  }
}

function ensureAudioUnlockListeners(): void {
  ensureLifecycleListeners();
  if (unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext(true);
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    audioUnlocked = true;
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
}

/**
 * Synthesizes subtle, spatialized VR controller haptic sound cues via Web Audio API:
 * - hover: delicate low-mid controller micro-tap
 * - select: crisp tactile double haptic pulse + detent click
 * - open: polycarbonate clasp release + warm spatialized low-frequency VR hum
 * - shelf: soft spatial sub-bass settle hum when switching into the VR shelf
 */
export function playVrHapticSound(
  pattern: VrHapticPattern = 'select',
  options?: VrFeedbackOptions
): void {
  if (prefersReducedMotion()) return;
  ensureAudioUnlockListeners();

  const fromGesture = options?.fromGesture ?? pattern !== 'hover';
  if (fromGesture) audioUnlocked = true;

  const ctx = getOrCreateAudioContext(fromGesture || audioUnlocked);
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    if (fromGesture) {
      ctx.resume().catch(() => {});
    } else {
      // Avoid autoplay warnings on hover before the first user gesture
      return;
    }
  }
  if (ctx.state !== 'running' && !fromGesture) return;

  const nowMs = performance.now();
  const minGap = pattern === 'hover' ? 140 : 75;
  if (nowMs - lastAudioAt < minGap) return;
  lastAudioAt = nowMs;

  const panVal =
    options?.pan !== undefined
      ? clampPan(options.pan)
      : options?.element
        ? computeElementPan(options.element)
        : 0;

  try {
    const t0 = ctx.currentTime + 0.003;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, t0);

    let outputNode: AudioNode = masterGain;
    let panner: StereoPannerNode | null = null;
    if (typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panVal, t0);
      masterGain.connect(panner);
      panner.connect(ctx.destination);
      outputNode = masterGain;
    } else {
      masterGain.connect(ctx.destination);
    }

    const scheduleTone = (cfg: {
      type: OscillatorType;
      fStart: number;
      fEnd: number;
      startOffset: number;
      duration: number;
      gain: number;
      attack?: number;
      filterHz?: number;
    }) => {
      const start = t0 + cfg.startOffset;
      const end = start + cfg.duration;
      const attack = Math.min(cfg.attack ?? 0.006, cfg.duration * 0.4);

      const osc = ctx.createOscillator();
      osc.type = cfg.type;
      osc.frequency.setValueAtTime(cfg.fStart, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, cfg.fEnd), end);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(cfg.gain, start + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      if (cfg.filterHz) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cfg.filterHz, start);
        filter.frequency.exponentialRampToValueAtTime(Math.max(90, cfg.filterHz * 0.45), end);
        osc.connect(filter);
        filter.connect(env);
      } else {
        osc.connect(env);
      }

      env.connect(outputNode);
      osc.start(start);
      osc.stop(end + 0.01);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    };

    if (pattern === 'hover') {
      // Soft controller touch thump + micro click
      scheduleTone({
        type: 'sine',
        fStart: 122,
        fEnd: 64,
        startOffset: 0,
        duration: 0.055,
        gain: 0.055,
        attack: 0.005,
      });
      scheduleTone({
        type: 'triangle',
        fStart: 540,
        fEnd: 240,
        startOffset: 0,
        duration: 0.022,
        gain: 0.024,
        attack: 0.002,
        filterHz: 950,
      });
    } else if (pattern === 'select') {
      // Crisp double haptic controller buzz + tactile detent click
      scheduleTone({
        type: 'sine',
        fStart: 98,
        fEnd: 52,
        startOffset: 0,
        duration: 0.068,
        gain: 0.095,
        attack: 0.004,
      });
      scheduleTone({
        type: 'triangle',
        fStart: 690,
        fEnd: 290,
        startOffset: 0,
        duration: 0.026,
        gain: 0.036,
        attack: 0.002,
        filterHz: 1100,
      });
      // Second tight haptic echo pulse
      scheduleTone({
        type: 'sine',
        fStart: 86,
        fEnd: 46,
        startOffset: 0.048,
        duration: 0.075,
        gain: 0.072,
        attack: 0.005,
      });
    } else if (pattern === 'open') {
      // Tactile latch click + spatialized low-frequency VR resonance hum
      scheduleTone({
        type: 'triangle',
        fStart: 780,
        fEnd: 250,
        startOffset: 0,
        duration: 0.028,
        gain: 0.042,
        attack: 0.002,
        filterHz: 1250,
      });
      scheduleTone({
        type: 'sine',
        fStart: 76,
        fEnd: 48,
        startOffset: 0.022,
        duration: 0.24,
        gain: 0.09,
        attack: 0.024,
        filterHz: 260,
      });
      scheduleTone({
        type: 'triangle',
        fStart: 114,
        fEnd: 72,
        startOffset: 0.026,
        duration: 0.21,
        gain: 0.038,
        attack: 0.028,
        filterHz: 340,
      });
      // Subtle stereo sweep as the hinged case swings open
      if (panner) {
        panner.pan.linearRampToValueAtTime(clampPan(panVal * 0.4), t0 + 0.24);
      }
    } else {
      // 'shelf' — warm spatial sub-bass hum when entering VR Gaming view
      scheduleTone({
        type: 'sine',
        fStart: 82,
        fEnd: 46,
        startOffset: 0,
        duration: 0.19,
        gain: 0.078,
        attack: 0.018,
        filterHz: 240,
      });
      scheduleTone({
        type: 'triangle',
        fStart: 164,
        fEnd: 96,
        startOffset: 0.015,
        duration: 0.13,
        gain: 0.024,
        attack: 0.014,
        filterHz: 420,
      });
    }

    // Disconnect shared panner/master cleanly after all scheduled tones finish
    window.setTimeout(() => {
      try {
        masterGain.disconnect();
        panner?.disconnect();
      } catch {
        // ignore cleanup errors
      }
    }, 360);
  } catch {
    // Gracefully skip if Web Audio scheduling fails in restricted environments
  }
}

/**
 * Triggers both DualSense multi-channel hardware vibration (Gamepad dual-rumble,
 * Android Web Vibration, iOS Taptic Engine, desktop recoil) and spatialized
 * Web Audio VR haptic cues while respecting header strength & reduced-motion.
 */
export function triggerVrHaptic(
  pattern: VrHapticPattern = 'select',
  options?: VrFeedbackOptions
): void {
  if (prefersReducedMotion()) return;

  playVrHapticSound(pattern, options);

  const fromGesture = options?.fromGesture ?? pattern !== 'hover';
  if (pattern === 'hover') {
    hapticSystem.trigger('microTick', {
      element: options?.element ?? null,
      fromGesture,
      skipVisual: true,
    });
  } else if (pattern === 'open') {
    hapticSystem.trigger('zoneVr', {
      element: options?.element ?? null,
      fromGesture,
      ringAccent: 'cyan',
    });
  } else if (pattern === 'shelf') {
    hapticSystem.trigger('zoneVr', {
      element: options?.element ?? null,
      fromGesture,
      skipVisual: true,
    });
  } else {
    hapticSystem.trigger('cardSelect', {
      element: options?.element ?? null,
      fromGesture,
    });
  }
}

/**
 * Briefly replays a CSS micro-shake class on an interactive DOM element
 * while respecting the global DualSense haptic enabled/strength state.
 */
export function pulseElementShake(
  el: HTMLElement | null | undefined,
  variant: 'burst' | 'hover' = 'burst'
): void {
  if (!el || prefersReducedMotion()) return;
  if (!hapticSystem.getSnapshot().enabled) return;
  const cls = variant === 'hover' ? 'vr-shake-hover' : 'vr-shake-burst';
  el.classList.remove('vr-shake-burst', 'vr-shake-hover');
  // Force style flush so rapid repeat clicks cleanly restart the keyframe
  void el.offsetWidth;
  el.classList.add(cls);
  const cleanup = () => {
    el.classList.remove(cls);
    el.removeEventListener('animationend', cleanup);
  };
  el.addEventListener('animationend', cleanup, { once: true });
}
