import { useEffect } from 'react';

let activeLockCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';
let savedBodyOverscroll = '';
let savedMainOverflow = '';

function applyScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeLockCount === 0) {
    savedHtmlOverflow = document.documentElement.style.overflow;
    savedBodyOverflow = document.body.style.overflow;
    savedBodyOverscroll = document.body.style.overscrollBehavior;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.body.setAttribute('data-admin-overlay-open', 'true');

    const mainEl = document.querySelector<HTMLElement>('[data-admin-main-scroll="true"]');
    if (mainEl) {
      savedMainOverflow = mainEl.style.overflow;
      mainEl.style.overflow = 'hidden';
    }
  }
  activeLockCount += 1;
}

function releaseScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeLockCount <= 0) return;
  activeLockCount -= 1;
  if (activeLockCount === 0) {
    document.documentElement.style.overflow = savedHtmlOverflow;
    document.body.style.overflow = savedBodyOverflow;
    document.body.style.overscrollBehavior = savedBodyOverscroll;
    document.body.removeAttribute('data-admin-overlay-open');

    const mainEl = document.querySelector<HTMLElement>('[data-admin-main-scroll="true"]');
    if (mainEl) {
      mainEl.style.overflow = savedMainOverflow;
    }
  }
}

export function isAdminOverlayOpen(): boolean {
  if (typeof document === 'undefined') return false;
  return activeLockCount > 0 || document.body.getAttribute('data-admin-overlay-open') === 'true';
}

/**
 * Locks background page & admin workspace scrolling while an overlay/modal/drawer is open.
 */
export function useLockBodyScroll(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;
    applyScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [isLocked]);
}

/**
 * Automatically detects any open fixed modal/dialog overlay inside the Admin workspace
 * (even in child modules) and locks background scroll & interaction until closed.
 */
export function useAdminAutoOverlayScrollLock(
  rootRef: React.RefObject<HTMLElement | null>,
  forceLocked: boolean
): void {
  useLockBodyScroll(forceLocked);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof MutationObserver === 'undefined') return;

    let observerLocked = false;

    const hasOpenModalOverlay = () => {
      const candidates = root.querySelectorAll<HTMLElement>(
        '[role="dialog"], [aria-modal="true"], .fixed.inset-0'
      );
      for (const el of candidates) {
        // Ignore the hidden mobile sidebar drawer itself (handled by forceLocked)
        if (el.getAttribute('data-admin-ignore-lock') === 'true') continue;
        const style = window.getComputedStyle(el);
        if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
          return true;
        }
      }
      return false;
    };

    const sync = () => {
      const open = hasOpenModalOverlay();
      if (open && !observerLocked) {
        observerLocked = true;
        applyScrollLock();
      } else if (!open && observerLocked) {
        observerLocked = false;
        releaseScrollLock();
      }
    };

    sync();

    const observer = new MutationObserver(() => {
      sync();
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'aria-modal', 'role', 'hidden'],
    });

    return () => {
      observer.disconnect();
      if (observerLocked) {
        observerLocked = false;
        releaseScrollLock();
      }
    };
  }, [rootRef]);
}
