import { useEffect, useState } from 'react';

let openModalsCount = 0;
let previousScrollY = 0;
let skipNextRestore = false;

type ModalListener = (isOpen: boolean) => void;
const modalListeners = new Set<ModalListener>();

function notifyModalListeners() {
  const isAnyOpen = openModalsCount > 0;
  modalListeners.forEach((listener) => {
    try {
      listener(isAnyOpen);
    } catch (e) {
      console.error(e);
    }
  });
}

export function subscribeToModalOpen(listener: ModalListener): () => void {
  modalListeners.add(listener);
  listener(openModalsCount > 0);
  return () => {
    modalListeners.delete(listener);
  };
}

export function isBodyScrollLocked(): boolean {
  return openModalsCount > 0;
}

/**
 * Suppresses restoring previousScrollY on the next unlockBodyScroll().
 * Used when closing a mobile drawer or overlay specifically to navigate to a page section.
 */
export function skipNextScrollRestore(): void {
  skipNextRestore = true;
}

/**
 * Hook that returns whether ANY modal is currently open across the entire application
 */
export function useIsAnyModalOpen(): boolean {
  const [isModalOpen, setIsModalOpen] = useState(() => openModalsCount > 0);

  useEffect(() => {
    return subscribeToModalOpen(setIsModalOpen);
  }, []);

  return isModalOpen;
}

function preventBackgroundScroll(e: Event) {
  const target = e.target as HTMLElement | null;
  // Allow scrolling inside designated modal/drawer scrollable containers
  if (target && target.closest('[data-lenis-prevent], .overflow-y-auto, .overflow-auto')) {
    return;
  }
  if (e.cancelable) {
    e.preventDefault();
  }
}

export function lockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (openModalsCount === 0) {
    skipNextRestore = false;
    previousScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    const html = document.documentElement;
    const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

    html.style.setProperty('--nitro-scrollbar-comp', `${scrollbarWidth}px`);
    html.classList.add('nitro-scroll-locked', 'modal-open');
    html.dataset.modalOpen = 'true';
    document.body.classList.add('modal-open');
    document.body.dataset.modalOpen = 'true';

    window.addEventListener('wheel', preventBackgroundScroll, { passive: false });
    window.addEventListener('touchmove', preventBackgroundScroll, { passive: false });
  }

  openModalsCount++;
  notifyModalListeners();
}

export function unlockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  openModalsCount = Math.max(0, openModalsCount - 1);
  notifyModalListeners();

  if (openModalsCount === 0) {
    const shouldRestore = !skipNextRestore;
    skipNextRestore = false;

    const html = document.documentElement;
    html.classList.remove('nitro-scroll-locked', 'modal-open');
    html.style.removeProperty('--nitro-scrollbar-comp');
    delete html.dataset.modalOpen;
    document.body.classList.remove('modal-open');
    delete document.body.dataset.modalOpen;

    window.removeEventListener('wheel', preventBackgroundScroll);
    window.removeEventListener('touchmove', preventBackgroundScroll);

    // Restore exact previous scroll position unless intentionally navigating to another section
    if (
      shouldRestore &&
      typeof previousScrollY === 'number' &&
      Math.abs(window.scrollY - previousScrollY) > 1
    ) {
      window.scrollTo({
        top: previousScrollY,
        behavior: 'instant' as ScrollBehavior,
      });
    }
  }
}

/**
 * Hook to lock background scrolling and interactions when modal/popup is open
 */
export function useModalScrollLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;

    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [isOpen]);
}
