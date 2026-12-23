/**
 * Safe browser storage and media-query helpers.
 * Prevents SecurityError / TypeError crashes in strict privacy modes,
 * cross-origin preview iframes, blocked-cookie browsers, and older Safari/Edge builds.
 */

let memoryClientId: string | null = null;

export function safeLocalStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeLocalStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or SecurityError in restricted browsers
  }
}

export function safeLocalStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage SecurityError in restricted browsers
  }
}

export function safeSessionStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return key === 'tns_client_id' ? memoryClientId : null;
  }
}

export function safeSessionStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  if (key === 'tns_client_id') {
    memoryClientId = value;
  }
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage SecurityError in restricted browsers
  }
}

export function safeSessionStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  if (key === 'tns_client_id') {
    memoryClientId = null;
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage SecurityError in restricted browsers
  }
}

export function safeMatchMedia(query: string): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  try {
    return window.matchMedia(query);
  } catch {
    return null;
  }
}

export function subscribeMediaQuery(
  mq: MediaQueryList | null,
  listener: (e: MediaQueryListEvent) => void
): () => void {
  if (!mq) return () => {};
  try {
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', listener);
      return () => {
        try {
          mq.removeEventListener('change', listener);
        } catch {
          // Ignore cleanup errors
        }
      };
    }
    const legacyMq = mq as MediaQueryList & {
      addListener?: (cb: (e: MediaQueryListEvent) => void) => void;
      removeListener?: (cb: (e: MediaQueryListEvent) => void) => void;
    };
    if (typeof legacyMq.addListener === 'function') {
      legacyMq.addListener(listener);
      return () => {
        try {
          legacyMq.removeListener?.(listener);
        } catch {
          // Ignore cleanup errors
        }
      };
    }
  } catch {
    // Ignore unsupported listener attachment
  }
  return () => {};
}
