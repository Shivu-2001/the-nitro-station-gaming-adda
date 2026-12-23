import { useEffect, useState, useCallback } from 'react';
import type React from 'react';

interface ViewportRect {
  top: number;
  height: number;
}

/**
 * Tracks the browser visualViewport while a modal is open so fixed dialogs stay
 * completely above the on-screen keyboard on Android and iOS devices.
 */
export function useVisualViewportOverlayStyle(isOpen: boolean): React.CSSProperties | undefined {
  const [rect, setRect] = useState<ViewportRect | null>(null);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.visualViewport) {
      setRect(null);
      return;
    }

    const vv = window.visualViewport;
    let rafId = 0;

    const update = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setRect({
          top: Math.max(0, Math.round(vv.offsetTop)),
          height: Math.max(240, Math.round(vv.height))
        });
      });
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);

    return () => {
      cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [isOpen]);

  if (!rect) return undefined;
  return {
    top: `${rect.top}px`,
    height: `${rect.height}px`,
    bottom: 'auto'
  };
}

/**
 * Gently scrolls a newly focused form field into the center of its scrollable
 * modal container after the mobile soft keyboard finishes animating open.
 */
export function useScrollFocusedInput() {
  return useCallback((e: React.FocusEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const tag = target.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;

    window.setTimeout(() => {
      try {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        target.scrollIntoView(true);
      }
    }, 140);
  }, []);
}
