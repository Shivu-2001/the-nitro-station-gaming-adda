import { RefObject, useEffect } from 'react';
import { hapticSystem } from '../utils/haptics';
import { safeMatchMedia } from '../utils/safeBrowser';

function isReducedMotionActive(): boolean {
  if (typeof document === 'undefined') return false;
  const pref = document.documentElement.dataset.motion;
  if (pref === 'full') return false;
  if (pref === 'reduced') return true;
  return safeMatchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

/**
 * Logarithmic rubber-band resistance curve (calibrated for a pronounced, tactile
 * elastic pull that naturally stiffens as displacement approaches maxPull).
 */
function rubberBand(rawDistance: number, maxPull: number): number {
  if (rawDistance === 0) return 0;
  const sign = rawDistance < 0 ? -1 : 1;
  const abs = Math.abs(rawDistance);
  const coeff = 0.64;
  const damped = (abs * maxPull * coeff) / (maxPull + abs * coeff);
  return sign * Math.min(maxPull, damped);
}

/**
 * Normalizes WheelEvent delta to pixels across mice, trackpads, and browsers.
 */
function normalizeWheelDelta(delta: number, deltaMode: number, pageSpan: number): number {
  if (deltaMode === 1) return delta * 32;
  if (deltaMode === 2) return delta * Math.max(300, pageSpan * 0.85);
  return delta;
}

interface SpringController {
  setTargetOffset: (nextOffset: number) => void;
  releaseToSpring: (initialVelocity?: number) => void;
  getOffset: () => number;
  resetImmediate: () => void;
  destroy: () => void;
}

/**
 * Self-sleeping 60–240Hz damped harmonic spring driver.
 * - Uses sub-stepped semi-implicit Euler integration for frame-rate independence.
 * - Sets `transform: ''` and `willChange: ''` immediately upon settling so fixed
 *   descendants and GSAP ScrollTrigger pinned stages are never disturbed at rest.
 */
function createElasticSpringController(
  getTargetEl: () => HTMLElement | null,
  axis: 'x' | 'y',
  options?: { stiffness?: number; damping?: number }
): SpringController {
  const stiffness = options?.stiffness ?? 295;
  const damping = options?.damping ?? 20.5;

  let offset = 0;
  let targetOffset = 0;
  let velocity = 0;
  let mode: 'idle' | 'pulling' | 'springing' = 'idle';
  let rafId = 0;
  let lastTime = 0;
  let hasActiveTransform = false;

  const applyTransform = (val: number) => {
    const el = getTargetEl();
    if (!el) return;
    if (Math.abs(val) < 0.08 && mode === 'idle') {
      if (hasActiveTransform) {
        el.style.transform = '';
        el.style.willChange = '';
        hasActiveTransform = false;
      }
      return;
    }
    if (!hasActiveTransform) {
      el.style.willChange = 'transform';
      hasActiveTransform = true;
    }
    const rounded = Math.round(val * 100) / 100;
    el.style.transform =
      axis === 'x'
        ? `translate3d(${rounded}px, 0, 0)`
        : `translate3d(0, ${rounded}px, 0)`;
  };

  const stopLoop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = 0;
  };

  const settle = () => {
    stopLoop();
    offset = 0;
    targetOffset = 0;
    velocity = 0;
    mode = 'idle';
    applyTransform(0);
  };

  const step = (now: number) => {
    if (document.hidden) {
      settle();
      return;
    }

    const dtMs = lastTime ? Math.min(36, Math.max(1, now - lastTime)) : 16.667;
    lastTime = now;

    if (mode === 'pulling') {
      // Smoothly follow wheel/touch target without harsh frame jumps
      const alpha = 1 - Math.pow(1 - 0.36, dtMs / 16.667);
      const prev = offset;
      offset += (targetOffset - offset) * alpha;
      velocity = ((offset - prev) / dtMs) * 1000;
      applyTransform(offset);

      if (Math.abs(targetOffset - offset) < 0.12 && Math.abs(targetOffset) < 0.12) {
        settle();
        return;
      }
      rafId = window.requestAnimationFrame(step);
      return;
    }

    if (mode === 'springing') {
      // Sub-stepped damped spring solver for rock-solid elastic bounce on 60Hz-240Hz displays
      let remaining = dtMs / 1000;
      while (remaining > 0) {
        const subDt = Math.min(remaining, 0.008);
        const force = -stiffness * offset - damping * velocity;
        velocity += force * subDt;
        offset += velocity * subDt;
        remaining -= subDt;
      }

      if (Math.abs(offset) < 0.18 && Math.abs(velocity) < 6) {
        settle();
        return;
      }

      applyTransform(offset);
      rafId = window.requestAnimationFrame(step);
      return;
    }

    settle();
  };

  const ensureRunning = () => {
    if (!rafId) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(step);
    }
  };

  return {
    setTargetOffset(nextOffset: number) {
      mode = 'pulling';
      targetOffset = nextOffset;
      ensureRunning();
    },
    releaseToSpring(initialVelocity?: number) {
      if (Math.abs(offset) < 0.25 && Math.abs(targetOffset) < 0.25) {
        settle();
        return;
      }
      mode = 'springing';
      targetOffset = 0;
      if (typeof initialVelocity === 'number' && Number.isFinite(initialVelocity)) {
        velocity = Math.max(-900, Math.min(900, initialVelocity));
      }
      ensureRunning();
    },
    getOffset() {
      return offset;
    },
    resetImmediate() {
      settle();
    },
    destroy() {
      settle();
    },
  };
}

interface WindowElasticOptions {
  disabled?: boolean;
  locked?: boolean;
  maxPull?: number;
}

/**
 * Pronounced vertical elastic overscroll for the main storefront viewport.
 * - Works on desktop mouse wheel / trackpad AND mobile touch pull-past-edge.
 * - Applied to an inner non-fixed stage ref (never <html>/<body>), clearing
 *   transform to `none` at rest so GSAP ScrollTrigger pinning & fixed headers stay 100% stable.
 */
export function useWindowElasticOverscroll<T extends HTMLElement>(
  stageRef: RefObject<T | null>,
  { disabled = false, locked = false, maxPull = 82 }: WindowElasticOptions
) {
  useEffect(() => {
    if (disabled || locked || typeof window === 'undefined') return;
    if (isReducedMotionActive()) return;

    const spring = createElasticSpringController(() => stageRef.current, 'y', {
      stiffness: 270,
      damping: 19.5,
    });

    let rawPull = 0;
    let wheelReleaseTimer: number | null = null;
    let hapticFiredForPull = false;

    // Touch gesture tracking
    let touchActive = false;
    let touchStartX = 0;
    let touchStartY = 0;
    let lastTouchY = 0;
    let touchAxisLock: 'none' | 'x' | 'y' = 'none';
    let isPullingTouch = false;

    const clearWheelTimer = () => {
      if (wheelReleaseTimer !== null) {
        window.clearTimeout(wheelReleaseTimer);
        wheelReleaseTimer = null;
      }
    };

    const fireBoundaryDetentIfNeeded = (visualOffset: number) => {
      if (!hapticFiredForPull && Math.abs(visualOffset) >= 22) {
        hapticFiredForPull = true;
        hapticSystem.trigger('microTick', { fromGesture: true, skipVisual: true });
      }
    };

    const scheduleWheelRelease = () => {
      clearWheelTimer();
      wheelReleaseTimer = window.setTimeout(() => {
        wheelReleaseTimer = null;
        rawPull = 0;
        hapticFiredForPull = false;
        spring.releaseToSpring();
      }, 105);
    };

    const isInsideProtectedScrollRegion = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest('[data-lenis-prevent], [role="dialog"]'));
    };

    let cachedMaxScroll = Math.max(
      0,
      Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0) -
        window.innerHeight
    );

    const updateMaxScroll = () => {
      const docHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body?.scrollHeight ?? 0
      );
      cachedMaxScroll = Math.max(0, docHeight - window.innerHeight);
    };

    let boundsRo: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      boundsRo = new ResizeObserver(updateMaxScroll);
      boundsRo.observe(document.body);
    }
    window.addEventListener('resize', updateMaxScroll, { passive: true });

    const getScrollBounds = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      return {
        atTop: scrollY <= 1.5,
        atBottom: cachedMaxScroll > 2 && scrollY >= cachedMaxScroll - 2,
      };
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (document.documentElement.classList.contains('nitro-scroll-locked')) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (isInsideProtectedScrollRegion(e.target)) return;

      const deltaY = normalizeWheelDelta(e.deltaY, e.deltaMode, window.innerHeight);
      if (Math.abs(deltaY) < 0.5) return;

      const { atTop, atBottom } = getScrollBounds();
      const pushingTop = atTop && deltaY < 0;
      const pushingBottom = atBottom && deltaY > 0;

      // If currently stretched and user scrolls back toward content, unwind cleanly first
      if (Math.abs(rawPull) > 0.5) {
        const sameDirection = (rawPull > 0 && deltaY < 0) || (rawPull < 0 && deltaY > 0);
        if (!sameDirection) {
          rawPull -= deltaY * 0.9;
          if ((rawPull > 0 && deltaY > 0 && rawPull < 4) || (rawPull < 0 && deltaY < 0 && rawPull > -4)) {
            rawPull = 0;
            clearWheelTimer();
            hapticFiredForPull = false;
            spring.releaseToSpring();
            return;
          }
          spring.setTargetOffset(rubberBand(rawPull, maxPull));
          scheduleWheelRelease();
          return;
        }
      }

      if (!pushingTop && !pushingBottom) {
        if (Math.abs(rawPull) > 0.5) {
          rawPull = 0;
          clearWheelTimer();
          hapticFiredForPull = false;
          spring.releaseToSpring();
        }
        return;
      }

      // Accumulate natural rubber-band pull (wheel up = negative deltaY -> positive downward offset)
      rawPull = Math.max(-maxPull * 3.8, Math.min(maxPull * 3.8, rawPull - deltaY * 0.62));
      const visual = rubberBand(rawPull, maxPull);
      fireBoundaryDetentIfNeeded(visual);
      spring.setTargetOffset(visual);
      scheduleWheelRelease();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (document.documentElement.classList.contains('nitro-scroll-locked')) return;
      if (isInsideProtectedScrollRegion(e.target)) return;

      clearWheelTimer();
      touchActive = true;
      touchAxisLock = 'none';
      isPullingTouch = false;
      hapticFiredForPull = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      lastTouchY = touchStartY;
      rawPull = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActive || e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;

      if (touchAxisLock === 'none') {
        const dx = Math.abs(x - touchStartX);
        const dy = Math.abs(y - touchStartY);
        if (dx < 5 && dy < 5) return;
        touchAxisLock = dy >= dx ? 'y' : 'x';
      }
      if (touchAxisLock !== 'y') return;

      const stepY = y - lastTouchY;
      lastTouchY = y;

      const { atTop, atBottom } = getScrollBounds();
      const pullingDownAtTop = atTop && (stepY > 0 || rawPull > 0);
      const pullingUpAtBottom = atBottom && (stepY < 0 || rawPull < 0);

      if (pullingDownAtTop || pullingUpAtBottom) {
        rawPull = Math.max(-maxPull * 4, Math.min(maxPull * 4, rawPull + stepY * 0.92));

        // Crossed back to neutral -> release control back to native touch scroll
        if ((pullingDownAtTop && rawPull <= 0) || (pullingUpAtBottom && rawPull >= 0)) {
          rawPull = 0;
          isPullingTouch = false;
          spring.setTargetOffset(0);
          return;
        }

        isPullingTouch = true;
        if (e.cancelable) {
          e.preventDefault();
        }
        const visual = rubberBand(rawPull, maxPull);
        fireBoundaryDetentIfNeeded(visual);
        spring.setTargetOffset(visual);
      } else if (isPullingTouch) {
        isPullingTouch = false;
        rawPull = 0;
        spring.releaseToSpring();
      }
    };

    const onTouchEnd = () => {
      if (!touchActive) return;
      touchActive = false;
      touchAxisLock = 'none';
      if (isPullingTouch || Math.abs(rawPull) > 0.5) {
        isPullingTouch = false;
        rawPull = 0;
        hapticFiredForPull = false;
        spring.releaseToSpring();
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      clearWheelTimer();
      boundsRo?.disconnect();
      window.removeEventListener('resize', updateMaxScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      spring.destroy();
    };
  }, [stageRef, disabled, locked, maxPull]);
}

interface ElementElasticOptions {
  axis: 'x' | 'y';
  disabled?: boolean;
  maxPull?: number;
}

/**
 * Pronounced elastic overscroll for scrollable containers (horizontal game cover rail
 * or vertical modal bodies) across both desktop wheel/trackpad and mobile touch.
 */
export function useElementElasticOverscroll<
  S extends HTMLElement,
  C extends HTMLElement = S,
>(
  scrollRef: RefObject<S | null>,
  contentRef: RefObject<C | null>,
  { axis, disabled = false, maxPull = 54 }: ElementElasticOptions
) {
  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;
    if (isReducedMotionActive()) return;

    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const spring = createElasticSpringController(
      () => contentRef.current ?? scrollRef.current,
      axis,
      {
        stiffness: axis === 'x' ? 310 : 320,
        damping: axis === 'x' ? 21 : 22,
      }
    );

    let rawPull = 0;
    let wheelReleaseTimer: number | null = null;
    let hapticFiredForPull = false;

    let touchActive = false;
    let touchStartX = 0;
    let touchStartY = 0;
    let lastPos = 0;
    let touchAxisLock: 'none' | 'x' | 'y' = 'none';
    let isPullingTouch = false;

    const clearWheelTimer = () => {
      if (wheelReleaseTimer !== null) {
        window.clearTimeout(wheelReleaseTimer);
        wheelReleaseTimer = null;
      }
    };

    const fireBoundaryDetentIfNeeded = (visualOffset: number) => {
      if (!hapticFiredForPull && Math.abs(visualOffset) >= 18) {
        hapticFiredForPull = true;
        hapticSystem.trigger('microTick', { fromGesture: true, skipVisual: true });
      }
    };

    const scheduleWheelRelease = () => {
      clearWheelTimer();
      wheelReleaseTimer = window.setTimeout(() => {
        wheelReleaseTimer = null;
        rawPull = 0;
        hapticFiredForPull = false;
        spring.releaseToSpring();
      }, 95);
    };

    const getBounds = () => {
      if (axis === 'x') {
        const maxScroll = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
        return {
          hasScroll: maxScroll > 2,
          atStart: scrollEl.scrollLeft <= 1.5,
          atEnd: maxScroll > 2 && scrollEl.scrollLeft >= maxScroll - 2,
        };
      }
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      return {
        hasScroll: maxScroll > 2,
        atStart: scrollEl.scrollTop <= 1.5,
        atEnd: maxScroll > 2 && scrollEl.scrollTop >= maxScroll - 2,
      };
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;

      const { hasScroll, atStart, atEnd } = getBounds();
      if (!hasScroll) return;

      let delta = 0;
      if (axis === 'x') {
        const horizontalIntent = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
        if (!horizontalIntent) return;
        const rawDelta = Math.abs(e.deltaX) > 0.5 ? e.deltaX : e.deltaY;
        delta = normalizeWheelDelta(rawDelta, e.deltaMode, scrollEl.clientWidth);
      } else {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        delta = normalizeWheelDelta(e.deltaY, e.deltaMode, scrollEl.clientHeight);
      }

      if (Math.abs(delta) < 0.5) return;

      const pushingStart = atStart && delta < 0;
      const pushingEnd = atEnd && delta > 0;

      if (Math.abs(rawPull) > 0.5) {
        const sameDirection = (rawPull > 0 && delta < 0) || (rawPull < 0 && delta > 0);
        if (!sameDirection) {
          rawPull -= delta * 0.85;
          if (Math.abs(rawPull) < 4) {
            rawPull = 0;
            clearWheelTimer();
            hapticFiredForPull = false;
            spring.releaseToSpring();
            return;
          }
          spring.setTargetOffset(rubberBand(rawPull, maxPull));
          scheduleWheelRelease();
          return;
        }
      }

      if (!pushingStart && !pushingEnd) {
        if (Math.abs(rawPull) > 0.5) {
          rawPull = 0;
          clearWheelTimer();
          hapticFiredForPull = false;
          spring.releaseToSpring();
        }
        return;
      }

      rawPull = Math.max(-maxPull * 3.5, Math.min(maxPull * 3.5, rawPull - delta * 0.58));
      const visual = rubberBand(rawPull, maxPull);
      fireBoundaryDetentIfNeeded(visual);
      spring.setTargetOffset(visual);
      scheduleWheelRelease();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      clearWheelTimer();
      touchActive = true;
      touchAxisLock = 'none';
      isPullingTouch = false;
      hapticFiredForPull = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      lastPos = axis === 'x' ? touchStartX : touchStartY;
      rawPull = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActive || e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;

      if (touchAxisLock === 'none') {
        const dx = Math.abs(x - touchStartX);
        const dy = Math.abs(y - touchStartY);
        if (dx < 6 && dy < 6) return;
        touchAxisLock = dx > dy ? 'x' : 'y';
        lastPos = axis === 'x' ? x : y;
        return;
      }
      if (touchAxisLock !== axis) return;

      const currentPos = axis === 'x' ? x : y;
      const stepDelta = currentPos - lastPos;
      lastPos = currentPos;

      const { hasScroll, atStart, atEnd } = getBounds();
      if (!hasScroll) return;

      const pullingStart = atStart && (stepDelta > 1 || rawPull > 0);
      const pullingEnd = atEnd && (stepDelta < -1 || rawPull < 0);

      if (pullingStart || pullingEnd) {
        rawPull = Math.max(-maxPull * 3.8, Math.min(maxPull * 3.8, rawPull + stepDelta * 0.9));

        if ((pullingStart && rawPull <= 0) || (pullingEnd && rawPull >= 0)) {
          rawPull = 0;
          isPullingTouch = false;
          spring.setTargetOffset(0);
          return;
        }

        if (Math.abs(rawPull) > 4) {
          isPullingTouch = true;
          if (e.cancelable) {
            e.preventDefault();
          }
          const visual = rubberBand(rawPull, maxPull);
          fireBoundaryDetentIfNeeded(visual);
          spring.setTargetOffset(visual);
        }
      } else if (isPullingTouch) {
        isPullingTouch = false;
        rawPull = 0;
        spring.releaseToSpring();
      }
    };

    const onTouchEnd = () => {
      if (!touchActive) return;
      touchActive = false;
      touchAxisLock = 'none';
      if (isPullingTouch || Math.abs(rawPull) > 0.5) {
        isPullingTouch = false;
        rawPull = 0;
        hapticFiredForPull = false;
        spring.releaseToSpring();
      }
    };

    scrollEl.addEventListener('wheel', onWheel, { passive: true });
    scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
    scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
    scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
    scrollEl.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      clearWheelTimer();
      scrollEl.removeEventListener('wheel', onWheel);
      scrollEl.removeEventListener('touchstart', onTouchStart);
      scrollEl.removeEventListener('touchmove', onTouchMove);
      scrollEl.removeEventListener('touchend', onTouchEnd);
      scrollEl.removeEventListener('touchcancel', onTouchEnd);
      spring.destroy();
    };
  }, [scrollRef, contentRef, axis, disabled, maxPull]);
}
