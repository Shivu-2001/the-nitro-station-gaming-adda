import { useEffect, useState, useCallback } from 'react';
import {
  safeLocalStorageGet,
  safeLocalStorageSet,
  safeSessionStorageGet,
  safeSessionStorageSet
} from './safeBrowser';

export type AdConsentChoice =
  | 'unset'
  | 'accepted_all'
  | 'non_personalized'
  | 'essential_only';

interface StoredConsentRecord {
  choice: AdConsentChoice;
  updatedAt: string;
  version: number;
}

const CONSENT_STORAGE_KEY = 'tns_ad_consent_v1';
const VISITOR_KEY_STORAGE = 'tns_ad_visitor_key';
const CONSENT_EVENT_NAME = 'tns:ad-consent-changed';
const CONSENT_MODAL_EVENT = 'tns:ad-consent-modal';
const PUBLISHER_ID_REGEX = /^ca-pub-\d{16}$/;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number };
  }
}

let adsenseScriptPromise: Promise<boolean> | null = null;
let loadedPublisherId: string | null = null;

export function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function getAdVisitorKey(): string {
  if (typeof window === 'undefined') return 'ssr';
  let existing = safeSessionStorageGet(VISITOR_KEY_STORAGE);
  if (!existing) {
    existing = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    safeSessionStorageSet(VISITOR_KEY_STORAGE, existing);
  }
  return existing;
}

export function readStoredAdConsent(): AdConsentChoice {
  if (typeof window === 'undefined') return 'unset';
  try {
    const raw = safeLocalStorageGet(CONSENT_STORAGE_KEY);
    if (!raw) return 'unset';
    const parsed = JSON.parse(raw) as Partial<StoredConsentRecord>;
    if (
      parsed.choice === 'accepted_all' ||
      parsed.choice === 'non_personalized' ||
      parsed.choice === 'essential_only'
    ) {
      return parsed.choice;
    }
    return 'unset';
  } catch {
    return 'unset';
  }
}

function ensureGtagQueue(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

export function applyGoogleConsentMode(choice: AdConsentChoice): void {
  if (typeof window === 'undefined') return;
  ensureGtagQueue();

  const isPersonalized = choice === 'accepted_all';
  const isNonPersonalized = choice === 'non_personalized';

  window.gtag?.('consent', choice === 'unset' ? 'default' : 'update', {
    ad_storage: isPersonalized ? 'granted' : 'denied',
    ad_user_data: isPersonalized ? 'granted' : 'denied',
    ad_personalization: isPersonalized ? 'granted' : 'denied',
    analytics_storage: isPersonalized || isNonPersonalized ? 'granted' : 'denied',
    wait_for_update: 500
  });

  if (isNonPersonalized || choice === 'essential_only' || choice === 'unset') {
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.requestNonPersonalizedAds = 1;
  } else if (window.adsbygoogle) {
    window.adsbygoogle.requestNonPersonalizedAds = 0;
  }
}

export function saveAdConsent(choice: Exclude<AdConsentChoice, 'unset'>): void {
  if (typeof window === 'undefined') return;
  const record: StoredConsentRecord = {
    choice,
    updatedAt: new Date().toISOString(),
    version: 1
  };
  safeLocalStorageSet(CONSENT_STORAGE_KEY, JSON.stringify(record));
  applyGoogleConsentMode(choice);
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT_NAME, { detail: choice }));
}

export function openAdConsentPreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CONSENT_MODAL_EVENT, { detail: true }));
}

export function canRenderAdSenseWithConsent(
  choice: AdConsentChoice,
  requireConsent: boolean
): boolean {
  if (!requireConsent) return true;
  return choice === 'accepted_all' || choice === 'non_personalized';
}

/**
 * Loads the official Google AdSense library asynchronously.
 * Strictly guarded: never loads without a valid ca-pub-XXXXXXXXXXXXXXXX publisher ID.
 */
export function loadGoogleAdSenseScript(publisherId: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }

  const trimmed = (publisherId || '').trim();
  if (!PUBLISHER_ID_REGEX.test(trimmed)) {
    return Promise.resolve(false);
  }

  if (adsenseScriptPromise && loadedPublisherId === trimmed) {
    return adsenseScriptPromise;
  }

  const existing = document.querySelector<HTMLScriptElement>(
    'script[data-nitro-adsense="true"]'
  );
  if (existing && existing.dataset.publisherId === trimmed) {
    loadedPublisherId = trimmed;
    adsenseScriptPromise = Promise.resolve(true);
    return adsenseScriptPromise;
  }

  loadedPublisherId = trimmed;
  adsenseScriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.nitroAdsense = 'true';
    script.dataset.publisherId = trimmed;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(trimmed)}`;
    script.onload = () => resolve(true);
    script.onerror = () => {
      adsenseScriptPromise = null;
      loadedPublisherId = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return adsenseScriptPromise;
}

export function useAdConsent() {
  const [consent, setConsentState] = useState<AdConsentChoice>(() => readStoredAdConsent());
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    applyGoogleConsentMode(readStoredAdConsent());

    const handleConsentChange = (e: Event) => {
      const detail = (e as CustomEvent<AdConsentChoice>).detail;
      if (detail) {
        setConsentState(detail);
      } else {
        setConsentState(readStoredAdConsent());
      }
    };

    const handleModalEvent = (e: Event) => {
      const open = Boolean((e as CustomEvent<boolean>).detail);
      setModalOpen(open);
    };

    window.addEventListener(CONSENT_EVENT_NAME, handleConsentChange);
    window.addEventListener(CONSENT_MODAL_EVENT, handleModalEvent);
    return () => {
      window.removeEventListener(CONSENT_EVENT_NAME, handleConsentChange);
      window.removeEventListener(CONSENT_MODAL_EVENT, handleModalEvent);
    };
  }, []);

  const setConsent = useCallback((choice: Exclude<AdConsentChoice, 'unset'>) => {
    saveAdConsent(choice);
    setConsentState(choice);
    setModalOpen(false);
  }, []);

  const openModal = useCallback(() => setModalOpen(true), []);
  const closeModal = useCallback(() => setModalOpen(false), []);

  return {
    consent,
    setConsent,
    modalOpen,
    openModal,
    closeModal
  };
}
