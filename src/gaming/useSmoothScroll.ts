import { RefObject, useCallback, useEffect, useRef } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { safeMatchMedia } from '../utils/safeBrowser';
import {
  isBodyScrollLocked,
  lockBodyScroll,
  skipNextScrollRestore,
  subscribeToModalOpen,
  unlockBodyScroll,
} from '../utils/modalScrollLock';

gsap.registerPlugin(ScrollTrigger);

let scrollTriggerConfigured = false;
function ensureScrollTriggerConfig() {
  if (scrollTriggerConfigured || typeof window === 'undefined') return;
  scrollTriggerConfigured = true;
  try {
    // Prevents iOS Safari / Android Chrome URL-bar resize from forcing mid-scroll refreshes
    ScrollTrigger.config({
      ignoreMobileResize: true,
      limitCallbacks: true,
    });
  } catch {
    // Ignore in restricted environments
  }
}

export function isFinePointerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarse = safeMatchMedia('(pointer: coarse)')?.matches ?? false;
  if (isCoarse) return false;
  const isFine = safeMatchMedia('(pointer: fine)')?.matches ?? true;
  return isFine;
}

interface UseSmoothScrollOptions {
  disabled: boolean;
  locked: boolean;
}

const EXPO_OUT = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * Unified 60FPS cross-device scroll engine:
 * - Desktop fine-pointer: frame-rate-independent Lenis lerp (0.14) synchronized on the single GSAP ticker.
 * - Mobile / tablet touch: native OS inertial scrolling + ScrollTrigger ignoreMobileResize + zero-shift lock.
 * - Visibility-aware and ResizeObserver-synced for accurate pinned coordinates after async hydration.
 */
export function useSmoothScroll({ disabled, locked }: UseSmoothScrollOptions) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    ensureScrollTriggerConfig();
    if (typeof window === 'undefined') return;

    // Debounced ScrollTrigger refresh whenever body height changes (async API data, fonts, images)
    let refreshTimer: number | null = null;
    let lastBodyHeight = document.body?.scrollHeight ?? 0;

    const scheduleRefresh = () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        try {
          lenisRef.current?.resize();
          ScrollTrigger.refresh();
        } catch {
          // Ignore transient refresh errors
        }
      }, 140);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      resizeObserver = new ResizeObserver(() => {
        const nextHeight = document.body.scrollHeight;
        if (Math.abs(nextHeight - lastBodyHeight) > 8) {
          lastBodyHeight = nextHeight;
          scheduleRefresh();
        }
      });
      resizeObserver.observe(document.body);
    }

    let fontsActive = true;
    document.fonts?.ready?.then(() => {
      if (fontsActive) scheduleRefresh();
    });

    const isDesktopSmooth = !disabled && isFinePointerDevice();
    if (!isDesktopSmooth) {
      return () => {
        fontsActive = false;
        resizeObserver?.disconnect();
        if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      };
    }

    let lenis: Lenis | null = null;
    const handleScroll = () => {
      try {
        ScrollTrigger.update();
      } catch {
        // Ignore transient ScrollTrigger layout errors
      }
    };

    const tick = (time: number) => {
      if (document.hidden) return;
      lenis?.raf(time * 1000);
    };

    const handleVisibility = () => {
      if (!lenis) return;
      if (document.hidden) {
        lenis.stop();
      } else if (!document.documentElement.classList.contains('nitro-scroll-locked')) {
        lenis.start();
      }
    };

    try {
      lenis = new Lenis({
        lerp: 0.16,
        smoothWheel: true,
        wheelMultiplier: 1.05,
        syncTouch: false,
        autoResize: true,
        autoRaf: false,
        prevent: (node) => {
          if (!(node instanceof Element)) return false;
          return Boolean(node.closest('[data-lenis-prevent]'));
        },
      });

      lenisRef.current = lenis;
      lenis.on('scroll', handleScroll);

      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      document.addEventListener('visibilitychange', handleVisibility);
    } catch {
      lenisRef.current = null;
    }

    const unsubscribeModals = subscribeToModalOpen((anyModalOpen) => {
      if (!lenis) return;
      if (anyModalOpen) {
        lenis.stop();
      } else if (!document.hidden) {
        lenis.start();
      }
    });

    return () => {
      fontsActive = false;
      unsubscribeModals();
      resizeObserver?.disconnect();
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      gsap.ticker.remove(tick);
      try {
        lenis?.off('scroll', handleScroll);
        lenis?.destroy();
      } catch {
        // Ignore teardown errors
      }
      lenisRef.current = null;
    };
  }, [disabled]);

  // Ref-counted background scroll lock with zero-shift scrollbar compensation
  useEffect(() => {
    if (!locked) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [locked]);

  const pendingScrollRafRef = useRef<number>(0);
  const mobileGlideCleanupRef = useRef<(() => void) | null>(null);

  const cancelPendingScroll = useCallback(() => {
    if (pendingScrollRafRef.current) {
      window.cancelAnimationFrame(pendingScrollRafRef.current);
      pendingScrollRafRef.current = 0;
    }
    if (mobileGlideCleanupRef.current) {
      mobileGlideCleanupRef.current();
      mobileGlideCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingScroll();
    };
  }, [cancelPendingScroll]);

  // Silky cancellable rAF glide for mobile programmatic section/top/bottom jumps
  const smoothGlideWindowTo = useCallback(
    (targetY: number, durationMs = 760) => {
      if (disabled) {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        return;
      }

      const startY =
        window.scrollY ||
        window.pageYOffset ||
        document.documentElement.scrollTop ||
        0;
      const clampedTarget = Math.max(0, Math.round(targetY));
      const distance = clampedTarget - startY;

      if (Math.abs(distance) < 2) {
        window.scrollTo(0, clampedTarget);
        return;
      }

      const adaptiveDuration = Math.min(
        1050,
        Math.max(460, Math.round(durationMs * Math.min(1.3, 0.65 + Math.abs(distance) / 1800)))
      );
      const startTime = performance.now();
      let rafId = 0;
      let active = true;

      const stopGlide = () => {
        if (!active) return;
        active = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener('touchstart', stopGlide);
        window.removeEventListener('wheel', stopGlide);
        window.removeEventListener('pointerdown', stopGlide);
        if (mobileGlideCleanupRef.current === stopGlide) {
          mobileGlideCleanupRef.current = null;
        }
      };

      mobileGlideCleanupRef.current = stopGlide;
      window.addEventListener('touchstart', stopGlide, { passive: true });
      window.addEventListener('wheel', stopGlide, { passive: true });
      window.addEventListener('pointerdown', stopGlide, { passive: true });

      const step = (now: number) => {
        if (!active || document.hidden) {
          stopGlide();
          return;
        }
        const progress = Math.min(1, (now - startTime) / adaptiveDuration);
        const eased = EXPO_OUT(progress);
        window.scrollTo(0, Math.round(startY + distance * eased));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          window.scrollTo(0, clampedTarget);
          stopGlide();
        }
      };

      rafId = window.requestAnimationFrame(step);
    },
    [disabled]
  );

  const getHeaderOffset = useCallback(() => {
    if (typeof document === 'undefined') return 0;
    const header = document.querySelector<HTMLElement>('[data-fixed-header]');
    if (header) {
      const h = header.getBoundingClientRect().height;
      if (h > 0) return Math.round(h);
    }
    return window.innerWidth < 768 ? 64 : 72;
  }, []);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      cancelPendingScroll();

      // Prevent closing drawers/menus from snapping back to previousScrollY
      skipNextScrollRestore();

      const executeScroll = (attempt: number) => {
        pendingScrollRafRef.current = 0;

        // Wait until mobile menu / modal scroll lock finishes unlocking overflow:hidden
        const stillLocked =
          isBodyScrollLocked() ||
          document.documentElement.classList.contains('nitro-scroll-locked');

        if (stillLocked && attempt < 15) {
          pendingScrollRafRef.current = window.requestAnimationFrame(() =>
            executeScroll(attempt + 1)
          );
          return;
        }

        const isTopTarget = sectionId === 'hero' || sectionId === 'top';
        const isBottomTarget = sectionId === 'bottom' || sectionId === 'footer';
        const lenis = lenisRef.current;

        if (isTopTarget) {
          if (lenis && !disabled) {
            lenis.start();
            lenis.scrollTo(0, {
              duration: 1.05,
              easing: EXPO_OUT,
              lock: false,
            });
          } else {
            smoothGlideWindowTo(0, 820);
          }
          return;
        }

        if (isBottomTarget) {
          const docHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body?.scrollHeight ?? 0
          );
          const bottomY = Math.max(0, docHeight - window.innerHeight);
          if (lenis && !disabled) {
            lenis.start();
            lenis.scrollTo(bottomY, {
              duration: 1.15,
              easing: EXPO_OUT,
              lock: false,
            });
          } else {
            smoothGlideWindowTo(bottomY, 920);
          }
          return;
        }

        const target = document.getElementById(sectionId);
        if (!target) return;

        const navOffset = getHeaderOffset();

        if (lenis && !disabled) {
          lenis.start();
          lenis.scrollTo(target, {
            offset: -navOffset,
            duration: 1.0,
            easing: EXPO_OUT,
            lock: false,
          });
        } else {
          const rect = target.getBoundingClientRect();
          const currentY =
            window.scrollY ||
            window.pageYOffset ||
            document.documentElement.scrollTop ||
            0;
          const targetY = Math.max(0, Math.round(rect.top + currentY - navOffset));
          smoothGlideWindowTo(targetY, 760);
        }
      };

      executeScroll(0);
    },
    [cancelPendingScroll, disabled, getHeaderOffset, smoothGlideWindowTo]
  );

  const scrollToY = useCallback(
    (y: number) => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      cancelPendingScroll();
      skipNextScrollRestore();

      const executeY = (attempt: number) => {
        pendingScrollRafRef.current = 0;
        const stillLocked =
          isBodyScrollLocked() ||
          document.documentElement.classList.contains('nitro-scroll-locked');

        if (stillLocked && attempt < 15) {
          pendingScrollRafRef.current = window.requestAnimationFrame(() =>
            executeY(attempt + 1)
          );
          return;
        }

        const clampedY = Math.max(0, y);
        const lenis = lenisRef.current;
        if (lenis && !disabled) {
          lenis.start();
          lenis.scrollTo(clampedY, {
            duration: 0.95,
            easing: EXPO_OUT,
            lock: false,
          });
        } else {
          smoothGlideWindowTo(clampedY, 740);
        }
      };

      executeY(0);
    },
    [cancelPendingScroll, disabled, smoothGlideWindowTo]
  );

  return { scrollToSection, scrollToY };
}

/**
 * Self-sleeping 60FPS smooth wheel scrolling for nested modal/drawer scroll containers.
 * - Active ONLY on fine-pointer desktop devices when motion is enabled.
 * - Automatically bypassed on touch devices (preserves native iOS/Android inertia).
 * - Sleeps at 0% CPU when idle and syncs cleanly with scrollbar drag, keyboard, and programmatic resets.
 */
export function useSmoothContainer<T extends HTMLElement>(
  ref: RefObject<T | null>,
  enabled = true
) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    if (!isFinePointerDevice()) return;

    const prefersReduced =
      document.documentElement.dataset.motion === 'reduced' ||
      (document.documentElement.dataset.motion !== 'full' &&
        (safeMatchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false));
    if (prefersReduced) return;

    const el = ref.current;
    if (!el) return;

    let targetScroll = el.scrollTop;
    let currentScroll = el.scrollTop;
    let rafId = 0;
    let lastTime = 0;
    let isAnimating = false;

    const clampTarget = (value: number) => {
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      return Math.max(0, Math.min(maxScroll, value));
    };

    const stop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isAnimating = false;
      lastTime = 0;
    };

    const step = (now: number) => {
      if (document.hidden) {
        stop();
        return;
      }
      const dt = lastTime ? Math.min(32, now - lastTime) : 16.667;
      lastTime = now;

      // Frame-rate-independent lerp tuned for crisp 60Hz/120Hz/144Hz response
      const alpha = 1 - Math.pow(1 - 0.22, dt / 16.667);
      const diff = targetScroll - currentScroll;

      if (Math.abs(diff) < 0.45) {
        currentScroll = targetScroll;
        el.scrollTop = targetScroll;
        stop();
        return;
      }

      currentScroll += diff * alpha;
      el.scrollTop = currentScroll;
      rafId = window.requestAnimationFrame(step);
    };

    const hasInnerScrollableParent = (target: EventTarget | null, deltaY: number): boolean => {
      if (!(target instanceof Element)) return false;
      let node: Element | null = target;
      while (node && node !== el) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
          const atTop = node.scrollTop <= 0 && deltaY < 0;
          const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 1 && deltaY > 0;
          if (!atTop && !atBottom) return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 1) return;
      if (hasInnerScrollableParent(e.target, e.deltaY)) return;

      // Normalize deltaMode (0: pixels, 1: lines, 2: pages)
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 32;
      else if (e.deltaMode === 2) delta *= el.clientHeight * 0.85;

      // Keep trackpad pinch/high-res gestures snappy while smoothing mouse wheels
      e.preventDefault();

      if (!isAnimating) {
        currentScroll = el.scrollTop;
        targetScroll = el.scrollTop;
      }

      targetScroll = clampTarget(targetScroll + delta);

      if (!isAnimating) {
        isAnimating = true;
        lastTime = 0;
        rafId = window.requestAnimationFrame(step);
      }
    };

    // Sync immediately when user drags the scrollbar thumb or scrolls via keyboard
    const onNativeScroll = () => {
      if (!isAnimating) {
        currentScroll = el.scrollTop;
        targetScroll = el.scrollTop;
      }
    };

    const onPointerDown = () => {
      stop();
      currentScroll = el.scrollTop;
      targetScroll = el.scrollTop;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', onNativeScroll, { passive: true });
    el.addEventListener('pointerdown', onPointerDown, { passive: true });

    return () => {
      stop();
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', onNativeScroll);
      el.removeEventListener('pointerdown', onPointerDown);
    };
  }, [ref, enabled]);
}
